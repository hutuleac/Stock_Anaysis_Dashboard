// Backtest of the candle-only signals: weekly setups, Timing Score, ETF entry/exit.
// Runs the app's own engines on every past week, seeing only the last TD_DAILY_BARS
// bars up to that week (what the live app sees), then measures what followed.
// Quality / PEG / news are NOT covered — see scripts/archive.mjs.
//
//   npm run backtest          download what is missing, then report
//   npm run backtest -- --cached   no network, report on what is already there
//
// Key: TWELVEDATA_API_KEY in .env.local. One call per symbol, 8 a minute (~7 min once).
// Data and report stay in .backtest.local/ (git-ignored; provider data is not ours to publish).
//
// How to read it: entry is the close of the day AFTER the signal. "Edge" is the return
// minus the same ticker's average over all weeks, so a list of past winners does not
// flatter the signals. p = how often the same signals, slid to random dates (all tickers
// together, keeping clusters), did at least as well.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { TD_DAILY_BARS, tdValuesToCandles } from '../src/lib/candles.js';
import { computeChartAnchors } from '../src/lib/chartAnchors.js';
import { HARDCODED_ETFS } from '../src/lib/defaultLists.js';
import { computeEtfSignals } from '../src/lib/etf.js';
import { computeRelativeStrength, emaArray, realizedVol, resampleWeekly } from '../src/lib/indicators.js';
import { detectMarketRegime } from '../src/lib/macro.js';
import { tickerSetups } from '../src/lib/radar.js';
import { computeSetupSignals } from '../src/lib/signals.js';
import { computeTimingScore } from '../src/lib/timingScore.js';

export const DIR = new URL('../.backtest.local/', import.meta.url);
const BARS = 3000; // ~12 years: 10 to test plus the warm-up window
const HORIZONS = [21, 63, 126]; // 1, 3, 6 months of trading days
const LEVERAGED = new Set(['SOXL', 'TQQQ']);

// Control group picked without hindsight: the Dow 30 as it stood in January 2016
// (UTX trades as RTX; DD left out, its merger and splits broke the series).
export const DOW_2016 = ['AAPL', 'AXP', 'BA', 'CAT', 'CSCO', 'CVX', 'DIS', 'GE', 'GS', 'HD', 'IBM', 'INTC', 'JNJ', 'JPM', 'KO',
  'MCD', 'MMM', 'MRK', 'MSFT', 'NKE', 'PFE', 'PG', 'RTX', 'TRV', 'UNH', 'V', 'VZ', 'WMT', 'XOM'];
// The default list as it was when the backtests ran. Fixed on purpose: watchlist.json
// can grow without changing past results.
export const WATCHLIST = ['AAPL', 'AVGO', 'CRDO', 'NET', 'RKLB', 'LLY', 'MRVL', 'AMZN', 'GOOGL', 'TSLA', 'HOOD', 'NVDA', 'SOFI', 'AAOI'];
const PROXIES = [...new Set(HARDCODED_ETFS.map(e => e.proxy))];

export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
export const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function sliceTo(c, i, bars = TD_DAILY_BARS) {
  const from = Math.max(0, i + 1 - bars);
  return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Array.isArray(v) ? v.slice(from, i + 1) : v]));
}

// % return from the close after bar i, held H bars; null when it runs off the end.
export function forwardReturn(closes, i, H) {
  const a = closes[i + 1], b = closes[i + 1 + H];
  return a > 0 && b > 0 ? (b / a - 1) * 100 : null;
}

// First week of each run of signals: a run ends after `gap` quiet weeks. Ten weeks
// of the same setup is one decision, not ten.
export function episodes(weeks, gap = 4) {
  return weeks.filter((w, i) => i === 0 || w - weeks[i - 1] > gap);
}

// grid[ticker][week] = edge or null; events = [[ticker, week], …]
export function shiftTest(grid, events, weeks, runs = 2000, rand = mulberry(1)) {
  const avg = (off) => {
    let s = 0, n = 0;
    for (const [t, w] of events) { const x = grid[t][(w + off) % weeks]; if (x != null) { s += x; n++; } }
    return n ? s / n : null;
  };
  const real = avg(0);
  let above = 0, n = 0;
  for (let k = 0; k < runs; k++) {
    const x = avg(1 + Math.floor(rand() * (weeks - 1)));
    if (x != null) { n++; if (x >= real) above++; }
  }
  return { real, p: (above + 1) / (n + 1) };
}

export function mulberry(a) {
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export async function download(symbols, key, dir = DIR, bars = BARS) {
  mkdirSync(dir, { recursive: true });
  const missing = symbols.filter(s => !existsSync(new URL(`${s}.json`, dir)));
  for (const [n, s] of missing.entries()) {
    if (n) await new Promise(r => setTimeout(r, 7700)); // 8 calls a minute
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`https://api.twelvedata.com/time_series?symbol=${s}&interval=1day&outputsize=${bars}&order=ASC`, { headers: { Authorization: `apikey ${key}` } });
      const json = await res.json().catch(() => ({}));
      if (json.values?.length) { writeFileSync(new URL(`${s}.json`, dir), JSON.stringify(json.values)); console.log(`${n + 1}/${missing.length} ${s}: ${json.values.length} days from ${json.values[0].datetime}`); break; }
      if ((res.status === 429 || json.code === 429) && attempt < 2) { console.log('rate limit, waiting a minute'); await new Promise(r => setTimeout(r, 61000)); continue; }
      if (json.code === 401) throw new Error('TwelveData rejected the key in .env.local');
      console.log(`${s}: skipped (${json.message ?? res.status})`); break;
    }
  }
}

export const load = (s, dir = DIR) => { const f = new URL(`${s}.json`, dir); return existsSync(f) ? tdValuesToCandles(JSON.parse(readFileSync(f, 'utf8'))) : null; };

// Every signal on every week → { group: { signal: [[ticker, week]] } } plus return grids.
export function replay(data, { watchlist, control, proxies }) {
  const spy = data.SPY;
  const weekEnds = resampleWeekly(spy).t.map((t, i, all) => (i + 1 < all.length ? spy.t.indexOf(all[i + 1]) : spy.t.length) - 1)
    .filter(i => i >= TD_DAILY_BARS - 1);
  const W = weekEnds.length;
  const at = Object.fromEntries(Object.entries(data).map(([s, c]) => [s, new Map(c.t.map((t, i) => [t, i]))]));
  const hits = {}, add = (g, k, s, w) => ((hits[g] ??= {})[k] ??= []).push([s, w]);
  const usable = (s, w) => { const i = at[s]?.get(spy.t[weekEnds[w]]); return i >= 251 ? i : null; };
  const stocks = [...new Set([...watchlist, ...control])].filter(s => data[s]);

  for (let w = 0; w < W; w++) {
    const spyCut = sliceTo(spy, weekEnds[w]).c;
    const volProxy = realizedVol(spyCut), ema = emaArray(spyCut, 50).at(-1);
    const regime = detectMarketRegime({ spyCloses: spyCut, volProxy })?.regime ?? null;
    const ctx = { fearGreed: null, volProxy, spyAboveEma50: spyCut.at(-1) >= ema, spyDowntrend: spyCut.at(-1) < ema, regime };

    for (const s of stocks) {
      const i = usable(s, w); if (i == null) continue;
      const daily = sliceTo(data[s], i), weekly = resampleWeekly(daily);
      const groups = [watchlist.includes(s) && 'Watchlist', control.includes(s) && 'Dow 2016'].filter(Boolean);
      const rows = tickerSetups(s, { quote: { data: { c: daily.c.at(-1) } }, setups: computeSetupSignals(weekly), anchors: computeChartAnchors(daily) });
      const leader = computeRelativeStrength(daily.c, spyCut).rs3m > 0; // the radar's breakout gate
      const T = computeTimingScore({ dailyCandles: daily, weeklyCandles: weekly, marketContext: ctx }).total;
      for (const g of groups) {
        for (const [name, r] of [['Pullback', rows.pullback.readiness], ['Breakout', leader ? rows.momentum.readiness : 'WAIT']]) {
          if (r !== 'WAIT') add(g, `${name} ${r}`, s, w);
          if (r === 'SOON' || r === 'ACT') add(g, `${name} SOON or ACT`, s, w);
        }
        if (T >= 70) add(g, 'Timing 70+ (strong)', s, w);
        else if (T >= 50) add(g, 'Timing 50-69 (watch)', s, w);
      }
    }

    const etfs = proxies.map(p => ({ p, i: usable(p, w) })).filter(x => x.i != null).map(({ p, i }) => {
      const d = sliceTo(data[p], i); return { proxy: p, weeklyRaw: resampleWeekly(d), dailyCloses: d.c };
    });
    for (const [p, sig] of Object.entries(computeEtfSignals(etfs, spyCut))) {
      if (!sig || LEVERAGED.has(p)) continue;
      for (const side of ['entry', 'exit']) {
        const r = sig[side].readiness, name = side === 'entry' ? 'Entry' : 'Exit';
        if (r === 'WATCH') add('ETFs', `${name} WATCH`, p, w);
        if (r === 'SOON' || r === 'ACT') add('ETFs', `${name} SOON or ACT`, p, w);
      }
    }
  }

  // Stocks are measured against SPY; ETFs on their own return (SPY is one of them).
  const grids = {};
  for (const H of HORIZONS) for (const s of new Set([...stocks, ...proxies.filter(p => data[p])])) {
    const raw = weekEnds.map((si, w) => {
      const i = usable(s, w); if (i == null) return null;
      const r = forwardReturn(data[s].c, i, H), b = forwardReturn(spy.c, si, H);
      return r == null || b == null ? null : proxies.includes(s) ? r : r - b;
    });
    const all = raw.filter(x => x != null);
    if (all.length) { const m = mean(all); ((grids[H] ??= {})[s]) = { raw, edge: raw.map(x => (x == null ? null : x - m)) }; }
  }
  return { hits, grids, weeks: W, from: spy.t[weekEnds[0]], to: spy.t[weekEnds.at(-1)] };
}

export function summarize({ hits, grids, weeks }) {
  const rows = [];
  for (const [group, sigs] of Object.entries(hits)) for (const [signal, list] of Object.entries(sigs)) {
    const byTicker = Map.groupBy(list, x => x[0]);
    const eps = [...byTicker].flatMap(([s, l]) => episodes(l.map(x => x[1])).map(w => [s, w]));
    for (const H of HORIZONS) {
      const ev = eps.filter(([s, w]) => grids[H]?.[s]?.raw[w] != null);
      if (!ev.length) continue;
      const raw = ev.map(([s, w]) => grids[H][s].raw[w]), edge = ev.map(([s, w]) => grids[H][s].edge[w]);
      const half = (f) => { const e = ev.filter(f).map(([s, w]) => grids[H][s].edge[w]); return e.length ? mean(e) : null; };
      const eg = Object.fromEntries(Object.entries(grids[H]).map(([s, g]) => [s, g.edge]));
      rows.push({ group, signal, H, n: ev.length, tickers: new Set(ev.map(e => e[0])).size, median: median(raw),
        won: raw.filter(x => x > 0).length / raw.length * 100, edge: mean(edge),
        first: half(([, w]) => w < weeks / 2), second: half(([, w]) => w >= weeks / 2), p: shiftTest(eg, ev, weeks).p });
    }
  }
  return rows.sort((a, b) => a.group.localeCompare(b.group) || a.signal.localeCompare(b.signal) || a.H - b.H);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const symbols = [...new Set(['SPY', ...WATCHLIST, ...PROXIES, ...DOW_2016])];
  if (!process.argv.includes('--cached')) {
    try { process.loadEnvFile(new URL('../.env.local', import.meta.url)); } catch { /* key may come from the environment */ }
    if (!process.env.TWELVEDATA_API_KEY) { console.error('Put TWELVEDATA_API_KEY=… in .env.local'); process.exit(1); }
    await download(symbols, process.env.TWELVEDATA_API_KEY);
  }
  const data = Object.fromEntries(symbols.map(s => [s, load(s)]).filter(([, c]) => c));
  if (!data.SPY) { console.error('No SPY data yet — run without --cached first'); process.exit(1); }
  const res = replay(data, { watchlist: WATCHLIST, control: DOW_2016, proxies: PROXIES });
  const rows = summarize(res);
  const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
  const f = (x) => (x == null ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(1)}`);
  const md = [`# Backtest ${day(res.from)} → ${day(res.to)}, ${res.weeks} weeks, ${Object.keys(data).length} symbols`, '',
    'n = separate episodes. Median and won: vs SPY for stocks, own return for ETFs. Edge: vs the same ticker\'s average week. 1st/2nd: edge in each half of the period.', '',
    '| Group | Signal | Days | n | Tickers | Median % | Won % | Edge % | 1st | 2nd | p |', '|---|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map(r => `| ${r.group} | ${r.signal} | ${r.H} | ${r.n} | ${r.tickers} | ${f(r.median)} | ${r.won.toFixed(0)} | ${f(r.edge)} | ${f(r.first)} | ${f(r.second)} | ${r.p.toFixed(3)} |`)].join('\n');
  writeFileSync(new URL('report.md', DIR), md + '\n');
  console.log(md);
}

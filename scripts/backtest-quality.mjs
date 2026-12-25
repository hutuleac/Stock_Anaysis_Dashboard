// Backtest of the fundamentals side: Quality Score, P/E vs own history, PEG, ACCUMULATE.
// Statements come from SEC EDGAR and count only from the day they were filed (edgar.mjs);
// the scores and rules are the app's own functions.
//
//   npm run backtest:quality               download what is missing, then report
//   npm run backtest:quality -- --cached   no network
//
// How to read it: every 4 weeks, the stocks that match a rule against the average of ALL
// stocks in the group on the same date ("Excess"). p = how often the same rule on shuffled
// tickers did at least as well. The main question, fixed before the first run: does
// "Cheap quality" (the Today strip of v0.33) beat the S&P 100 average over 126 and 252 days? The other rows are exploratory:
// with this many, a few p < .05 are expected by chance.
//
// Limits: no analyst estimates in EDGAR, so Quality is scored on 90 points and rescaled, and PEG
// uses past growth. Prices exclude dividends. Companies that were bought or went under since 2016
// are missing. News and Fear & Greed (so the panic boost) are not covered.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DIR, DOW_2016, WATCHLIST, download, forwardReturn, load, mean, mulberry, sliceTo } from './backtest.mjs';
import { downloadEdgar, fundamentals, loadEdgar, valuation } from './edgar.mjs';
import { emaArray, realizedVol, resampleWeekly } from '../src/lib/indicators.js';
import { QUALITY_GATE } from '../src/lib/longTermSetup.js';
import { detectMarketRegime } from '../src/lib/macro.js';
import { computeQualityScore } from '../src/lib/qualityScore.js';
import { computeTimingScore } from '../src/lib/timingScore.js';
import { computePEG, valuationVsHistory } from '../src/lib/valuation.js';

// S&P 100 as of January 2016, minus the names that no longer trade (EMC, TWX, MON, AGN, CELG, DOW, RTN, FOX, DD).
// Written from memory, not from an index file.
export const SP100_2016 = [...new Set([...DOW_2016.filter(s => s !== 'TRV'), ...'ABBV ABT ACN AIG ALL AMGN AMZN BAC BIIB BK BLK BMY BRK.B C CL CMCSA COF COP COST CVS DHR DUK EMR EXC META FDX GD GILD GM GOOGL HAL HON KMI LLY LMT LOW MA MDLZ MDT MET MO MS NEE ORCL OXY BKNG PEP PM PYPL QCOM SBUX SLB SO SPG T TGT TXN UNP UPS USB WBA WFC F'.split(' ')])];
const HORIZONS = [63, 126, 252]; // 3, 6, 12 months
const START = '2016-01-01';
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 10);

// Which rules a stock matches on one date. Exported for the tests.
export function rulesFor({ quality, metric, valuationHistory, timing }) {
  const out = [], v = valuationVsHistory(metric, valuationHistory), pe = v?.pe, peg = computePEG(metric.peTTM, metric.epsGrowthTTMYoy);
  const good = quality != null && quality >= QUALITY_GATE;
  if (quality != null) out.push('Any with a Quality Score', good ? 'Quality 60+' : 'Quality under 60');
  if (quality >= 75) out.push('Quality 75+');
  if (pe) out.push(pe.pct <= -15 ? 'P/E 15%+ below own median' : pe.pct >= 15 ? 'P/E 15%+ above own median' : 'P/E near own median');
  if (pe && good && pe.pct >= 15) out.push('Quality 60+, P/E 15%+ above');
  if (pe && quality != null && !good && pe.pct <= -15) out.push('Quality under 60, P/E 15%+ below');
  if (peg != null) out.push(peg <= 1 ? 'PEG 1 or less' : peg > 3 ? 'PEG over 3' : 'PEG 1-3');
  if (pe && good && pe.pct <= -15 && !(v.ps?.pct >= 15)) out.push('Cheap quality'); // P/S must not say the opposite
  if (timing >= 70) out.push(good ? 'ACCUMULATE (Timing 70+, Quality 60+)' : 'Timing 70+, Quality under 60');
  // Should P/E against its own history move the long-term status? (demote at 30%+ above, promote at 15%+ below)
  if (good && timing >= 70 && pe) out.push(`ACCUMULATE, P/E ${pe.pct >= 30 ? '30%+ above' : 'under 30% above'}`);
  if (good && timing >= 50 && timing < 70) out.push('WATCHLIST (Timing 50-69, Quality 60+)', ...(pe ? [`WATCHLIST, P/E ${pe.pct <= -15 ? '15%+ below' : 'not below'}`] : []));
  return out;
}

// picks: [[ticker, dateIndex]]; excess[ticker][dateIndex]. Average per date first, so a crowded date counts once.
export function shuffleTest(excess, picks, runs = 1000, rand = mulberry(7)) {
  const names = Object.keys(excess), byDate = Map.groupBy(picks, x => x[1]);
  const score = (swap) => {
    const per = [];
    for (const [d, l] of byDate) { const v = l.map(([s]) => excess[swap ? swap.get(s) : s][d]).filter(x => x != null); if (v.length) per.push(mean(v)); }
    return per.length ? mean(per) : null;
  };
  const real = score(null);
  let above = 0;
  for (let k = 0; k < runs; k++) {
    const mix = [...names];
    for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
    if (score(new Map(names.map((n, i) => [n, mix[i]]))) >= real) above++;
  }
  return { real, p: (above + 1) / (runs + 1) };
}

// visit: called with every stock and date that has usable statements (backtest-score.mjs).
// fear: optional Map day → Fear & Greed, for the engines that read it (backtest-fear.mjs).
export function replayQuality(data, edgar, symbols, visit, fear) {
  const spy = data.SPY, ends = resampleWeekly(spy).t.slice(1).map(t => spy.t.indexOf(t) - 1).filter(i => iso(spy.t[i]) >= START && i >= 399);
  const dates = ends.filter((_, k) => k % 4 === 0), hits = {}, excess = {}, raw = {}, own = {};
  const index = Object.fromEntries(symbols.map(s => [s, new Map(data[s].t.map((t, i) => [t, i]))]));
  const cache = {};
  dates.forEach((si, d) => {
    const day = iso(spy.t[si]), spyCut = sliceTo(spy, si).c, volProxy = realizedVol(spyCut), ema = emaArray(spyCut, 50).at(-1);
    const ctx = { fearGreed: fear?.get(day) ?? null, volProxy, spyAboveEma50: spyCut.at(-1) >= ema, spyDowntrend: spyCut.at(-1) < ema, regime: detectMarketRegime({ spyCloses: spyCut, volProxy })?.regime ?? null };
    for (const s of symbols) {
      const i = index[s].get(spy.t[si]); if (!(i >= 251)) continue;
      const c = data[s];
      for (const H of HORIZONS) ((raw[H] ??= {})[s] ??= [])[d] = forwardReturn(c.c, i, H);
      const last = lastFiled(edgar[s], day);
      if (!last) continue;
      if (cache[s]?.last !== last) cache[s] = { last, f: fundamentals(s, edgar[s], day) };
      const f = cache[s].f; if (!f || Date.parse(day) - Date.parse(f.quarters[0].end) > 230 * 864e5) continue;
      const v = valuation(f, c.c[i], (p) => closeOn(c, p));
      const q = computeQualityScore({ metric: v.metric, marketCap: v.marketCap, financials: f.financials });
      const daily = sliceTo(c, i);
      const timing = computeTimingScore({ dailyCandles: daily, weeklyCandles: resampleWeekly(daily), marketContext: ctx }).total;
      const quality = q.label === 'INSUFFICIENT_DATA' ? null : Math.round(q.total / 0.9);
      visit?.({ s, d, daily, spyCut, volProxy, spyDowntrend: ctx.spyDowntrend, metric: v.metric, quality, timing, day, i, f, valuationHistory: v.valuationHistory });
      for (const r of rulesFor({ quality, ...v, timing })) (hits[r] ??= []).push([s, d]);
    }
  });
  for (const H of HORIZONS) for (let d = 0; d < dates.length; d++) {
    const all = symbols.map(s => raw[H][s]?.[d]).filter(x => x != null); if (all.length < 5) continue;
    const m = mean(all);
    for (const s of symbols) { const x = raw[H][s]?.[d]; ((excess[H] ??= {})[s] ??= Array(dates.length).fill(null))[d] = x == null ? null : x - m; }
  }
  for (const H of HORIZONS) for (const s of symbols) { const a = (raw[H][s] ?? []).filter(x => x != null); if (a.length) (own[H] ??= {})[s] = mean(a); }
  return { hits, excess, raw, own, dates: dates.map(i => iso(spy.t[i])) };
}
const lastFiled = (e, day) => { e.dates ??= [...new Set(e.netIncome.flat().concat(e.eps.flat()).map(x => x.filed))].sort(); let r = null; for (const x of e.dates) { if (x > day) break; r = x; } return r; };
function closeOn(c, date) { // last close on or before the date
  const t = Date.parse(date) / 1000 + 86399; let lo = 0, hi = c.t.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (c.t[m] <= t) lo = m + 1; else hi = m; }
  return lo ? c.c[lo - 1] : null;
}

export function table({ hits, excess, raw, own, dates }) {
  const rows = [];
  for (const [rule, list] of Object.entries(hits)) for (const H of HORIZONS) {
    const ev = list.filter(([s, d]) => excess[H][s]?.[d] != null); if (!ev.length) continue;
    const per = (f) => { const g = [...Map.groupBy(ev.filter(f), x => x[1])].map(([d, l]) => mean(l.map(([s]) => excess[H][s][d]))); return g.length ? mean(g) : null; };
    const x = ev.map(([s, d]) => excess[H][s][d]);
    rows.push({ rule, H, n: ev.length, tickers: new Set(ev.map(e => e[0])).size, dates: new Set(ev.map(e => e[1])).size, won: x.filter(v => v > 0).length / x.length * 100,
      own: mean(ev.map(([s, d]) => raw[H][s][d] - own[H][s])), first: per(([, d]) => d < dates.length / 2), second: per(([, d]) => d >= dates.length / 2), ...shuffleTest(excess[H], ev) });
  }
  return rows.sort((a, b) => a.rule.localeCompare(b.rule) || a.H - b.H);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const LONG = new URL('long/', DIR), EDGAR = new URL('edgar/', DIR), all = [...new Set([...WATCHLIST, ...SP100_2016])];
  if (!process.argv.includes('--cached')) {
    try { process.loadEnvFile(new URL('../.env.local', import.meta.url)); } catch { /* key may come from the environment */ }
    if (!process.env.TWELVEDATA_API_KEY) { console.error('Put TWELVEDATA_API_KEY=… in .env.local'); process.exit(1); }
    await Promise.all([downloadEdgar(all, EDGAR), download(['SPY', ...all], process.env.TWELVEDATA_API_KEY, LONG, 5000)]); // 20 years: P/E medians need 5 before the test starts
  }
  const data = Object.fromEntries(['SPY', ...all].map(s => [s, load(s, LONG)]).filter(([, c]) => c));
  const edgar = Object.fromEntries(all.map(s => [s, loadEdgar(s, EDGAR)]).filter(([, e]) => e));
  const f = (x) => (x == null ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(1)}`), out = [];
  for (const [name, list] of [['S&P 100 of January 2016', SP100_2016], ['Watchlist (chosen with hindsight)', WATCHLIST]]) {
    const syms = list.filter(s => data[s] && edgar[s]), res = replayQuality(data, edgar, syms);
    out.push(`## ${name}: ${syms.length} stocks, ${res.dates.length} dates ${res.dates[0]} → ${res.dates.at(-1)}`, `Missing: ${list.filter(s => !syms.includes(s)).join(' ') || 'none'}`, '',
      '| Rule | Days | Picks | Stocks | Dates | Beat avg % | Excess % | 1st half | 2nd half | vs own avg % | p |', '|---|---|---|---|---|---|---|---|---|---|---|',
      ...table(res).map(r => `| ${r.rule} | ${r.H} | ${r.n} | ${r.tickers} | ${r.dates} | ${r.won.toFixed(0)} | ${f(r.real)} | ${f(r.first)} | ${f(r.second)} | ${f(r.own)} | ${r.p.toFixed(3)} |`), '');
  }
  writeFileSync(new URL('report-quality.md', DIR), out.join('\n'));
  console.log(out.join('\n'));
}

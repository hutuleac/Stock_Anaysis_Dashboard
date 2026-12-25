// Backtest of the inputs that only Finnhub has: headlines, insider buying, results against estimates.
//
//   npm run backtest:news               download what is missing (about half an hour), then report
//   npm run backtest:news -- --cached   no network
//
// Needs the prices and filings of backtest:quality, and FINNHUB_API_KEY in .env.local. Free tier:
// a year of company news, the last 4 quarters of estimates, insider sentiment for 10+ years, and only
// 4 months of analyst ratings (too short to test).
//
// Fixed before the first run, on the S&P 100 of January 2016, each with p <= .05:
//   News:     stocks whose headlines read positive (scoreNewsHeadlines over .5) beat the group after 21 and 63 days, in both halves.
//   Insiders: stocks with insider net buying (3-month MSPR over 0, as in Dip Hunter) beat it after 126 and 252 days, in both halves.
//   Results:  over the 63 days after the report is filed, beats do better than misses.
//
// Limits: one year of news is one kind of market. Reports count from the SEC filing, which can come days
// after the announcement. Finnhub may have corrected old rows since. Prices only. Never publish the report.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DIR, forwardReturn, load, mean, mulberry } from './backtest.mjs';
import { SP100_2016, shuffleTest } from './backtest-quality.mjs';
import { loadEdgar } from './edgar.mjs';
import { scoreNewsHeadlines } from '../src/lib/scoring.js';

const NEWS = new URL('news/', DIR), DAY = 86400;
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 10);

// The 5 newest items known at the close (20:00 UTC in summer; an hour early in winter): what the app would have kept.
export const newestFive = (items, day) => items.filter(x => x.datetime <= Date.parse(`${day}T20:00:00Z`) / 1000)
  .sort((a, b) => b.datetime - a.datetime).slice(0, 5).map(({ headline, summary, datetime }) => ({ headline, summary, datetime }));

// Mean MSPR of the 3 latest months with trades, looking back 200 days like the app. A month counts
// from the 5th of the next one: insiders have two business days to report.
export function mspr3m(months, day) {
  const now = Date.parse(day), last = months.filter(m => {
    const known = Date.UTC(m.year, m.month, 5); // m.month is 1-based, so this is the next month
    return known <= now && Date.UTC(m.year, m.month - 1, 1) >= now - 200 * DAY * 1000 && Number.isFinite(m.mspr);
  }).sort((a, b) => a.year - b.year || a.month - b.month).slice(-3);
  return last.length ? mean(last.map(m => m.mspr)) : null;
}

// First filing that reports the quarter. Finnhub moves fiscal quarters to calendar ones, up to about
// a month away (ACN, COST, TGT), so take the nearest quarter end within 45 days.
export function filedOn(epsRows, period) {
  const off = (r) => Math.abs(Date.parse(r.end) - Date.parse(period)) / 1000 / DAY;
  const near = epsRows.filter(r => off(r) <= 45 && Date.parse(r.filed) - Date.parse(r.end) < 120 * DAY * 1000).sort((a, b) => off(a) - off(b) || (a.filed < b.filed ? -1 : 1));
  return near[0]?.filed ?? null;
}

// Mean of the marked values minus mean of the others; p = how often shuffled marks do at least as well.
export function gapTest(rows, runs = 5000, rand = mulberry(9)) {
  const gap = (marks) => { const a = [], b = []; rows.forEach((r, i) => (marks[i] ? a : b).push(r.x)); return a.length && b.length ? mean(a) - mean(b) : null; };
  const marks = rows.map(r => r.hit), real = gap(marks); if (real == null) return null;
  let above = 0;
  for (let k = 0; k < runs; k++) {
    const m = [...marks]; for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
    if (gap(m) >= real) above++;
  }
  return { real, p: (above + 1) / (runs + 1) };
}

// Return of each stock minus the group average, from each of the given days (indexes into SPY's days).
function grid(data, symbols, spy, starts, horizons) {
  const at = Object.fromEntries(symbols.map(s => [s, new Map(data[s].t.map((t, i) => [t, i]))])), out = {};
  for (const H of horizons) {
    out[H] = Object.fromEntries(symbols.map(s => [s, starts.map(si => { const i = at[s].get(spy.t[si]); return i == null ? null : forwardReturn(data[s].c, i, H); })]));
    starts.forEach((_, d) => {
      const v = symbols.map(s => out[H][s][d]).filter(x => x != null), m = v.length >= 5 ? mean(v) : null;
      for (const s of symbols) if (out[H][s][d] != null) out[H][s][d] = m == null ? null : out[H][s][d] - m;
    });
  }
  return out;
}

export const newsStarts = (spy) => { // every 15 sessions over the year of news, while 21 sessions of prices follow
  const first = spy.t.findIndex(t => iso(t) >= '2026-01-05'), out = [];
  for (let i = first; i + 22 < spy.t.length; i += 15) out.push(i);
  return out;
};

async function download(symbols, days, key) {
  mkdirSync(NEWS, { recursive: true });
  let calls = 0;
  const get = async (path) => {
    for (let n = 0; ; n++) {
      if (calls++) await new Promise(r => setTimeout(r, 1100)); // under 60 a minute
      const r = await fetch(`https://finnhub.io/api/v1${path}`, { headers: { 'X-Finnhub-Token': key } }).catch(() => null);
      if (r?.ok) return r.json();
      if (r?.status === 401) throw new Error('Finnhub rejected the key in .env.local');
      if (n >= 3) throw new Error(`${path.split('?')[0]}: ${r?.status ?? 'no connection'}`);
      await new Promise(done => setTimeout(done, 20000));
    }
  };
  for (const [n, s] of symbols.entries()) {
    const file = new URL(`${s}.json`, NEWS), q = encodeURIComponent(s), have = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { news: {} };
    const before = calls;
    have.insiders ??= (await get(`/stock/insider-sentiment?symbol=${q}&from=2015-01-01&to=${days.at(-1)}`)).data ?? [];
    have.results ??= (await get(`/stock/earnings?symbol=${q}`)).map(({ period, actual, estimate }) => ({ period, actual, estimate }));
    for (const d of days) if (!have.news[d]) have.news[d] = newestFive(await get(`/company-news?symbol=${q}&from=${iso(Date.parse(d) / 1000 - 7 * DAY)}&to=${d}`), d);
    if (calls > before) { writeFileSync(file, JSON.stringify(have)); console.log(`${n + 1}/${symbols.length} ${s}`); }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const LONG = new URL('long/', DIR), EDGAR = new URL('edgar/', DIR), spy = load('SPY', LONG);
  if (!spy) { console.error('No prices yet: run npm run backtest:quality first'); process.exit(1); }
  const data = Object.fromEntries(SP100_2016.map(s => [s, load(s, LONG)]).filter(([, c]) => c));
  const starts = newsStarts(spy), days = starts.map(i => iso(spy.t[i]));
  if (!process.argv.includes('--cached')) {
    try { process.loadEnvFile(new URL('../.env.local', import.meta.url)); } catch { /* key may come from the environment */ }
    if (!process.env.FINNHUB_API_KEY) { console.error('Put FINNHUB_API_KEY=… in .env.local'); process.exit(1); }
    await download(Object.keys(data), days, process.env.FINNHUB_API_KEY.trim());
  }
  const fh = Object.fromEntries(Object.keys(data).map(s => [s, new URL(`${s}.json`, NEWS)]).filter(([, f]) => existsSync(f)).map(([s, f]) => [s, JSON.parse(readFileSync(f, 'utf8'))]));
  const syms = Object.keys(fh), f = (x) => (x == null ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(1)}`);
  const out = ['# News, insiders, results against estimates', '', `S&P 100 of January 2016, ${syms.length} stocks`, ''];
  const rows = (excess, hits, H, mid) => Object.entries(hits).map(([name, picks]) => {
    const ev = picks.filter(([s, d]) => excess[H][s][d] != null); if (!ev.length) return `| ${name} | ${H} | 0 | | | | | |`;
    const part = (t) => { const l = [...Map.groupBy(ev.filter(e => t(e[1])), e => e[1])].map(([d, x]) => mean(x.map(([s]) => excess[H][s][d]))); return l.length ? mean(l) : null; };
    const r = shuffleTest(excess[H], ev);
    return `| ${name} | ${H} | ${ev.length} | ${new Set(ev.map(e => e[0])).size} | ${new Set(ev.map(e => e[1])).size} | ${f(r.real)} | ${f(part(d => d < mid))} | ${f(part(d => d >= mid))} | ${r.p.toFixed(3)} |`;
  });
  const head = ['| Group | Days ahead | Picks | Stocks | Dates | vs the group % | 1st half | 2nd half | p better |', '|---|---|---|---|---|---|---|---|---|'];

  const news = { 'Headlines positive': [], 'Headlines neutral': [], 'Headlines negative': [] };
  for (const s of syms) days.forEach((d, k) => { const v = scoreNewsHeadlines({ data: fh[s].news[d] }); if (v != null) news[v > 0.5 ? 'Headlines positive' : v < 0.5 ? 'Headlines negative' : 'Headlines neutral'].push([s, k]); });
  const g1 = grid(data, syms, spy, starts, [21, 63]);
  out.push(`## News: ${days.length} dates, ${days[0]} → ${days.at(-1)}`, '', ...head, ...[21, 63].flatMap(H => rows(g1, news, H, days.length / 2)), '');

  const from = spy.t.findIndex(t => iso(t) >= '2016-01-04'), months = [];
  for (let i = from; i < spy.t.length; i += 20) months.push(i);
  const ins = { 'Insiders net buying (MSPR over 0)': [], 'Insiders net selling (MSPR 0 or less)': [], 'No insider trades': [] };
  for (const s of syms) months.forEach((i, k) => { const v = mspr3m(fh[s].insiders, iso(spy.t[i])); ins[v == null ? 'No insider trades' : v > 0 ? 'Insiders net buying (MSPR over 0)' : 'Insiders net selling (MSPR 0 or less)'].push([s, k]); });
  const g2 = grid(data, syms, spy, months, [63, 126, 252]);
  out.push(`## Insiders: ${months.length} dates since 2016`, '', ...head, ...[63, 126, 252].flatMap(H => rows(g2, ins, H, months.length / 2)), '');

  out.push('## Results against estimates, last 4 quarters', '', '| Days ahead | Reports | Beats | Beats vs group % | Misses vs group % | Beat minus miss | p better |', '|---|---|---|---|---|---|---|');
  for (const H of [21, 63]) {
    const ev = syms.flatMap(s => fh[s].results.flatMap(({ period, actual, estimate }) => {
      const edgar = loadEdgar(s, EDGAR), filed = edgar && filedOn([...edgar.eps.flat(), ...edgar.netIncome.flat()], period);
      if (!filed || !Number.isFinite(actual) || !Number.isFinite(estimate)) return [];
      const si = spy.t.findIndex(t => iso(t) >= filed); if (si < 0) return [];
      const x = grid(data, syms, spy, [si], [H])[H][s][0];
      return x == null ? [] : [{ hit: actual > estimate, x }];
    }));
    const r = gapTest(ev), side = (h) => mean(ev.filter(e => e.hit === h).map(e => e.x));
    out.push(`| ${H} | ${ev.length} | ${ev.filter(e => e.hit).length} | ${f(side(true))} | ${f(side(false))} | ${f(r?.real)} | ${r?.p.toFixed(3)} |`);
  }
  writeFileSync(new URL('report-news.md', DIR), out.join('\n') + '\n');
  console.log(out.join('\n'));
}

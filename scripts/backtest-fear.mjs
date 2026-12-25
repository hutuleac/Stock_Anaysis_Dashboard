// Backtest of CNN Fear & Greed, the market mood reading of the app.
//
//   npm run backtest:fear               download the index history, then report
//   npm run backtest:fear -- --cached   no network
//
// Needs the prices and filings of backtest:quality. Index history: github.com/whit3rabbit/fear-greed-data (MIT).
//
// Fixed before the first run. Main question: after extreme fear (under 25), does SPY do better than
// after an average day? Pass = above average at 126 and 252 days, in both halves, p <= .05.
// Then two rules of the app: WATCHLIST became ACCUMULATE under 30 (removed in v0.38.3), and the score loses 2 points over 75.
//
// Fear comes in a few long spells, so days are not independent. p slides the whole index history in
// time against the prices (as in backtest.mjs) and asks how often that does at least as well.
// CNN changed the formula around 2021; no dividends. Local only: never publish the report.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DIR, forwardReturn, load, mean, mulberry } from './backtest.mjs';
import { SP100_2016, replayQuality, shuffleTest } from './backtest-quality.mjs';
import { loadEdgar } from './edgar.mjs';
import { buildLongTermSetup } from '../src/lib/longTermSetup.js';

const RAW = 'https://raw.githubusercontent.com/whit3rabbit/fear-greed-data/main/datasets/';
const FILES = { 'fear-old.csv': 'archive/fear-greed-pre-2021.csv', 'fear-new.csv': 'cnn_fear_greed.csv' };
const HORIZONS = [63, 126, 252];
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 10);

// CSV texts (Date,value,...) → Map day → value; a later file wins on the same day.
export function parseFear(...texts) {
  const out = new Map();
  for (const t of texts) for (const line of t.trim().split('\n').slice(1)) {
    const [day, v] = line.split(','), n = parseFloat(v);
    if (/^\d{4}-\d\d-\d\d$/.test(day) && n >= 0 && n <= 100) out.set(day, n);
  }
  return out;
}

// Mean of ret on the marked days against the mean of all days with a return, and the share of
// time shifts that do at least as well (up) or at least as badly (down).
export function shiftP(marks, ret, runs = 2000, rand = mulberry(3), gap = 60) {
  const n = ret.length, base = mean(ret.filter(x => x != null));
  const at = (k) => { let s = 0, c = 0; for (let i = 0; i < n; i++) if (marks[i] && ret[(i + k) % n] != null) { s += ret[(i + k) % n]; c++; } return c ? s / c : null; };
  const real = at(0); if (real == null) return null;
  let up = 0, down = 0;
  for (let r = 0; r < runs; r++) { const v = at(gap + Math.floor(rand() * (n - 2 * gap))); if (v >= real) up++; if (v <= real) down++; }
  return { real, base, edge: real - base, up: (up + 1) / (runs + 1), down: (down + 1) / (runs + 1) };
}

// Separate spells: marked days more than `gap` sessions apart.
export function spells(marks, gap = 21) {
  let n = 0, last = -Infinity;
  marks.forEach((m, i) => { if (m) { if (i - last > gap) n++; last = i; } });
  return n;
}

// Where the app puts a stock. The boost itself left the app in v0.38.3 because of this test, so it is kept here:
// WATCHLIST (which already needs Quality 65+) became ACCUMULATE under 30.
export function groupOf(timing, quality, fg) {
  const { status } = buildLongTermSetup({ total: timing }, quality == null ? null : { total: quality }, null);
  return status === 'ACCUMULATE' ? 'ACCUMULATE by timing' : status === 'WATCHLIST' ? (fg < 30 ? 'ACCUMULATE by the fear boost' : 'WATCHLIST') : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const LONG = new URL('long/', DIR), EDGAR = new URL('edgar/', DIR);
  if (!process.argv.includes('--cached')) for (const [f, path] of Object.entries(FILES)) {
    const r = await fetch(RAW + path); if (!r.ok) throw new Error(`${path}: ${r.status}`);
    writeFileSync(new URL(f, DIR), await r.text());
  }
  const spy = load('SPY', LONG);
  if (!spy || !existsSync(new URL('fear-new.csv', DIR))) { console.error('No data yet: run npm run backtest:quality, then this without --cached'); process.exit(1); }
  const fear = parseFear(...Object.keys(FILES).map(f => readFileSync(new URL(f, DIR), 'utf8')));
  const from = spy.t.findIndex(t => fear.has(iso(t))), days = spy.t.slice(from).map(iso), fg = days.map(d => fear.get(d) ?? null);
  const f = (x) => (x == null ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(1)}`), half = days.length / 2;
  const down = days.map((_, i) => { const j = from + i; return (spy.c[j] / Math.max(...spy.c.slice(Math.max(0, j - 251), j + 1)) - 1) * 100; });
  const bands = { 'Under 25 (extreme fear)': (v) => v < 25, 'Under 30 (the boost)': (v) => v < 30, '25 to 44': (v) => v >= 25 && v < 45, '45 to 75': (v) => v >= 45 && v <= 75, 'Over 75 (extreme greed)': (v) => v > 75 };
  const out = [`# Fear & Greed`, '', `${days[0]} → ${days.at(-1)}, ${fg.filter(v => v != null).length} of ${days.length} sessions with a reading`, '',
    '## SPY after each reading', '', '| Reading | Days ahead | Sessions | Spells | SPY % | All days % | Edge | 1st half | 2nd half | p better | p worse |', '|---|---|---|---|---|---|---|---|---|---|---|'];
  const line = (name, marks, H, ret) => {
    const r = shiftP(marks, ret); if (!r) return;
    const part = (t) => { const x = ret.filter((v, i) => v != null && marks[i] && t(i)), b = ret.filter((v, i) => v != null && t(i)); return x.length ? mean(x) - mean(b) : null; };
    out.push(`| ${name} | ${H} | ${marks.filter((m, i) => m && ret[i] != null).length} | ${spells(marks.map((m, i) => m && ret[i] != null))} | ${f(r.real)} | ${f(r.base)} | ${f(r.edge)} | ${f(part(i => i < half))} | ${f(part(i => i >= half))} | ${r.up.toFixed(3)} | ${r.down.toFixed(3)} |`);
  };
  const ahead = Object.fromEntries(HORIZONS.map(H => [H, days.map((_, i) => forwardReturn(spy.c, from + i, H))]));
  for (const [name, test] of Object.entries(bands)) for (const H of HORIZONS) line(name, fg.map(v => v != null && test(v)), H, ahead[H]);
  // Does the index say more than the price does? Compare with days when SPY itself was down.
  for (const H of HORIZONS) line('SPY 5%+ under its high', down.map(v => v <= -5), H, ahead[H]);
  for (const H of HORIZONS) line('SPY 5%+ under its high, reading 25+', down.map((v, i) => v <= -5 && fg[i] >= 25), H, ahead[H]);
  for (const H of HORIZONS) line('SPY 5%+ under its high, reading under 25', down.map((v, i) => v <= -5 && fg[i] != null && fg[i] < 25), H, ahead[H]);

  // The boost, on the app's own statuses: which names fear alone moves to ACCUMULATE.
  const read = (l, g) => Object.fromEntries(l.map(s => [s, g(s)]).filter(([, x]) => x));
  const data = read(['SPY', ...SP100_2016], s => load(s, LONG)), edgar = read(SP100_2016, s => loadEdgar(s, EDGAR)), groups = {};
  const res = replayQuality(data, edgar, SP100_2016.filter(s => data[s] && edgar[s]), (x) => {
    const g = groupOf(x.timing, x.quality, fear.get(x.day)); if (g) (groups[g] ??= []).push([x.s, x.d]);
  }, fear);
  const perDate = (rows) => [...Map.groupBy(rows, x => x[0]).values()].map(l => mean(l.map(x => x[1])));
  out.push('', '## Long-term status, S&P 100 of 2016', '', "| Group | Days ahead | Picks | Stocks | Dates | vs the group that day | 1st half | 2nd half | p better | vs the stock's own average |", '|---|---|---|---|---|---|---|---|---|---|');
  for (const [name, list] of Object.entries(groups)) for (const H of HORIZONS) {
    const ev = list.filter(([s, d]) => res.excess[H][s]?.[d] != null); if (!ev.length) continue;
    const ex = (t) => { const l = perDate(ev.filter(e => t(e[1])).map(([s, d]) => [d, res.excess[H][s][d]])); return l.length ? mean(l) : null; }, mid = res.dates.length / 2;
    out.push(`| ${name} | ${H} | ${ev.length} | ${new Set(ev.map(e => e[0])).size} | ${new Set(ev.map(e => e[1])).size} | ${f(ex(() => true))} | ${f(ex(d => d < mid))} | ${f(ex(d => d >= mid))} | ${shuffleTest(res.excess[H], ev).p.toFixed(3)} | ${f(mean(perDate(ev.map(([s, d]) => [d, res.raw[H][s][d] - res.own[H][s]]))))} |`);
  }
  writeFileSync(new URL('report-fear.md', DIR), out.join('\n') + '\n');
  console.log(out.join('\n'));
}

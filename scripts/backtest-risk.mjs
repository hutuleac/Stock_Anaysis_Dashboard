// Backtest of the two risk notes in an opened row, on the data of backtest-quality.mjs.
//
//   npm run backtest:risk      no network; run backtest:quality once first
//
// Both questions and the pass mark were fixed before the first run.
// 1. "Cheap for a reason": P/E 15%+ below its own 5-year median while the latest quarter's
//    profit or revenue is below the same quarter a year earlier. Does profit (12-month EPS)
//    end up 10%+ lower a year later clearly more often than for other cheap stocks?
//    Pass: 10+ points more often, in both halves, with a 95% interval above zero.
// 2. "Past falls": do stocks with deeper falls in the last five years also fall deeper in the
//    next year? Rank correlation per date, averaged.
// 3. Follow-up, added after question 1 missed its pass mark in the first half: is a low P/E on its own the
//    warning? Checked by steps of P/E, by half, and on companies outside the first sample.
// Intervals resample companies, not dates: the same company on 100 dates is one witness.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DIR, DOW_2016, WATCHLIST, load, mean, mulberry } from './backtest.mjs';
import { SP100_2016, replayQuality } from './backtest-quality.mjs';
import { fundamentals, loadEdgar } from './edgar.mjs';
import { valuationVsHistory } from '../src/lib/valuation.js';
import { pastFalls } from '../src/lib/pastFalls.js';

const DAY = 864e5, near = (a, b, d) => Math.abs(Date.parse(a) - b) <= d * DAY;

// 12-month figures of two neighbouring quarters differ by (this quarter − same quarter last year),
// so a falling 12-month figure is a quarter below last year's.
export function quarterSigns(quarters) {
  const [q, p] = quarters, ok = p && near(p.end, Date.parse(q.end) - 91 * DAY, 20);
  const sign = (k) => (ok && q[k] != null && p[k] != null ? Math.sign(q[k] - p[k]) : null);
  return { eps: sign('eps'), revenue: sign('revenue') };
}

function ranks(a) { const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = []; o.forEach(([, i], k) => { r[i] = k; }); return r; }
export function rankCorrelation(a, b) {
  const x = ranks(a), y = ranks(b), m = (a.length - 1) / 2;
  let xy = 0, xx = 0; x.forEach((v, i) => { xy += (v - m) * (y[i] - m); xx += (v - m) ** 2; });
  return xy / xx;
}

const rate = (l) => (l.length ? mean(l.map(x => (x.hit ? 100 : 0))) : null);
const gap = (l) => { const a = rate(l.filter(x => x.warn)), b = rate(l.filter(x => !x.warn)); return a == null || b == null ? null : a - b; };
function interval(list, stat, runs = 1000, rand = mulberry(3)) {
  const by = [...Map.groupBy(list, x => x.s).values()], out = [];
  for (let k = 0; k < runs; k++) { const v = stat(by.flatMap(() => by[Math.floor(rand() * by.length)])); if (v != null) out.push(v); }
  out.sort((a, b) => a - b); return [out[Math.floor(out.length * 0.025)], out[Math.floor(out.length * 0.975)]];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const LONG = new URL('long/', DIR), EDGAR = new URL('edgar/', DIR), data = { SPY: load('SPY', LONG) }, edgar = {};
  if (!data.SPY) { console.error('No data yet: run npm run backtest:quality first'); process.exit(1); }
  const outside = [...new Set([...WATCHLIST, ...DOW_2016])].filter(s => !SP100_2016.includes(s));
  for (const s of [...SP100_2016, ...outside]) { const c = load(s, LONG), e = loadEdgar(s, EDGAR); if (c && e) { data[s] = c; edgar[s] = e; } }
  const later = {}, inside = Object.keys(edgar).filter(s => !outside.includes(s));
  const run = (symbols) => { const rows = [], falls = []; const res = replayQuality(data, edgar, symbols, ({ s, d, i, f, metric, valuationHistory }) => {
    const q = f.quarters[0], target = Date.parse(q.end) + 365.25 * DAY;
    const next = (later[`${s}${q.end}`] ??= { v: fundamentals(s, edgar[s], new Date(target + 110 * DAY).toISOString().slice(0, 10))?.quarters.find(x => near(x.end, target, 20))?.eps ?? null }).v;
    const signs = quarterSigns(f.quarters), pct = valuationVsHistory(metric, valuationHistory)?.pe?.pct ?? null;
    if (q.eps > 0 && next != null && signs.eps != null) rows.push({ s, d, pct, cheap: pct != null && pct <= -15, warn: signs.eps < 0 || signs.revenue < 0, hit: next <= q.eps * 0.9 });
    const c = data[s].c;
    if (d % 3 === 0 && i >= 1260 && i + 252 < c.length) {
      const depth = (a) => { let h = 0, w = 0; for (const x of a) { h = Math.max(h, x); w = Math.max(w, 1 - x / h); } return w * 100; };
      const day = (a, b) => data[s].t.slice(a, b).map(t => new Date(t * 1000).toISOString().slice(0, 10));
      falls.push({ s, d, past: pastFalls(day(i - 1259, i + 1), c.slice(i - 1259, i + 1)).worst.pct, next: depth(c.slice(i, i + 253)) });
    }
  }); return { rows, falls, res }; };
  const { rows, falls, res } = run(inside), extra = run(outside.filter(s => edgar[s])).rows;
  const half = res.dates.length / 2, f1 = (x) => (x == null ? '–' : x.toFixed(1)), out = [`# Risk notes, ${inside.length} stocks of the January 2016 S&P 100, ${res.dates[0]} → ${res.dates.at(-1)}`, '',
    '## 1. Profit 10%+ lower a year later', '', '| Group | Quarter below last year % (n, stocks) | Quarter above % (n, stocks) | Gap | 95% interval | 1st half | 2nd half |', '|---|---|---|---|---|---|---|'];
  const cell = (l) => `${f1(rate(l))} (${l.length}, ${new Set(l.map(x => x.s)).size})`;
  for (const [n, l] of [['Cheap (main question)', rows.filter(x => x.cheap)], ['Not cheap', rows.filter(x => !x.cheap)]]) {
    const ci = interval(l, gap);
    out.push(`| ${n} | ${cell(l.filter(x => x.warn))} | ${cell(l.filter(x => !x.warn))} | ${f1(gap(l))} | ${ci.map(f1).join(' to ')} | ${f1(gap(l.filter(x => x.d < half)))} | ${f1(gap(l.filter(x => x.d >= half)))} |`);
  }
  out.push('', 'Price against the group average for the cheap stocks (information, not part of the pass mark):');
  for (const H of [126, 252]) out.push(`- ${H} days: ${[true, false].map(w => { const v = rows.filter(x => x.cheap && x.warn === w).map(x => res.excess[H][x.s]?.[x.d]).filter(x => x != null); return `${w ? 'falling' : 'not falling'} ${f1(mean(v))}`; }).join(', ')}`);
  const per = (l) => [...Map.groupBy(l, x => x.d).values()].filter(x => x.length > 20).map(x => rankCorrelation(x.map(y => y.past), x.map(y => y.next)));
  const all = per(falls);
  out.push('', '## 2. Deepest fall of the last 5 years against the deepest fall of the next year', '', `Rank correlation ${mean(all).toFixed(2)} over ${all.length} dates (positive on ${all.filter(x => x > 0).length}), halves ${mean(per(falls.filter(x => x.d < half))).toFixed(2)} / ${mean(per(falls.filter(x => x.d >= half))).toFixed(2)}`);
  const third = (k) => { const v = []; for (const l of Map.groupBy(falls, x => x.d).values()) { const o = [...l].sort((a, b) => a.past - b.past), n = Math.floor(o.length / 3); v.push(mean(o.slice(k * n, (k + 1) * n).map(x => x.next))); } return f1(mean(v)); };
  out.push(`Average deepest fall in the next year: calmest third ${third(0)}%, middle ${third(1)}%, roughest third ${third(2)}%`);
  const known = (l) => l.filter(x => x.pct != null).map(x => ({ ...x, warn: x.cheap }));
  out.push('', '## 3. Follow-up: the low P/E on its own', '', '| P/E against own median | Profit 10%+ lower a year later % (n, stocks) |', '|---|---|');
  const edges = [-Infinity, -40, -25, -15, 0, 15, 40, Infinity];
  for (let k = 0; k < edges.length - 1; k++) out.push(`| ${edges[k]} to ${edges[k + 1]}% | ${cell(known(rows).filter(x => x.pct > edges[k] && x.pct <= edges[k + 1]))} |`);
  for (const [n, l] of [['Main sample', known(rows)], [`Outside it (${[...new Set(extra.map(x => x.s))].join(' ')})`, known(extra)]])
    out.push('', `${n}: 15%+ below ${cell(l.filter(x => x.warn))}, others ${cell(l.filter(x => !x.warn))}, gap ${f1(gap(l))}, interval ${interval(l, gap).map(f1).join(' to ')}, halves ${f1(gap(l.filter(x => x.d < half)))} / ${f1(gap(l.filter(x => x.d >= half)))}`);
  writeFileSync(new URL('report-risk.md', DIR), out.join('\n'));
  console.log(out.join('\n'));
}

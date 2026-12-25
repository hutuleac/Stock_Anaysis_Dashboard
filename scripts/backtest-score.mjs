// Backtest of the main 0-100 score: the app's own computeScore on the data of backtest-quality.mjs.
//
//   npm run backtest:score     no network; run backtest:quality once first to download the data
//
// The main question, fixed before the first run: on the S&P 100 of January 2016, does the fifth
// of stocks with the highest score beat the group average over 126 and 252 days? Everything else
// is exploratory. p is one-sided: for low scores, a p near 1 means "reliably worse".
//
// Limits: news, sector momentum, Fear & Greed and FRED macro are missing, so sentiment stays at 50
// and the badge bands are approximate; ranks are not affected much. The other limits are those of
// backtest-quality.mjs (no dividends, no companies that disappeared).
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DIR, WATCHLIST, load, mean } from './backtest.mjs';
import { SP100_2016, replayQuality, shuffleTest, table } from './backtest-quality.mjs';
import { loadEdgar } from './edgar.mjs';
import { computeIndicatorsFromCandles, computeRelativeStrength } from '../src/lib/indicators.js';
import { computeScore, getBadgeStyle } from '../src/lib/scoring.js';

// The objects App.svelte hands to computeScore, as they were on one date.
export function scoreInput({ daily, spyCut, volProxy, spyDowntrend, metric, quality }) {
  return [{
    quote: { data: { c: daily.c.at(-1) } },
    metrics: { data: { metric: { ...metric, '52WeekHigh': Math.max(...daily.h.slice(-252)), '52WeekLow': Math.min(...daily.l.slice(-252)) } } },
    indicators: computeIndicatorsFromCandles(daily),
    rs: computeRelativeStrength(daily.c, spyCut),
    qualityScore: quality == null ? null : { total: quality },
  }, { vixPrice: volProxy, spyDowntrend, fearGreedValue: null, macro: null }];
}

// The highest and lowest fifth of [[ticker, value]]; ties at the cut-off all count.
export function fifths(list) {
  const v = list.map(x => x[1]).sort((a, b) => a - b), k = Math.max(1, Math.round(v.length / 5));
  const pick = (f) => list.filter(x => f(x[1])).map(x => x[0]);
  return { top: pick(x => x >= v[v.length - k]), bottom: pick(x => x <= v[k - 1]) };
}

const without = (d, keys) => ({ ...d, metrics: { data: { metric: { ...d.metrics.data.metric, ...Object.fromEntries(keys.map(k => [k, null])) } } } });

export function replayScore(data, edgar, symbols) {
  const points = [];
  const res = replayQuality(data, edgar, symbols, (x) => {
    const [d, ctx] = scoreInput(x), full = computeScore(d, ctx);
    points.push({ s: x.s, d: x.d, full, by: {
      'Score': full.score,
      'Technical part': full.technical,
      'Fundamental part': full.fundamental,
      'Score without PEG or P/E': computeScore(without(d, ['peTTM']), ctx).score,
      'Score without Quality': computeScore({ ...d, qualityScore: null }, ctx).score,
    } });
  });
  const hits = {}, add = (r, s, d) => (hits[r] ??= []).push([s, d]);
  for (const p of points) add(`Badge ${getBadgeStyle(p.full.badge).label}`, p.s, p.d);
  // Would STRONG mean more from 77 than from 72?
  for (const p of points) if (p.full.score >= 72) add(p.full.score >= 77 ? 'Badge STRONG, score 77+' : 'Badge STRONG, score 72-76', p.s, p.d);
  for (const [d, l] of Map.groupBy(points, p => p.d)) for (const k of Object.keys(l[0].by)) {
    const f = fifths(l.map(p => [p.s, p.by[k]]));
    f.top.forEach(s => add(`${k}: top fifth`, s, d)); f.bottom.forEach(s => add(`${k}: bottom fifth`, s, d));
  }
  return { ...res, hits, points };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = [...new Set([...WATCHLIST, ...SP100_2016])], LONG = new URL('long/', DIR), EDGAR = new URL('edgar/', DIR);
  const read = (l, f) => Object.fromEntries(l.map(s => [s, f(s)]).filter(([, x]) => x));
  const data = read(['SPY', ...all], s => load(s, LONG)), edgar = read(all, s => loadEdgar(s, EDGAR));
  if (!data.SPY) { console.error('No data yet: run npm run backtest:quality first'); process.exit(1); }
  const f = (x) => (x == null ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(1)}`), out = [];
  const count = (l) => Object.entries(Object.groupBy(l, x => x)).map(([k, v]) => `${k}: ${(v.length / l.length * 100).toFixed(0)}%`).join(' · ');
  for (const [name, list] of [['S&P 100 of January 2016', SP100_2016], ['Watchlist (chosen with hindsight; badges only)', WATCHLIST]]) {
    const syms = list.filter(s => data[s] && edgar[s]), res = replayScore(data, edgar, syms), small = list === WATCHLIST;
    if (small) for (const k of Object.keys(res.hits)) if (!k.startsWith('Badge')) delete res.hits[k];
    const next = new Map(res.points.map(p => [`${p.s}|${p.d}`, p.full.badge])), pairs = res.points.filter(p => next.has(`${p.s}|${p.d + 1}`));
    out.push(`## ${name}: ${syms.length} stocks, ${res.dates.length} dates ${res.dates[0]} → ${res.dates.at(-1)}`,
      `Signals with data per score: ${count(res.points.map(p => p.full.factors))}`,
      `Badge different 4 weeks later: ${(mean(pairs.map(p => (next.get(`${p.s}|${p.d + 1}`) !== p.full.badge ? 100 : 0)))).toFixed(0)}%`, '',
      '| Rule | Days | Picks | Stocks | Dates | Beat avg % | Excess % | 1st half | 2nd half | vs own avg % | p |', '|---|---|---|---|---|---|---|---|---|---|---|',
      ...table(res).map(r => `| ${r.rule} | ${r.H} | ${r.n} | ${r.tickers} | ${r.dates} | ${r.won.toFixed(0)} | ${f(r.real)} | ${f(r.first)} | ${f(r.second)} | ${f(r.own)} | ${r.p.toFixed(3)} |`), '');
    if (small) continue;
    const top = res.hits['Score: top fifth'], big = ['NVDA', 'META', 'AAPL', 'LLY'];
    out.push('Main question by year of entry, 252 days: ' + [...Map.groupBy(top, ([, d]) => res.dates[d].slice(0, 4))].map(([y, l]) => {
      const x = l.map(([s, d]) => res.excess[252][s][d]).filter(v => v != null); return x.length ? `${y} ${f(mean(x))}` : null; }).filter(Boolean).join(' · '));
    // Without the four biggest winners: averages are taken again over the remaining stocks.
    const rest = replayScore(data, edgar, syms.filter(s => !big.includes(s)));
    out.push(`Without ${big.join(', ')}: ` + ['Score: top fifth', 'Score without PEG or P/E: top fifth', 'Technical part: top fifth', 'Fundamental part: top fifth'].map(k => `${k} ${[126, 252].map(H => { const r = shuffleTest(rest.excess[H], rest.hits[k]); return `${f(r.real)} (p ${r.p.toFixed(2)})`; }).join(' / ')}`).join(' · '), '');
  }
  writeFileSync(new URL('report-score.md', DIR), out.join('\n'));
  console.log(out.join('\n'));
}

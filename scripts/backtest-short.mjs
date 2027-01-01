// Do the app's readings say anything about the next weeks or months? (10, 21, 42 and 63 trading days)
//   npm run backtest:short     no network; run backtest:quality once first to download the data
//
// Every 4 weeks since 2016 the S&P 100 of January 2016 is ranked by each reading; the highest and
// lowest fifth are compared with the group average on the same date.
//
// Pass mark, fixed before the first run, at 42 days: a fifth beats or trails the group by at least
// 0.5 points, in the same direction in both halves, with p under 0.05 divided by the number of
// readings (two-sided), and keeps the direction without NVDA, META, AAPL and LLY.
// Only a reading that passes may change a score. The other horizons are exploratory.
// Limits: those of backtest-score.mjs (no news, sector, Fear & Greed, macro, dividends).
import { writeFileSync } from 'node:fs';
import { DIR, forwardReturn, load, mean } from './backtest.mjs';
import { SP100_2016, replayQuality, shuffleTest } from './backtest-quality.mjs';
import { fifths, scoreInput } from './backtest-score.mjs';
import { loadEdgar } from './edgar.mjs';
import { computeChartAnchors } from '../src/lib/chartAnchors.js';
import { computeATR, resampleWeekly } from '../src/lib/indicators.js';
import { tickerSetups } from '../src/lib/radar.js';
import { computeScore } from '../src/lib/scoring.js';
import { computeSetupSignals } from '../src/lib/signals.js';

const HORIZONS = [10, 21, 42, 63], MAIN = 42, BIG = ['NVDA', 'META', 'AAPL', 'LLY'];

// Forward return minus the group average on the same date, per ticker and date.
export function excessGrid(points, H) {
  const g = {};
  for (const l of Map.groupBy(points.filter(p => p.fwd[H] != null), p => p.d).values()) {
    const m = mean(l.map(p => p.fwd[H])); for (const p of l) (g[p.s] ??= [])[p.d] = p.fwd[H] - m;
  }
  return g;
}

export function picks(points, key) {
  const top = [], bottom = [];
  for (const [d, l] of Map.groupBy(points.filter(p => Number.isFinite(p.by[key])), p => p.d)) {
    if (l.length < 25) continue;
    const f = fifths(l.map(p => [p.s, p.by[key]])), all = new Set(l.map(p => p.s)).size;
    if (f.top.length < all / 2) top.push(...f.top.map(s => [s, d])); // half the group tied at one value is no ranking
    if (f.bottom.length < all / 2) bottom.push(...f.bottom.map(s => [s, d]));
  }
  return { top, bottom };
}

if (process.argv[1]?.endsWith('backtest-short.mjs')) {
  const read = (l, f) => Object.fromEntries(l.map(s => [s, f(s)]).filter(([, x]) => x));
  const data = read(['SPY', ...SP100_2016], s => load(s, new URL('long/', DIR))), edgar = read(SP100_2016, s => loadEdgar(s, new URL('edgar/', DIR)));
  if (!data.SPY) { console.error('No data yet: run npm run backtest:quality first'); process.exit(1); }
  const points = [], symbols = SP100_2016.filter(s => data[s] && edgar[s]);
  const { dates } = replayQuality(data, edgar, symbols, (x) => {
    const [d, ctx] = scoreInput(x), full = computeScore(d, ctx), c = data[x.s].c, back = (n) => x.i >= n ? c[x.i] / c[x.i - n] - 1 : null;
    const w = resampleWeekly(x.daily), atr = computeATR(w.h, w.l, w.c);
    const set = tickerSetups(x.s, { quote: d.quote, setups: computeSetupSignals(w), anchors: computeChartAnchors(x.daily) });
    points.push({ s: x.s, d: x.d, fwd: Object.fromEntries(HORIZONS.map(H => [H, forwardReturn(c, x.i, H)])), by: {
      'Main score': full.score, 'Technical part': full.technical, 'Fundamental part': full.fundamental, 'Quality': x.quality, 'Timing': x.timing,
      'Pullback setup': set.pullback.score, 'Breakout setup': set.momentum.score, 'Strength vs SPY, 1 month': d.rs?.rs1m, 'Strength vs SPY, 3 months': d.rs?.rs3m,
      '12-month gain without the last month': x.i >= 252 ? c[x.i - 21] / c[x.i - 252] - 1 : null, 'Last 2 weeks': back(10),
      'RSI': d.indicators?.rsi, 'Close to the 52-week high': d.quote.data.c / d.metrics.data.metric['52WeekHigh'], 'Normal weekly move': atr / d.quote.data.c,
    } });
  });
  const keys = Object.keys(points[0].by), need = 0.05 / keys.length, f = (x) => (x == null ? '–' : `${x > 0 ? '+' : ''}${x.toFixed(1)}`);
  const rest = points.filter(p => !BIG.includes(p.s)), grids = {}, small = {};
  for (const H of HORIZONS) { grids[H] = excessGrid(points, H); small[H] = excessGrid(rest, H); }
  const avg = (g, l) => { const per = [...Map.groupBy(l.filter(([s, d]) => g[s]?.[d] != null), x => x[1])].map(([d, x]) => mean(x.map(([s]) => g[s][d]))); return per.length ? mean(per) : null; };
  const out = [`# Short horizons: ${symbols.length} stocks, ${dates.length} dates ${dates[0]} → ${dates.at(-1)}`, '', `Points against the group average. p two-sided at ${MAIN} days; needed: ${need.toFixed(4)}.`, '',
    `| Reading | Fifth | ${HORIZONS.map(H => `${H} days`).join(' | ')} | 1st / 2nd half (${MAIN}) | Without the big four | p | Pass |`, `|---|---|${HORIZONS.map(() => '---|').join('')}---|---|---|---|`];
  for (const k of keys) {
    const all = picks(points, k), less = picks(rest, k);
    for (const side of ['top', 'bottom']) {
      const l = all[side]; if (!l.length) { out.push(`| ${k} | ${side} | too many ties |`); continue; }
      const half = [l.filter(x => x[1] < dates.length / 2), l.filter(x => x[1] >= dates.length / 2)].map(x => avg(grids[MAIN], x));
      const { real, p } = shuffleTest(grids[MAIN], l, 4000), two = Math.min(1, 2 * Math.min(p, 1 - p + 1 / 4001)), wo = avg(small[MAIN], less[side]);
      const pass = Math.abs(real) >= 0.5 && [...half, wo].every(x => Math.sign(x) === Math.sign(real)) && two < need;
      out.push(`| ${k} | ${side} | ${HORIZONS.map(H => f(avg(grids[H], l))).join(' | ')} | ${half.map(f).join(' / ')} | ${f(wo)} | ${two.toFixed(4)} | ${pass ? 'yes' : ''} |`);
    }
  }
  writeFileSync(new URL('report-short.md', DIR), out.join('\n') + '\n');
  console.log(out.join('\n'));
}

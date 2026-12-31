// Which exit rules help someone who holds for weeks or months? Same purchases, different exits.
//   npm run backtest:exit     no network; run backtest:quality once first to download the prices
//
// Purchases: every stock of the group, every 4 weeks since 2016, at the next day's close, whatever
// the signals say, so the result is about the exit and not about the pick.
//
// Pass mark, fixed before the first run, for a holding period of at most 63 trading days. Against
// simply holding, in BOTH halves of the period:
//   1. the average of the worst 5% of trades is at least 20% smaller, and
//   2. the average return is at most 0.3 points lower when the freed money goes into SPY.
// The app's distance at the time (2 x weekly ATR) stays the default unless it fails and another passes.
// The 15% cap on the first stop came later, after seeing the watchlist, so it is less certain.
// 21 and 126 days and the watchlist are exploratory. No dividends, costs or taxes.
import { writeFileSync } from 'node:fs';
import { DIR, load, mean, mulberry, WATCHLIST } from './backtest.mjs';
import { SP100_2016 } from './backtest-quality.mjs';
import { MAX_STOP, PLANS, stopDistance, walkExit } from '../src/lib/exitPlan.js';
import { computeATR, resampleWeekly } from '../src/lib/indicators.js';

const HORIZONS = [21, 63, 126];
export const RULES = {
  'Hold': () => ({}),
  'Stop 1.5 ATR': (e, a) => ({ stopDist: 1.5 * a }),
  'Stop 2 ATR': (e, a) => ({ stopDist: 2 * a }),
  'Stop 3 ATR': (e, a) => ({ stopDist: 3 * a }),
  'Stop 8%': (e) => ({ stopDist: 0.08 * e }),
  'Stop 15%': (e) => ({ stopDist: 0.15 * e }),
  'Trail 2 ATR': (e, a) => ({ stopDist: 2 * a, trailDist: 2 * a }),
  'Trail 3 ATR': (e, a) => ({ stopDist: 3 * a, trailDist: 3 * a }),
  'Stop 2, trail 3 ATR': (e, a) => ({ stopDist: 2 * a, trailDist: 3 * a }),
  'Trail 4 ATR': (e, a) => ({ stopDist: 4 * a, trailDist: 4 * a }),
  'Stop 2 ATR, target 2R': (e, a) => ({ stopDist: 2 * a, target: e + 4 * a }),
  'Out at 21 days if not up': () => ({ stallBars: 21 }),
  'Out at 42 days if not up': () => ({ stallBars: 42 }),
  'Stop 2 ATR, out at 42 if not up': (e, a) => ({ stopDist: 2 * a, stallBars: 42 }),
  // Added after the first runs: the app's plans (the first stop is capped at MAX_STOP), and other caps.
  ...Object.fromEntries(Object.entries(PLANS).flatMap(([key, p]) => [['', MAX_STOP], [', no cap', Infinity], [', cap 12%', 0.12], [', cap 20%', 0.2]].map(([name, max]) =>
    [`App plan: ${p.label}${name}`, (e, a) => ({ stopDist: stopDistance(key, e, a, max), trailDist: p.trail * a, stallBars: p.review })]))),
  'Close under 50-day average': (e, a, sma) => ({ closeBelow: sma }),
};

export const worst = (a, share = 0.05) => mean([...a].sort((x, y) => x - y).slice(0, Math.max(1, Math.round(a.length * share))));

// One bad print (a low at half the price) would trigger every stop.
export const cleanLows = (c) => ({ ...c, l: c.l.map((l, i) => { const b = Math.min(c.o[i], c.c[i]); return l > b / 2 ? l : b; }) });

// % results of one trade: cash after the exit, and SPY after the exit.
export function outcome(c, spyClose, from, H, rule) {
  const entry = c.c[from], end = from + H, { hit } = walkExit({ candles: c, from, entry, last: end, ...rule });
  const got = (hit?.price ?? c.c[end]) / entry;
  return { cash: (got - 1) * 100, spy: (got * (hit ? spyClose[end] / spyClose[hit.i] : 1) - 1) * 100, reason: hit?.reason ?? null, days: hit ? hit.i - from : H };
}

export function replayExits(data, symbols, H) {
  const spy = data.SPY, spyAt = new Map(spy.t.map((t, i) => [t, spy.c[i]]));
  const start = Date.parse('2016-01-01') / 1000;
  const dates = resampleWeekly(spy).t.slice(1).map(t => spy.t[spy.t.indexOf(t) - 1]).filter(t => t >= start).filter((_, k) => k % 4 === 0);
  const trades = [];
  for (const s of symbols) {
    const c = data[s], at = new Map(c.t.map((t, i) => [t, i]));
    const spyClose = []; c.t.forEach((t, i) => { spyClose[i] = spyAt.get(t) ?? spyClose[i - 1]; });
    let sum = 0; const sma = c.c.map((x, i) => { sum += x - (c.c[i - 50] ?? 0); return i >= 49 ? sum / 50 : null; });
    dates.forEach((t, d) => {
      const i = at.get(t); if (!(i >= 251) || i + 1 + H >= c.c.length) return;
      const w = resampleWeekly({ s: 'ok', ...Object.fromEntries(['t', 'o', 'h', 'l', 'c', 'v'].map(k => [k, c[k].slice(i - 119, i + 1)])) });
      const atr = computeATR(w.h, w.l, w.c); if (!atr) return;
      const from = i + 1, by = {};
      for (const [k, r] of Object.entries(RULES)) by[k] = outcome(c, spyClose, from, H, r(c.c[from], atr, sma));
      trades.push({ s, d, atrPct: atr / c.c[i] * 100, by });
    });
  }
  return { trades, dates };
}

// 95% range of the average difference against holding; whole months are drawn together.
function range(diffByDate, block, runs = 1000, rand = mulberry(3)) {
  const n = diffByDate.length, out = [];
  for (let k = 0; k < runs; k++) {
    const x = []; while (x.length < n) { const s = Math.floor(rand() * n); for (let j = 0; j < block; j++) x.push(diffByDate[(s + j) % n]); }
    out.push(mean(x));
  }
  out.sort((a, b) => a - b); return [out[Math.floor(runs * 0.025)], out[Math.floor(runs * 0.975)]];
}

export function summary({ trades, dates }, H) {
  const mid = dates.length / 2, halves = [trades.filter(t => t.d < mid), trades.filter(t => t.d >= mid)];
  return Object.keys(RULES).map(k => {
    const v = (l, f) => l.map(t => t.by[k][f]), h = (l, f) => l.map(t => t.by.Hold[f]);
    const smaller = halves.map(l => (1 - worst(v(l, 'cash')) / worst(h(l, 'cash'))) * 100), cost = halves.map(l => mean(v(l, 'spy')) - mean(h(l, 'spy')));
    const byDate = [...Map.groupBy(trades, t => t.d)].sort((a, b) => a[0] - b[0]).map(([, l]) => mean(l.map(t => t.by[k].spy - t.by.Hold.spy)));
    return { rule: k, n: trades.length, cash: mean(v(trades, 'cash')), spy: mean(v(trades, 'spy')), won: v(trades, 'cash').filter(x => x > 0).length / trades.length * 100,
      worst: worst(v(trades, 'cash')), out: trades.filter(t => t.by[k].reason).length / trades.length * 100, days: mean(v(trades, 'days')), smaller, cost,
      ci: range(byDate, Math.ceil(H / 20)), pass: k !== 'Hold' && smaller.every(x => x >= 20) && cost.every(x => x >= -0.3) };
  });
}

if (process.argv[1]?.endsWith('backtest-exit.mjs')) {
  const LONG = new URL('long/', DIR), all = [...new Set([...WATCHLIST, ...SP100_2016])];
  const data = Object.fromEntries(['SPY', ...all].map(s => [s, load(s, LONG)]).filter(([, c]) => c).map(([s, c]) => [s, cleanLows(c)]));
  if (!data.SPY) { console.error('No data yet: run npm run backtest:quality first'); process.exit(1); }
  const f = (x) => `${x > 0 ? '+' : ''}${x.toFixed(1)}`, g = (x) => `${x > 0 ? '+' : ''}${x.toFixed(2)}`, out = [];
  for (const [name, list] of [['S&P 100 of January 2016', SP100_2016], ['Watchlist (chosen with hindsight)', WATCHLIST]]) for (const H of HORIZONS) {
    const res = replayExits(data, list.filter(s => data[s]), H);
    out.push(`## ${name}, up to ${H} days: ${res.trades.length} trades`, '',
      '| Rule | Avg, cash after | Avg, SPY after | vs hold | 95% range | 1st / 2nd half | Won % | Worst 5% | Smaller by, 1st / 2nd | Left early % | Days held | Pass |', '|---|---|---|---|---|---|---|---|---|---|---|---|',
      ...summary(res, H).map(r => `| ${r.rule} | ${f(r.cash)} | ${f(r.spy)} | ${g(mean(res.trades.map(t => t.by[r.rule].spy - t.by.Hold.spy)))} | ${g(r.ci[0])} to ${g(r.ci[1])} | ${r.cost.map(g).join(' / ')} | ${r.won.toFixed(0)} | ${f(r.worst)} | ${r.smaller.map(x => x.toFixed(0) + '%').join(' / ')} | ${r.out.toFixed(0)} | ${r.days.toFixed(0)} | ${r.pass ? 'yes' : ''} |`), '');
    // Does one distance fit every stock? Share of trades stopped out, calm third against wild third.
    const v = res.trades.map(t => t.atrPct).sort((a, b) => a - b), lo = v[Math.floor(v.length / 3)], hi = v[Math.floor(v.length * 2 / 3)];
    const share = (l, k) => (l.filter(t => t.by[k].reason).length / l.length * 100).toFixed(0);
    out.push('Stopped out, calm / wild third: ' + ['Stop 8%', 'Stop 15%', 'Stop 2 ATR', 'Stop 3 ATR', 'Trail 3 ATR'].map(k => `${k} ${share(res.trades.filter(t => t.atrPct <= lo), k)}% / ${share(res.trades.filter(t => t.atrPct >= hi), k)}%`).join(' · '), '');
  }
  writeFileSync(new URL('report-exit.md', DIR), out.join('\n'));
  console.log(out.join('\n'));
}

// Two questions the signal backtests never asked, on the data `backtest:quality` downloaded
// (local only, no network): did the stocks beat the index, and did holding cash for a drop
// beat buying every month? Prices only, no dividends, no interest on the cash.
// `npm run backtest:index` → .backtest.local/report-index.md (git-ignored, never publish).
import { writeFileSync } from 'node:fs';
import { DIR, load, median, mulberry, WATCHLIST } from './backtest.mjs';
import { SP100_2016 } from './backtest-quality.mjs';

const START = '2016-01-04';

// Final value of waiting ÷ final value of buying every month. One unit of cash comes in on the
// first session of each month; waiting spends all of it on a close `drop` under the 1-year high.
export function waitingRatio(days, closes, drop, from = 0) {
  let cash = 0, waited = 0, monthly = 0, month = '';
  for (let i = from; i < closes.length; i++) {
    if (days[i].slice(0, 7) !== month) { month = days[i].slice(0, 7); cash++; monthly += 1 / closes[i]; }
    if (cash && closes[i] <= Math.max(...closes.slice(Math.max(0, i - 251), i + 1)) * (1 - drop)) { waited += cash / closes[i]; cash = 0; }
  }
  return (waited * closes.at(-1) + cash) / (monthly * closes.at(-1));
}

function run() {
  const long = new URL('long/', DIR);
  const read = (s) => { const c = load(s, long); return c && { days: c.t.map(t => new Date(t * 1000).toISOString().slice(0, 10)), closes: c.c }; };
  const spy = read('SPY') ?? (() => { const c = load('SPY'); return c && { days: c.t.map(t => new Date(t * 1000).toISOString().slice(0, 10)), closes: c.c }; })();
  if (!spy) throw new Error('No SPY prices: run npm run backtest and npm run backtest:quality first');
  const from = (x) => { const i = x.days.findIndex(d => d >= START); return i >= 0 && x.days[i] <= '2016-01-15' ? i : -1; };
  const grew = (x) => x.closes.at(-1) / x.closes[from(x)];
  const data = SP100_2016.map(read).filter(x => x && from(x) >= 0);
  const all = data.map(grew), bar = grew(spy), rand = mulberry(5);
  const lines = ['# Index and waiting', '', `S&P 100 of Jan 2016, ${data.length} stocks, ${START} to ${spy.days.at(-1)}. Prices only.`, '',
    `SPY ${bar.toFixed(2)}x · beat it: ${all.filter(v => v > bar).length} · median stock ${median(all).toFixed(2)}x`, '',
    '| Random basket | Beat SPY |', '|---|---|',
    ...[1, 5, WATCHLIST.length, 30].map(n => {
      let won = 0;
      for (let k = 0; k < 5000; k++) {
        const p = [...all]; let sum = 0;
        for (let j = 0; j < n; j++) { const i = j + Math.floor(rand() * (p.length - j)); [p[i], p[j]] = [p[j], p[i]]; sum += p[j]; }
        if (sum / n > bar) won++;
      }
      return `| ${n} | ${(won / 50).toFixed(0)}% |`;
    }), '', '| Wait for a drop of | Median stock | Stocks better off | SPY |', '|---|---|---|---|',
    ...[0.1, 0.15, 0.2, 0.3].map(d => {
      const r = data.map(x => waitingRatio(x.days, x.closes, d, from(x)));
      return `| ${d * 100}% | ${median(r).toFixed(3)} | ${(r.filter(v => v > 1).length / r.length * 100).toFixed(0)}% | ${waitingRatio(spy.days, spy.closes, d, from(spy)).toFixed(3)} |`;
    }), ''];
  writeFileSync(new URL('report-index.md', DIR), lines.join('\n'));
  console.log(lines.join('\n'));
}
if (process.argv[1]?.endsWith('backtest-index.mjs')) run();

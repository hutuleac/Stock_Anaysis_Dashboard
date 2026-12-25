// How the watchlist moves together: many tickers can be one bet. Pure, from the daily
// closes already loaded. It assumes the same amount in each stock.

export const WINDOW = 252;     // trading days, about a year
const MIN_DAYS = 126;          // a stock needs half of them
const BAD_DAY = -0.01;         // SPY down 1% or more
const MIN_BAD_DAYS = 5;

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

function correlation(a, b) {
  const both = a.map((v, i) => [v, b[i]]).filter(([x, y]) => x !== null && y !== null);
  if (both.length < MIN_DAYS) return null;
  const ma = mean(both.map(p => p[0])), mb = mean(both.map(p => p[1]));
  let ab = 0, aa = 0, bb = 0;
  for (const [x, y] of both) { ab += (x - ma) * (y - mb); aa += (x - ma) ** 2; bb += (y - mb) ** 2; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : null;
}

// series: { SYM: { dates, closes } }, spy the same shape; ISO days, oldest first.
// → { count, bets, exact (one decimal), badDays: { n, list, spy, down } | null, stocks: [{ symbol, avg, partner, corr }], skipped }
// stocks: the ones that move most on their own first. null with fewer than two usable stocks.
export function listMoves(series, spy) {
  if (!spy?.closes?.length) return null;
  const days = spy.dates.slice(-(WINDOW + 1));
  const returns = ({ dates, closes }) => {
    const at = new Map(dates.map((d, i) => [d, closes[i]]));
    return days.slice(1).map((d, i) => (at.get(d) > 0 && at.get(days[i]) > 0 ? at.get(d) / at.get(days[i]) - 1 : null));
  };
  const ret = {}, skipped = [];
  for (const [sym, s] of Object.entries(series)) {
    const r = s ? returns(s) : [];
    if (r.filter(v => v !== null).length >= MIN_DAYS) ret[sym] = r; else skipped.push(sym);
  }
  const syms = Object.keys(ret);
  if (syms.length < 2) return null;

  const pairs = [];
  syms.forEach((a, i) => syms.slice(i + 1).forEach(b => {
    const c = correlation(ret[a], ret[b]);
    if (c !== null) pairs.push({ a, b, c });
  }));
  if (!pairs.length) return null;
  const n = syms.length;
  const bets = n / (1 + (n - 1) * Math.max(0, mean(pairs.map(p => p.c))));

  const stocks = syms.map(symbol => {
    const own = pairs.filter(p => p.a === symbol || p.b === symbol);
    if (!own.length) return null;
    const best = own.reduce((x, y) => (y.c > x.c ? y : x));
    return { symbol, avg: mean(own.map(p => p.c)), partner: best.a === symbol ? best.b : best.a, corr: best.c };
  }).filter(Boolean).sort((x, y) => x.avg - y.avg);

  const spyRet = returns(spy);
  const bad = spyRet.map((v, i) => i).filter(i => spyRet[i] !== null && spyRet[i] <= BAD_DAY)
    .map(i => ({ spy: spyRet[i], own: syms.map(s => ret[s][i]).filter(v => v !== null) })).filter(d => d.own.length);
  const badDays = bad.length < MIN_BAD_DAYS ? null : {
    n: bad.length,
    list: mean(bad.map(d => mean(d.own))) * 100,
    spy: mean(bad.map(d => d.spy)) * 100,
    down: Math.round(mean(bad.map(d => d.own.filter(v => v < 0).length / d.own.length)) * n),
  };
  return { count: n, bets: Math.max(1, Math.round(bets)), exact: Math.round(bets * 10) / 10, badDays, stocks, skipped };
}

export const betsText = (m) => `about ${m.bets} separate bet${m.bets === 1 ? '' : 's'}`;

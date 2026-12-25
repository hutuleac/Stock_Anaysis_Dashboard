// How far a stock has fallen before and how long it took to come back: a sense of
// the risk, not a forecast. Pure; closes are daily, split-adjusted, oldest first.
export const MIN_BARS_FALLS = 252;
export const BIG_FALL = 30; // %

// { from, years, worst: { pct, high, low, back }, big } — dates are ISO days, back is null
// while the price is still under that high, big counts separate falls of BIG_FALL% or more
// (one fall lasts from a high until the price passes it again).
export function pastFalls(dates, closes) {
  if (!closes || closes.length < MIN_BARS_FALLS || closes.length !== dates?.length) return null;
  const falls = [];
  let high = 0, low = 0;
  const end = (back) => { if (low !== high) falls.push({ pct: Math.round((1 - closes[low] / closes[high]) * 100), high: dates[high], low: dates[low], back }); };
  for (let i = 1; i < closes.length; i++) {
    if (closes[i] >= closes[high]) { end(dates[i]); high = low = i; }
    else if (closes[i] < closes[low]) low = i;
  }
  end(null);
  if (!falls.length) return null;
  return {
    from: dates[0],
    years: Math.round((Date.parse(dates.at(-1)) - Date.parse(dates[0])) / (365.25 * 864e5) * 10) / 10,
    worst: falls.reduce((a, b) => (b.pct > a.pct ? b : a)),
    big: falls.filter(f => f.pct >= BIG_FALL).length,
  };
}

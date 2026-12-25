// How a stock did against the index over 1, 5 and 10 years. Pure; prices only, no dividends.
export const SPANS = [1, 5, 10];

// { 1: +30, 5: ..., 10: ... } in %, only for the spans the history covers.
// dates: ISO days, oldest first; each span starts at the last close on or before that day.
export function longReturns(dates, closes) {
  const out = {};
  if (!closes?.length || closes.length !== dates?.length) return out;
  const last = dates.at(-1);
  for (const y of SPANS) {
    const i = dates.findLastIndex(d => d <= `${last.slice(0, 4) - y}${last.slice(4)}`);
    if (i >= 0 && closes[i] > 0) out[y] = Math.round((closes.at(-1) / closes[i] - 1) * 100);
  }
  return out;
}

const signed = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}%`;
// Both sides in the same unit: percent, or "24x" once either has grown tenfold.
const pair = (a, b) => (Math.max(a, b) >= 900 ? [a, b].map(v => `${(1 + v / 100).toFixed(1).replace('.0', '')}x`) : [signed(a), signed(b)]).join(' vs ');

// ["Ahead over 10 years", "1 year +30% vs +18%, ..."] or null without a common span.
export function vsSpyRow(ret, spy) {
  const spans = SPANS.filter(y => Number.isFinite(ret?.[y]) && Number.isFinite(spy?.[y]));
  if (!spans.length) return null;
  const years = (y) => `${y} year${y > 1 ? 's' : ''}`;
  const top = spans.at(-1), gap = ret[top] - spy[top];
  return [`${gap > 0 ? 'Ahead' : gap < 0 ? 'Behind' : 'Level'} over ${years(top)}`,
    `${spans.map(y => `${years(y)} ${pair(ret[y], spy[y])}`).join(', ')}. Prices only, no dividends`];
}

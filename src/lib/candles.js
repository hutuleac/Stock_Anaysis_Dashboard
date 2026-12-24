// Daily bars per TwelveData time_series fetch — and the cache key suffix the
// startup hydrate reads (`td_ts_1day_<sym>_1day_<N>`), so every site must use it.
// 400 trading days ≈ 19 monthly bars: monthly RSI(14) needs 15. 250 gave ~12.
export const TD_DAILY_BARS = 400;

// The reverse of tdValuesToCandles: demo mode feeds its series to the chart this way.
export const candlesToTdValues = (c) => c.t.map((t, i) => ({
  datetime: new Date(t * 1000).toISOString().slice(0, 10),
  open: c.o[i], high: c.h[i], low: c.l[i], close: c.c[i], volume: c.v[i],
}));

// TwelveData → Finnhub-style synthetic candles.
// TD /time_series values arrive oldest-first (order=ASC) with string numerics;
// this is the one shared mapping for all four App.svelte consumption sites.
// Parity with the legacy inline blocks is deliberate: bad numerics stay NaN.
export function tdValuesToCandles(vals) {
  if (!vals?.length) return null;
  return {
    s: 'ok',
    t: vals.map(v => Math.floor(new Date(v.datetime + 'T00:00:00Z').getTime() / 1000)),
    o: vals.map(v => parseFloat(v.open)),
    h: vals.map(v => parseFloat(v.high)),
    l: vals.map(v => parseFloat(v.low)),
    c: vals.map(v => parseFloat(v.close)),
    v: vals.map(v => parseInt(v.volume, 10)),
  };
}

// The daily series ends at the last close while the quote is from today. Add the
// quote as today's bar (New York date), so the chart ends on the price shown
// above it. Volume is unknown, hence null. Returns the same array if nothing to add.
export function withQuoteBar(candles, quote) {
  const { o, h, l, c, t } = quote ?? {};
  if (!candles.length || ![o, h, l, c, t].every(v => v > 0)) return candles;
  const day = new Date(t * 1000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  if (day <= candles.at(-1).time) return candles;
  return [...candles, { time: day, open: o, high: h, low: l, close: c, volume: null }];
}

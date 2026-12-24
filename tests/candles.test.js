import { describe, it, expect } from 'vitest';
import { tdValuesToCandles, withQuoteBar } from '../src/lib/candles.js';

const VALS = [
  { datetime: '2026-01-02', open: '10.5', high: '11', low: '10', close: '10.8', volume: '1000' },
  { datetime: '2026-01-05', open: '10.8', high: '12', low: '10.7', close: '11.9', volume: '2500' },
];

describe('tdValuesToCandles', () => {
  it('maps TD values to the synthetic candle shape', () => {
    const c = tdValuesToCandles(VALS);
    expect(c.s).toBe('ok');
    expect(c.t).toEqual([
      Math.floor(new Date('2026-01-02T00:00:00Z').getTime() / 1000),
      Math.floor(new Date('2026-01-05T00:00:00Z').getTime() / 1000),
    ]);
    expect(c.o).toEqual([10.5, 10.8]);
    expect(c.h).toEqual([11, 12]);
    expect(c.l).toEqual([10, 10.7]);
    expect(c.c).toEqual([10.8, 11.9]);
    expect(c.v).toEqual([1000, 2500]);
  });

  it('preserves input order (oldest-first passthrough, no sorting)', () => {
    const rev = [...VALS].reverse();
    expect(tdValuesToCandles(rev).c).toEqual([11.9, 10.8]);
  });

  it('parses like the legacy inline code: bad numerics become NaN, not null', () => {
    const c = tdValuesToCandles([{ datetime: '2026-01-02', open: 'x', high: '1', low: '1', close: '1', volume: 'y' }]);
    expect(Number.isNaN(c.o[0])).toBe(true);
    expect(Number.isNaN(c.v[0])).toBe(true);
  });

  it('returns null on empty or missing input', () => {
    expect(tdValuesToCandles([])).toBeNull();
    expect(tdValuesToCandles(null)).toBeNull();
  });
});

describe('TD_DAILY_BARS', () => {
  it('fetches enough weekday bars for monthly RSI(14) (needs 15 monthly closes)', async () => {
    const { TD_DAILY_BARS } = await import('../src/lib/candles.js');
    const { resampleMonthly, computeRSI } = await import('../src/lib/indicators.js');
    const vals = [];
    for (let d = new Date('2024-01-02T00:00:00Z'); vals.length < TD_DAILY_BARS; d.setUTCDate(d.getUTCDate() + 1)) {
      if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
      const px = String(100 + Math.sin(vals.length / 9) * 10);
      vals.push({ datetime: d.toISOString().slice(0, 10), open: px, high: px, low: px, close: px, volume: '1000' });
    }
    const monthly = resampleMonthly(tdValuesToCandles(vals));
    expect(monthly.c.length).toBeGreaterThanOrEqual(15);
    expect(computeRSI(monthly.c)).not.toBeNull();
  });
});

describe('withQuoteBar', () => {
  const bars = [{ time: '2026-12-22', open: 9, high: 11, low: 8, close: 10, volume: 5 }, { time: '2026-12-23', open: 10, high: 12, low: 9, close: 11, volume: 5 }];
  const at = (iso) => Date.parse(iso) / 1000;

  it("adds today's bar when the daily series stops at yesterday's close", () => {
    const out = withQuoteBar(bars, { o: 11, h: 14, l: 10, c: 13, t: at('2026-12-24T18:00:00Z') });
    expect(out).toHaveLength(3);
    expect(out[2]).toEqual({ time: '2026-12-24', open: 11, high: 14, low: 10, close: 13, volume: null });
    expect(bars).toHaveLength(2);
  });

  it('uses the New York day, not the UTC one', () => {
    expect(withQuoteBar(bars, { o: 11, h: 14, l: 10, c: 13, t: at('2026-12-25T01:00:00Z') })[2].time).toBe('2026-12-24');
  });

  it('leaves the series alone for a same-day, older, undated or incomplete quote', () => {
    const q = { o: 11, h: 14, l: 10, c: 13 };
    expect(withQuoteBar(bars, { ...q, t: at('2026-12-23T20:00:00Z') })).toBe(bars);
    expect(withQuoteBar(bars, { ...q, t: at('2026-12-21T20:00:00Z') })).toBe(bars);
    expect(withQuoteBar(bars, q)).toBe(bars);
    expect(withQuoteBar(bars, { ...q, o: 0, t: at('2026-12-24T18:00:00Z') })).toBe(bars);
    expect(withQuoteBar(bars, undefined)).toBe(bars);
  });
});

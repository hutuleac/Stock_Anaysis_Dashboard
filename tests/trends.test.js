import { describe, it, expect } from 'vitest';
import { PACE, fearGreedTrend, linePoints, marketTrends, trendOf } from '../src/lib/trends.js';
import { macroGroups } from '../src/lib/macroPanel.js';

describe('trendOf', () => {
  const pts = (y, q, now) => [['2025-12-30', y], ['2026-09-30', q], ['2026-12-30', now]];

  it('names the last three months, and the turn when the nine before went the other way', () => {
    expect(trendOf(pts(4.14, 5.24, 5.06), 0.15).word).toBe('Falling, was rising');
    expect(trendOf(pts(4.0, 4.5, 5.0), 0.15).word).toBe('Rising');
    expect(trendOf(pts(4.5, 4.1, 4.0), 0.2).word).toBe('Flat, was falling');
    expect(trendOf(pts(4.0, 4.1, 4.5), 0.15).word).toBe('Rising'); // flat before is not a turn
  });

  it('counts a change of exactly the limit', () => {
    expect(trendOf(pts(3.4, 3.4, 3.7), 0.3).word).toBe('Rising'); // 3.7 - 3.4 is 0.3000000000000003 or just under
    expect(trendOf(pts(4.3, 4.3, 4.1), 0.2).word).toBe('Falling');
  });

  it('can measure against the earlier value, with other words', () => {
    expect(trendOf(pts(100, 100, 102), 0.03, { relative: true }).word).toBe('Flat');
    expect(trendOf(pts(100, 100, 90), 0.03, { relative: true, words: PACE }).word).toBe('Slowing');
  });

  it('gives no word without a value about three months ago, and nothing under three points', () => {
    expect(trendOf([['2026-12-28', 1], ['2026-12-29', 2], ['2026-12-30', 3]], 0.1).word).toBeNull();
    expect(trendOf([['2026-12-30', 3]], 0.1)).toBeNull();
    expect(trendOf(null, 0.1)).toBeNull();
  });

  it('keeps one year, thinned, newest included', () => {
    const daily = Array.from({ length: 700 }, (_, i) => [new Date(Date.parse('2026-12-30') - (699 - i) * 86400000).toISOString().slice(0, 10), i]);
    const { points } = trendOf(daily, 1);
    expect(points.length).toBeLessThanOrEqual(60);
    expect(points.at(-1)).toEqual(['2026-12-30', 699]);
    expect(points[0][0] >= '2025-12-30').toBe(true);
  });
});

describe('linePoints', () => {
  it('places points by date, high values at the top', () => {
    expect(linePoints([['2026-01-01', 1], ['2026-01-02', 3], ['2026-01-05', 1]], 100, 20, 2)).toBe('0.0,18.0 25.0,2.0 100.0,18.0');
  });
  it('draws a flat line in the middle', () => { expect(linePoints([['2026-01-01', 1], ['2026-01-02', 1]], 100, 20)).toBe('0.0,10.0 100.0,10.0'); });
});

describe('market tiles', () => {
  it('reads SPY and its volatility from daily closes', () => {
    const n = 300, dates = Array.from({ length: n }, (_, i) => new Date(Date.parse('2026-12-30') - (n - 1 - i) * 86400000).toISOString().slice(0, 10));
    const r = marketTrends({ dates, closes: dates.map((_, i) => 100 * 1.001 ** i) }); // steady 0.1% a day
    expect(r.spy.word).toBe('Rising');
    expect(r.volatility.word).toBe('Flat'); // every daily move is the same, so volatility is 0 throughout
    expect(marketTrends(null)).toEqual({ volatility: null, spy: null });
  });

  it('draws Fear & Greed only from a real year of readings', () => {
    expect(fearGreedTrend({ score: 41, history: [['2025-12-30', 40], ['2026-09-28', 60], ['2026-12-30', 41]] }).word).toBe('Falling, was rising');
    expect(fearGreedTrend({ score: 41, prev: { week: 52, month: 32, year: 43 } })).toBeNull();
  });
});

describe('macro rows', () => {
  it('reads inflation as speeding up or slowing, not rising prices', () => {
    // Index 100 a year before each month; yearly change 2% a year ago, 2% in August, 3% in November.
    const CPIAUCSL = [['2026-11-01', 103 * 1.02], ['2026-08-01', 102], ['2025-11-01', 102], ['2025-08-01', 100], ['2024-11-01', 100]].map(([date, value]) => ({ date, value }));
    const r = macroGroups({ CPIAUCSL })[0].rows[0];
    expect(r.value).toBe('+3.0%');
    expect(r.trend.word).toBe('Speeding up');
  });
});

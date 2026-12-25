import { describe, it, expect } from 'vitest';
import { groupOf, parseFear, shiftP, spells } from '../scripts/backtest-fear.mjs';

describe('Fear & Greed backtest', () => {
  it('joins the files, the later one wins, bad rows are left out', () => {
    const m = parseFear('Date,Fear Greed\n2021-01-29,38\n2021-02-01,40', 'Date,Fear Greed,Rating\n2021-02-01,43.4,fear\n,,\n2021-02-02,,x\n2021-02-03,140,x');
    expect([...m]).toEqual([['2021-01-29', 38], ['2021-02-01', 43.4]]);
  });

  it('finds an edge when the marked days are the good ones, and none when they are not', () => {
    const n = 1000, spell = (i) => i % 250 < 20, ret = Array.from({ length: n }, (_, i) => (i > 990 ? null : (i * 37 % 100) / 50 - 1));
    const none = shiftP(ret.map((_, i) => i % 233 < 20), ret, 500);
    expect(none.up).toBeGreaterThan(0.05); expect(none.down).toBeGreaterThan(0.05);
    // 5% on marked days, 0 elsewhere: 4 spells of 20 in 991 days with a return → base 0.40
    const r = shiftP(ret.map((_, i) => spell(i) && i < 800), ret.map((v, i) => (v == null ? null : spell(i) && i < 800 ? 5 : 0)), 500);
    expect(r.real).toBe(5); expect(r.base).toBeCloseTo(400 / 991, 5); expect(r.up).toBeLessThan(0.05);
  });

  it('counts spells, not days', () => {
    const m = Array(100).fill(false); [1, 2, 3, 10, 60, 61].forEach(i => { m[i] = true; });
    expect(spells(m)).toBe(2);
  });

  it('tells a boosted name from one that got there by timing', () => {
    expect(groupOf(60, 70, 29)).toBe('ACCUMULATE by the fear boost');
    expect(groupOf(60, 70, 30)).toBe('WATCHLIST');
    expect(groupOf(72, 70, 29)).toBe('ACCUMULATE by timing');
    expect(groupOf(60, 50, 20)).toBeNull();
  });
});

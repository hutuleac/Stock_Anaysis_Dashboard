import { describe, it, expect } from 'vitest';
import { pastFalls } from '../src/lib/pastFalls.js';

// Days from 2020-01-01; the price stays at the last given level until the next change.
const day = (i) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
const series = (steps, n = 300) => { const c = []; for (let i = 0, v = 0; i < n; i++) { v = steps[i] ?? v; c.push(v); } return [c.map((_, i) => day(i)), c]; };

describe('pastFalls', () => {
  it('finds the deepest fall and when the price came back', () => {
    // 100 → 60 (−40%), back on day 50 → 120 → 78 (−35%), never back
    const r = pastFalls(...series({ 0: 100, 10: 80, 20: 60, 30: 90, 50: 100, 60: 120, 100: 78, 200: 110 }));
    expect(r.worst).toEqual({ pct: 40, high: day(9), low: day(20), back: day(50) });
    expect(r.big).toBe(2);
    expect(r.from).toBe(day(0));
  });

  it('counts one fall until the old high is passed, and leaves back empty before that', () => {
    const r = pastFalls(...series({ 0: 100, 10: 60, 20: 90, 30: 50, 40: 95 }));
    expect(r.big).toBe(1);
    expect(r.worst).toEqual({ pct: 50, high: day(9), low: day(30), back: null });
  });

  it('needs a year of prices', () => {
    expect(pastFalls(...series({ 0: 100, 10: 60 }, 251))).toBeNull();
    expect(pastFalls(undefined, undefined)).toBeNull();
  });
});

import { it, expect } from 'vitest';
import { cleanLows, outcome, worst } from '../scripts/backtest-exit.mjs';

const c = { o: [100, 98, 90], h: [100, 99, 111], l: [100, 91, 89], c: [100, 95, 110] };

it('moves the money to SPY from the exit day on', () => {
  // Stopped at 92 on day 1; SPY then goes 200 → 220: 0.92 × 1.1 = 1.012
  const r = outcome(c, [190, 200, 220], 0, 2, { stopDist: 8 });
  expect(r.cash).toBeCloseTo(-8, 6); expect(r.spy).toBeCloseTo(1.2, 6); expect(r.days).toBe(1);
  expect(outcome(c, [190, 200, 220], 0, 2, {})).toMatchObject({ reason: null, days: 2 });
  expect(outcome(c, [190, 200, 220], 0, 2, {}).spy).toBeCloseTo(10, 6);
});
it('averages the worst share of the trades', () => {
  expect(worst([5, -10, -20, 3], 0.5)).toBe(-15);
});
it('ignores a low at a fraction of the price', () => {
  expect(cleanLows({ o: [40, 40], c: [41, 41], l: [10.6, 39] }).l).toEqual([40, 39]);
});

import { it, expect } from 'vitest';
import { waitingRatio } from '../scripts/backtest-index.mjs';

it('compares waiting for a drop with buying every month', () => {
  const days = ['2020-01-02', '2020-02-03', '2020-03-02', '2020-04-01'];
  // Monthly: 1/100 + 1/80 + 1/100 + 1/200 = 0.0375 shares. A 20% drop comes on day 2:
  // 2 units buy 2/80 = 0.025 shares, then 2 units stay cash. (0.025 × 200 + 2) / (0.0375 × 200) = 7 / 7.5
  expect(waitingRatio(days, [100, 80, 100, 200], 0.2)).toBeCloseTo(7 / 7.5, 6);
  // Never drops: all cash. 4 / (200 × (1/100 + 1/120 + 1/150 + 1/200)) = 4 / 6
  expect(waitingRatio(days, [100, 120, 150, 200], 0.2)).toBeCloseTo(4 / 6, 6);
});

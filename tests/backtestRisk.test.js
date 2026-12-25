import { expect, it } from 'vitest';
import { quarterSigns, rankCorrelation } from '../scripts/backtest-risk.mjs';

it('reads a quarter below last year from two 12-month figures', () => {
  const q = [{ end: '2024-06-30', eps: 4, revenue: 110 }, { end: '2024-03-31', eps: 5, revenue: 100 }];
  expect(quarterSigns(q)).toEqual({ eps: -1, revenue: 1 });
  expect(quarterSigns([q[0], { ...q[1], end: '2023-12-31' }])).toEqual({ eps: null, revenue: null }); // a missing quarter
});

it('correlates by rank', () => {
  expect(rankCorrelation([1, 2, 3], [10, 200, 3000])).toBe(1);
  expect(rankCorrelation([1, 2, 3], [3, 2, 1])).toBe(-1);
});

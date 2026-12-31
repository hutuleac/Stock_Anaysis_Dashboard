import { it, expect } from 'vitest';
import { excessGrid, picks } from '../scripts/backtest-short.mjs';

it('measures each stock against the group on the same date', () => {
  const g = excessGrid([{ s: 'A', d: 0, fwd: { 10: 6 } }, { s: 'B', d: 0, fwd: { 10: 2 } }, { s: 'B', d: 1, fwd: { 10: 5 } }, { s: 'A', d: 1, fwd: { 10: null } }], 10);
  expect(g.A[0]).toBe(2); expect(g.B).toEqual([-2, 0]); // (6 + 2) / 2 = 4; alone on day 1
});
it('ranks a date into fifths, and skips a side where half the group is tied', () => {
  const pts = (v) => Array.from({ length: 25 }, (_, i) => ({ s: `S${i}`, d: 0, by: { k: v(i) } }));
  expect(picks(pts(i => i), 'k').top.map(x => x[0])).toEqual(['S20', 'S21', 'S22', 'S23', 'S24']);
  expect(picks(pts(i => (i < 20 ? 0 : i)), 'k').bottom).toEqual([]);
});

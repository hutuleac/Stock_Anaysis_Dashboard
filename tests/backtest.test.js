import { describe, it, expect } from 'vitest';
import { episodes, forwardReturn, median, replay, shiftTest, sliceTo, summarize } from '../scripts/backtest.mjs';

// ~3 years of weekday bars from a seeded walk
function series(seed, n = 760) {
  let a = seed, p = 100;
  const rnd = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; };
  const c = { s: 'ok', t: [], o: [], h: [], l: [], c: [], v: [] };
  for (let d = Date.UTC(2020, 0, 6) / 864e5; c.t.length < n; d++) {
    if ([0, 6].includes(new Date(d * 864e5).getUTCDay())) continue;
    const o = p; p *= 1 + (rnd() - 0.49) * 0.04;
    c.t.push(d * 86400); c.o.push(o); c.c.push(p); c.h.push(Math.max(o, p) * 1.01); c.l.push(Math.min(o, p) * 0.99); c.v.push(1e6 * (0.5 + rnd()));
  }
  return c;
}
const lists = { watchlist: ['AAA', 'BBB'], control: ['CCC'], proxies: ['SPY', 'QQQ'] };
const data = () => ({ SPY: series(1), QQQ: series(2), AAA: series(3), BBB: series(4), CCC: series(5) });

describe('backtest', () => {
  it('enters on the close after the signal and holds H bars', () => {
    expect(forwardReturn([10, 20, 25, 30], 0, 2)).toBe(50); // 20 → 30
    expect(forwardReturn([10, 20, 25, 30], 1, 2)).toBeNull();
  });

  it('shows the engines only the live window', () => {
    const c = sliceTo({ s: 'ok', c: [1, 2, 3, 4, 5] }, 3, 2);
    expect(c).toEqual({ s: 'ok', c: [3, 4] });
  });

  it('counts a run of signals once', () => {
    expect(episodes([1, 2, 3, 9, 10, 30])).toEqual([1, 9, 30]);
    expect(median([3, 1, 2, 10])).toBe(2.5);
  });

  it('no look-ahead: changing the future does not change past signals', () => {
    const a = replay(data(), lists);
    const d = data(), cut = 700;
    for (const c of Object.values(d)) for (let i = cut; i < c.c.length; i++) for (const k of ['o', 'h', 'l', 'c']) c[k][i] *= 3;
    const b = replay(d, lists);
    const early = (r) => Object.entries(r.hits).flatMap(([g, s]) => Object.entries(s).flatMap(([k, l]) => l.filter(([, w]) => w < 55).map(x => `${g} ${k} ${x}`))).sort();
    expect(early(a).length).toBeGreaterThan(20);
    expect(early(b)).toEqual(early(a));
  }, 30_000);

  it('the shift test spots a real edge and not a random one', () => {
    const weeks = 200, grid = { A: Array.from({ length: weeks }, (_, w) => (w % 20 === 0 ? 10 : Math.sin(w))) };
    expect(shiftTest(grid, [[ 'A', 0 ], ['A', 20], ['A', 60], ['A', 140]], weeks, 500).p).toBeLessThan(0.12);
    expect(shiftTest(grid, [['A', 5], ['A', 47], ['A', 101]], weeks, 500).p).toBeGreaterThan(0.12);
  });

  it('summarize reports every horizon with the edge against the ticker average', () => {
    const edge = [1, -1, 3, -3], raw = edge.map(x => x + 2), g = { A: { raw, edge } };
    const [r] = summarize({ hits: { G: { S: [['A', 0], ['A', 1]] } }, grids: { 21: g }, weeks: 4 });
    expect(r).toMatchObject({ n: 1, median: 3, won: 100, edge: 1, first: 1, second: null });
  });
});

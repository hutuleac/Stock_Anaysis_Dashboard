import { describe, it, expect } from 'vitest';
import { filedOn, gapTest, mspr3m, newestFive } from '../scripts/backtest-news.mjs';

const at = (s) => Date.parse(s) / 1000;

describe('news and insider backtest', () => {
  it('keeps the five newest headlines known at the close', () => {
    const items = ['01T10', '02T10', '03T10', '04T10', '05T10', '05T19', '05T21'].map(x => ({ headline: x, summary: '', url: 'x', datetime: at(`2026-06-${x}:00:00Z`) }));
    const got = newestFive(items, '2026-06-05');
    expect(got.map(x => x.headline)).toEqual(['05T19', '05T10', '04T10', '03T10', '02T10']);
    expect(got[0]).not.toHaveProperty('url');
  });

  it('uses an insider month only once it is reported, three at most, none older than 200 days', () => {
    const m = (month, mspr, year = 2026) => ({ year, month, mspr });
    const l = [m(1, 90), m(3, 10), m(4, 20), m(5, 60), m(6, -100)];
    expect(mspr3m(l, '2026-07-04')).toBe(30); // June not known yet: (10 + 20 + 60) / 3
    expect(mspr3m(l, '2026-07-05')).toBeCloseTo(-20 / 3, 6); // (20 + 60 - 100) / 3
    expect(mspr3m(l, '2027-03-01')).toBeNull();
  });

  it('finds the first filing of a quarter, also when the fiscal quarter ends off the month', () => {
    const rows = [{ end: '2026-07-03', filed: '2026-07-29' }, { end: '2026-10-02', filed: '2026-10-28' }, { end: '2026-10-02', filed: '2026-11-15' }, { end: '2025-10-03', filed: '2026-10-28' }];
    expect(filedOn(rows, '2026-09-30')).toBe('2026-10-28');
    expect(filedOn([{ end: '2026-08-31', filed: '2026-09-25' }, { end: '2026-11-30', filed: '2026-12-18' }], '2026-09-30')).toBe('2026-09-25'); // fiscal year ends in August
    expect(filedOn(rows, '2025-09-30')).toBeNull(); // only a much later filing repeats it
  });

  it('tells a real gap from none', () => {
    const rows = Array.from({ length: 60 }, (_, i) => ({ hit: i % 3 === 0, x: (i % 3 === 0 ? 4 : 0) + Math.sin(i) }));
    const r = gapTest(rows, 500);
    expect(r.real).toBeGreaterThan(3); expect(r.p).toBeLessThan(0.01);
    expect(gapTest(rows.map((r, i) => ({ hit: r.hit, x: Math.sin(i * 1.7) })), 500).p).toBeGreaterThan(0.05);
  });
});

import { describe, it, expect } from 'vitest';
import { groupChanges, updateLog } from '../src/lib/companyChanges.js';

const DAY = 864e5, T0 = Date.UTC(2026, 11, 24);
const co = (symbol, { q = 70, profit = 10, revenue = 10, report = [2026, 3], partial = false } = {}) => ({ symbol, data: {
  qualityScore: { total: q, components: { profitability: 20, cashFlow: 10, earningsQuality: partial ? null : 10 } },
  earningsHistory: [{ year: report[0], quarter: report[1], actual: 2.68, estimate: 2.5252 }],
  metrics: { data: { metric: { epsGrowthQuarterlyYoy: profit, revenueGrowthQuarterlyYoy: revenue } } },
} });
// Runs the readings one day apart; returns what each one reported.
const days = (...readings) => {
  let log = null;
  return readings.map((r, i) => { const u = updateLog(log, [r], T0 + i * DAY); log = u.log; return u.fresh.map(e => e.text); });
};

describe('updateLog', () => {
  it('takes the first reading as the starting point, then stays silent while nothing changes', () => {
    expect(days(co('A'), co('A'))).toEqual([[], []]);
  });

  it('reports a new quarter once, across the year end too', () => {
    expect(days(co('A', { report: [2026, 4] }), co('A', { report: [2027, 1] }), co('A', { report: [2027, 1] })))
      .toEqual([[], ['New report: EPS 2.68, 2.53 expected'], []]);
    expect(days(co('A', { report: [2027, 1] }), co('A', { report: [2026, 4] }))[1]).toEqual([]); // older data coming back
  });

  it('needs Quality to cross 60 by a margin, both ways', () => {
    expect(days(co('A', { q: 61 }), co('A', { q: 58 }), co('A', { q: 57 }), co('A', { q: 61 }), co('A', { q: 62 })))
      .toEqual([[], [], ['Quality fell below 60 (now 57)'], [], ['Quality rose above 60 (now 62)']]);
  });

  it('ignores a Quality Score with a missing part, and a company with no data', () => {
    expect(days(co('A'), co('A', { q: 40, partial: true }), { symbol: 'A', data: null }, co('A'))).toEqual([[], [], [], []]);
  });

  it('reports profit and revenue turning, and marks the bad direction', () => {
    const a = updateLog(null, [co('A')], T0).log;
    const b = updateLog(a, [co('A', { profit: -12.4, revenue: -0.17 })], T0 + DAY);
    expect(b.fresh.map(e => [e.text, e.worse])).toEqual([['Quarterly profit now falling (-12% vs a year ago)', true], ['Quarterly revenue now falling (-0.2% vs a year ago)', true]]);
    expect(updateLog(b.log, [co('A', { profit: 5, revenue: -3 })], T0 + 2 * DAY).fresh.map(e => [e.text, e.worse])).toEqual([['Quarterly profit growing again (+5% vs a year ago)', false]]);
  });

  it('keeps a change for three weeks and a company that joins later starts fresh', () => {
    let { log } = updateLog(null, [co('A')], T0);
    ({ log } = updateLog(log, [co('A', { q: 50 }), co('B', { q: 30 })], T0 + DAY));
    expect(log.events.map(e => e.symbol)).toEqual(['A']);
    expect(updateLog(log, [co('A', { q: 50 })], T0 + 21 * DAY).log.events).toHaveLength(1);
    expect(updateLog(log, [co('A', { q: 50 })], T0 + 22 * DAY).log.events).toHaveLength(0);
    expect(log.since).toBe(T0);
  });
});

describe('groupChanges', () => {
  it('bad news first within a day, so a phone shows it without scrolling', () => {
    const e = (symbol, ts, worse) => ({ symbol, ts, worse, text: '' });
    expect(groupChanges([e('GOOD', T0 + 9, false), e('BAD', T0, true), e('OLD', T0 - DAY, true)], ['GOOD', 'BAD', 'OLD']).map(r => r.symbol)).toEqual(['BAD', 'GOOD', 'OLD']);
  });

  it('one row per company, newest first, only names still on the list', () => {
    const e = (symbol, ts, worse, text) => ({ symbol, ts, worse, text });
    const rows = groupChanges([e('A', DAY, true, 'x'), e('B', 3 * DAY, false, 'y'), e('A', 2 * DAY, false, 'z'), e('GONE', 9 * DAY, true, 'w')], ['A', 'B']);
    expect(rows.map(r => [r.symbol, r.worse, r.texts])).toEqual([['B', false, ['y']], ['A', true, ['x', 'z']]]);
  });
});

import { describe, it, expect } from 'vitest';
import { updateListLog, listStory, MAX_ENTRIES } from '../src/lib/listLog.js';

const moves = (symbols, exact, skipped = []) => ({ exact, skipped, stocks: symbols.map(symbol => ({ symbol })) });
const run = (...steps) => steps.reduce((log, [day, m]) => updateListLog(log, m, day), []);

describe('list log', () => {
  it('keeps your change apart from the market moving the same list', () => {
    const log = run(['2026-12-25', moves(['A', 'B'], 3)], ['2027-01-10', moves(['A', 'B'], 3.2)],
      ['2027-01-10', moves(['A', 'C', 'D'], 4.2)], ['2027-01-20', moves(['A', 'C', 'D'], 4)]);
    expect(listStory(log)).toEqual({
      changes: [{ day: '2027-01-10', added: ['C', 'D'], removed: ['B'], before: 3.2, after: 4.2 }],
      since: { day: '2027-01-10', before: 4.2, after: 4 },
    });
  });
  it('joins the edits of one day, also on the first day', () => {
    const log = run(['2026-12-25', moves(['A', 'B'], 3)], ['2026-12-25', moves(['A', 'B', 'C'], 3.5)], ['2026-12-25', moves(['A', 'B', 'C', 'D'], 4)]);
    expect(listStory(log).changes).toEqual([{ day: '2026-12-25', added: ['C', 'D'], removed: [], before: 3, after: 4 }]);
  });
  it('forgets an edit undone the same day', () => {
    const log = run(['2026-12-25', moves(['A', 'B'], 3)], ['2026-12-28', moves(['A', 'B', 'C'], 3.5)], ['2026-12-28', moves(['B', 'A'], 3)]);
    expect(listStory(log)).toEqual({ changes: [], since: { day: '2026-12-25', before: 3, after: 3 } });
  });
  it('does not take a stock without prices as removed, nor log one before it has them', () => {
    const log = run(['2026-12-25', moves(['A', 'B', 'C'], 3)]);
    expect(updateListLog(log, moves(['A', 'B'], 2, ['C']), '2026-12-28')).toBe(log);
    expect(listStory(updateListLog(log, moves(['A', 'B', 'C'], 3, ['NEW']), '2026-12-28')).changes).toEqual([]);
    expect(updateListLog(log, null, '2026-12-28')).toBe(log);
    expect(updateListLog(log, moves(['A', 'B', 'C'], 3), '2026-12-25')).toBe(log);
  });
  it('keeps the newest entries only', () => {
    let log = [];
    for (let i = 0; i < 20; i++) log = updateListLog(log, moves(['A', 'B', `S${i}`], 3), `2027-01-${String(i + 1).padStart(2, '0')}`);
    expect(log).toHaveLength(MAX_ENTRIES);
    expect(log.at(-1).symbols).toContain('S19');
  });
  it('has nothing to tell on the first day', () => {
    expect(listStory(run(['2026-12-25', moves(['A', 'B'], 3)]))).toEqual({ changes: [], since: null });
    expect(listStory([])).toEqual({ changes: [], since: null });
  });
});

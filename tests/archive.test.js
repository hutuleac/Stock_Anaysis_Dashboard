import { describe, it, expect } from 'vitest';
import { closeSession, buildArchive } from '../scripts/archive.mjs';

const sec = (iso) => Date.parse(iso) / 1000;
const snap = (generatedAt, quoteAt, mode = 'close') => ({
  generatedAt: Date.parse(generatedAt), mode,
  entries: {
    fh_quote_NVDA: JSON.stringify({ data: { c: 140.81, t: sec(quoteAt) }, ts: 1 }),
    fh_fundamentals_NVDA: JSON.stringify({ data: { metric: { peTTM: 15 } }, ts: 2 }),
    td_ts_1day_NVDA_1day_400: JSON.stringify({ data: [], ts: 3 }),
  },
});

describe('closeSession', () => {
  it.each([
    ['evening run',               '2026-12-23T23:52:00Z', '2026-12-23T21:00:00Z', '2026-12-23'],
    ['run after midnight ET',     '2026-12-16T06:32:00Z', '2026-12-15T21:00:00Z', '2026-12-15'],
    ['run on a holiday',          '2026-12-25T16:00:00Z', '2026-12-24T18:00:00Z', '2026-12-24'],
  ])('%s belongs to the session of its quotes', (_, run, quote, day) => {
    expect(closeSession(snap(run, quote))).toBe(day);
  });
  it('is null for an intraday snapshot and for a manual close during the session', () => {
    expect(closeSession(snap('2026-12-23T19:35:00Z', '2026-12-23T19:35:00Z', 'open'))).toBeNull();
    expect(closeSession(snap('2026-12-23T19:35:00Z', '2026-12-23T19:35:00Z'))).toBeNull();
  });
  it('is null when no quote has a timestamp', () => {
    const s = snap('2026-12-23T23:52:00Z', '2026-12-23T21:00:00Z');
    s.entries.fh_quote_NVDA = JSON.stringify({ data: null, ts: 1 });
    expect(closeSession(s)).toBeNull();
  });
});

it('buildArchive keeps every input except candles', () => {
  const a = buildArchive(snap('2026-12-23T23:52:00Z', '2026-12-23T21:00:00Z'), { DGS10: {} }, { version: '0.33.0', commit: 'abc' });
  expect(a.session).toBe('2026-12-23');
  expect(Object.keys(a.entries)).toEqual(['fh_quote_NVDA', 'fh_fundamentals_NVDA']);
  expect(a.entries.fh_fundamentals_NVDA).toEqual({ data: { metric: { peTTM: 15 } }, ts: 2 });
  expect(a.macro).toEqual({ DGS10: {} });
  expect(a.engine).toEqual({ version: '0.33.0', commit: 'abc' });
});

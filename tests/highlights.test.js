import { describe, it, expect } from 'vitest';
import { computeHighlights } from '../src/lib/highlights.js';

const etfRow = (ucits, entryScore, entryReadiness, exitScore = 0, exitReadiness = 'WAIT') => ({
  ucits,
  sig: {
    entry: { score: entryScore, readiness: entryReadiness, components: [] },
    exit: { score: exitScore, readiness: exitReadiness, components: [] },
  },
});

describe('computeHighlights', () => {
  it('collects ACT/SOON from all three sources, ACT first then score desc', () => {
    const items = computeHighlights({
      radarHits: [{ symbol: 'NVDA', setupType: 'PULLBACK', setupScore: 6.2, readiness: 'SOON' }],
      dipHits: [{ symbol: 'AAPL', score: 7.5, readiness: 'ACT' }],
      etfRows: [etfRow('CSPX', 7.8, 'ACT'), etfRow('CNDX', 5.1, 'SOON')],
    });
    expect(items.map(i => i.symbol)).toEqual(['CSPX', 'AAPL', 'NVDA', 'CNDX']);
    expect(items[0]).toMatchObject({ kind: 'etf-entry', view: 'etfs', readiness: 'ACT' });
  });

  it('excludes WATCH/WAIT and null sigs', () => {
    const items = computeHighlights({
      radarHits: [{ symbol: 'MSFT', setupType: 'MOMENTUM', setupScore: 4, readiness: 'WATCH' }],
      dipHits: [],
      etfRows: [{ ucits: 'VUAA', sig: null }, etfRow('EQQQ', 2, 'WAIT')],
    });
    expect(items).toEqual([]);
  });

  it('an ETF can appear for both entry and exit', () => {
    const items = computeHighlights({ etfRows: [etfRow('SMGB', 5.5, 'SOON', 7.2, 'ACT')] });
    expect(items.map(i => i.kind)).toEqual(['etf-exit', 'etf-entry']);
  });
});

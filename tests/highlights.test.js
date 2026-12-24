import { describe, it, expect } from 'vitest';
import { cheapQuality, computeHighlights, computeNotifications } from '../src/lib/highlights.js';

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

// A ticker whose P/E and P/S sit `pe`% / `ps`% away from a 5y median of 20 and 10.
const stock = (symbol, quality, pe, ps, quarters = 20) => {
  const hist = (v) => Array.from({ length: quarters }, (_, i) =>
    ({ period: new Date(Date.UTC(2026, 9 - i * 3, 0)).toISOString().slice(0, 10), v }));
  return { symbol, data: {
    qualityScore: { total: quality, label: 'MEDIUM' },
    metrics: { data: {
      metric: { peTTM: pe == null ? null : 20 * (1 + pe / 100), psTTM: ps == null ? null : 10 * (1 + ps / 100) },
      valuationHistory: { pe: hist(20), ps: hist(10) },
    } },
  } };
};
const names = (list) => cheapQuality(list).items.map(i => i.symbol);

describe('cheapQuality', () => {
  it('needs quality >= 60 and a P/E at least 15% below its own median', () => {
    expect(names([stock('IN', 60, -15, 0), stock('LOWQ', 59, -50, 0), stock('NOTCHEAP', 90, -14, 0)])).toEqual(['IN']);
  });

  it('leaves a name out when P/S says rich, keeps it when P/S is unknown', () => {
    expect(names([stock('RICH', 72, -35, 15), stock('OK', 72, -35, 14), stock('NOPS', 70, -35, null)])).toEqual(['OK', 'NOPS']);
  });

  it('sorts by quality, with short histories last and flagged', () => {
    const { items } = cheapQuality([stock('SHORT', 95, -70, 0, 8), stock('B', 67, -17, 3), stock('A', 84, -71, -59)]);
    expect(items.map(i => [i.symbol, i.quarters])).toEqual([['A', null], ['B', null], ['SHORT', 8]]);
  });

  it('skips names without a P/E or a usable Quality Score, and tells "none" from "not loaded"', () => {
    const noData = stock('X', 80, -50, 0); noData.data.qualityScore = { total: 80, label: 'INSUFFICIENT_DATA' };
    expect(cheapQuality([stock('LOSS', 80, null, 0), noData, { symbol: 'EMPTY', data: null }])).toMatchObject({ items: [], known: 0 });
    expect(cheapQuality([stock('FAIR', 80, 0, 0)])).toMatchObject({ items: [], known: 1 });
  });
});

describe('computeNotifications', () => {
  const run = (seen, ...list) => {
    const r = computeNotifications(seen, cheapQuality(list));
    return { fired: r.newItems.map(i => i.symbol), seen: r.seen };
  };

  it('fires when a name enters the list, then stays silent', () => {
    const first = run(null, stock('NVDA', 84, -20, 0));
    expect(first.fired).toEqual(['NVDA']);
    expect(run(first.seen, stock('NVDA', 84, -20, 0)).fired).toEqual([]);
  });

  it('does not fire again for a P/E hovering around the limit', () => {
    const out = run(['NVDA'], stock('NVDA', 84, -13, 0));
    expect(run(out.seen, stock('NVDA', 84, -16, 0)).fired).toEqual([]);
  });

  it('fires again after the P/E went back to normal', () => {
    const out = run(['NVDA'], stock('NVDA', 84, -5, 0));
    expect(run(out.seen, stock('NVDA', 84, -16, 0)).fired).toEqual(['NVDA']);
  });

  it('keeps what it saw while data is still loading', () => {
    expect(run(['NVDA'], { symbol: 'NVDA', data: null }).seen).toEqual(['NVDA']);
  });
});

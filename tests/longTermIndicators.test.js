import { describe, it, expect } from 'vitest';
import { timingChips, qualityChips, chipColor, chipTone, chipStyle, statusLabel, statusTone, timingTone, qualityTone, timingHint, qualityHint, timingRows, qualityRows } from '../src/lib/longTermIndicators.js';
import { TIMING_MAX } from '../src/lib/timingScore.js';

describe('timingChips', () => {
  it('returns the three timing components in display order', () => {
    const chips = timingChips({ drawdown: 12, phase: 30, marketContext: 3 });
    expect(chips.map(c => c.label)).toEqual(['Drawdown', 'Phase', 'Market']);
    expect(chips.map(c => c.max)).toEqual([25, 50, 25]);
    expect(chips[0].score).toBe(12);
  });

  it('maps a missing/non-finite component to null (distinct from 0)', () => {
    const chips = timingChips({ drawdown: 0, phase: null });
    expect(chips.find(c => c.key === 'drawdown').score).toBe(0);
    expect(chips.find(c => c.key === 'phase').score).toBeNull();
    expect(chips.find(c => c.key === 'marketContext').score).toBeNull(); // absent key
  });

  it('handles a null/undefined components object', () => {
    expect(timingChips(null).every(c => c.score === null)).toBe(true);
  });
});

describe('qualityChips', () => {
  it('returns all five quality components with correct maxes', () => {
    const chips = qualityChips({ profitability: 18, cashFlow: 12, balanceSheet: 20, shareholderReturn: 6, earningsQuality: 7 });
    expect(chips.map(c => c.label)).toEqual(['Profit', 'Cash', 'Balance', 'Payout', 'Earnings']);
    expect(chips.map(c => c.max)).toEqual([30, 25, 25, 10, 10]);
  });
});

describe('chipColor', () => {
  it('greens a high fill, ambers a mid fill, greys a low fill', () => {
    expect(chipColor(18, 20)).toBe('#22c55e'); // 0.9
    expect(chipColor(8, 20)).toBe('#f59e0b');  // 0.4
    expect(chipColor(2, 20)).toBe('#94a3b8');  // 0.1 — theme neutral slate
  });
  it('greys a null score or missing max regardless', () => {
    expect(chipColor(null, 20)).toBe('#6b7280');
    expect(chipColor(10, 0)).toBe('#6b7280');
  });
});

// The chip maxes are the only place the UI states a component's ceiling. When
// the regime round moved reversal 20→15 and market 10→15 in the engine, these
// went stale and the Market chip could render "14/10". Timing now imports the
// engine's caps; this guards the quality mirror and both totals.
describe('chip maxes mirror the score engines', () => {
  it('timing chip maxes are the engine caps and sum to 100', () => {
    const chips = timingChips({});
    expect(chips.map(c => c.max)).toEqual([TIMING_MAX.drawdown, TIMING_MAX.phase, TIMING_MAX.marketContext]);
    expect(chips.reduce((s, c) => s + c.max, 0)).toBe(100);
  });

  it('quality chip maxes sum to 100', () => {
    expect(qualityChips({}).reduce((s, c) => s + c.max, 0)).toBe(100);
  });
});

describe('colour coding', () => {
  it('chipTone separates a real zero from a missing component', () => {
    expect(chipTone(0, 20)).toBe('waiting');   // scored zero — information
    expect(chipTone(null, 20)).toBe('none');   // no input — not information
  });

  it('chipTone ramps good / partial / waiting by fill ratio', () => {
    expect(chipTone(15, 20)).toBe('good');      // 75%
    expect(chipTone(12, 20)).toBe('good');      // 60% — boundary
    expect(chipTone(8, 20)).toBe('partial');    // 40%
    expect(chipTone(6, 20)).toBe('partial');    // 30% — boundary
    expect(chipTone(5, 20)).toBe('waiting');    // 25%
  });

  it('chipStyle pairs the tone colour with a matching tint', () => {
    expect(chipStyle(15, 20)).toBe('color:#22c55e;background:rgba(34, 197, 94, 0.12)');
  });

  it('statusTone gives ACCUMULATE, WATCHLIST and CHECK-QUALITY distinct tones', () => {
    expect(statusTone('ACCUMULATE')).toBe('neutral'); // no edge in the backtest, so never green
    expect(statusTone('WATCHLIST')).toBe('partial');
    expect(statusTone('OVERSOLD_BUT_CAUTION')).toBe('caution');
    expect(statusTone('WAIT')).toBe('waiting');
    expect(statusTone('INSUFFICIENT_DATA')).toBe('none');
    expect(statusTone('SOMETHING_NEW')).toBe('none');
  });

  it('statusLabel never prints a buy word', () => {
    expect(statusLabel('ACCUMULATE')).toBe('QUALITY + TIMING');
    expect(statusLabel('OVERSOLD_BUT_CAUTION')).toBe('CHECK QUALITY');
    expect(statusLabel('WATCHLIST')).toBe('WATCHLIST');
  });

  it('totals are toned by the gate bands, not the generic fill ratio', () => {
    expect(timingTone(70)).toBe('good');
    expect(timingTone(50)).toBe('partial');
    expect(timingTone(49)).toBe('waiting');
    expect(timingTone(null)).toBe('none');
    expect(qualityTone(65)).toBe('good');
    expect(qualityTone(60)).toBe('partial');   // above the ≥60 gate
    expect(qualityTone(59)).toBe('caution');   // below it — value-trap risk
  });
});

describe('band hints', () => {
  it('names the points needed to reach the next band', () => {
    expect(timingHint(42)).toBe('8 pts to watchlist timing (50+)');
    expect(timingHint(55)).toBe('15 pts to strong timing (70+)');
    expect(qualityHint(62)).toBe('3 pts to good quality (65+)');
    expect(qualityHint(50)).toBe('10 pts to the quality gate (60+)');
  });

  it('returns null at the top band and with no score', () => {
    expect(timingHint(70)).toBeNull();
    expect(timingHint(88)).toBeNull();
    expect(qualityHint(75)).toBeNull();
    expect(timingHint(null)).toBeNull();
  });
});

describe('timingRows / qualityRows', () => {
  const ts = { components: { drawdown: 4, phase: 20, marketContext: null }, phase: 'reversal',
    notes: { phase: [{ text: 'Reclaimed the 20-day EMA', warn: false }] } };

  it('ranks components by the points still on the table, nulls last', () => {
    expect(timingRows(ts).map(r => `${r.label} ${r.gap}`))
      .toEqual(['Reversal 30', 'Drawdown 21', 'Market null']);
  });

  it('names the phase row after the winning path, generic when none won', () => {
    expect(timingRows({ ...ts, phase: null })[0].label).toBe('Phase');
  });

  it('attaches the reading behind each component', () => {
    expect(timingRows(ts)[0].notes[0].text).toBe('Reclaimed the 20-day EMA');
    expect(timingRows(ts)[1].notes).toEqual([]);
  });

  it('qualityRows ranks the quality components the same way', () => {
    expect(qualityRows({ components: { profitability: 4, cashFlow: null, balanceSheet: 0, shareholderReturn: 2, earningsQuality: 10 } }).map(r => r.label))
      .toEqual(['Profit', 'Balance', 'Payout', 'Earnings', 'Cash']);
  });
});

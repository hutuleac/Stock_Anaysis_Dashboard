import { describe, it, expect } from 'vitest';
import { readinessLabel, readinessTone, readinessColor, readinessStyle, scoreTone, scoreColor, scoreTierHint, rankGaps, reconcileVerdict, signalChips } from '../src/lib/readiness.js';
import { TONE, toneColor, toneStyle } from '../src/lib/tone.js';

describe('setup stages', () => {
  it('names every tier, and unknown input falls back to no-data', () => {
    expect(['ACT', 'SOON', 'WATCH', 'WAIT'].map(readinessLabel)).toEqual(['Confirmed', 'Forming', 'Early', 'None']);
    expect(readinessLabel(undefined)).toBe('—');
    expect(readinessTone(undefined)).toBe('none');
    expect(readinessTone('WHATEVER')).toBe('none');
  });

  it('never uses a verdict colour: a setup is not a buy or a sell call', () => {
    const verdicts = ['good', 'partial', 'caution', 'danger'];
    for (const r of ['ACT', 'SOON', 'WATCH', 'WAIT']) expect(verdicts).not.toContain(readinessTone(r));
    for (const s of [0, 3, 5, 7, 10]) expect(verdicts).not.toContain(scoreTone(s));
  });

  it('keeps the strongest tier distinguishable, from the shared palette', () => {
    expect(readinessColor('ACT')).toBe(TONE.neutral.color);
    expect(readinessColor('ACT')).not.toBe(readinessColor('SOON'));
    expect(readinessStyle('ACT')).toBe(toneStyle('neutral'));
  });
});

describe('scoreTone', () => {
  it('highlights a score from 7 up', () => {
    expect(scoreTone(7)).toBe('neutral');
    expect(scoreTone(6.9)).toBe('waiting');
    expect(scoreColor(7)).toBe(TONE.neutral.color);
  });

  it('treats a missing score as no data, not as a zero', () => {
    expect(scoreTone(null)).toBe('none');
    expect(scoreTone(undefined)).toBe('none');
    expect(scoreTone(NaN)).toBe('none');
    expect(scoreTone(0)).toBe('waiting');
  });
});

describe('scoreTierHint', () => {
  it('reports the distance to the next tier', () => {
    expect(scoreTierHint(6.2)).toBe('+0.8 to Confirmed');
    expect(scoreTierHint(4.3)).toBe('+0.7 to Forming');
    expect(scoreTierHint(1)).toBe('+2 to Early');
  });

  it('is null at the top tier with no blocked reason', () => {
    expect(scoreTierHint(7)).toBeNull();
    expect(scoreTierHint(9)).toBeNull();
  });

  it('surfaces a blocked reason instead of "already there" at the top tier', () => {
    expect(scoreTierHint(7.5, { blocked: 'needs market fear' })).toBe('needs market fear');
    expect(scoreTierHint(7.5, { blocked: null })).toBeNull();
  });

  it('ignores a blocked reason below the top tier — the gap is the real answer', () => {
    expect(scoreTierHint(6, { blocked: 'needs market fear' })).toBe('+1 to Confirmed');
  });

  it('treats a missing score as no hint', () => {
    expect(scoreTierHint(null)).toBeNull();
    expect(scoreTierHint(NaN)).toBeNull();
  });
});

describe('rankGaps', () => {
  const components = [
    { label: 'A', score: 2, max: 3 },
    { label: 'B', score: 0, max: 2 },
    { label: 'C', score: 1, max: 1 },
    { label: 'D', score: null, max: 1 },
  ];

  it('ranks by points left on the table, largest gap first', () => {
    expect(rankGaps(components).map(c => `${c.label} +${c.gap}`))
      .toEqual(['B +2', 'A +1']);
  });

  it('skips a completed or unknown component', () => {
    const labels = rankGaps(components, 10).map(c => c.label);
    expect(labels).not.toContain('C'); // maxed out
    expect(labels).not.toContain('D'); // null = unknown, not a gap
  });

  it('respects the limit and handles an empty/missing list', () => {
    expect(rankGaps(components, 1)).toHaveLength(1);
    expect(rankGaps([])).toEqual([]);
    expect(rankGaps(undefined)).toEqual([]);
  });
});

describe('tone palette', () => {
  it('exposes a colour and a matching tint for every tone', () => {
    for (const [name, t] of Object.entries(TONE)) {
      expect(t.color).toMatch(/^#[0-9a-f]{6}$/);
      expect(toneStyle(name)).toBe(`color:${t.color};background:${t.bg}`);
    }
  });

  it('falls back to the no-data tone for an unknown name', () => {
    expect(toneColor('nope')).toBe(TONE.none.color);
  });
});

describe('reconcileVerdict', () => {
  const rows = (o = {}) => ({
    pullback: { readiness: 'WAIT', inRadar: false, ...o.pullback },
    momentum: { readiness: 'WAIT', inRadar: false, ...o.momentum },
    longTerm: { status: 'WAIT', ...o.longTerm },
  });

  it('bearish score + pullback SOON/ACT in the radar → staged accumulation', () => {
    for (const readiness of ['SOON', 'ACT']) {
      const v = reconcileVerdict('LEAN_SHORT', rows({ pullback: { readiness, inRadar: true } }));
      expect(v.text).toMatch(/Weak now, with a pullback setup/);
      expect(v.tone).toBe('waiting');
    }
  });

  it('a pullback the radar gated out does not count', () => {
    expect(reconcileVerdict('LEAN_SHORT', rows({ pullback: { readiness: 'SOON', inRadar: false } }))).toBeNull();
  });

  it('bullish score + breakout ACT → confirmed breakout', () => {
    const v = reconcileVerdict('STRONG_LONG', rows({ momentum: { readiness: 'ACT', inRadar: true } }));
    expect(v).toEqual({ tone: 'neutral', text: 'Strong score, with a confirmed breakout on the weekly chart' });
    expect(reconcileVerdict('STRONG_LONG', rows({ momentum: { readiness: 'SOON', inRadar: true } }))).toBeNull();
  });

  it('long-term ACCUMULATE → a neutral sentence, regardless of badge', () => {
    const v = reconcileVerdict('NEUTRAL', rows({ longTerm: { status: 'ACCUMULATE' } }));
    expect(v).toEqual({ tone: 'neutral', text: 'Good company with strong timing, though timing has not beaten the market in our tests' });
  });

  it('otherwise null (header shows the badge alone)', () => {
    expect(reconcileVerdict('NEUTRAL', rows())).toBeNull();
    expect(reconcileVerdict('NO_DATA', null)).toBeNull();
  });
});

describe('signalChips', () => {
  const rows = {
    pullback: { readiness: 'SOON', inRadar: true },
    momentum: { readiness: 'WATCH', inRadar: false },
    dip: { readiness: 'WATCH' },
  };

  it('one chip per live signal, only radar-surfaced setups', () => {
    expect(signalChips(rows, { status: 'WATCHLIST' })).toEqual([
      { label: 'PULLBACK', readiness: 'SOON' },
      { label: 'DIP', readiness: 'WATCH' },
      { label: 'LT', status: 'WATCHLIST' },
    ]);
  });

  it('WAIT and quiet long-term statuses produce no chip', () => {
    const quiet = { pullback: { readiness: 'WAIT', inRadar: false }, momentum: { readiness: 'WAIT', inRadar: false }, dip: null };
    for (const status of ['WAIT', 'NEUTRAL', 'INSUFFICIENT_DATA']) {
      expect(signalChips(quiet, { status })).toEqual([]);
    }
    expect(signalChips(null, null)).toEqual([]);
  });
});

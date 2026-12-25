import { describe, it, expect } from 'vitest';
import { trailingPE } from '../src/lib/valuation.js';
import { BADGE_BANDS, computeScore, generateThesis, getBadgeStyle } from '../src/lib/scoring.js';
import { buildLongTermSetup } from '../src/lib/longTermSetup.js';
import { companySummary } from '../src/lib/companySummary.js';
import { TIPS } from '../src/lib/tooltipDefs.js';

describe('trailingPE', () => {
  it('uses the last 12 months, the same period as the growth it is divided by', () => {
    expect(trailingPE({ peNormalizedAnnual: 28.3, peTTM: 15.0 })).toBe(15.0);
  });
  it('falls back to the other fields when the 12-month figure is missing', () => {
    expect(trailingPE({ peNormalizedAnnual: 28.3, peBasicExclExtraTTM: 15.1 })).toBe(15.1);
    expect(trailingPE({ peNormalizedAnnual: 28.3 })).toBe(28.3);
    expect(trailingPE(undefined)).toBeNull();
  });
  it('gives none for a company that lost money over the last 12 months, whatever last year said', () => {
    expect(trailingPE({ peNormalizedAnnual: 28.3, epsTTM: -0.4 })).toBeNull();
  });
  it('is what the score reads: last year\'s P/E no longer moves it', () => {
    const score = (annual) => computeScore({ quote: { data: { c: 100, dp: 0 } }, metrics: { data: { metric: { peTTM: 45, peNormalizedAnnual: annual, epsGrowthTTMYoy: 51 } } } }).score;
    expect(score(60)).toBe(score(45));
  });
});

describe('wording', () => {
  const thesis = (c) => { const t = generateThesis({ quote: { data: { c, dp: 0 } }, metrics: { data: { metric: { '50DayMovingAverage': 162, '200DayMovingAverage': 189, '52WeekHigh': 243, '52WeekLow': 118, peTTM: 15 } } } }, { score: 76, spyPenaltyApplied: true }); return [...t.bulls, ...t.bears, ...t.warnings].join(' '); };

  it('never tells you to enter or stay out', () => {
    const summary = companySummary({ quote: { data: { c: 141 } }, metrics: { data: { metric: { peTTM: 15, '52WeekHigh': 243 } } } });
    const reasons = [[80, 80], [55, 80], [20, 80], [80, 30], [55, 30]].flatMap(([t, q]) => buildLongTermSetup({ total: t }, { total: q, label: 'HIGH' }, { fearGreed: 50 }).reasons);
    const all = [thesis(141), thesis(165), thesis(190), thesis(240), summary.headline, ...summary.rows.flatMap(r => [r.value, r.detail]), ...reasons].join(' ');
    expect(all).not.toMatch(/avoid|entry|entries|swing|new longs|accumulation zone/i);
  });
  it('does not hold a new high against a stock, as the score does not', () => {
    expect(thesis(240)).not.toMatch(/limited upside/);
  });
  it('names score bands without trading words, the same in the badge and its tooltip', () => {
    const labels = BADGE_BANDS.map(b => getBadgeStyle(b.badge).label);
    expect(labels).toEqual(['STRONG', 'GOOD', 'NEUTRAL', 'WEAK', 'VERY WEAK']);
    expect(TIPS.setup.levels.map(l => l.range)).toEqual(labels);
    expect(TIPS.score.levels.map(l => l.label)).toEqual(labels);
    expect(BADGE_BANDS.map(b => b.label)).toEqual(labels);
    expect(BADGE_BANDS.every(b => ['neutral', 'waiting', 'none'].includes(b.tone))).toBe(true); // a description, never green or red
  });
});

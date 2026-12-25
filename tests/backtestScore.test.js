import { describe, it, expect } from 'vitest';
import { fifths, scoreInput } from '../scripts/backtest-score.mjs';
import { computeScore } from '../src/lib/scoring.js';

describe('backtest of the main score', () => {
  it('fills every input computeScore reads, except sentiment', () => {
    const c = Array.from({ length: 400 }, (_, i) => 100 + i * 0.1 + Math.sin(i / 5) * 3);
    const daily = { s: 'ok', t: c.map((_, i) => i * 86400), o: c, h: c.map(x => x + 1), l: c.map(x => x - 1), c, v: c.map(() => 1e6) };
    const x = { daily, spyCut: c.map(() => 100), volProxy: 30, spyDowntrend: false, metric: { peTTM: 20, epsGrowthTTMYoy: 25 }, quality: 75 };
    const [d, ctx] = scoreInput(x), m = d.metrics.data.metric, r = computeScore(d, ctx);
    expect(r.factors).toBe(11); // 8 technical + 3 fundamental
    expect(r.fundamental).toBe(100); // PEG 0.8, growth over 20, Quality 75: full points
    expect(r.weights.fund).toBe(0.62); // volatility over 25
    expect(m['52WeekHigh']).toBe(Math.max(...c.slice(-252)) + 1);
    expect(m['52WeekLow']).toBe(Math.min(...c.slice(-252)) - 1);
  });

  it('keeps every tie at the edge of a fifth', () => {
    const l = [['A', 90], ['B', 80], ['C', 80], ['D', 50], ['E', 50], ['F', 50], ['G', 40], ['H', 30], ['I', 20], ['J', 10]];
    expect(fifths(l)).toEqual({ top: ['A', 'B', 'C'], bottom: ['I', 'J'] });
  });
});

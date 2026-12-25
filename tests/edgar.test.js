import { describe, it, expect } from 'vitest';
import { fundamentals, splitAfter, trimFacts, ttm, valuation } from '../scripts/edgar.mjs';
import { rulesFor, shuffleTest } from '../scripts/backtest-quality.mjs';

// Quarterly filer, calendar years 2018–2022: income 100 a quarter in 2018, +20 a quarter each year; 100 shares.
const Q = [['01-01', '03-31'], ['04-01', '06-30'], ['07-01', '09-30'], ['10-01', '12-31']];
const next = (d, days) => new Date(Date.parse(d) + days * 864e5).toISOString().slice(0, 10);
function filer() {
  const flow = (per) => [2018, 2019, 2020, 2021, 2022].flatMap((y) => Q.flatMap(([a, b], i) => {
    const v = per(y), end = `${y}-${b}`, filed = next(end, 30);
    return i < 3 ? [{ start: `${y}-${a}`, end, val: v, filed, form: '10-Q' }, ...(i ? [{ start: `${y}-01-01`, end, val: v * (i + 1), filed, form: '10-Q' }] : [])]
      : [{ start: `${y}-01-01`, end, val: v * 4, filed, form: '10-K' }];
  }));
  const inc = (y) => 100 + (y - 2018) * 20, units = (l) => ({ units: { USD: l } });
  return trimFacts([{ facts: { 'us-gaap': { NetIncomeLoss: units(flow(inc)), EarningsPerShareDiluted: units(flow(y => inc(y) / 100)), Revenues: units(flow(y => inc(y) * 5)),
    WeightedAverageNumberOfDilutedSharesOutstanding: units(flow(() => 100).map(x => ({ ...x, val: 100 }))) } } }]);
}

describe('edgar', () => {
  it('adds up twelve months from the annual report plus this year to date', () => {
    const rows = filer().netIncome[0];
    expect(ttm(rows, '2019-12-31')).toBe(480);
    expect(ttm(rows, '2020-06-30')).toBe(2 * 120 + 2 * 140);
    expect(ttm(rows, '2018-06-30')).toBeNull(); // no earlier year to complete it
  });

  it('uses a report only from the day it was filed', () => {
    const f = filer();
    expect(fundamentals('X', f, '2020-07-29').quarters[0].end).toBe('2020-03-31'); // filed on 07-30
    expect(fundamentals('X', f, '2020-07-30').quarters[0].end).toBe('2020-06-30');
    f.netIncome[0].push({ start: '2019-01-01', end: '2019-12-31', val: 9999, filed: '2021-01-30' }); // restated later
    expect(fundamentals('X', f, '2020-07-30').quarters.find(q => q.end === '2019-12-31').ni).toBe(480);
    expect(fundamentals('X', f, '2021-02-01').quarters.find(q => q.end === '2019-12-31').ni).toBe(9999);
  });

  it('puts per-share figures filed before a split in today\'s shares', () => {
    const splits = { X: [['2021-06-01', 4]] };
    expect(splitAfter('X', '2020-01-30', splits)).toBe(4);
    expect(splitAfter('X', '2021-07-30', splits)).toBe(1);
    const q = fundamentals('X', filer(), '2020-02-15', splits).quarters[0];
    expect(q.eps).toBeCloseTo(4.8 / 4);
    expect(q.shares).toBe(400);
  });

  it('replaces a share count filed in the wrong unit', () => {
    const f = filer(); f.shares[0].forEach(x => { x.val = 0.1; });
    expect(fundamentals('X', f, '2020-02-15').quarters[0].shares).toBeCloseTo(100);
  });

  it('builds P/E now and its history from the price on each quarter end', () => {
    const v = valuation(fundamentals('X', filer(), '2020-02-15'), 48, () => 96);
    expect(v.metric.peTTM).toBeCloseTo(10);          // 48 / 4.80
    expect(v.metric.psTTM).toBeCloseTo(2);           // 48 × 100 / 2400
    expect(v.valuationHistory.pe[0]).toEqual({ period: '2019-12-31', v: 20 });
  });
});

describe('quality backtest', () => {
  it('sorts a stock into the rules the app uses', () => {
    const hist = Array.from({ length: 16 }, (_, i) => ({ period: next('2016-03-31', i * 91), v: 20 }));
    const s = { quality: 60, metric: { peTTM: 17, psTTM: null, epsGrowthTTMYoy: 17 }, valuationHistory: { pe: hist, ps: [] }, timing: 70 };
    expect(rulesFor(s)).toEqual(expect.arrayContaining(['Quality 60+', 'P/E 15%+ below own median', 'PEG 1 or less', 'Cheap quality', 'ACCUMULATE (Timing 70+, Quality 60+)']));
    expect(rulesFor({ ...s, quality: 59 })).toEqual(expect.arrayContaining(['Quality under 60', 'Timing 70+, Quality under 60']));
    expect(rulesFor({ ...s, quality: 59 })).not.toContain('Cheap quality');
  });

  it('splits the long-term status by P/E against its own median', () => {
    const at = (peTTM, timing) => rulesFor({ quality: 70, timing, metric: { peTTM }, valuationHistory: { pe: Array.from({ length: 16 }, (_, i) => ({ period: next('2016-03-31', i * 91), v: 20 })), ps: [] } }).filter(r => /^(ACC|WATCHLIST)/.test(r));
    expect(at(26, 70)).toEqual(['ACCUMULATE (Timing 70+, Quality 60+)', 'ACCUMULATE, P/E 30%+ above']);
    expect(at(25, 70)).toEqual(['ACCUMULATE (Timing 70+, Quality 60+)', 'ACCUMULATE, P/E under 30% above']);
    expect(at(17, 50)).toEqual(['WATCHLIST (Timing 50-69, Quality 60+)', 'WATCHLIST, P/E 15%+ below']);
    expect(at(18, 69)).toEqual(['WATCHLIST (Timing 50-69, Quality 60+)', 'WATCHLIST, P/E not below']);
    expect(at(17, 49)).toEqual([]);
  });

  it('the shuffle test spots stocks that keep winning, not a random pick', () => {
    const names = Array.from({ length: 30 }, (_, i) => `S${i}`), dates = [...Array(20).keys()];
    const excess = Object.fromEntries(names.map((n, i) => [n, dates.map(d => (i < 5 ? 5 : -1) + Math.sin(i * 7 + d))]));
    const picks = (l) => l.flatMap(n => dates.map(d => [n, d]));
    expect(shuffleTest(excess, picks(['S0', 'S1', 'S2']), 300).p).toBeLessThan(0.02);
    expect(shuffleTest(excess, picks(['S2', 'S9', 'S14', 'S20', 'S25', 'S28']), 300).p).toBeGreaterThan(0.1);
  });
});

import { describe, it, expect } from 'vitest';
import { companySummary } from '../src/lib/companySummary.js';

const PARTS = { profitability: 30, cashFlow: 14, balanceSheet: 25, shareholderReturn: 5, earningsQuality: 10 };
const HISTORY = { pe: ['2025-12-31', '2026-03-31', '2026-06-30', '2026-09-30'].map(period => ({ period, v: 50 })), ps: [] };
const co = ({ price = 141.86, q = 84, parts = PARTS, history = HISTORY, ema200 = 189, ...metric } = {}) => ({
  quote: { data: { c: price } }, indicators: { ema200 },
  qualityScore: q == null ? null : { total: q, components: parts, warnings: [] },
  metrics: { data: { valuationHistory: history, metric: { peTTM: 15, psTTM: 9.4, epsTTM: 9.3, epsGrowthTTMYoy: 130.5, revenueGrowthTTMYoy: 93.3, '52WeekHigh': 243.37, ...metric } } },
});
const row = (data, label) => companySummary(data).rows.find(r => r.label === label);

describe('companySummary', () => {
  it('sums up a good company far below its high', () => {
    const s = companySummary(co());
    expect(s.headline).toBe('Good company, price down 42% from its high');
    expect(s.rows.map(r => [r.label, r.value, r.detail])).toEqual([
      ['Quality', '84 / 100', 'strong profit, balance sheet, results vs estimates'],
      ['Valuation', 'P/E 15.0', 'usually 50'],
      ['Growth', 'EPS +131%', 'revenue +93%, last 12 months'],
      ['Main risk', 'Cheap, maybe for a reason', 'P/E 15.0, usually 50. In our test, profit often fell in the year after a P/E this low'],
    ]);
  });

  it('names weak quality, and says so when quality is unknown', () => {
    const weak = { profitability: 5, cashFlow: 5, balanceSheet: 25, shareholderReturn: 9, earningsQuality: 5 };
    expect(companySummary(co({ q: 49, parts: weak })).headline).toMatch(/^Quality is below our bar of 60,/);
    expect(row(co({ q: 49, parts: weak }), 'Quality').detail).toBe('strong balance sheet, shareholder payout; weak profit, cash flow');
    expect(companySummary(co({ q: null })).headline).toMatch(/^Quality not checked yet,/);
    expect(row(co({ q: null }), 'Quality').value).toBe('n/a');
  });

  it('shows a loss as the main risk, and price to sales instead of P/E', () => {
    const loss = co({ peTTM: null, peNormalizedAnnual: 28, epsTTM: -0.67, epsGrowthTTMYoy: null });
    expect(row(loss, 'Main risk').value).toBe('Losing money');
    expect(row(loss, 'Valuation')).toMatchObject({ value: 'P/S 9.4', detail: 'no P/E, the company is losing money' });
    expect(row(loss, 'Growth')).toMatchObject({ value: 'Revenue +93%', detail: 'last 12 months' });
  });

  it('puts business problems ahead of price ones', () => {
    expect(row(co({ revenueGrowthTTMYoy: -4, epsGrowthTTMYoy: -30 }), 'Main risk').value).toBe('Revenue is shrinking');
    expect(row(co({ epsGrowthTTMYoy: -44.7 }), 'Main risk')).toMatchObject({ value: 'Profit is falling', detail: 'EPS down 45% over the last 12 months' });
    const weak = { ...PARTS, cashFlow: 5, shareholderReturn: 1 };
    expect(row(co({ q: 49, parts: weak }), 'Main risk')).toMatchObject({ value: 'Quality is below 60', detail: 'weak cash flow, shareholder payout' }); // only the weak side
    expect(row(co({ peTTM: 80, ema200: 140 }), 'Main risk')).toMatchObject({ value: 'Priced well above usual', detail: 'P/E 80.0, usually 50' });
  });

  it('flags a P/E 25% or more below its usual level, after the business problems', () => {
    expect(row(co({ peTTM: 37.5 }), 'Main risk').value).toBe('Cheap, maybe for a reason'); // 50 − 25%
    expect(row(co({ peTTM: 38 }), 'Main risk')).toMatchObject({ value: 'Long-term trend is down', detail: 'price is 25% below its 200-day average' });
    expect(row(co({ revenueGrowthTTMYoy: -4 }), 'Main risk').value).toBe('Revenue is shrinking');
  });

  it('shows past falls only when we have them', () => {
    const falls = { from: '2006-12-26', years: 20, big: 9, worst: { pct: 66, high: '2021-11-29', low: '2022-10-14', back: '2023-05-25' } };
    expect(row({ ...co(), pastFalls: falls }, 'Past falls')).toMatchObject({ value: '−66% at worst', detail: 'Nov 2021 to Oct 2022, back at its high after 18 months. 9 falls of 30%+ in 20 years', tone: 'neutral' });
    const young = { ...falls, years: 1.8, big: 0, worst: { ...falls.worst, back: null } };
    expect(row({ ...co(), pastFalls: young }, 'Past falls').detail).toBe('Nov 2021 to Oct 2022, not back at that high yet. No falls of 30%+ in 22 months');
    expect(row(co(), 'Past falls')).toBeUndefined();
  });

  it('does not invent a risk', () => {
    expect(row(co({ peTTM: 48, ema200: 140 }), 'Main risk')).toMatchObject({ value: 'None flagged', detail: 'by the data we have' });
  });

  it('reads a price at or above the stored high as near it, and survives no data', () => {
    expect(companySummary(co({ price: 250 })).headline).toBe('Good company, price near its high');
    expect(companySummary(null)).toBeNull();
    expect(companySummary({ quote: { data: { c: 10 } } }).rows.find(r => r.label === 'Main risk').value).toBe('n/a');
  });
});

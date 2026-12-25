import { describe, it, expect } from 'vitest';
import { longReturns, vsSpyRow } from '../src/lib/longReturns.js';

describe('longReturns', () => {
  it('measures each span from the last close on or before that day', () => {
    const dates = ['2015-12-24', '2016-12-23', '2021-12-24', '2025-12-23', '2025-12-26', '2026-12-24'];
    // to 200: 1y from 160 (Dec 23) +25%, 5y from 80 +150%, 10y from 50 (Dec 23) +300%
    expect(longReturns(dates, [40, 50, 80, 160, 170, 200])).toEqual({ 1: 25, 5: 150, 10: 300 });
  });
  it('leaves out spans the history does not cover', () => {
    expect(longReturns(['2025-06-01', '2026-12-24'], [100, 50])).toEqual({ 1: -50 });
    expect(longReturns(undefined, undefined)).toEqual({});
  });
});

describe('vsSpyRow', () => {
  it('judges by the longest span both have', () => {
    expect(vsSpyRow({ 1: 30, 5: 40, 10: 100 }, { 1: 18, 5: 90, 10: 260 })).toEqual(
      ['Behind over 10 years', '1 year +30% vs +18%, 5 years +40% vs +90%, 10 years +100% vs +260%. Prices only, no dividends']);
    expect(vsSpyRow({ 1: -20 }, { 1: 18, 5: 90 })).toEqual(['Behind over 1 year', '1 year −20% vs +18%. Prices only, no dividends']);
  });
  it('switches both sides to multiples for very large gains', () => {
    expect(vsSpyRow({ 10: 2300 }, { 10: 260 })).toEqual(['Ahead over 10 years', '10 years 24x vs 3.6x. Prices only, no dividends']);
  });
  it('says nothing without both sides', () => {
    expect(vsSpyRow({ 1: 5 }, null)).toBeNull();
    expect(vsSpyRow(undefined, { 1: 5 })).toBeNull();
  });
});

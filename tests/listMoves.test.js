import { describe, it, expect } from 'vitest';
import { listMoves, betsText } from '../src/lib/listMoves.js';

const day = (i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
// Prices from a repeating pattern of daily returns.
const from = (pattern, n = 201) => { const closes = [100]; for (let i = 1; i < n; i++) closes.push(closes[i - 1] * (1 + pattern[(i - 1) % pattern.length])); return { dates: closes.map((_, i) => day(i)), closes }; };
const A = [0.02, 0.02, -0.02, -0.02], B = [0.02, -0.02, 0.02, -0.02]; // unrelated: the products cancel out
const SPY = from([0.01, 0.01, -0.02, 0.01]); // down 2% every 4th day, 50 days in 200

describe('listMoves', () => {
  it('counts stocks in step as one bet and unrelated ones as separate', () => {
    expect(listMoves({ X: from(A), Y: from(A) }, SPY).bets).toBe(1);
    expect(listMoves({ X: from(A), Y: from(B) }, SPY).bets).toBe(2);
    // two in step + one unrelated: average link 1/3 → 3 / (1 + 2/3) = 1.8
    const m = listMoves({ X: from(A), Y: from(A), Z: from(B) }, SPY);
    expect([m.count, m.bets, m.exact]).toEqual([3, 2, 1.8]);
    expect(m.stocks[0].symbol).toBe('Z');
    expect(m.stocks.find(s => s.symbol === 'X')).toMatchObject({ partner: 'Y' });
    expect(m.stocks.find(s => s.symbol === 'X').corr).toBeCloseTo(1, 5);
  });
  it('shows what the list does when SPY falls 1% or more', () => {
    const { badDays } = listMoves({ X: from([0.01, 0.01, -0.04, 0.01]), Y: from([0.01, 0.01, 0.01, 0.01, -0.01]) }, SPY);
    expect(badDays.n).toBe(50);
    expect(badDays.spy).toBeCloseTo(-2, 5);
    // X −4% each time; Y: +1% on 40 of them, −1% on 10 → +0.6%. Mean −1.7%
    expect(badDays.list).toBeCloseTo(-1.7, 5);
    expect(badDays.down).toBe(1); // (40 × 1 + 10 × 2) / 50 = 1.2
  });
  it('leaves out stocks with under half a year of prices, and needs two', () => {
    expect(listMoves({ X: from(A), Y: from(B), NEW: { dates: from(A).dates.slice(-50), closes: from(A).closes.slice(-50) }, NONE: null }, SPY).skipped).toEqual(['NEW', 'NONE']);
    expect(listMoves({ X: from(A) }, SPY)).toBeNull();
    expect(listMoves({ X: from(A), Y: from(B) }, null)).toBeNull();
  });
  it('never claims less than one bet', () => {
    expect(betsText({ bets: 1 })).toBe('about 1 separate bet');
    expect(betsText({ bets: 3 })).toBe('about 3 separate bets');
  });
});

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  computeScore,
  saveBadges,
  scoreTicker,
  stableBadge,
  scoreNewsHeadlines,
  setMarketContext,
  generateThesis,
  getDaysToEarnings,
  getBadgeStyle,
  computeScoreZScore,
  storeScoreSnapshot,
  getScoreHistory,
  getScoreVelocity,
  storeSectorMomentumSnapshot,
  getSectorMomentumHistory,
  computeSectorMomentum,
} from '../src/lib/scoring.js';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeTicker({
  price = 100,
  dp = 1,
  ema50 = null,
  ema200 = null,
  pe = null,
  epsGrowth = null,
  rsi = null,
  macd = null,
  macdCrossover = null,
  adx = null,
  stochK = null,
  stochCross = null,
  high52 = null,
  low52 = null,
  sectorMomentum = null,
  news = null,
} = {}) {
  return {
    quote: { data: { c: price, dp } },
    metrics: {
      data: {
        metric: {
          ...(ema50   != null && { '50DayMovingAverage':  ema50 }),
          ...(ema200  != null && { '200DayMovingAverage': ema200 }),
          ...(pe      != null && { peNormalizedAnnual: pe }),
          ...(epsGrowth != null && { epsGrowthTTMYoy: epsGrowth }),
          ...(high52  != null && { '52WeekHigh': high52 }),
          ...(low52   != null && { '52WeekLow':  low52 }),
        },
      },
    },
    news: news ?? null,
    sectorMomentum,
    indicators: {
      rsi,
      macd: macd ? { histogram: macd.histogram, macd: macd.macd, signal: macd.signal } : null,
      macdCrossover,
      adx,
      stochK,
      stochCross,
    },
  };
}

// localStorage mock
const store = {};
const localStorageMock = {
  getItem: vi.fn(k => store[k] ?? null),
  setItem: vi.fn((k, v) => { store[k] = v; }),
  removeItem: vi.fn(k => { delete store[k]; }),
  clear: vi.fn(() => { Object.keys(store).forEach(k => delete store[k]); }),
};
vi.stubGlobal('localStorage', localStorageMock);

beforeEach(() => {
  localStorageMock.clear();
  setMarketContext(null);
});

// ─── scoreNewsHeadlines ───────────────────────────────────────────────────────

describe('scoreNewsHeadlines', () => {
  it('returns null with no news', () => {
    expect(scoreNewsHeadlines(null)).toBeNull();
    expect(scoreNewsHeadlines({ data: [] })).toBeNull();
  });

  it('returns 0.5 for neutral headlines', () => {
    const news = { data: [{ headline: 'Company holds annual meeting', summary: '' }] };
    const result = scoreNewsHeadlines(news);
    expect(result).toBeCloseTo(0.5, 5); // score=0, (0+3)/6 = 0.5
  });

  it('returns a high value for bullish headlines', () => {
    const news = {
      data: [
        { headline: 'Company beats earnings, raises guidance, record profit', summary: 'strong growth rally' },
        { headline: 'Stock upgrade by analysts, outperform rating', summary: 'positive boost' },
      ],
    };
    const result = scoreNewsHeadlines(news);
    expect(result).toBeGreaterThan(0.5);
  });

  it('ignores words embedded inside longer words', () => {
    // "executive" contains "cut", "Armstrong" contains "strong", "brisk"
    // contains "risk" — substring matching scored all three.
    const news = { data: [{ headline: 'Chief executive Armstrong reports brisk quarter', summary: '' }] };
    expect(scoreNewsHeadlines(news)).toBeCloseTo(0.5, 5);
  });

  it('returns a low value for bearish headlines', () => {
    const news = {
      data: [
        { headline: 'Company misses earnings, cuts forecast', summary: 'warning layoffs' },
        { headline: 'Downgraded to sell on weak growth concerns', summary: 'negative risk' },
      ],
    };
    const result = scoreNewsHeadlines(news);
    expect(result).toBeLessThan(0.5);
  });

  it('clamps output to [0, 1]', () => {
    // Six items of extreme bullish/bearish words
    const bullish = { data: Array(5).fill({ headline: 'beat raised upgrade buy strong record growth profit surge rally bullish outperform exceed positive boost', summary: '' }) };
    const bearish = { data: Array(5).fill({ headline: 'miss cut downgrade sell weak loss decline fall drop bearish underperform warning risk negative layoffs', summary: '' }) };
    expect(scoreNewsHeadlines(bullish)).toBeLessThanOrEqual(1);
    expect(scoreNewsHeadlines(bearish)).toBeGreaterThanOrEqual(0);
  });

  it('only reads the first 5 headlines', () => {
    const news = {
      data: [
        ...Array(5).fill({ headline: 'beat strong growth', summary: '' }),
        { headline: 'miss cut sell weak', summary: '' }, // 6th — should be ignored
      ],
    };
    const resultWith6    = scoreNewsHeadlines(news);
    const resultWith5    = scoreNewsHeadlines({ data: news.data.slice(0, 5) });
    expect(resultWith6).toBe(resultWith5);
  });
});

// ─── computeScore — basic ────────────────────────────────────────────────────

describe('computeScore', () => {
  it('returns null score with no quote data', () => {
    const result = computeScore({});
    expect(result.score).toBeNull();
    expect(result.badge).toBe('NO_DATA');
  });

  it('a zero/missing price is no data, not a NEUTRAL 50', () => {
    for (const c of [0, null, undefined]) {
      const result = computeScore({ quote: { data: { c, dp: 0 } } });
      expect(result.score).toBeNull();
      expect(result.badge).toBe('NO_DATA');
    }
    expect(getBadgeStyle('NO_DATA').label).toBe('NO DATA');
  });

  it('score is always in [0, 100]', () => {
    const ticker = makeTicker({ price: 100, dp: 5, ema50: 80, pe: 20, epsGrowth: 25, rsi: 45 });
    const { score } = computeScore(ticker);
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('counts factors correctly', () => {
    // Provide: EMA50 (T1), MA200 (T2), 52w (T3), dp (T4), RSI (T5), PE, epsGrowth → data points
    const ticker = makeTicker({
      price: 100, dp: 1, ema50: 90, ema200: 80, high52: 120, low52: 60,
      pe: 20, epsGrowth: 15, rsi: 50,
    });
    const { factors, total } = computeScore(ticker);
    expect(factors).toBeGreaterThan(0);
    expect(total).toBeGreaterThan(factors); // total includes signals without data
  });

  // ── T1: EMA50 ──
  it('T1 — price well above EMA50 scores 1', () => {
    // price 100 vs ema50 90 → pct = 11.1% > 5 → v = 1
    const hi = computeScore(makeTicker({ price: 100, ema50: 90 }));
    const lo = computeScore(makeTicker({ price: 100, ema50: 115 }));
    expect(hi.technical).toBeGreaterThan(lo.technical);
  });

  // ── T5: RSI ──
  it('T5 — RSI < 30 (oversold) scores 1.0', () => {
    const oversold = makeTicker({ rsi: 25 });
    const overbought = makeTicker({ rsi: 75 });
    expect(computeScore(oversold).technical).toBeGreaterThan(computeScore(overbought).technical);
  });

  // ── T6: MACD ──
  it('T6 — bullish_cross scores 1.0, bearish_cross scores 0.0', () => {
    const bull = makeTicker({ macd: { histogram: 0.1, macd: 1, signal: 0.9 }, macdCrossover: 'bullish_cross' });
    const bear = makeTicker({ macd: { histogram: -0.1, macd: -1, signal: -0.9 }, macdCrossover: 'bearish_cross' });
    expect(computeScore(bull).technical).toBeGreaterThan(computeScore(bear).technical);
  });

  // ── T3: 52-week range ──
  it('T3 — a new high is not penalised; only the bottom of the range scores low', () => {
    const mid = makeTicker({ price: 160, high52: 200, low52: 100 });   // pos 0.6
    const atHigh = makeTicker({ price: 199, high52: 200, low52: 100 }); // pos 0.99
    const nearLow = makeTicker({ price: 110, high52: 200, low52: 100 }); // pos 0.1
    expect(computeScore(atHigh).technical).toBe(computeScore(mid).technical);
    expect(computeScore(nearLow).technical).toBeLessThan(computeScore(mid).technical);
  });

  it('T4 — 3-month RS vs SPY replaces the one-day move', () => {
    const leader = { ...makeTicker({ dp: -4 }), rs: { rs3m: 15 } };
    const laggard = { ...makeTicker({ dp: 4 }), rs: { rs3m: -15 } };
    expect(computeScore(leader).technical).toBeGreaterThan(computeScore(laggard).technical);
  });

  it('T5 — RSI ≥ 70 is neutral, not a sell signal', () => {
    // 0.5 vs 0.55 at RSI 50 — within a point; it used to be 0.25, a 6-point hit
    const diff = computeScore(makeTicker({ rsi: 50 })).technical - computeScore(makeTicker({ rsi: 75 })).technical;
    expect(Math.abs(diff)).toBeLessThanOrEqual(1);
  });

  // ── F1: PEG first, P/E fallback ──
  it('F1 — uses PEG when growth is positive: a 30× P/E growing 30% scores like a bargain', () => {
    // PEG 1 → 1.0, EPS growth 30 → 1.0, no quality → neutral 0.5×2 → (1+1+1)/4
    expect(computeScore(makeTicker({ pe: 30, epsGrowth: 30 })).fundamental).toBeCloseTo(75, 0);
    // same P/E, growth 5 → PEG 6 → 0.15
    expect(computeScore(makeTicker({ pe: 30, epsGrowth: 5 })).fundamental).toBeLessThan(55);
  });

  // ── F3: Quality Score ──
  it('F3 — Quality Score counts double; insufficient data stays neutral', () => {
    const base = makeTicker({ pe: 20, epsGrowth: 10 });
    const strong = computeScore({ ...base, qualityScore: { total: 80, label: 'HIGH' } }).fundamental;
    const weak = computeScore({ ...base, qualityScore: { total: 30, label: 'LOW' } }).fundamental;
    const none = computeScore(base).fundamental;
    expect(strong - weak).toBeCloseTo((1 - 0.1) * 2 / 4 * 100, 5);
    expect(computeScore({ ...base, qualityScore: { total: 10, label: 'INSUFFICIENT_DATA' } }).fundamental).toBe(none);
  });

  // ── F1: P/E ──
  it('F1 — P/E 10–25 scores 1; P/E > 60 scores 0.15', () => {
    const fair = makeTicker({ pe: 20 });
    const expensive = makeTicker({ pe: 80 });
    expect(computeScore(fair).fundamental).toBeGreaterThan(computeScore(expensive).fundamental);
  });

  // ── F2: EPS growth ──
  it('F2 — EPS growth > 20% scores 1', () => {
    const high = makeTicker({ epsGrowth: 30 });
    const neg = makeTicker({ epsGrowth: -15 });
    expect(computeScore(high).fundamental).toBeGreaterThan(computeScore(neg).fundamental);
  });

  // ── Composite weights sum to 1 ──
  it('weights sum to 1.0 in normal regime', () => {
    const { weights } = computeScore(makeTicker());
    expect(weights.tech + weights.fund + weights.sent).toBeCloseTo(1.0, 5);
  });

  // ── Badge thresholds ──
  it('badge reflects score thresholds', () => {
    // Override by injecting predictable full-data ticker
    const highTicker = makeTicker({ price: 100, dp: 5, ema50: 80, ema200: 70, rsi: 35, pe: 20, epsGrowth: 30, high52: 110, low52: 70 });
    const { badge, score } = computeScore(highTicker);
    if (score >= 72) expect(badge).toBe('STRONG_LONG');
    else if (score >= 58) expect(badge).toBe('LEAN_LONG');
    else if (score >= 42) expect(badge).toBe('NEUTRAL');
    else if (score >= 28) expect(badge).toBe('LEAN_SHORT');
    else expect(badge).toBe('STRONG_SHORT');
  });

  // ── Regime weights ──
  it('VIX > 35 shifts fund weight to 68%', () => {
    const ticker = makeTicker({ price: 100 });
    const { weights } = computeScore(ticker, { vixPrice: 40 });
    expect(weights.fund).toBeCloseTo(0.68, 5);
    expect(weights.tech).toBeCloseTo(0.22, 5);
  });

  it('VIX > 25 shifts fund weight to 62%', () => {
    const { weights } = computeScore(makeTicker(), { vixPrice: 30 });
    expect(weights.fund).toBeCloseTo(0.62, 5);
  });

  it('normal VIX uses default 35/55/10 weights — fundamentals lead, sentiment is minor', () => {
    const { weights } = computeScore(makeTicker(), { vixPrice: 15 });
    expect(weights.tech).toBeCloseTo(0.35, 5);
    expect(weights.fund).toBeCloseTo(0.55, 5);
    expect(weights.sent).toBeCloseTo(0.10, 5);
  });

  // ── SPY downtrend penalty ──
  it('SPY downtrend pulls LONG score 20% toward 50', () => {
    // Use a ticker that will give a score > 50 without penalty
    const ticker = makeTicker({ price: 100, dp: 3, ema50: 80, ema200: 75, pe: 20, epsGrowth: 25 });
    const noFear  = computeScore(ticker, { spyDowntrend: false });
    const penalty = computeScore(ticker, { spyDowntrend: true });

    if (noFear.score > 50) {
      const expected = Math.round(noFear.score - (noFear.score - 50) * 0.20);
      expect(penalty.score).toBe(expected);
      expect(penalty.spyPenaltyApplied).toBe(true);
    } else {
      // Score <= 50 — penalty doesn't apply
      expect(penalty.score).toBe(noFear.score);
    }
  });

  it('SPY downtrend does NOT penalise SHORT scores (<= 50)', () => {
    const ticker = makeTicker({ price: 100, dp: -5, ema50: 120, pe: 80, epsGrowth: -20 });
    const result = computeScore(ticker, { spyDowntrend: true });
    expect(result.spyPenaltyApplied).toBe(false);
  });

  // ── Fear & Greed modifier ──
  it('fear does not penalise LONG scores — on this horizon it is opportunity', () => {
    const ticker = makeTicker({ price: 100, dp: 3, ema50: 80, pe: 20, epsGrowth: 25 });
    const neutral = computeScore(ticker, { fearGreedValue: 50 });
    expect(neutral.score).toBeGreaterThan(50);
    expect(computeScore(ticker, { fearGreedValue: 20 }).score).toBe(neutral.score);
    expect(computeScore(ticker, { fearGreedValue: 30 }).score).toBe(neutral.score);
  });

  it('extreme greed (F&G > 75) trims LONG scores by 2, never below 50', () => {
    const ticker = makeTicker({ price: 100, dp: 3, ema50: 80, pe: 20, epsGrowth: 25 });
    const neutral = computeScore(ticker, { fearGreedValue: 50 });
    expect(computeScore(ticker, { fearGreedValue: 80 }).score).toBe(Math.max(50, neutral.score - 2));
  });

  // ── Conviction ──
  it('conviction is 0–100 when signals are present', () => {
    const ticker = makeTicker({ price: 100, ema50: 90, rsi: 35, pe: 20 });
    const { conviction } = computeScore(ticker);
    expect(conviction).toBeGreaterThanOrEqual(0);
    expect(conviction).toBeLessThanOrEqual(100);
  });

  it('conviction label matches conviction value', () => {
    const ticker = makeTicker({ price: 100, ema50: 90, rsi: 35, pe: 20 });
    const { conviction, convictionLabel } = computeScore(ticker);
    if (conviction >= 75) expect(convictionLabel).toBe('HIGH');
    else if (conviction >= 55) expect(convictionLabel).toBe('MODERATE');
    else if (conviction >= 35) expect(convictionLabel).toBe('LOW');
    else expect(convictionLabel).toBe('MIXED');
  });
});

// ─── getBadgeStyle ────────────────────────────────────────────────────────────

describe('stable score label', () => {
  it('keeps the last label until the score is 3 points past the edge', () => {
    expect(stableBadge(72, null)).toBe('STRONG_LONG');
    expect(stableBadge(70, 'STRONG_LONG')).toBe('STRONG_LONG');
    expect(stableBadge(69, 'STRONG_LONG')).toBe('LEAN_LONG');
    expect(stableBadge(74, 'LEAN_LONG')).toBe('LEAN_LONG');
    expect(stableBadge(75, 'LEAN_LONG')).toBe('STRONG_LONG');
    expect(stableBadge(30, 'STRONG_LONG')).toBe('LEAN_SHORT'); // a big move lands in the right band at once
    expect(stableBadge(50, 'BLOCKED')).toBe('NEUTRAL');
  });

  it('remembers labels, keeps one without a score and drops removed symbols', () => {
    saveBadges({ AAA: 72, BBB: 60, CCC: 50 });
    saveBadges({ AAA: 70, BBB: null });
    expect(JSON.parse(localStorage.getItem('scoreBadges'))).toEqual({ AAA: 'STRONG_LONG', BBB: 'LEAN_LONG' });
    expect(scoreTicker('AAA', null).badge).toBe('NO_DATA');
  });
});

describe('getBadgeStyle', () => {
  it('returns correct labels', () => {
    expect(getBadgeStyle('STRONG_LONG').label).toBe('STRONG');
    expect(getBadgeStyle('LEAN_LONG').label).toBe('GOOD');
    expect(getBadgeStyle('NEUTRAL').label).toBe('NEUTRAL');
    expect(getBadgeStyle('LEAN_SHORT').label).toBe('WEAK');
    expect(getBadgeStyle('STRONG_SHORT').label).toBe('VERY WEAK');
    expect(getBadgeStyle('BLOCKED').label).toBe('BLOCKED');
  });

  it('returns fallback for unknown badge', () => {
    expect(getBadgeStyle('UNKNOWN').label).toBe('—');
  });
});

// ─── getDaysToEarnings ───────────────────────────────────────────────────────

describe('getDaysToEarnings', () => {
  it('returns null when no data', () => {
    expect(getDaysToEarnings(null)).toBeNull();
    expect(getDaysToEarnings({ data: { earningsCalendar: [] } })).toBeNull();
  });

  it('returns correct days for a future date', () => {
    const future = new Date();
    future.setDate(future.getDate() + 10);
    const dateStr = future.toISOString().split('T')[0];
    const result = getDaysToEarnings({ data: { earningsCalendar: [{ date: dateStr }] } });
    expect(result).toBeGreaterThanOrEqual(9);
    expect(result).toBeLessThanOrEqual(11);
  });

  it('returns 0 or 1 for today (UTC vs local timezone offset)', () => {
    // Date strings are parsed as UTC midnight; local midnight may be behind UTC,
    // causing Math.ceil to return 1 instead of 0. Both are valid.
    const today = new Date().toISOString().split('T')[0];
    const result = getDaysToEarnings({ data: { earningsCalendar: [{ date: today }] } });
    expect(result).toBeGreaterThanOrEqual(0);
    expect(result).toBeLessThanOrEqual(1);
  });

  it('skips past dates', () => {
    const past   = new Date(); past.setDate(past.getDate() - 5);
    const future = new Date(); future.setDate(future.getDate() + 7);
    const earnings = {
      data: {
        earningsCalendar: [
          { date: past.toISOString().split('T')[0] },
          { date: future.toISOString().split('T')[0] },
        ],
      },
    };
    const result = getDaysToEarnings(earnings);
    expect(result).toBeGreaterThanOrEqual(6);
    expect(result).toBeLessThanOrEqual(8);
  });
});

// ─── Score history (localStorage-backed) ────────────────────────────────────

describe('storeScoreSnapshot / getScoreHistory / getScoreVelocity', () => {
  it('stores and retrieves a score', () => {
    storeScoreSnapshot('AAPL', 65);
    const history = getScoreHistory('AAPL');
    expect(history.length).toBe(1);
    expect(history[0].score).toBe(65);
  });

  it('does not store null score', () => {
    storeScoreSnapshot('AAPL', null);
    expect(getScoreHistory('AAPL').length).toBe(0);
  });

  it('does not add duplicate within 1 hour', () => {
    storeScoreSnapshot('AAPL', 60);
    storeScoreSnapshot('AAPL', 61); // within 1h of last
    const history = getScoreHistory('AAPL');
    expect(history.length).toBe(1);
  });

  it('getScoreVelocity returns null with no history', () => {
    expect(getScoreVelocity('MSFT')).toBeNull();
  });

  it('getScoreVelocity returns flat with 1 snapshot', () => {
    storeScoreSnapshot('TSLA', 55);
    expect(getScoreVelocity('TSLA')).toEqual({ delta: 0, direction: 'flat' });
  });

  it('computeScoreZScore returns null with fewer than 5 snapshots', () => {
    storeScoreSnapshot('NVDA', 60);
    storeScoreSnapshot('NVDA', 62);
    expect(computeScoreZScore('NVDA')).toBeNull();
  });

  it('keeps snapshots inside the 90-day window and drops older ones', () => {
    const now = Date.now();
    const day = 86400000;
    localStorage.setItem('sv_AMD', JSON.stringify([
      { score: 10, ts: now - 95 * day }, // outside window
      { score: 20, ts: now - 60 * day },
      { score: 30, ts: now - 30 * day },
      { score: 40, ts: now - 10 * day },
      { score: 50, ts: now - 2 * day },
    ]));
    storeScoreSnapshot('AMD', 60);
    const history = getScoreHistory('AMD', 90);
    expect(history.map(e => e.score)).toEqual([20, 30, 40, 50, 60]);
    expect(computeScoreZScore('AMD')).not.toBeNull();
  });
});

// ─── generateThesis ──────────────────────────────────────────────────────────

describe('generateThesis', () => {
  it('returns null with no quote data', () => {
    expect(generateThesis({}, null)).toBeNull();
    expect(generateThesis(null, null)).toBeNull();
  });

  it('returns { bulls, bears, warnings } structure', () => {
    const ticker = makeTicker({ price: 100, ema50: 90, ema200: 80, pe: 20, epsGrowth: 25 });
    const score  = computeScore(ticker);
    const thesis = generateThesis(ticker, score);
    expect(thesis).toHaveProperty('bulls');
    expect(thesis).toHaveProperty('bears');
    expect(thesis).toHaveProperty('warnings');
    expect(Array.isArray(thesis.bulls)).toBe(true);
    expect(Array.isArray(thesis.bears)).toBe(true);
  });

  it('bulls has a positive EMA50 note when price is above', () => {
    const ticker = makeTicker({ price: 110, ema50: 100 }); // 10% above
    const thesis = generateThesis(ticker, computeScore(ticker));
    const hasBull = thesis.bulls.some(b => b.includes('EMA50'));
    expect(hasBull).toBe(true);
  });

  it('bears has a negative EMA50 note when price is below', () => {
    const ticker = makeTicker({ price: 90, ema50: 100 }); // 10% below
    const thesis = generateThesis(ticker, computeScore(ticker));
    const hasBear = thesis.bears.some(b => b.includes('EMA50'));
    expect(hasBear).toBe(true);
  });

  it('does not warn about earnings proximity — trade windows were removed (v0.30)', () => {
    const soon = new Date(); soon.setDate(soon.getDate() + 7);
    const ticker = {
      ...makeTicker({ price: 100 }),
      earnings: { data: { earningsCalendar: [{ date: soon.toISOString().split('T')[0] }] } },
    };
    const thesis = generateThesis(ticker, computeScore(ticker));
    expect(thesis.warnings.some(w => /earnings|trade window/i.test(w))).toBe(false);
  });
});

// ─── sectorMomentum scoring + thesis ──────────────────────────────────────────

describe('computeScore — sectorMomentum signal', () => {
  it('scores higher sentiment for stronger positive momentum', () => {
    const strong = makeTicker({ sectorMomentum: 4 });
    const weak   = makeTicker({ sectorMomentum: -4 });
    expect(computeScore(strong).sentiment).toBeGreaterThan(computeScore(weak).sentiment);
  });

  it('treats missing sectorMomentum as neutral (0.5), same as an in-range value of 0', () => {
    const withNull = makeTicker({ sectorMomentum: null });
    const neutral  = makeTicker({ sectorMomentum: 0 }); // strictly inside (-1, 1] → maps to 0.5
    expect(computeScore(withNull).sentiment).toBeCloseTo(computeScore(neutral).sentiment, 5);
  });
});

describe('generateThesis — sector momentum bullets', () => {
  it('adds a bullish bullet with the numeric value for positive momentum', () => {
    const ticker = makeTicker({ price: 100, sectorMomentum: 2.3 });
    const thesis = generateThesis(ticker, computeScore(ticker));
    expect(thesis.bulls.some(b => b.includes('+2.3%'))).toBe(true);
  });

  it('adds a bearish bullet with the numeric value for negative momentum', () => {
    const ticker = makeTicker({ price: 100, sectorMomentum: -4.1 });
    const thesis = generateThesis(ticker, computeScore(ticker));
    expect(thesis.bears.some(b => b.includes('-4.1%'))).toBe(true);
  });

  it('adds no sector-momentum bullet when the value is null', () => {
    const ticker = makeTicker({ price: 100, sectorMomentum: null });
    const thesis = generateThesis(ticker, computeScore(ticker));
    expect(thesis.bulls.some(b => b.includes('Sector momentum'))).toBe(false);
    expect(thesis.bears.some(b => b.includes('Sector momentum'))).toBe(false);
  });
});

// ─── Sector momentum ──────────────────────────────────────────────────────────

describe('storeSectorMomentumSnapshot / getSectorMomentumHistory', () => {
  beforeEach(() => localStorage.clear());

  it('stores a snapshot and reads it back', () => {
    storeSectorMomentumSnapshot('XLK', 1.5);
    const history = getSectorMomentumHistory('XLK');
    expect(history).toHaveLength(1);
    expect(history[0].dp).toBe(1.5);
    expect(typeof history[0].ts).toBe('number');
  });

  it('keeps one sample per trading day — a later reading of the same day replaces it', () => {
    storeSectorMomentumSnapshot('XLK', 1.5);
    storeSectorMomentumSnapshot('XLK', 2.0);
    const history = getSectorMomentumHistory('XLK');
    expect(history).toHaveLength(1);
    expect(history[0].dp).toBe(2.0);
  });

  it('keys the day on the quote timestamp, not the wall clock (snapshot reloads)', () => {
    const oct17 = Date.UTC(2026, 9, 17, 20) / 1000, oct19 = Date.UTC(2026, 9, 19, 20) / 1000;
    storeSectorMomentumSnapshot('XLK', 0.5, oct17);
    storeSectorMomentumSnapshot('XLK', -0.3, oct19);
    storeSectorMomentumSnapshot('XLK', -0.3, oct19); // same snapshot re-read hours later
    storeSectorMomentumSnapshot('XLK', -0.3, oct19);
    expect(getSectorMomentumHistory('XLK').map(h => h.dp)).toEqual([0.5, -0.3]);
  });

  it('trims to the trailing 10 entries', () => {
    for (let i = 0; i < 15; i++) {
      localStorage.setItem('sm_XLK', JSON.stringify(
        [...JSON.parse(localStorage.getItem('sm_XLK') || '[]'), { dp: i, ts: Date.now() - (15 - i) * 3600000 * 2 }]
      ));
    }
    storeSectorMomentumSnapshot('XLK', 99);
    const history = getSectorMomentumHistory('XLK');
    expect(history.length).toBeLessThanOrEqual(10);
    expect(history[history.length - 1].dp).toBe(99);
  });

  it('returns an empty array when nothing is stored', () => {
    expect(getSectorMomentumHistory('XLF')).toEqual([]);
  });

  it('ignores non-finite dp values', () => {
    storeSectorMomentumSnapshot('XLK', NaN);
    storeSectorMomentumSnapshot('XLK', undefined);
    expect(getSectorMomentumHistory('XLK')).toEqual([]);
  });
});

describe('computeSectorMomentum', () => {
  it('falls back to today\'s dp when fewer than 3 snapshots exist (cold start)', () => {
    expect(computeSectorMomentum([], 2.5)).toBe(2.5);
    expect(computeSectorMomentum([{ dp: 1 }, { dp: 2 }], 2.5)).toBe(2.5);
  });

  it('returns null when there is no history and no today value', () => {
    expect(computeSectorMomentum([], null)).toBeNull();
  });

  it('averages the window once at least 3 snapshots exist', () => {
    const history = [{ dp: 1 }, { dp: 2 }, { dp: 3 }];
    expect(computeSectorMomentum(history, 99)).toBe(2); // average of 1,2,3 — ignores todayDp once warm
  });

  it('filters out non-finite entries before averaging', () => {
    const history = [{ dp: 1 }, { dp: NaN }, { dp: 2 }, { dp: 3 }];
    expect(computeSectorMomentum(history, 99)).toBe(2);
  });
});

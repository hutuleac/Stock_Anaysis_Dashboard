import { describe, it, expect } from 'vitest';
import { buildStockSnapshot, buildPrompt, buildWatchlistPrompt, DEFAULT_TEMPLATES } from '../src/lib/export.js';
import { tickerSetups } from '../src/lib/radar.js';

// Rich ticker data object, mirroring tests/dip.test.js conventions.
function makeData(overrides = {}) {
  return {
    quote: { data: { c: 228.4, dp: 1.2 } },
    metrics: { data: { metric: {
      epsGrowthTTMYoy: 21, revenueGrowthTTMYoy: 12, netProfitMarginTTM: 9.8,
      peNormalizedAnnual: 34, psTTM: 3.1, '52WeekHigh': 240, '52WeekLow': 150,
      dividendYieldIndicatedAnnual: 0.52,
    } } },
    indicators: {
      rsi: 61, rsiDirection: 'rising', rsiZScore: 0.4,
      macd: { macd: 2.1, signal: 1.8, histogram: 0.3 }, macdCrossover: 'bullish_cross',
      adx: 27, stochK: 72, stochD: 68, stochCross: null,
      bb: { upper: 235, lower: 210 }, atr: 4.2,
      ema20: 224, ema50: 218, ema200: 200, emaStack: 'BULL STACK',
      roc20: 6.2, roc60: 11.8, oversoldConfluence: false,
      obv: { obv: 500000, trend: 'rising' }, swingLows: [212, 205],
    },
    weekly: { atr: 8.4 },
    setups: {
      pullback: { score: 2, label: 'WEAK', readiness: 'WAIT', etaWeeks: null },
      momentum: { score: 7, label: 'STRONG', readiness: 'ACT', etaWeeks: 2 },
      meta: { wRsi: 58 },
    },
    rs: { rs1m: 2.1, rs3m: 5.4 },
    smartMoney: { data: { rec: { buyRatio: 0.78, deteriorating: false }, mspr3m: 12 } },
    earnings: null,
    ...overrides,
  };
}
const TICKER = { symbol: 'AMZN', name: 'Amazon.com', sector: 'Technology' };
const CTX = { vixPrice: 16, spyDowntrend: false, fearGreedValue: 62 };

describe('buildStockSnapshot', () => {
  it('renders all sections with full data', () => {
    const snap = buildStockSnapshot(TICKER, makeData(), CTX);
    for (const header of ['PRICE', 'DASHBOARD SCORE', 'TECHNICALS', 'SETUPS',
      'FUNDAMENTALS', 'REL. STRENGTH', 'SMART MONEY', 'DIP', 'MARKET CONTEXT', 'EARNINGS']) {
      expect(snap).toContain(header);
    }
    expect(snap).toContain('AMZN');
    expect(snap).toContain('Amazon.com');
    expect(snap).toContain('Technology');
  });

  it('labels RSI with the dashboard band names', () => {
    const bands = [[25, 'Oversold'], [35, 'Mild Oversold'], [50, 'Neutral'], [65, 'Extended'], [75, 'Overbought']];
    for (const [rsi, label] of bands) {
      const snap = buildStockSnapshot(TICKER, makeData({ indicators: { rsi } }), CTX);
      expect(snap).toContain(`RSI ${rsi} (${label},`); // direction follows the band label
    }
  });

  it('shows 52w range position from pct52wRange', () => {
    const snap = buildStockSnapshot(TICKER, makeData(), CTX);
    expect(snap).toContain('52w range position: 87%'); // (228.4-150)/(240-150) = 87.1 → 87
  });

  it('shows dividend yield in the FUNDAMENTALS line', () => {
    const snap = buildStockSnapshot(TICKER, makeData(), CTX);
    expect(snap).toContain('Div yield 0.52%');
  });

  it('shows n/a for dividend yield when the field is absent', () => {
    const snap = buildStockSnapshot(TICKER, makeData({
      metrics: { data: { metric: { peNormalizedAnnual: 34 } } },
    }), CTX);
    expect(snap).toContain('Div yield n/a');
  });

  it('labels Fear & Greed zone', () => {
    expect(buildStockSnapshot(TICKER, makeData(), CTX)).toContain('Fear&Greed 62 (Greed)');
    expect(buildStockSnapshot(TICKER, makeData(), { ...CTX, fearGreedValue: 20 })).toContain('Fear&Greed 20 (Extreme Fear)');
  });

  it('reports SPY trend direction', () => {
    expect(buildStockSnapshot(TICKER, makeData(), CTX)).toContain('SPY uptrend');
    expect(buildStockSnapshot(TICKER, makeData(), { ...CTX, spyDowntrend: true })).toContain('SPY downtrend');
  });

  it('never throws and prints n/a on empty data', () => {
    const snap = buildStockSnapshot({ symbol: 'X' }, {}, null);
    expect(snap).toContain('X');
    expect(snap).toContain('n/a');
    expect(snap).not.toContain('undefined');
    expect(snap).not.toContain('NaN');
  });

  it('never throws on null data object', () => {
    const snap = buildStockSnapshot({ symbol: 'X' }, null, null);
    expect(snap).toContain('n/a');
  });

  it('includes earnings days when present', () => {
    // getDaysToEarnings parses earnings data; shape from Finnhub: { data: { earningsCalendar: [{date}] } }
    const future = new Date(Date.now() + 19 * 86400000).toISOString().slice(0, 10);
    const snap = buildStockSnapshot(TICKER, makeData({ earnings: { data: { earningsCalendar: [{ date: future }] } } }), CTX);
    expect(snap).toMatch(/EARNINGS: in \d+ days/);
  });

  it('includes both setup scores with readiness', () => {
    const snap = buildStockSnapshot(TICKER, makeData(), CTX);
    expect(snap).toContain('Pullback 2/10 (None)');
    expect(snap).toContain('Momentum 7/10 (Confirmed, ~2w)'); // etaWeeks 2 renders as ", ~2w"
  });
});

describe('buildPrompt', () => {
  it('substitutes all three placeholders', () => {
    const out = buildPrompt('T {{TICKER}} on {{DATE}}:\n{{DATA}}', 'SNAP', 'AMZN');
    expect(out).toContain('T AMZN on');
    expect(out).toContain('SNAP');
    expect(out).toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(out).not.toContain('{{');
  });

  it('substitutes repeated placeholders and leaves unknown ones', () => {
    const out = buildPrompt('{{TICKER}} {{TICKER}} {{UNKNOWN}}', 'S', 'NVDA');
    expect(out).toBe(`NVDA NVDA {{UNKNOWN}}`);
  });
});

describe('DEFAULT_TEMPLATES', () => {
  it('ships 4 templates, each with a {{DATA}} placeholder and unique id', () => {
    expect(DEFAULT_TEMPLATES.length).toBe(4);
    const ids = DEFAULT_TEMPLATES.map(t => t.id);
    expect(new Set(ids).size).toBe(4);
    expect(ids).toEqual(['deep-dive', 'trade-setup', 'risk-check', 'news-scan']);
    for (const t of DEFAULT_TEMPLATES) {
      expect(t.name.length).toBeGreaterThan(0);
      expect(t.body).toContain('{{DATA}}');
    }
  });
});

describe('v0.32 prompts', () => {
  it('snapshot carries the Long-Term line, n/a without data', () => {
    expect(buildStockSnapshot({ symbol: 'X' }, {}, {})).toMatch(/LONG-TERM: .*quality n\/a/);
    const s = buildStockSnapshot({ symbol: 'X' }, { qualityScore: { total: 72, label: 'GOOD' }, timingScore: { total: 40, label: 'WEAK' } }, {});
    expect(s).toContain('quality 72/100 (GOOD)');
    expect(s).toContain('timing 40/100 (WEAK)');
  });
  it('current defaults differ from legacy bodies, so the store upgrade is a real change', async () => {
    const { LEGACY_PROMPT_BODIES } = await import('../src/lib/legacyPrompts.js');
    expect(LEGACY_PROMPT_BODIES).toHaveLength(17); // 4 each: before v0.32, v0.32, v0.33, v0.34.3; Entry Plan of v0.37.1
    for (const t of DEFAULT_TEMPLATES) expect(LEGACY_PROMPT_BODIES).not.toContain(t.body);
  });
});

describe('watchlist + ETF prompts', () => {
  it('watchlist prompt has one line per ticker and survives empty data', async () => {
    const { buildWatchlistPrompt } = await import('../src/lib/export.js');
    const p = buildWatchlistPrompt([{ ticker: { symbol: 'AAA' }, data: {} }, { ticker: { symbol: 'BBB' }, data: null }], {});
    expect(p).toMatch(/^AAA: /m);
    expect(p).toMatch(/^BBB: /m);
    expect(p).not.toContain('{{');
  });
  it('ETF prompt names the proxy and survives missing signals', async () => {
    const { buildEtfPrompt } = await import('../src/lib/export.js');
    const p = buildEtfPrompt({ ucits: 'CSPX', proxy: 'SPY', ter: 0.07 }, null);
    expect(p).toContain('US proxy SPY');
    expect(p).toContain('TER 0.07%');
    expect(p).not.toContain('{{');
  });
  it('snapshot adds revenue, valuation and score-trend lines when data exists', () => {
    const d = { ...makeData(), revenueHistory: [{ year: 2024, revenue: 2e9, growthPct: 10 }, { year: 2025, revenue: 2.5e9, growthPct: 25 }] };
    const s = buildStockSnapshot({ symbol: 'X' }, d, {}, [{ score: 50, ts: Date.now() - 30 * 864e5 }]);
    expect(s).toContain('REVENUE (annual): 2024 $2.0B (+10%) → 2025 $2.5B (+25%)');
    expect(s).toMatch(/SCORE TREND: 50 → .* over 30 days/);
  });
});

describe('prompts agree with the dashboard', () => {
  // The radar lifts readiness one tier when AVWAP is reclaimed and POC is not below.
  const nudged = {
    setups: { pullback: { score: 6.1, readiness: 'SOON', components: [] }, momentum: { score: 1, readiness: 'WAIT', components: [] } },
    anchors: { avwap: { reclaimed: true }, poc: { position: 'above' } },
  };
  it('setup readiness is the one the table shows', () => {
    const data = makeData(nudged);
    expect(tickerSetups('AMZN', data).pullback.readiness).toBe('ACT');
    expect(buildStockSnapshot(TICKER, data, CTX)).toContain('Pullback 6.1/10 (Confirmed)');
    expect(buildWatchlistPrompt([{ ticker: TICKER, data }], CTX)).toContain('pullback 6.1/10 Confirmed');
  });
  it('the ranking prompt gives long-term status the market context', () => {
    const data = makeData({ timingScore: { total: 60, label: 'WATCH' }, qualityScore: { total: 80, label: 'HIGH' } });
    expect(buildWatchlistPrompt([{ ticker: TICKER, data }], CTX)).toContain('LT WATCHLIST');
    expect(buildWatchlistPrompt([{ ticker: TICKER, data }], { ...CTX, fearGreedValue: 20 })).toContain('LT WATCHLIST'); // fear alone moves nothing
    const both = makeData({ timingScore: { total: 75, label: 'STRONG' }, qualityScore: { total: 80, label: 'HIGH' } });
    expect(buildWatchlistPrompt([{ ticker: TICKER, data: both }], CTX)).toContain('LT QUALITY + TIMING');
    expect(buildWatchlistPrompt([{ ticker: TICKER, data: both }], { ...CTX, macro: { creditStress: 'STRESS' } })).toContain('LT CHECK QUALITY');
  });
});

describe('risk notes in the prompts', () => {
  // Median P/E 50, now 20: 60% below. Revenue also shrinking, so two notes apply.
  const pe = Array.from({ length: 20 }, (_, i) => ({ period: `20${21 + Math.floor(i / 4)}-0${(i % 4) * 3 + 1}-01`.replace('-010-', '-10-'), v: 50 }));
  const cheap = (metric = {}, extra = {}) => ({
    quote: { data: { c: 100 } },
    metrics: { data: { valuationHistory: { pe, ps: [] }, metric: { peTTM: 20, epsTTM: 5, epsGrowthTTMYoy: 30, revenueGrowthTTMYoy: 12, epsGrowthQuarterlyYoy: -8, revenueGrowthQuarterlyYoy: 4, ...metric } } },
    ...extra,
  });
  const falls = { from: '2006-12-26', years: 20, worst: { pct: 85, high: '2007-10-18', low: '2008-11-20', back: '2016-05-13' }, big: 9 };
  const line = (s, key) => s.split('\n').find(l => l.startsWith(key));

  it('snapshot carries every note that applies, not only the main one', () => {
    const s = line(buildStockSnapshot(TICKER, cheap({ revenueGrowthTTMYoy: -3 }), CTX), 'RISK NOTES');
    expect(s).toContain('Revenue is shrinking (down 3%');
    expect(s).toContain('Cheap, maybe for a reason (P/E 20.0, usually 50');
  });
  it('snapshot carries past falls and the latest quarter', () => {
    const s = buildStockSnapshot(TICKER, cheap({}, { pastFalls: falls }), CTX);
    expect(line(s, 'PAST FALLS')).toContain('−85% at worst (Oct 2007 to Nov 2008, back at its high after 8.6 years. 9 falls of 30%+ in 20 years)');
    expect(line(s, 'LATEST QUARTER')).toContain('EPS -8% · revenue +4%');
  });
  it('tells "nothing flagged" apart from "no data"', () => {
    expect(line(buildStockSnapshot(TICKER, cheap({ peTTM: 48 }), CTX), 'RISK NOTES')).toContain('none flagged');
    const empty = buildStockSnapshot({ symbol: 'X' }, null, null);
    expect(line(empty, 'RISK NOTES')).toBe('RISK NOTES: n/a');
    expect(line(empty, 'PAST FALLS')).toBe('PAST FALLS: n/a');
  });
  it('snapshot and ranking prompt carry the SPY comparison and how the list moves', () => {
    const d = cheap({}, { pastFalls: { ...falls, ret: { 1: 30 }, spy: { 1: 18 } } });
    expect(line(buildStockSnapshot(TICKER, d, CTX), 'AGAINST SPY')).toBe('AGAINST SPY: Ahead over 1 year (1 year +30% vs +18%. Prices only, no dividends)');
    expect(line(buildStockSnapshot({ symbol: 'X' }, null, null), 'AGAINST SPY')).toBe('AGAINST SPY: n/a');
    const moves = { count: 3, bets: 2, stocks: [{ symbol: 'Z', partner: 'X', corr: 0 }, { symbol: 'X', partner: 'Y', corr: 0.7 }, { symbol: 'Y', partner: 'X', corr: 0.7 }] };
    expect(line(buildWatchlistPrompt([{ ticker: TICKER, data: d }], CTX, moves), 'WHOLE LIST')).toContain('3 stocks act like about 2 separate bets');
    expect(line(buildWatchlistPrompt([{ ticker: TICKER, data: d }], CTX, moves), 'WHOLE LIST')).toContain('closest pairs: X-Y 0.70, X-Z 0.00');
  });
  it('every stock template asks for the notes to be checked', () => {
    for (const t of DEFAULT_TEMPLATES) expect(t.body).toContain('confirmed / not confirmed / unclear');
  });
  it('watchlist line names the risks and the worst fall', () => {
    const p = buildWatchlistPrompt([{ ticker: TICKER, data: cheap({}, { pastFalls: falls }) }, { ticker: { symbol: 'BBB' }, data: null }], CTX);
    expect(line(p, 'AMZN')).toContain('risks: Cheap, maybe for a reason · worst fall −85%');
    expect(line(p, 'BBB')).toContain('risks: n/a · worst fall n/a');
  });
});

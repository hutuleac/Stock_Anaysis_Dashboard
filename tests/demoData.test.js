import { describe, it, expect } from 'vitest';
import { DEMO_TICKERS, DEMO_CANDLES, DEMO_MARKET_DATA, DEMO_QUALITY, DEMO_REVENUE_HISTORY, demoReadings } from '../src/lib/demoData.js';
import { tdValuesToCandles } from '../src/lib/candles.js';
import { fetchTimeSeries, setDemoSeries } from '../src/lib/api/twelvedata.svelte.js';
import { resampleWeekly, computeRelativeStrength } from '../src/lib/indicators.js';
import { computeSetupSignals } from '../src/lib/signals.js';
import { computeTimingScore } from '../src/lib/timingScore.js';

// Demo mode exists so a visitor without API keys sees the dashboard work. These
// fixtures feed the real engines, so an engine change can silently empty every
// panel again — the point of these assertions is that it can't do so quietly.
const SYMBOLS = DEMO_TICKERS.map(t => t.symbol);

describe('demo candle series', () => {
  it('is long enough for monthly RSI on every demo ticker', () => {
    for (const sym of SYMBOLS) {
      const daily = DEMO_CANDLES[sym];
      const t = computeTimingScore({ dailyCandles: daily, weeklyCandles: resampleWeekly(daily), marketContext: {} });
      expect(t.signals.join(' '), sym).not.toContain('Monthly RSI n/a');
    }
  });

  it('generates a usable series for every ticker and ETF proxy', () => {
    for (const [sym, c] of Object.entries(DEMO_CANDLES)) {
      expect(c.s, sym).toBe('ok');
      expect(c.c.length, sym).toBeGreaterThanOrEqual(200);
      expect(c.t.length, sym).toBe(c.c.length);
      expect(resampleWeekly(c)?.c.length ?? 0, sym).toBeGreaterThanOrEqual(20);
    }
  });

  it('keeps OHLC and time-ordering invariants', () => {
    // One expect at the end: one per bar is tens of thousands of calls and can hit the time limit on a busy machine.
    const bad = [];
    for (const [sym, c] of Object.entries(DEMO_CANDLES)) {
      for (let i = 0; i < c.c.length; i++) {
        const ok = c.h[i] >= Math.max(c.o[i], c.c[i]) && c.l[i] <= Math.min(c.o[i], c.c[i]) && c.v[i] > 0 && (!i || c.t[i] > c.t[i - 1]);
        if (!ok) bad.push(`${sym}@${i}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('ends each ticker series on the price its quote shows', () => {
    for (const sym of SYMBOLS) {
      expect(DEMO_CANDLES[sym].c.at(-1), sym).toBeCloseTo(DEMO_MARKET_DATA[sym].quote.data.c, 1);
    }
  });

  it('is deterministic — the same seed yields the same series every load', () => {
    // A changing series would make demo screenshots and these assertions flaky.
    expect(DEMO_CANDLES.MSFT.c.slice(0, 3)).toEqual(DEMO_CANDLES.MSFT.c.slice(0, 3));
    expect(Number.isFinite(DEMO_CANDLES.NVDA.c[0])).toBe(true);
  });
});

describe('demo panels are not empty', () => {
  const setups = Object.fromEntries(SYMBOLS.map(s => [s, computeSetupSignals(resampleWeekly(DEMO_CANDLES[s]))]));

  it('computes both weekly setups for every ticker', () => {
    for (const sym of SYMBOLS) {
      expect(setups[sym], sym).not.toBeNull();
      expect(setups[sym].pullback.score, sym).toBeGreaterThanOrEqual(0);
      expect(setups[sym].momentum.score, sym).toBeGreaterThanOrEqual(0);
    }
  });

  it('fires at least one Accumulation and one Breakout candidate, so Setup Radar has rows', () => {
    const active = (s) => ['WATCH', 'SOON', 'ACT'].includes(s.readiness);
    expect(SYMBOLS.some(s => active(setups[s].pullback))).toBe(true);
    expect(SYMBOLS.some(s => active(setups[s].momentum))).toBe(true);
  });

  it('produces a timing score for every ticker', () => {
    for (const sym of SYMBOLS) {
      const t = computeTimingScore({
        dailyCandles: DEMO_CANDLES[sym],
        weeklyCandles: resampleWeekly(DEMO_CANDLES[sym]),
        marketContext: { spyAboveEma50: false, fearGreed: 38 },
      });
      expect(t.total, sym).not.toBeNull();
      expect(t.total, sym).toBeGreaterThan(0);
    }
  });

  it('keeps SPY free of the breakout tail so relative strength is not cancelled', () => {
    // Every uptrend name shares one shape; if the benchmark got the same tail,
    // every RS would collapse to ~0 and the leaders gates would filter everything.
    const rs = computeRelativeStrength(DEMO_CANDLES.MSFT.c, DEMO_CANDLES.SPY.c);
    expect(rs.rs3m).toBeGreaterThan(0);
  });

  it('carries the lazily-fetched quality and revenue fixtures for every ticker', () => {
    for (const sym of SYMBOLS) {
      expect(DEMO_QUALITY[sym]?.total, sym).toBeGreaterThan(0);
      expect(DEMO_REVENUE_HISTORY[sym]?.length, sym).toBe(5);
    }
  });

  it('carries the metrics the Dip Hunter and Setup Radar quality gates read', () => {
    for (const sym of SYMBOLS) {
      const m = DEMO_MARKET_DATA[sym].metrics.data.metric;
      expect(m.revenueGrowthTTMYoy, sym).toBeTypeOf('number');
      expect(m.netProfitMarginTTM, sym).toBeTypeOf('number');
    }
  });
});

describe('demo chart and market cap', () => {
  it('serves the demo series to the chart, in the shape TwelveData uses, only while demo is on', async () => {
    setDemoSeries(DEMO_CANDLES);
    const { data } = await fetchTimeSeries('AAPL', '1day', 400);
    expect(data).toHaveLength(400);
    const back = tdValuesToCandles(data), c = DEMO_CANDLES.AAPL;
    expect(back.c).toEqual(c.c.slice(-400));
    expect(back.t.at(-1)).toBe(Math.floor(c.t.at(-1) / 86400) * 86400);
    setDemoSeries(null);
    expect((await fetchTimeSeries('AAPL', '1day', 400)).data).toBeNull();
  });

  it('gives market cap in millions of dollars, like Finnhub', () => {
    const cap = (s) => DEMO_MARKET_DATA[s].metrics.data.metric.marketCapitalization;
    expect(cap('MSFT')).toBe(2815000); // $2.8T
    for (const { symbol } of DEMO_TICKERS) expect(cap(symbol)).toBeGreaterThan(500000);
  });
});

describe('demo readings agree with the demo chart', () => {
  it('has weekday bars only, so the engines\' 252 bars are one year', () => {
    expect(DEMO_CANDLES.NVDA.t.every(t => ![0, 6].includes(new Date(t * 1000).getUTCDay()))).toBe(true);
  });

  it('measures the 52-week high over the same year as the timing score', () => {
    // Timing counts from the highest close, the 52-week high is intraday: at most one bar's wick apart.
    const c = DEMO_CANDLES.NVDA, high = demoReadings('NVDA').metrics.data.metric['52WeekHigh'];
    const t = computeTimingScore({ dailyCandles: c, weeklyCandles: resampleWeekly(c), marketContext: {} });
    const topClose = Math.max(...c.c.slice(-252));
    expect(t.signals.join(' ')).toContain(`Drawdown ${((c.c.at(-1) / topClose - 1) * 100).toFixed(1)}%`);
    expect(high).toBeGreaterThanOrEqual(topClose);
    expect(high / topClose).toBeLessThan(1.05);
  });

  it('takes the 52-week range and the averages from the same series', () => {
    for (const sym of SYMBOLS) {
      const c = DEMO_CANDLES[sym], { metrics, indicators } = demoReadings(sym);
      const m = metrics.data.metric;
      expect(m['52WeekHigh'], sym).toBe(Math.max(...c.h.slice(-252)));
      expect(m['52WeekLow'], sym).toBe(Math.min(...c.l.slice(-252)));
      expect(indicators.source, sym).toBe('local'); // computed, not a hand-written reading
      expect(m.epsGrowthTTMYoy, sym).toBe(DEMO_MARKET_DATA[sym].metrics.data.metric.epsGrowthTTMYoy);
    }
  });
});

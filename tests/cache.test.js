import { describe, it, expect, beforeEach, vi } from 'vitest';

// ── localStorage mock ────────────────────────────────────────────────────────
// Map-backed so it supports key(i)/length (needed by the prune + evict loops),
// with an optional quota cap that throws QuotaExceededError like real browsers.
function makeStorage(quotaBytes = Infinity) {
  const store = new Map();
  const size = () => [...store].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {
    get length() { return store.size; },
    key(i) { return [...store.keys()][i] ?? null; },
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); },
    setItem(k, v) {
      const projected = size() - (store.get(k)?.length ?? 0) + k.length + v.length;
      if (projected > quotaBytes) {
        const err = new Error('quota'); err.name = 'QuotaExceededError'; throw err;
      }
      store.set(k, String(v));
    },
  };
}

vi.stubGlobal('localStorage', makeStorage());

const NOW = Date.now();
const entry = (data, ageMs = 0) => JSON.stringify({ data, ts: NOW - ageMs });

// Imported after the stub is in place (finnhub reads localStorage at module load).
const { clearApiCache, pruneOrphanedCache, evictStaleCache, parseFearGreed, setNetworkEnabled, fetchMarketContext } = await import('../src/lib/api/finnhub.svelte.js');

beforeEach(() => { localStorage.clear(); });

describe('clearApiCache', () => {
  it('clears what the APIs can give back, never what the person made', () => {
    const cache = ['fh_quote_AAPL', 'td_ts_1day_AAPL_1day_400', 'td_falls_AAPL', 'fred_DGS10', 'dashboard_supplement', 'dashboard_snapshot'];
    const own = ['watchlist', 'watchlist_defaults', 'etfList', 'promptTemplates', 'promptDefault', 'chart_drawings_AAPL', 'note_AAPL', 'notifyEnabled', 'autoRefreshInterval',
      'finnhub_api_key', 'twelvedata_api_key', 'fred_api_key', 'sv_AAPL', 'sm_XLK', 'companyLog', 'scoreBadges', 'listLog', 'lastRefreshed'];
    for (const k of [...cache, ...own]) localStorage.setItem(k, 'x');
    expect(clearApiCache()).toBe(cache.length);
    for (const k of cache) expect(localStorage.getItem(k)).toBeNull();
    for (const k of own) expect(localStorage.getItem(k)).toBe('x');
  });
});

describe('pruneOrphanedCache', () => {
  it('drops leftovers of removed features and daily prices saved at an older length', () => {
    for (const k of ['td_ts_1day_AAPL_1day_250', 'td_tdquote_AAPL', 'notifySeen', 'td_ts_1day_AAPL_1day_400', 'td_ts_1h_AAPL_1h_120', 'papertrades', 'note_AAPL']) localStorage.setItem(k, entry([1]));
    expect(pruneOrphanedCache(['AAPL'])).toBe(3);
    for (const k of ['td_ts_1day_AAPL_1day_400', 'td_ts_1h_AAPL_1h_120', 'papertrades', 'note_AAPL']) expect(localStorage.getItem(k)).not.toBeNull();
  });

  it('removes per-symbol caches for untracked symbols, keeps tracked ones', () => {
    localStorage.setItem('td_ts_1day_AAPL_1day_400', entry([1]));
    localStorage.setItem('fh_fundamentals_TSLA', entry({ x: 1 }));
    localStorage.setItem('fh_quote_MSFT', entry({ c: 1 }));

    const removed = pruneOrphanedCache(['AAPL']); // TSLA + MSFT dropped from watchlist

    expect(localStorage.getItem('td_ts_1day_AAPL_1day_400')).not.toBeNull();
    expect(localStorage.getItem('fh_fundamentals_TSLA')).toBeNull();
    expect(localStorage.getItem('fh_quote_MSFT')).toBeNull();
    expect(removed).toBe(2);
  });

  it('prunes the lazy expand-row caches (financials, earnings history, profile) too', () => {
    localStorage.setItem('fh_financials_TSLA', entry({ data: [] }));
    localStorage.setItem('fh_earnings_hist_TSLA', entry([]));
    localStorage.setItem('fh_profile_TSLA', entry({}));
    localStorage.setItem('fh_financials_AAPL', entry({ data: [] }));

    expect(pruneOrphanedCache(['AAPL'])).toBe(3);
    expect(localStorage.getItem('fh_financials_AAPL')).not.toBeNull();
  });

  it('prunes frozen sv_ score history for removed symbols but keeps tracked ones', () => {
    localStorage.setItem('sv_AAPL', entry([{ score: 60, ts: NOW }]));
    localStorage.setItem('sv_TSLA', entry([{ score: 40, ts: NOW }]));

    pruneOrphanedCache(['AAPL']);

    expect(localStorage.getItem('sv_AAPL')).not.toBeNull();
    expect(localStorage.getItem('sv_TSLA')).toBeNull();
  });

  it('never touches macro / notes / watchlist / api-key keys', () => {
    localStorage.setItem('fh_feargreed', entry({ score: 50 }));
    localStorage.setItem('fred_cpi', entry({ v: 3 }));
    localStorage.setItem('watchlist', JSON.stringify(['AAPL']));
    localStorage.setItem('finnhub_api_key', 'secret');

    pruneOrphanedCache([]); // empty watchlist — nothing tracked

    expect(localStorage.getItem('fh_feargreed')).not.toBeNull();
    expect(localStorage.getItem('fred_cpi')).not.toBeNull();
    expect(localStorage.getItem('watchlist')).not.toBeNull();
    expect(localStorage.getItem('finnhub_api_key')).not.toBeNull();
  });

  it('keeps sector ETF quotes — market-wide, not watchlist symbols', () => {
    localStorage.setItem('fh_quote_XLK', entry({ c: 1, dp: 0.4 }));
    localStorage.setItem('fh_quote_XLRE', entry({ c: 1, dp: -0.2 }));

    pruneOrphanedCache(['AAPL']);

    expect(localStorage.getItem('fh_quote_XLK')).not.toBeNull();
    expect(localStorage.getItem('fh_quote_XLRE')).not.toBeNull();
  });
});

describe('offline (snapshot) market context', () => {
  it('makes no network calls and serves the cached F&G / BTC', async () => {
    const realFetch = globalThis.fetch, fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy;
    localStorage.setItem('fh_feargreed_market', entry({ score: 46 }, 5 * 3600e3)); // past its 1h TTL
    localStorage.setItem('fh_btc_market', entry({ price: 1, dp: 2 }, 5 * 3600e3));
    setNetworkEnabled(false);
    try {
      const ctx = await fetchMarketContext();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(ctx.fearGreed.data.score).toBe(46);
      expect(ctx.btc.data.dp).toBe(2);
    } finally {
      setNetworkEnabled(true);
      globalThis.fetch = realFetch;
    }
  });
});

describe('evictStaleCache', () => {
  it('deletes entries past their TTL and keeps fresh ones', () => {
    localStorage.setItem('td_ts_1day_AAPL_1day_400', entry([1], 2 * 86400_000)); // 2d old, ttl 24h → stale
    localStorage.setItem('fh_fundamentals_AAPL', entry({ x: 1 }, 3600_000));      // 1h old, ttl 7d → fresh
    localStorage.setItem('fh_quote_AAPL', entry({ c: 1 }, 2 * 3600_000));         // 2h old, grace 1h → stale

    const freed = evictStaleCache();

    expect(freed).toBe(2);
    expect(localStorage.getItem('td_ts_1day_AAPL_1day_400')).toBeNull();
    expect(localStorage.getItem('fh_quote_AAPL')).toBeNull();
    expect(localStorage.getItem('fh_fundamentals_AAPL')).not.toBeNull();
  });

  it('removes unparseable / ts-less junk entries under a cache prefix', () => {
    localStorage.setItem('fh_news_AAPL', 'not json');
    localStorage.setItem('fh_earnings_AAPL', JSON.stringify({ data: 1 })); // no ts

    expect(evictStaleCache()).toBe(2);
    expect(localStorage.getItem('fh_news_AAPL')).toBeNull();
    expect(localStorage.getItem('fh_earnings_AAPL')).toBeNull();
  });

  it('leaves non-cache keys alone', () => {
    localStorage.setItem('watchlist', JSON.stringify(['AAPL']));
    localStorage.setItem('finnhub_api_key', 'secret');
    expect(evictStaleCache()).toBe(0);
    expect(localStorage.getItem('watchlist')).not.toBeNull();
  });
});

// NOTE: writeCache is module-private, so this exercises the self-heal *primitive*
// (eviction frees room so a retry fits) against a quota-capped store — not the
// writeCache retry composition itself, which is verified by inspection.
describe('quota eviction frees room for a retry', () => {
  it('evicting a stale entry lets a previously-failing write succeed', () => {
    // Small quota. Seed with a stale big entry, then a fresh write that would
    // overflow — eviction of the stale one must free room for the retry.
    const capped = makeStorage(400);
    vi.stubGlobal('localStorage', capped);

    // Stale (2d old) td series occupying most of the quota.
    capped.setItem('td_ts_1day_OLD_1day_250', entry('x'.repeat(300), 2 * 86400_000));
    // A fresh fundamentals write that won't fit until the stale one is evicted.
    // Route it through writeCache by importing a fetcher path is heavy; instead
    // assert the primitive: eviction frees the stale key so a retry fits.
    let threw = false;
    try { capped.setItem('fh_fundamentals_NEW', entry('y'.repeat(300))); }
    catch { threw = true; }
    expect(threw).toBe(true);            // confirms the store is genuinely full

    const freed = evictStaleCache();     // self-heal step
    expect(freed).toBe(1);
    // Retry now succeeds.
    expect(() => capped.setItem('fh_fundamentals_NEW', entry('y'.repeat(300)))).not.toThrow();

    vi.stubGlobal('localStorage', makeStorage()); // restore for other suites
  });
});

describe('parseFearGreed', () => {
  it('keeps history + the 7 sub-indicators from the CNN payload', () => {
    const fg = parseFearGreed({
      fear_and_greed: { score: 36.11, rating: 'fear', previous_close: 34.69, previous_1_week: 28.29, previous_1_month: 54.97, previous_1_year: 54.57 },
      market_momentum_sp500: { score: 31.8, rating: 'fear' },
      stock_price_strength:  { score: 0, rating: 'extreme fear' },
      junk_bond_demand:      { score: 63, rating: 'greed' },
      market_momentum_sp125: { score: 31.8, rating: 'fear' }, // not one of the 7 — ignored
    });
    expect(fg).toMatchObject({ score: 36, rating: 'fear', prev: { close: 35, week: 28, month: 55, year: 55 } });
    expect(fg.components).toEqual([
      { name: 'Momentum', score: 32, rating: 'fear' },
      { name: 'Price Strength', score: 0, rating: 'extreme fear' },
      { name: 'Junk Bonds', score: 63, rating: 'greed' },
    ]);
  });

  it('keeps one reading a week of the year, newest included, oldest first', () => {
    const day = 86400000, t0 = Date.parse('2026-12-01');
    const data = Array.from({ length: 11 }, (_, i) => ({ x: t0 + i * day, y: 40 + i + 0.4 }));
    const fg = parseFearGreed({ fear_and_greed: { score: 50 }, fear_and_greed_historical: { data } });
    expect(fg.history).toEqual([['2026-12-01', 40], ['2026-12-06', 45], ['2026-12-11', 50]]);
    expect(parseFearGreed({ fear_and_greed: { score: 50 } }).history).toEqual([]);
  });

  it('throws on an unexpected shape so the stale cache is used', () => {
    expect(() => parseFearGreed({})).toThrow();
  });
});

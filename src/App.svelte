<script>
  import { untrack } from 'svelte';
  import { getApiKey, getRefreshProgress, refreshAll, fetchSectorETFQuote, getSectorETF, fetchMarketContext, isStorageFull, clearStorageFullFlag, fetchCandles, fetchProfile, fetchSmartMoney, hydrateFromCache, pruneOrphanedCache, delay, setNetworkEnabled, fetchFinancialsReported, fetchHistoricalEarnings, peekCache } from './lib/api/finnhub.svelte.js';
  import { hasTDApiKey, fetchTimeSeries, fetchPastFalls, cachedPastFalls, cachedDailyCloses, setDemoSeries } from './lib/api/twelvedata.svelte.js';
  import { fetchMacroContext, readMacroFromCache } from './lib/api/fred.js';
  import { detectMarketRegime } from './lib/macro.js';
  import { seedSnapshot } from './lib/snapshot.js';
  import { marketTrends } from './lib/trends.js';
  import { getMarketStatus } from './lib/marketHours.js';
  import { computeIndicatorsFromCandles, computeWeeklyTrend, computeRelativeStrength, computeBreadth, resampleWeekly, realizedVol, emaArray } from './lib/indicators.js';
  import { computeSetupSignals } from './lib/signals.js';
  import { computeTimingScore } from './lib/timingScore.js';
  import { parseFinancials, parseRevenueHistory, computeQualityScore } from './lib/qualityScore.js';
  import { computeChartAnchors } from './lib/chartAnchors.js';
  import { tdValuesToCandles, TD_DAILY_BARS } from './lib/candles.js';
  import { getTickers, getSymbols, setMarketData, getTickerData, selectTicker, getSelectedSymbol, loadDemoTickers, clearDemoTickers } from './lib/stores/watchlist.svelte.js';
  import { pastFalls } from './lib/pastFalls.js';
  import { longReturns } from './lib/longReturns.js';
  import { listMoves } from './lib/listMoves.js';
  import { updateListLog } from './lib/listLog.js';
  import { DEMO_TICKERS, DEMO_MARKET_DATA, DEMO_MARKET_CONTEXT, DEMO_CANDLES, DEMO_QUALITY, DEMO_REVENUE_HISTORY, demoReadings } from './lib/demoData.js';
  import { computeScore, saveBadges, storeScoreSnapshot, setMarketContext, getMarketContext, storeSectorMomentumSnapshot, getSectorMomentumHistory, computeSectorMomentum } from './lib/scoring.js';
  import WatchlistTable from './lib/components/WatchlistTable.svelte';
  import MarketContextBar from './lib/components/MarketContextBar.svelte';
  import SettingsPanel from './lib/components/SettingsPanel.svelte';

  import SetupRadar from './lib/components/SetupRadar.svelte';
  import DipRadar from './lib/components/DipRadar.svelte';
  import LongTermScanPanel from './lib/components/LongTermScanPanel.svelte';
  import ScanSummary from './lib/components/ScanSummary.svelte';
  import PositionsPanel from './lib/components/PositionsPanel.svelte';
  import { setPositionsDemo } from './lib/stores/positions.svelte.js';
  import ListMoves from './lib/components/ListMoves.svelte';
  import EtfDashboard from './lib/components/EtfDashboard.svelte';
  import { getUniqueProxies, setEtfProxyData, setEtfSpyCloses, requestEtfExpand } from './lib/stores/etflist.svelte.js';
  import TooltipOverlay from './lib/components/TooltipOverlay.svelte';
  import HighlightsStrip from './lib/components/HighlightsStrip.svelte';
  import { version as pkgVersion } from '../package.json';
  import { tooltip as tipAction } from './lib/actions/tooltip.js';

  // Badge shows the feature-round (major.minor); in-round patch bumps don't change it.
  const appVersion = `v${pkgVersion.split('.').slice(0, 2).join('.')}`;

  function handleHighlightNav(item) {
    activeView = item.view;
    if (item.view === 'stocks') { closeScan(); selectTicker(item.symbol); } // a filter could hide the target row
    else requestEtfExpand(item.symbol);
  }

  let settingsOpen = $state(false);
  let activeView = $state('stocks'); // 'stocks' | 'etfs'
  let isDemoMode = $state(false);
  let snapshot = $state(null); // { generatedAt, mode } while the view comes from the published snapshot
  let offline = $state(!navigator.onLine);
  let refreshError = $state('');
  let marketContextData = $state(null);
  let macroCtx = null; // FRED macro context — feeds setMarketContext, not the template
  // Phones start collapsed so the watchlist is reachable on the first screen.
  let marketBarCollapsed = $state(typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches);
  // Scan panels are closed by default behind one summary line; opening one also
  // filters the watchlist to its tickers. Clicking the open item again closes both.
  let openScan = $state(null);   // 'setups' | 'dips' | 'longterm' | 'moves' | null
  let tableFilter = $state(null); // symbol[] | null
  function selectScan(key, symbols) {
    if (openScan === key) { closeScan(); return; }
    openScan = key;
    tableFilter = symbols.length ? symbols : null;
  }
  function closeScan() { openScan = null; tableFilter = null; }
  let lastRefreshed = $state(null);
  // One refresh at a time: covers the whole run (quotes + minutes of rate-limited
  // enrichment), not just refreshAll — `r`, the button, auto-refresh and the
  // API-key effect would otherwise start a second parallel run.
  let inFlight = $state(false);
  // Closes come from the cache, which isn't reactive: recompute when a refresh or demo mode ends.
  const moves = $derived.by(() => {
    void [lastRefreshed, inFlight, isDemoMode];
    return listMoves(Object.fromEntries(getSymbols().map(s => [s, cachedDailyCloses(s)])), cachedDailyCloses('SPY'));
  });
  const marketLines = $derived.by(() => {
    void [lastRefreshed, inFlight, isDemoMode];
    return marketTrends(cachedDailyCloses('SPY'));
  });
  $effect(() => { setPositionsDemo(isDemoMode); });
  // Remembered per browser, never in demo mode or halfway through a refresh.
  let listLog = $state.raw((() => { try { const l = JSON.parse(localStorage.getItem('listLog')); return Array.isArray(l) ? l : []; } catch { return []; } })());
  $effect(() => {
    if (isDemoMode || inFlight || !lastRefreshed || !moves) return;
    const before = untrack(() => listLog), next = updateListLog(before, moves, new Date().toLocaleDateString('en-CA'));
    if (next === before) return;
    listLog = next;
    try { localStorage.setItem('listLog', JSON.stringify(next)); } catch { /* noop */ }
  });
  let marketStatus = $state(getMarketStatus());
  let now = $state(Date.now()); // ticks with marketStatus, for the quote-age label
  let enrichProgress = $state(null); // { current, total } during the indicators phase
  let enrichStart = 0;
  const refreshStep = $derived(enrichProgress
    ? { label: 'Indicators', ...enrichProgress, eta: etaLabel(enrichProgress) }
    : { label: 'Quotes', ...getRefreshProgress() });

  // Linear extrapolation from the tickers done so far — the cold path is paced
  // by TwelveData's 8 calls/min, so "Indicators 3/13" alone looks hung.
  function etaLabel({ current, total }) {
    if (current < 2 || current >= total) return '';
    const secs = (Date.now() - enrichStart) / (current - 1) * (total - current + 1) / 1000;
    return secs < 60 ? '' : `~${Math.ceil(secs / 60)} min`;
  }

  // When a user enters API keys in Settings, exit demo mode and load real data
  $effect(() => {
    if (getApiKey() && isDemoMode) {
      isDemoMode = false;
      setDemoSeries(null);
      clearDemoTickers();
      handleRefresh();
    }
  });

  // Refresh market status every minute + auto-refresh if configured
  if (typeof window !== 'undefined') {
    setInterval(() => { marketStatus = getMarketStatus(); now = Date.now(); }, 60000);

    setInterval(() => {
      const mins = parseInt(localStorage.getItem('autoRefreshInterval') || '0');
      if (mins <= 0) return;
      if (!getMarketStatus().isOpen) return;
      const lastMs = parseInt(localStorage.getItem('lastRefreshed') || '0');
      if (Date.now() - lastMs >= mins * 60000) handleRefresh();
    }, 60000);
  }

  // Load last refresh timestamp
  try {
    const saved = localStorage.getItem('lastRefreshed');
    if (saved) lastRefreshed = new Date(parseInt(saved));
  } catch { /* noop */ }

  // Online/offline detection
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => offline = false);
    window.addEventListener('offline', () => offline = true);

    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') {
        selectTicker(null);
      } else if (e.key === 'r' && !isInput && !e.ctrlKey && !e.metaKey) {
        handleRefresh();
      } else if (e.key === '/' && !isInput) {
        e.preventDefault();
        document.querySelector('input[placeholder*="Search ticker"]')?.focus();
      } else if ((e.key === 'j' || e.key === 'k') && !isInput) {
        e.preventDefault();
        const symbols = getSymbols();
        if (!symbols.length) return;
        const currentIdx = symbols.indexOf(getSelectedSymbol() ?? '');
        const nextIdx = e.key === 'j'
          ? (currentIdx + 1) % symbols.length
          : (currentIdx <= 0 ? symbols.length - 1 : currentIdx - 1);
        selectTicker(symbols[nextIdx]);
      }
    });
  }

  // offline: recompute every panel from cache (the seeded snapshot) with the
  // network off — no API key needed, no calls spent.
  async function handleRefresh({ offline = false } = {}) {
    if ((!getApiKey() && !offline) || inFlight) return;
    refreshError = '';

    const symbols = getSymbols();
    if (symbols.length === 0) return;

    inFlight = true;
    setNetworkEnabled(!offline);
    try {
      // FRED macro context (CPI, Fed funds, unemployment, yield curve) —
      // 24h localStorage cache, so this is usually a no-op. Non-blocking.
      try { macroCtx = await fetchMacroContext(); } catch { /* macro unavailable */ }

      // Fetch market context first (VIX, SPY, sectors, Fear & Greed)
      try {
        marketContextData = await fetchMarketContext();
        marketContextData.macro = macroCtx?.regime ?? null; // for the Macro tile
        marketContextData.macroPanel = macroCtx?.panel ?? null;
        // Push regime context into scoring engine — all computeScore() calls
        // this session will automatically use regime-aware weights + penalties.
        setMarketContext({
          vixPrice:       null, // refined below from SPY realized vol
          spyDowntrend:   (marketContextData.spy?.data?.dp ?? 0) < -0.5, // refined below
          fearGreedValue: marketContextData.fearGreed?.data?.score ?? null,
          macro:          macroCtx?.regime ?? null,
        });
      } catch { /* non-blocking — market context is informational */ }
      persistSupplement(symbols, {});

      const results = await refreshAll(symbols);

      // Per-ticker enrichment: checklist auto-answers + indicators
      const tickers = getTickers();
      const toTs = Math.floor(Date.now() / 1000);
      const fromTs = toTs - 600 * 86400; // ~600 calendar days ≈ 415 trading days ≈ 19 monthly bars — EMA200 + monthly RSI(14)

      // SPY daily closes (fetched once, cached) — benchmark for Relative Strength
      let spyCloses = null;
      try {
        if (hasTDApiKey() || snapshot) {
          const r = await fetchTimeSeries('SPY', '1day', TD_DAILY_BARS);
          if (r?.data?.length) spyCloses = r.data.map(v => parseFloat(v.close));
        } else {
          const r = await fetchCandles('SPY', 'D', fromTs, toTs);
          if (r?.data?.c?.length) spyCloses = r.data.c;
        }
      } catch { /* RS unavailable this refresh */ }
      if (spyCloses) setEtfSpyCloses(spyCloses);

      // Volatility regime + SPY trend from the closes just fetched (audit F2+F4):
      // realized vol is the vixPrice proxy; downtrend = SPY below its EMA50.
      if (spyCloses?.length) {
        const volProxy = realizedVol(spyCloses);
        const ema50arr = emaArray(spyCloses, 50);
        const spyBelowEma50 = ema50arr.length
          ? spyCloses[spyCloses.length - 1] < ema50arr[ema50arr.length - 1] : null;
        if (marketContextData) {
          marketContextData.volProxy = volProxy;
          marketContextData.spyBelowEma50 = spyBelowEma50;
        }
        const fearGreedValue = marketContextData?.fearGreed?.data?.score ?? null;
        const marketRegime = detectMarketRegime({
          spyCloses, volProxy, fearGreed: fearGreedValue, macro: macroCtx?.regime ?? null,
        });
        // Persisted with the supplement so a reload restores the regime-aware
        // timing bands instead of falling back to bear/chop ones until refresh.
        if (marketContextData) {
          marketContextData.regime = marketRegime?.regime ?? null;
          marketContextData.pullbackScale = marketRegime?.pullbackScale ?? null;
        }
        setMarketContext({
          vixPrice:       volProxy,
          spyDowntrend:   spyBelowEma50 ?? ((marketContextData?.spy?.data?.dp ?? 0) < -0.5),
          fearGreedValue,
          macro:          macroCtx?.regime ?? null,
          regime:         marketRegime?.regime ?? null,
          pullbackScale:  marketRegime?.pullbackScale ?? null,
        });
      }

      for (const [idx, ticker] of tickers.entries()) {
        if (idx === 0) enrichStart = Date.now();
        enrichProgress = { current: idx + 1, total: tickers.length };
        const data = results[ticker.symbol];
        if (!data) continue;

        // Sector momentum — smoothed 10-snapshot rolling average of the sector
        // ETF's daily % change, replacing the old single-day boolean.
        try {
          const etf = getSectorETF(ticker.sector);
          // Market context already fetched every sector ETF (and SPY) this refresh
          const etfQuote = (etf === 'SPY' ? marketContextData?.spy : marketContextData?.sectors?.[etf])
            ?? await fetchSectorETFQuote(ticker.sector);
          if (etfQuote.data) {
            storeSectorMomentumSnapshot(etf, etfQuote.data.dp, etfQuote.data.t);
            results[ticker.symbol].sectorMomentum = computeSectorMomentum(getSectorMomentumHistory(etf), etfQuote.data.dp);
          } else {
            results[ticker.symbol].sectorMomentum = null;
          }
        } catch {
          results[ticker.symbol].sectorMomentum = null;
        }
        await delay(100);

        // Company profile (cached 7d) → USD market cap + listing currency.
        // The metrics endpoint reports market cap in the company's reporting
        // currency (e.g. KRW for ADRs like SKM); profile2 gives USD.
        try {
          const profRes = await fetchProfile(ticker.symbol);
          if (profRes?.data?.marketCapitalization != null) {
            results[ticker.symbol].profile = {
              marketCapitalization: profRes.data.marketCapitalization,
              currency: profRes.data.currency ?? null,
            };
          }
        } catch { /* non-blocking */ }
        await delay(100);

        // Smart money (analyst recs + insider sentiment) — 7d cache, free tier
        try {
          const sm = await fetchSmartMoney(ticker.symbol);
          if (sm?.data) results[ticker.symbol].smartMoney = sm;
        } catch { /* non-blocking */ }
        await delay(100);

        // Daily candles → local RSI/MACD indicators
        try {
          if (hasTDApiKey() || snapshot) {
            // TwelveData — Finnhub free tier blocks /candle
            const candleRes = await fetchTimeSeries(ticker.symbol, '1day', TD_DAILY_BARS);
            if (candleRes?.data?.length) {
              // Convert to Finnhub-style raw object for computeIndicatorsFromCandles
              const vals = candleRes.data;
              const synthetic = tdValuesToCandles(vals);
              const localInd = computeIndicatorsFromCandles(synthetic);
              if (localInd) {
                results[ticker.symbol].indicators = localInd;
                // Build local volume fallback so Volume cell shows for all tickers
                const vols = synthetic.v.filter(v => v > 0);
                if (vols.length >= 20) {
                  const vol = vols[vols.length - 1];
                  const avgVol = Math.round(vols.slice(-20).reduce((s, v) => s + v, 0) / 20);
                  results[ticker.symbol].tdQuote = { volume: vol, avgVolume: avgVol, volumeRatio: avgVol > 0 ? vol / avgVol : null };
                }
              }

              // Weekly trend — aggregate daily bars into true weekly OHLCV
              const weeklyRaw = resampleWeekly(synthetic);
              const weeklyTrend = computeWeeklyTrend(weeklyRaw);
              if (weeklyTrend) results[ticker.symbol].weekly = weeklyTrend;
              const setups = computeSetupSignals(weeklyRaw);
              if (setups) results[ticker.symbol].setups = setups;

              const anchors = computeChartAnchors(synthetic);
              if (anchors) results[ticker.symbol].anchors = anchors;

              results[ticker.symbol].timingScore = computeTimingScore({
                dailyCandles: synthetic,
                weeklyCandles: weeklyRaw,
                marketContext: timingMarketContext(),
              });

              if (spyCloses) {
                const rs = computeRelativeStrength(synthetic.c, spyCloses);
                if (rs.rs1m !== null || rs.rs3m !== null) results[ticker.symbol].rs = rs;
              }
            }
          } else {
            const candleRes = await fetchCandles(ticker.symbol, 'D', fromTs, toTs);
            await delay(100);
            const localInd = computeIndicatorsFromCandles(candleRes?.data);
            if (localInd) {
              results[ticker.symbol].indicators = localInd;
              const vols = (candleRes?.data?.v ?? []).filter(v => v > 0);
              if (vols.length >= 20) {
                const vol = vols[vols.length - 1];
                const avgVol = Math.round(vols.slice(-20).reduce((s, v) => s + v, 0) / 20);
                results[ticker.symbol].tdQuote = { volume: vol, avgVolume: avgVol, volumeRatio: avgVol > 0 ? vol / avgVol : null };
              }
            }

            const weeklyFromTs = toTs - 52 * 7 * 86400;
            const weeklyRes = await fetchCandles(ticker.symbol, 'W', weeklyFromTs, toTs);
            await delay(100);
            const weeklyTrend = computeWeeklyTrend(weeklyRes?.data);
            if (weeklyTrend) results[ticker.symbol].weekly = weeklyTrend;
            const setups = computeSetupSignals(weeklyRes?.data);
            if (setups) results[ticker.symbol].setups = setups;

            const anchors = computeChartAnchors(candleRes?.data);
            if (anchors) results[ticker.symbol].anchors = anchors;

            results[ticker.symbol].timingScore = computeTimingScore({
              dailyCandles: candleRes?.data,
              weeklyCandles: weeklyRes?.data,
              marketContext: timingMarketContext(),
            });

            if (spyCloses && candleRes?.data?.c?.length) {
              const rs = computeRelativeStrength(candleRes.data.c, spyCloses);
              if (rs.rs1m !== null || rs.rs3m !== null) results[ticker.symbol].rs = rs;
            }
          }
        } catch { /* non-blocking */ }

        // Quality from what is already cached (published snapshot or an earlier
        // row expand) — zero calls; uncached tickers stay lazy. Must run before
        // the commit below: the store copies, so later writes never reach the UI.
        const fin = peekCache('financials', ticker.symbol), earn = peekCache('earnings_hist', ticker.symbol);
        if (fin && earn) Object.assign(results[ticker.symbol], qualityFrom(results[ticker.symbol], fin, earn));

        const falls = cachedPastFalls(ticker.symbol);
        if (falls) results[ticker.symbol].pastFalls = falls;

        // Commit this ticker as soon as its enrichment lands — with a
        // rate-limited TD queue (8 req/min) a full watchlist can take
        // minutes to drain; don't make the UI wait for the last ticker.
        setMarketData({ [ticker.symbol]: results[ticker.symbol] });
        // …and persist it, so closing the tab mid-run keeps what already landed.
        persistSupplement(symbols, results);
      }

      // ETF proxies — daily candles per unique proxy → weekly resample → etf store.
      // TD path: SPY/QQQ often already cached from RS/watchlist fetches (cache hit = free).
      for (const proxy of getUniqueProxies()) {
        try {
          let synthetic = null;
          if (hasTDApiKey() || snapshot) {
            const r = await fetchTimeSeries(proxy, '1day', TD_DAILY_BARS);
            if (r?.data?.length) {
              const vals = r.data;
              synthetic = tdValuesToCandles(vals);
            }
          } else {
            const r = await fetchCandles(proxy, 'D', fromTs, toTs);
            if (r?.data?.c?.length) synthetic = r.data;
          }
          if (synthetic) {
            setEtfProxyData(proxy, {
              weeklyRaw: resampleWeekly(synthetic),
              dailyCloses: synthetic.c,
            });
          }
        } catch { /* non-blocking — ETF row shows 'no data' */ }
        await delay(100);
      }

      // Store score snapshots for velocity tracking
      for (const ticker of tickers) {
        const data = results[ticker.symbol];
        if (data && !offline) storeScoreSnapshot(ticker.symbol, computeScore(data).score); // snapshot reloads would stack duplicates
      }
      saveBadges(Object.fromEntries(tickers.map(t => [t.symbol, computeScore(results[t.symbol]).score])));

      // Watchlist breadth (%>EMA50/EMA200) — pure local aggregation, no new calls
      if (marketContextData) {
        const breadthEntries = tickers.map(t => {
          const d = results[t.symbol];
          return {
            price:  d?.quote?.data?.c || null, // 0 = no quote → excluded
            ema50:  d?.indicators?.ema50 ?? null,
            ema200: d?.indicators?.ema200 ?? null,
          };
        });
        marketContextData = { ...marketContextData, breadth: computeBreadth(breadthEntries) };
      }

      lastRefreshed = offline ? new Date(snapshot.generatedAt) : new Date();
      if (!offline) snapshot = null;
      try { localStorage.setItem('lastRefreshed', String(lastRefreshed.getTime())); } catch { /* noop */ }

      persistSupplement(symbols, results);
    } catch (err) {
      refreshError = err.message;
    } finally {
      setNetworkEnabled(true);
      inFlight = false;
      enrichProgress = null;
    }
  }

  // Persist all UI-critical fields to the supplement (~100 KB). Called after
  // market context lands, after each ticker commits, and at the end — a refresh
  // cut short keeps everything fetched so far. Fields this run hasn't produced
  // (yet, or because a candle fetch failed) fall back to the previous snapshot.
  function persistSupplement(symbols, results) {
    try {
      let prevSupp = null;
      try {
        const ps = localStorage.getItem('dashboard_supplement');
        if (ps) prevSupp = JSON.parse(ps)?.tickers ?? null;
      } catch { /* noop */ }

      const FIELDS = ['quote', 'earnings', 'metrics', 'indicators', 'tdQuote', 'weekly', 'setups', 'profile',
        'rs', 'smartMoney', 'sectorMomentum', 'timingScore', 'qualityScore', 'revenueHistory', 'pastFalls'];
      const supplement = {};
      for (const sym of symbols) {
        const d = results[sym], p = prevSupp?.[sym];
        if (!d && !p) continue;
        supplement[sym] = Object.fromEntries(FIELDS.map(f => [f, d?.[f] ?? p?.[f] ?? null]));
      }
      localStorage.setItem('dashboard_supplement', JSON.stringify({
        tickers: supplement,
        marketContextData: marketContextData ?? null,
        ts: lastRefreshed?.getTime() ?? null,
      }));
    } catch { /* quota exceeded — non-fatal */ }
  }

  // Cached quotes are flagged once in the header, not with a ⚠ on every row.
  const staleCount = $derived(isDemoMode ? 0 : getTickers().filter(t => { const q = getTickerData(t.symbol)?.quote; return q?.stale && q?.data; }).length);
  function formatAge(date) {
    if (!date) return 'unknown';
    const m = Math.max(0, Math.round((now - date.getTime()) / 60000));
    return m < 60 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
  }

  // Date, not weekday: a weeks-old snapshot must not read as this week's.
  function fmtSnapshot(snap) {
    return new Date(snap.generatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  // Weekend + a holiday stays under this; older means the scheduled job stopped.
  const SNAPSHOT_STALE_MS = 4 * 86400000;

  function formatTime(date) {
    if (!date) return 'Never';
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  // Lazy Quality Score fetch — called when a ticker's row is expanded (Slice 3
  // design decision: avoid 2 extra Finnhub calls/ticker on every batch refresh).
  // Both underlying calls are already cached (7d financials, 24h earnings), so
  // re-expanding within the cache window costs nothing.
  async function loadQualityScoreForTicker(symbol) {
    const data = getTickerData(symbol);
    // Both fields come from the same payload; a hydrated qualityScore without a
    // revenueHistory (pre-v0.24 snapshots) must still fetch, or the revenue chart
    // never renders again after a reload.
    if (!data || (data.qualityScore && data.revenueHistory != null)) return;
    try {
      const [finRes, earnRes] = await Promise.all([
        fetchFinancialsReported(symbol).catch(() => null),
        fetchHistoricalEarnings(symbol, 8).catch(() => null),
      ]);
      setMarketData({ [symbol]: { ...data, ...qualityFrom(data, finRes?.data, earnRes?.data) } });
    } catch { /* non-blocking — Long-Term Setup shows "not yet checked" */ }
  }

  // Past falls: in the published snapshot for its stocks; any other one costs a call a week.
  async function loadPastFalls(symbol) {
    if (isDemoMode || !hasTDApiKey()) return;
    await Promise.all([fetchPastFalls(symbol), fetchPastFalls('SPY')]);
    const falls = cachedPastFalls(symbol), data = getTickerData(symbol);
    if (falls && data) setMarketData({ [symbol]: { ...data, pastFalls: falls } });
  }
  async function handleExpand(symbol) {
    await loadQualityScoreForTicker(symbol); // one after the other: each writes the whole ticker
    await loadPastFalls(symbol);
  }

  function qualityFrom(data, fin, earn) {
    const earnings = Array.isArray(earn) ? earn : null;
    const qualityScore = computeQualityScore({
      metric: data.metrics?.data?.metric ?? null,
      marketCap: data.profile?.marketCapitalization ?? null,
      financials: fin ? parseFinancials(fin) : null,
      earnings,
    });
    return { qualityScore, earningsHistory: earnings, revenueHistory: fin ? parseRevenueHistory(fin) : null };
  }

  // Market context for computeTimingScore — same source as the scoring engine
  // (spyDowntrend there already means "SPY below EMA50") plus the macro regime.
  function timingMarketContext() {
    const ctx = getMarketContext() ?? {};
    const spyKnown = typeof ctx.spyDowntrend === 'boolean';
    return {
      fearGreed: ctx.fearGreedValue ?? null,
      volProxy: ctx.vixPrice ?? null,
      spyAboveEma50: spyKnown ? !ctx.spyDowntrend : null,
      spyDowntrend: spyKnown ? ctx.spyDowntrend : null,
      regime: ctx.regime ?? null,
    };
  }

  // Demo mode runs the synthetic candle series in demoData.js through the same
  // engines as live data — setups, weekly trend, timing score and RS are computed,
  // not faked, so every panel shows a real (if fictional) reading instead of an
  // empty state. Quality and revenue history are the exception: they normally come
  // from a lazy financials-reported fetch, so the computed results are fixtures.
  function buildDemoMarketData() {
    const spyCloses = DEMO_CANDLES.SPY.c;
    const out = {};
    for (const { symbol } of DEMO_TICKERS) {
      const daily = DEMO_CANDLES[symbol];
      const weekly = daily ? resampleWeekly(daily) : null;
      const d = { ...DEMO_MARKET_DATA[symbol], ...demoReadings(symbol) };
      if (daily) {
        d._candles = daily;
        const dates = (c) => c.t.map(t => new Date(t * 1000).toISOString().slice(0, 10)), spy = DEMO_CANDLES.SPY;
        d.pastFalls = { ...pastFalls(dates(daily), daily.c), ret: longReturns(dates(daily), daily.c), spy: longReturns(dates(spy), spy.c) };
        const anchors = computeChartAnchors(daily);
        if (anchors) d.anchors = anchors;
        const rs = computeRelativeStrength(daily.c, spyCloses);
        if (rs.rs1m !== null || rs.rs3m !== null) d.rs = rs;
      }
      if (weekly) {
        d._candlesWeekly = weekly;
        const wt = computeWeeklyTrend(weekly);   if (wt) d.weekly = wt;
        const st = computeSetupSignals(weekly);  if (st) d.setups = st;
      }
      d.timingScore = computeTimingScore({
        dailyCandles: daily, weeklyCandles: weekly, marketContext: timingMarketContext(),
      });
      if (DEMO_QUALITY[symbol]) d.qualityScore = DEMO_QUALITY[symbol];
      if (DEMO_REVENUE_HISTORY[symbol]) d.revenueHistory = DEMO_REVENUE_HISTORY[symbol];
      out[symbol] = d;
    }
    return out;
  }

  function hydrateDemoEtfs() {
    setEtfSpyCloses(DEMO_CANDLES.SPY.c);
    for (const proxy of getUniqueProxies()) {
      const daily = DEMO_CANDLES[proxy];
      if (daily) setEtfProxyData(proxy, { weeklyRaw: resampleWeekly(daily), dailyCloses: daily.c });
    }
  }

  // On startup: merge Finnhub cache + supplement into one object, then set once.
  // Calling setMarketData twice causes the second call to replace (not merge)
  // per-ticker objects, losing fields from the first call.
  function hydrateStartup() {
    // No API key — show demo dashboard instead of blank screen
    if (!getApiKey() && !snapshot) {
      loadDemoTickers(DEMO_TICKERS);
      marketContextData = DEMO_MARKET_CONTEXT;
      setMarketContext({ vixPrice: 22.4, spyDowntrend: true, fearGreedValue: 38 });
      setMarketData(buildDemoMarketData());
      hydrateDemoEtfs();
      setDemoSeries(DEMO_CANDLES);
      isDemoMode = true;
      return;
    }

    const symbols = getSymbols();
    if (!symbols.length) return;

    // Start with Finnhub-cached fields (quote, earnings, metrics, news)
    const results = hydrateFromCache(symbols);

    // Patch supplement fields directly into results (same object, no extra
    // setMarketData call). Runs BEFORE the ticker loop so the market context
    // it restores feeds the timingScore computations below; anything the loop
    // recomputes from candles simply overwrites the supplement snapshot.
    try {
      const raw = localStorage.getItem('dashboard_supplement');
      if (raw) {
        const sup = JSON.parse(raw);
        if (sup?.tickers) {
          for (const sym of symbols) {
            const s = sup.tickers[sym];
            if (!s || !results[sym]) continue;
            if (s.quote       != null) results[sym].quote       = s.quote;
            if (s.earnings    != null) results[sym].earnings    = s.earnings;
            if (s.metrics     != null) results[sym].metrics     = s.metrics;
            if (s.indicators  != null) results[sym].indicators  = s.indicators;
            if (s.tdQuote     != null) results[sym].tdQuote     = s.tdQuote;
            if (s.weekly      != null) results[sym].weekly      = s.weekly;
            if (s.setups      != null) results[sym].setups      = s.setups;
            if (s.profile     != null) results[sym].profile     = s.profile;
            if (s.rs          != null) results[sym].rs          = s.rs;
            if (s.smartMoney  != null) results[sym].smartMoney  = s.smartMoney;
            if (s.sectorMomentum != null) results[sym].sectorMomentum = s.sectorMomentum;
            if (s.timingScore  != null) results[sym].timingScore  = s.timingScore;
            if (s.qualityScore != null) results[sym].qualityScore = s.qualityScore;
            if (s.revenueHistory != null) results[sym].revenueHistory = s.revenueHistory;
          }
          if (sup.marketContextData) {
            marketContextData = sup.marketContextData;
            if (!macroCtx) macroCtx = readMacroFromCache(); // startup: cached FRED data only, no network
            marketContextData.macro = macroCtx?.regime ?? marketContextData.macro ?? null;
            marketContextData.macroPanel = macroCtx?.panel ?? marketContextData.macroPanel ?? null;
            setMarketContext({
              vixPrice:       sup.marketContextData.volProxy ?? null,
              spyDowntrend:   sup.marketContextData.spyBelowEma50
                                ?? ((sup.marketContextData.spy?.data?.dp ?? 0) < -0.5),
              fearGreedValue: sup.marketContextData.fearGreed?.data?.score ?? null,
              macro:          macroCtx?.regime ?? null,
              regime:         sup.marketContextData.regime ?? null,
              pullbackScale:  sup.marketContextData.pullbackScale ?? null,
            });
          }
          if (sup.ts) lastRefreshed = new Date(sup.ts);
        }
      }
    } catch { /* corrupted supplement — non-fatal */ }

    const tickerList = getTickers();
    for (const ticker of tickerList) {
      const data = results[ticker.symbol];
      if (!data) continue;
      if (data._candlesDaily)  { const ind = computeIndicatorsFromCandles(data._candlesDaily);  if (ind) data.indicators = ind; }
      if (data._candlesWeekly) { const wt  = computeWeeklyTrend(data._candlesWeekly);           if (wt)  data.weekly    = wt;  }
      if (data._candlesWeekly) { const st  = computeSetupSignals(data._candlesWeekly);          if (st)  data.setups    = st;  }
      if (data._candlesDaily)  { const an  = computeChartAnchors(data._candlesDaily);           if (an)  data.anchors   = an;  }
      if (data._candlesDaily || data._candlesWeekly) {
        data.timingScore = computeTimingScore({
          dailyCandles: data._candlesDaily,
          weeklyCandles: data._candlesWeekly,
          marketContext: timingMarketContext(),
        });
      }
      delete data._candlesDaily;
      delete data._candlesWeekly;

      // TwelveData candle cache — used when Finnhub candles are unavailable (403).
      // Converts the cached td_ts_1day_* values into indicators on startup so tickers
      // load fully without needing a fresh API refresh.
      if (!data.indicators) {
        try {
          const tdRaw = localStorage.getItem(`td_ts_1day_${ticker.symbol}_1day_${TD_DAILY_BARS}`);
          if (tdRaw) {
            const td = JSON.parse(tdRaw);
            if (td?.data?.length >= 30) {
              const vals = td.data;
              const synthetic = tdValuesToCandles(vals);
              const ind = computeIndicatorsFromCandles(synthetic);
              if (ind) {
                data.indicators = ind;
                const vols = synthetic.v.filter(v => v > 0);
                if (vols.length >= 20) {
                  const vol = vols[vols.length - 1];
                  const avgVol = Math.round(vols.slice(-20).reduce((s, v) => s + v, 0) / 20);
                  data.tdQuote = { volume: vol, avgVolume: avgVol, volumeRatio: avgVol > 0 ? vol / avgVol : null };
                }
                // Aggregate daily→weekly (true OHLCV bars) for weekly trend + setups
                const weeklyRaw = resampleWeekly(synthetic);
                const wt = computeWeeklyTrend(weeklyRaw); if (wt) data.weekly = wt;
                const st = computeSetupSignals(weeklyRaw); if (st) data.setups = st;
                const an = computeChartAnchors(synthetic); if (an) data.anchors = an;
                data.timingScore = computeTimingScore({
                  dailyCandles: synthetic,
                  weeklyCandles: weeklyRaw,
                  marketContext: timingMarketContext(),
                });
              }
            }
          }
        } catch { /* noop */ }
      }
    }

    // ETF proxy candles from the TwelveData localStorage cache
    for (const proxy of getUniqueProxies()) {
      try {
        const tdRaw = localStorage.getItem(`td_ts_1day_${proxy}_1day_${TD_DAILY_BARS}`);
        if (!tdRaw) continue;
        const vals = JSON.parse(tdRaw)?.data;
        if (!vals?.length) continue;
        const synthetic = tdValuesToCandles(vals);
        setEtfProxyData(proxy, { weeklyRaw: resampleWeekly(synthetic), dailyCloses: synthetic.c });
        if (proxy === 'SPY') setEtfSpyCloses(synthetic.c);
      } catch { /* noop */ }
    }

    setMarketData(results);
  }

  // Production: seed the cache from the published open/close snapshot, then
  // compute from it offline — no keys needed, Refresh stays the live path.
  // Skipped when this browser already refreshed live after the snapshot.
  (import.meta.env.PROD ? seedSnapshot(`${import.meta.env.BASE_URL}snapshot.json`) : Promise.resolve(null)).then(snap => {
    if (snap && (!lastRefreshed || snap.generatedAt >= lastRefreshed.getTime())) snapshot = snap; // equal = our own last offline pass
    hydrateStartup();
    if (snapshot) handleRefresh({ offline: true });
    // First run with keys set: nothing cached to show, so load instead of
    // leaving a table of NO DATA until the user finds the Refresh button.
    else if (getApiKey() && !lastRefreshed) handleRefresh();
    // Already refreshed live: the Macro numbers still come from the site's own file, so load them (no keys, no quota).
    else if (marketContextData) fetchMacroContext().then(ctx => {
      if (!ctx.panel || !marketContextData) return;
      macroCtx = ctx;
      marketContextData.macro = ctx.regime ?? marketContextData.macro;
      marketContextData.macroPanel = ctx.panel;
    }).catch(() => { /* keeps what was cached */ });

    // One-time-per-load cleanup: drop cached quotes/candles/fundamentals/news for
    // symbols no longer in the watchlist or ETF proxy list. Prevents the
    // "storage full" warning from creeping back as tickers are added/removed
    // over time (see Settings > Clear API cache for a manual full wipe).
    try {
      pruneOrphanedCache([...getSymbols(), ...getUniqueProxies(), 'SPY']);
    } catch { /* noop — non-critical maintenance */ }
  });
</script>

<div class="min-h-screen bg-surface-900">
  <!-- Header -->
  <header class="border-b border-border bg-surface-800/50 backdrop-blur-sm sticky top-0 z-30">
    <div class="max-w-[1800px] mx-auto px-3 sm:px-4 py-3 flex flex-nowrap sm:flex-wrap items-center justify-between gap-y-2 gap-x-2">
      <div class="flex items-center gap-2 sm:gap-3 min-w-0">
        <h1 class="text-lg font-bold text-text-primary tracking-tight">
          <span class="hidden sm:inline">Stock Dashboard</span>
          <span class="sm:hidden">StD</span>
        </h1>
        <span class="text-xs text-text-muted bg-surface-700 px-2 py-0.5 rounded hidden sm:inline">{appVersion}</span>

        <!-- Stocks | ETFs view toggle -->
        <div class="flex items-center gap-0.5 bg-surface-700/60 rounded-lg p-0.5">
          <button
            class="text-xs px-3 py-1 rounded-md transition-colors {activeView === 'stocks' ? 'bg-surface-600 text-text-primary' : 'text-text-muted hover:text-text-secondary'}"
            onclick={() => activeView = 'stocks'}
          >Stocks</button>
          <button
            class="text-xs px-3 py-1 rounded-md transition-colors {activeView === 'etfs' ? 'bg-surface-600 text-text-primary' : 'text-text-muted hover:text-text-secondary'}"
            onclick={() => activeView = 'etfs'}
          >ETFs</button>
        </div>
      </div>

      <div class="flex items-center gap-2 sm:gap-3">
        <!-- Market status -->
        <div class="hidden sm:flex items-center gap-1.5 text-xs">
          <span class="w-1.5 h-1.5 rounded-full {marketStatus.isOpen ? 'bg-bull-strong animate-pulse' : 'bg-surface-500'}"></span>
          <span class="{marketStatus.isOpen ? 'text-bull-strong' : 'text-text-muted'}">{marketStatus.isOpen ? 'OPEN' : 'CLOSED'}</span>
          <span class="text-text-muted">{marketStatus.nextEvent}</span>
        </div>

        <!-- Refresh button + progress -->
        {#if inFlight}
          <div class="flex items-center gap-2 text-sm text-text-secondary">
            <div class="w-3.5 h-3.5 border-2 border-bull-strong border-t-transparent rounded-full animate-spin"></div>
            <span class="font-mono text-xs">
              {refreshStep.label} {refreshStep.current}/{refreshStep.total}{#if refreshStep.eta}<span class="text-text-muted" title={hasTDApiKey() ? 'TwelveData free tier: 8 calls/min' : ''}> · {refreshStep.eta}</span>{/if}
            </span>
          </div>
        {:else}
          <button
            class="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 text-sm bg-surface-700 hover:bg-surface-600 text-text-secondary hover:text-text-primary rounded-lg transition-colors disabled:opacity-40"
            onclick={handleRefresh}
            disabled={!getApiKey() || getTickers().length === 0}
            title="Refresh"
          >
            <span>↻</span><span class="hidden sm:inline">Refresh</span>
          </button>
        {/if}

        <!-- Last refreshed -->
        {#if snapshot && !inFlight}
          {@const old = now - snapshot.generatedAt > SNAPSHOT_STALE_MS}
          <span class="text-xs {old ? 'text-warning' : 'text-text-muted'} cursor-default" use:tipAction={() => ({
            title: `${snapshot.mode === 'open' ? 'Intraday' : 'Market-close'} snapshot`,
            description: `Data published by the scheduled job on ${fmtSnapshot(snapshot)} (${formatAge(new Date(snapshot.generatedAt))} ago; it runs during and after each weekday session).${old ? ' This is older than it should be — the scheduled job may have stopped.' : ''} ${getApiKey() ? 'Press R or Refresh for live prices.' : 'Add API keys in Settings for live prices.'}`,
          })}>{old ? '⚠ ' : ''}{snapshot.mode === 'open' ? 'Intraday' : 'Close'}<span class="hidden sm:inline">&nbsp;snapshot · {fmtSnapshot(snapshot)}</span><span class="block whitespace-nowrap sm:hidden">{new Date(snapshot.generatedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span></span>
        {:else if staleCount && !inFlight}
          <span class="text-xs text-warning cursor-default" use:tipAction={() => ({
            title: 'Cached quotes',
            description: `${staleCount} of ${getTickers().length} tickers show quotes cached at the last refresh (${lastRefreshed ? formatTime(lastRefreshed) : 'unknown'}). Press R or Refresh for live prices.`,
          })}>⚠<span class="hidden sm:inline"> Quotes {formatAge(lastRefreshed)} old</span></span>
        {:else}
          <span class="text-xs text-text-muted hidden sm:inline">
            {lastRefreshed ? formatTime(lastRefreshed) : ''}
          </span>
        {/if}

        <!-- Settings gear -->
        <button
          class="p-2 text-text-muted hover:text-text-primary transition-colors"
          onclick={() => settingsOpen = true}
          title="Settings"
        >
          ⚙
        </button>
      </div>
    </div>

    <!-- Progress bar -->
    {#if inFlight}
      <div class="h-0.5 bg-surface-700">
        <div
          class="h-full bg-bull-strong transition-all duration-300"
          style="width: {(refreshStep.current / Math.max(refreshStep.total, 1)) * 100}%"
        ></div>
      </div>
    {/if}
  </header>

  <!-- Demo mode banner -->
  {#if isDemoMode}
    <div class="px-4 py-2.5 text-center text-sm bg-surface-700/60 border-b border-border flex items-center justify-center gap-3 flex-wrap">
      <span class="text-warning font-semibold">⚡ Demo Mode</span>
      <span class="text-text-muted">Sample data only — not real market prices.</span>
      <button
        class="text-xs px-2.5 py-1 bg-bull-strong/20 text-bull-strong rounded hover:bg-bull-strong/30 transition-colors font-semibold"
        onclick={() => settingsOpen = true}
      >
        Add API Keys to go live →
      </button>
    </div>
  {/if}

  <!-- Offline banner -->
  {#if offline}
    <div class="bg-warning/10 border-b border-warning/30 px-4 py-2 text-center">
      <span class="text-sm text-warning">
        Offline — showing cached data {lastRefreshed ? `from ${formatTime(lastRefreshed)}` : ''}
      </span>
    </div>
  {/if}

  <!-- Storage full warning -->
  {#if isStorageFull()}
    <div class="bg-warning/10 border-b border-warning/30 px-4 py-2 text-center">
      <span class="text-sm text-warning">Storage full — old cache data may not be saving. Clear cache in Settings.</span>
      <button class="text-xs text-text-muted ml-2 hover:text-text-secondary" onclick={clearStorageFullFlag}>dismiss</button>
    </div>
  {/if}

  <!-- Refresh error -->
  {#if refreshError}
    <div class="bg-danger/10 border-b border-danger/30 px-4 py-2 text-center">
      <span class="text-sm text-danger">Refresh failed: {refreshError}</span>
      <button class="text-xs text-text-muted ml-2 hover:text-text-secondary" onclick={() => refreshError = ''}>dismiss</button>
    </div>
  {/if}

  <!-- Market Context Bar -->
  <MarketContextBar marketData={marketContextData} trends={marketLines} bind:collapsed={marketBarCollapsed} />

  <!-- Main content -->
  <main class="max-w-[1800px] mx-auto px-2 sm:px-4 py-4 sm:py-6">

    <HighlightsStrip marketData={marketContextData} ready={!isDemoMode && !inFlight && !!lastRefreshed} onNavigate={handleHighlightNav} />

    <!-- Mounted in both views: it also sends the notifications. -->
    <PositionsPanel show={activeView === 'stocks'} ready={!isDemoMode && !inFlight && !!lastRefreshed} onNavigate={handleHighlightNav} />
    {#if activeView === 'stocks'}
      <ScanSummary marketData={marketContextData} {moves} active={openScan} onSelect={selectScan} />
      {#if openScan === 'setups'}<SetupRadar bind:collapsed={() => false, (v) => v && closeScan()} />{/if}
      {#if openScan === 'dips'}<DipRadar marketData={marketContextData} bind:collapsed={() => false, (v) => v && closeScan()} />{/if}
      {#if openScan === 'longterm'}<LongTermScanPanel marketContextData={marketContextData} bind:collapsed={() => false, (v) => v && closeScan()} />{/if}
      {#if openScan === 'moves'}<ListMoves {moves} log={isDemoMode ? [] : listLog} onClose={closeScan} />{/if}
      <WatchlistTable {moves} onTickerAdded={handleRefresh} onTickerExpand={handleExpand} filterSymbols={tableFilter} onClearFilter={closeScan} />
    {:else}
      <!-- Remounts when demo ends, so an open row drops its sample chart. -->
      {#key isDemoMode}<EtfDashboard />{/key}
    {/if}

    <div class="mt-6 border-t border-border/50 pt-3 flex flex-wrap justify-between gap-x-6 gap-y-1">
      <!-- Wording required by the FRED API terms of use. -->
      <span class="text-[12px] text-text-muted">This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.</span>
      <span class="text-[13px] text-text-muted hidden sm:block">
        Shortcuts: <kbd class="bg-surface-700 px-1 rounded">R</kbd> refresh &nbsp;
        <kbd class="bg-surface-700 px-1 rounded">Esc</kbd> close &nbsp;
        <kbd class="bg-surface-700 px-1 rounded">/</kbd> search &nbsp;
        <kbd class="bg-surface-700 px-1 rounded">J</kbd><kbd class="bg-surface-700 px-1 rounded">K</kbd> navigate
      </span>
    </div>
  </main>
</div>

<!-- Settings Panel -->
<SettingsPanel bind:open={settingsOpen} />

<!-- Global rich tooltip overlay (portal pattern) -->
<TooltipOverlay />

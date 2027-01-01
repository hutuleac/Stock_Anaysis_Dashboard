---
paths:
  - "src/**"
  - "tests/**"
---

# Key files

## Key files

```
src/lib/
  indicators.js       — all indicator math (RSI, MACD, EMA, ATR, BB, ADX, Stoch) + priceReturn/computeRelativeStrength (RS vs SPY)
  scoring.js          — 9-signal scoring engine, thesis generator, badge logic, market-context holder (set/getMarketContext)
  signals.js          — weekly leading-signal engine (divergence, squeeze, volume, structure → Pullback + Momentum setups)
  exitPlan.js         — PLANS (weeks/months), walkExit (shared with the backtest), newPosition / readPosition (pure)
  entryPlan.js        — pure stop/target/R:R + price-ladder geometry for EntryPanel
  valuation.js        — PEG ratio (P/E ÷ growth) with null guards; valuationVsHistory (P/E, P/S vs own 5y median, from the metric call's `series`); display-only
  dip.js              — Dip Hunter: quality gate + 9-component 0–10 dip score
  radar.js            — Setup Radar: gates setups on fundamentals, splits into ACCUMULATION/BREAKOUT buckets, ranks survivors; tickerSetups (per-ticker rows for the expanded row)
  etf.js              — ETF section: entry/exit scores on US proxies of UCITS ETFs + generateEtfThesis + buildEtfBriefing
  etfCatalog.js       — curated ~55-fund UCITS catalog + client-side search
  export.js           — AI export: buildStockSnapshot() + buildPrompt() + DEFAULT_TEMPLATES presets
  candles.js          — tdValuesToCandles(vals): TD → synthetic-candle mapping, shared by all 4 App.svelte call sites; withQuoteBar adds today's quote as the chart's last daily bar (chart only, never the engines)
  chartAnchors.js     — AVWAP / POC / Fib / FVG chart anchors (MIN_BARS 30)
  companySummary.js   — opened row's summary: headline + Quality / Valuation / Growth / Main risk (pure)
  pastFalls.js        — deepest fall / recovery / count of 30%+ falls from daily closes (pure)
  longReturns.js      — price change over 1/5/10 years, and the "Against SPY" row (pure)
  macroPanel.js       — Macro panel: rates / inflation / jobs / money rows, next release dates (pure; display-only)
  trends.js           — one-year line + word (now vs 3 months ago) for the market tiles and macro rows (pure; display-only)
  listMoves.js        — how many separate bets the watchlist is, from cached daily closes (pure)
  listLog.js          — how that number changed: your edits vs the market (pure; localStorage `listLog`, per browser)
  companyChanges.js   — Today strip, first line: updateLog / groupChanges (new report, Quality gate, profit/revenue turning)
  highlights.js       — Today strip, second line: chart-setup digest
  timingScore.js      — Long-Term Timing Score (0–100): drawdown/oversold/reversal/consolidation/volume/market ctx
  technicalPatterns.js — pattern primitives for timingScore (consolidation, capitulation, EMA reclaim, BB width %ile…)
  qualityScore.js     — Quality Score (0–100) from Finnhub metrics + financials-reported + earnings history
  longTermSetup.js    — buildLongTermSetup: timing×quality gate matrix → ACCUMULATE/WATCHLIST/…
  macro.js            — FRED parsing + macro regime derivation (pure)
  defaultLists.js     — HARDCODED_DEFAULTS (= repo-root watchlist.json) + HARDCODED_ETFS; plain module so scripts/snapshot.mjs can import it
  snapshot.js         — seedSnapshot(): copies published snapshot.json cache entries into localStorage (newer ts wins)
  demoData.js         — no-API-key demo fixtures: seeded synthetic OHLCV per ticker + ETF proxy, run through the real engines
  longTermIndicators.js — timing/quality chips, band hints, waiting-on ranking (pure formatting)
  tone.js             — the one colour palette (good/partial/caution/danger/waiting/none)
  marketHours.js      — getMarketStatus (header OPEN/CLOSED + auto-refresh gate): NYSE session with full-day holidays from the exchange rules (Good Friday via Easter, Sat→Fri / Sun→Mon observance, no Dec 31 make-up). Early closes (13:00 on Jul 3, Black Friday, Dec 24 when they are sessions) via `closeMinutes`
  readiness.js        — ACT/SOON/WATCH/WAIT tiers → on-screen labels (Confirmed/Forming/Early/None) + neutral tones; reconcileVerdict (expanded-row verdict sentence)
  tooltipDefs.js      — TIPS.* rich tooltip definitions
  actions/tooltip.js  — Svelte action: desktop hover + mobile tap-to-open (touchend on iOS)
  api/
    finnhub.svelte.js — Finnhub API calls + localStorage cache + evictStaleCache
    twelvedata.svelte.js — TwelveData candles (optional, rate-limited)
    fred.js           — FRED macro series (dev: vite proxy /fred-api; prod: same-origin macro.json written at deploy by scripts/fetch-macro.mjs from the FRED_API_KEY repo secret, refreshed by a daily cron)
  components/
    WatchlistTable.svelte   — main table + expanded row (incl. Long-Term Setup card, Copy for AI)
    EntryPanel.svelte       — Entry & Risk: Weeks/Months levels, price ladder, "I bought this" form; the fixed plan instead when the stock is owned
    PriceChart.svelte       — candlestick + MACD/RSI/BB sub-panes
    FundamentalsBar.svelte  — all indicators displayed inline
    ThesisSummary.svelte    — plain-English score explanation
    MarketContextBar.svelte — 4 tiles: Volatility / SPY / F&G / Macro (tap Macro for the panel); rotation, breadth, BTC in the SPY tile's hover card
    DipRadar.svelte         — Dip Hunter collapsible watchlist-scan panel
    SetupRadar.svelte       — Setup Radar panel (radar.js)
    LongTermScanPanel.svelte — Long-Term Setup watchlist scan (longTermSetup.js)
    EtfDashboard.svelte     — UCITS ETF table (Stocks|ETFs header toggle) + catalog search add bar
    HighlightsStrip.svelte  — "Today": what changed in your companies, then chart setups (closed) + in-browser notifications
    ScanSummary.svelte      — one-line "Scans" summary; opens one scan panel + filters the watchlist to its tickers
    PositionsPanel.svelte   — "My positions": state of each exit plan, most urgent first, notifications
    TrendLine.svelte        — the small one-year line and its word (trends.js)
    ListMoves.svelte        — "Your list" panel (listMoves.js)
    SettingsPanel.svelte    — API keys, AI prompts, notification toggle
    TooltipOverlay.svelte
  stores/
    watchlist.svelte.js     — ticker list, fetch orchestration
    etflist.svelte.js       — UCITS ETF catalog (+US proxy mapping) + proxy candle data
    positions.svelte.js     — stocks the user owns + their fixed exit plan (localStorage `positions`)
    prompts.svelte.js       — AI prompt templates (localStorage, seeded from DEFAULT_TEMPLATES)
    tooltip.svelte.js
tests/                — 48 files, 728 tests (~1s). One test file per lib module, same basename.
```

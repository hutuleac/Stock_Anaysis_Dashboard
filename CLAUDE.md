# Project State — Stock Analysis Dashboard v0.40

## What this is

Offline-first stock analysis dashboard for retail swing traders. Svelte 5 + Vite. No backend. All data via Finnhub free API (+ optional TwelveData). Deployed to GitHub Pages. Live: https://hutuleac.github.io/Stock_Anaysis_Dashboard/

## Detailed docs

Module documentation lives in `.claude/rules/` and loads by itself when a matching file is read: `key-files`, `engines`, `etf`, `long-term`, `ui`, `export-demo`. Update the matching rule file, not this one, when a module changes. When planning without opening code, read the rule file first.

## Tech stack

| Layer | Choice |
|-------|--------|
| Framework | Svelte 5 (runes: `$state`, `$derived`, `$props`, `$effect`) |
| Build | Vite 8 + Tailwind v4 |
| Charts | TradingView lightweight-charts v5 |
| Data | Finnhub.io free tier + optional TwelveData |
| Storage | localStorage only — nothing sent to any server |
| Deploy | GitHub Actions → GitHub Pages |
| Tests | Vitest (`npm test`) |

## Known conventions / gotchas

- `sectorTrend === true` means the sector ETF is in a **downtrend** (confusing name — do not invert). Consistent across `computeScore` and `generateThesis`.
- **Earnings proximity is not shown in the UI (removed v0.30):** no trade-window box, no Earnings column, no `E 5d` chip, no thesis warning. It never fed a score. `getDaysToEarnings` feeds the AI export and, since v0.39, one line on **open positions** (a report can jump the price past a stop) — don't reintroduce it as a trade window.
- `getDaysToEarnings` parses date strings as UTC midnight. In US timezones "today" may return 1 instead of 0 due to `Math.ceil` on a small negative diff — known, not a bug.
- **`TD_DAILY_BARS` (candles.js, 400)** is the one daily outputsize for every TD fetch *and* the `td_ts_1day_<sym>_1day_<N>` key the startup hydrate reads — a site with its own literal fetches fine but hydrates blank. 400 trading days ≈ 19 monthly bars; monthly RSI(14) needs 15 (250 gave ~12, so Timing's monthly-RSI points were unreachable). The chart's daily timeframes use it too, so opening a chart is a cache hit.
- TwelveData is rate-limited to 8 calls/min on the free tier. The `twelvedata.svelte.js` queue handles this; do not add raw fetch calls outside it.
- **Market cap currency:** the Finnhub metrics endpoint (`metric.marketCapitalization`) reports in the company's reporting currency (e.g. KRW for ADRs like SKM → "$21T"). Use `profile2` (`data.profile.marketCapitalization`, USD, cached 7d) for display. FundamentalsBar prefers `data.profile` and falls back to metrics.
- **EPS growth** is a ratio (percent YoY), so it's currency-neutral — a large negative for a foreign ADR is likely real, not a units artifact.
- **Finnhub metric ratios are PERCENT numbers, not fractions:** `roiTTM: 22` = 22%, `payoutRatioTTM: 45` = 45%, `dividendYieldIndicatedAnnual: 0.44` = 0.44%. Thresholds must be percent-scaled (`>= 20`, not `>= 0.20`) and test fixtures must use percent units too — fraction-scaled fixtures made broken thresholds pass in v0.20 (fixed in PR #49). When a new module consumes a metric field for the first time, check units against demoData.js or a real API response.
- **Quality data artifacts (v0.28–0.29):** missing inputs used to score as 0, so the gate rejected good names on data alone. Capex is read from `CAPEX_CONCEPTS` in order (PP&E → `PaymentsToAcquireProductiveAssets` NVDA/AMZN → `…OtherPropertyPlantAndEquipment` LLY, verified on live filings), with FCF yield falling back to `100 / pfcfShareTTM`; diluted shares fall back to `NetIncomeLoss / EarningsPerShareDiluted` (exact tags — GOOGL files no share-count tag); interest coverage uses the better of TTM and annual (AMZN TTM 0.6 vs annual 8.0); negative D/E (negative equity) scores 0 with a warning instead of the <0.5 tier; balance-sheet parts now reach their 25 cap (12/6/7). Quality is also computed at refresh from **cached** financials + earnings (`peekCache`, zero calls — the published snapshot carries both for `watchlist.json`), so the Long-Term scan sees it without expanding rows; uncached tickers stay lazy. The market regime is persisted in the supplement and restored on reload.
- **Valuation history** lives next to the metric: `data.metrics.data.valuationHistory = { pe, ps }` (`trimValuationSeries` keeps only quarterly `peTTM`/`psTTM`, annual fallback, newest 24 points — the rest of `series` is still dropped). Shown on the Long-Term card as "P/E now vs 5y median"; display-only, never feeds the status. Old `fh_fundamentals_*` cache entries (7d TTL) have no history, so it appears after the next fetch. **Always neutral-coloured (v0.34.1)**: `backtest:quality` showed no edge for a low multiple, so never give it green or orange.
- **Metric object path is `data.metrics?.data?.metric`** — the Finnhub payload wraps it in `{ metric, series }`. Passing `data.metrics?.data` gives a truthy object with zero expected fields (silent all-undefined reads, PR #49 bug).
- **profile2 marketCapitalization is in millions USD** — qualityScore multiplies by 1e6 for FCF yield.
- **Relative Strength (v0.11)** needs SPY history: App.svelte fetches SPY daily closes once per refresh (TD or Finnhub path, cached) and passes them to `computeRelativeStrength` per ticker → `data.rs = { rs1m, rs3m }`. RS = stock return − SPY return over ~21/63 trading bars. Candle sources are both oldest-first ascending (TD uses `order=ASC`).
- **One P/E: `trailingPE(metric)` (valuation.js, v0.34.3)**: `peTTM` first, null when `epsTTM` ≤ 0. Never read `peNormalizedAnnual` directly; it is the last fiscal year and doesn't match the 12-month growth in PEG.
- **On-screen score labels** are STRONG / GOOD / NEUTRAL / WEAK / VERY WEAK (`getBadgeStyle`); the internal badge ids keep their LONG/SHORT names and must not be printed. No text may tell the user to enter or stay out (`tests/peWording.test.js`).
- **Valuation metric keys (Finnhub):** `revenueGrowthTTMYoy`, `psTTM`/`psAnnual`. PEG is computed client-side from existing pe + epsGrowth (`valuation.js`), null when growth ≤ 0 or P/E ≤ 0. Since v0.30 **PEG and RS 3m feed `computeScore`** (plus the Quality Score); revenue growth and P/S stay display-only (they overlap PEG/Quality). The setup engines are unchanged.
- **RSI on a flat/halted series returns 50, not 100.** `computeRSI` / `computeRSISeries`: `avgLoss === 0 && avgGain === 0` → neutral 50. The genuine all-gains case (`avgLoss === 0, avgGain > 0`) still returns 100. Without this a frozen ticker reads "Overbought".
- **`chartAnchors.js` `MIN_BARS` is 30**, aligned with `computeIndicatorsFromCandles`' floor so AVWAP/POC/Fib/FVG never silently vanish while RSI/MACD still render off the same daily set. Don't raise it to 60.
- **`pct52wRange(price, low, high)`** clamps 0–100 (null on `high <= low` or falsy inputs). A live price can exceed the 7-day-cached 52w high on a breakout; this keeps the marker inside the bar.
- **Cache self-heals under quota pressure.** `writeCache` in both `finnhub.svelte.js` and `twelvedata.svelte.js` catches `QuotaExceededError`, calls the shared `evictStaleCache()` (exported from finnhub, one-way dependency) and retries once before raising the storage-full banner. Eviction is expired-only, not LRU — it won't reclaim space if everything is fresh.
- **`pruneOrphanedCache` also prunes `sv_` score history** for removed symbols; the 90-day self-trim only runs on write, which stops at removal. It never touches macro/watchlist/API keys. It also drops dead keys (`isDead`: removed features, `td_ts_1day_*` at a length other than `TD_DAILY_BARS`). Settings' `clearApiCache` lists what **is** cache, so a new key holding someone's own data is safe by default; a new cache prefix must be added to `CACHE_KEY`.
- All persistent state lives in localStorage. Score history keys: `sv_<SYMBOL>` (90-day retention, max 300 snapshots — Score-Z window). Refresh snapshot: `dashboard_supplement`. (Paper trades, price alerts, and the News UI were removed in the post-v0.19 mobile-fit round; the Settings portfolio-positions box and its store, which nothing read, in v0.31 — don't re-document them.) **`positions`** (v0.39) is the user's own data: never cache, never in the snapshot.

## Running locally

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # 717 unit tests, ~1s
npm run build     # production build → dist/
npx vite preview --base /Stock_Anaysis_Dashboard/   # prod preview (snapshot path is prod-only); without --base the JS 404s — vite.config sets base for `build` only
```

Vitest is scoped to `tests/**` in vite.config.js — do not remove that `include`, or it also runs suite copies inside `.claude/worktrees/` (and node_modules tests) whenever worktrees exist. Remove merged worktrees with `git worktree remove .claude/worktrees/<name>`.

## What's next (BACKLOG.md)

Open queue: **#1 Gemini inline analysis** (new outbound call, opt-in) · **#2 encrypted snapshot**. Dec 2026 replays rejected valuation in the Long-Term status, a higher STRONG cut-off, and more weight for news, insiders or beats. Details in `BACKLOG.md`.

`BACKLOG.md` also carries the parked/rejected decisions and the per-iteration rules: one feature = one branch = one PR, zero new API calls by default, display-only unless agreed, tests gate the merge.

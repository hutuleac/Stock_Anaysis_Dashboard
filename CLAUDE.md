# context-mode — MANDATORY routing rules

You have context-mode MCP tools available. These rules are NOT optional — they protect your context window from flooding. A single unrouted command can dump 56 KB into context and waste the entire session.

## BLOCKED commands — do NOT attempt these

### curl / wget — BLOCKED
Any Bash command containing `curl` or `wget` is intercepted and replaced with an error message. Do NOT retry.
Instead use:
- `ctx_fetch_and_index(url, source)` to fetch and index web pages
- `ctx_execute(language: "javascript", code: "const r = await fetch(...)")` to run HTTP calls in sandbox

### Inline HTTP — BLOCKED
Any Bash command containing `fetch('http`, `requests.get(`, `requests.post(`, `http.get(`, or `http.request(` is intercepted and replaced with an error message. Do NOT retry with Bash.
Instead use:
- `ctx_execute(language, code)` to run HTTP calls in sandbox — only stdout enters context

### WebFetch — BLOCKED
WebFetch calls are denied entirely. The URL is extracted and you are told to use `ctx_fetch_and_index` instead.
Instead use:
- `ctx_fetch_and_index(url, source)` then `ctx_search(queries)` to query the indexed content

## REDIRECTED tools — use sandbox equivalents

### Bash (>20 lines output)
Bash is ONLY for: `git`, `mkdir`, `rm`, `mv`, `cd`, `ls`, `npm install`, `pip install`, and other short-output commands.
For everything else, use:
- `ctx_batch_execute(commands, queries)` — run multiple commands + search in ONE call
- `ctx_execute(language: "shell", code: "...")` — run in sandbox, only stdout enters context

### Read (for analysis)
If you are reading a file to **Edit** it → Read is correct (Edit needs content in context).
If you are reading to **analyze, explore, or summarize** → use `ctx_execute_file(path, language, code)` instead. Only your printed summary enters context. The raw file content stays in the sandbox.

### Grep (large results)
Grep results can flood context. Use `ctx_execute(language: "shell", code: "grep ...")` to run searches in sandbox. Only your printed summary enters context.

## Tool selection hierarchy

1. **GATHER**: `ctx_batch_execute(commands, queries)` — Primary tool. Runs all commands, auto-indexes output, returns search results. ONE call replaces 30+ individual calls.
2. **FOLLOW-UP**: `ctx_search(queries: ["q1", "q2", ...])` — Query indexed content. Pass ALL questions as array in ONE call.
3. **PROCESSING**: `ctx_execute(language, code)` | `ctx_execute_file(path, language, code)` — Sandbox execution. Only stdout enters context.
4. **WEB**: `ctx_fetch_and_index(url, source)` then `ctx_search(queries)` — Fetch, chunk, index, query. Raw HTML never enters context.
5. **INDEX**: `ctx_index(content, source)` — Store content in FTS5 knowledge base for later search.

## Subagent routing

When spawning subagents (Agent/Task tool), the routing block is automatically injected into their prompt. Bash-type subagents are upgraded to general-purpose so they have access to MCP tools. You do NOT need to manually instruct subagents about context-mode.

## Output constraints

- Keep responses under 500 words.
- Write artifacts (code, configs, PRDs) to FILES — never return them as inline text. Return only: file path + 1-line description.
- When indexing content, use descriptive source labels so others can `ctx_search(source: "label")` later.

## ctx commands

| Command | Action |
|---------|--------|
| `ctx stats` | Call the `ctx_stats` MCP tool and display the full output verbatim |
| `ctx doctor` | Call the `ctx_doctor` MCP tool, run the returned shell command, display as checklist |
| `ctx upgrade` | Call the `ctx_upgrade` MCP tool, run the returned shell command, display as checklist |

## gstack

Use the `/browse` skill from gstack for all web browsing. Never use `mcp__claude-in-chrome__*` tools.

To install: `git clone https://github.com/garrytan/gstack.git ~/.claude/skills/gstack && cd ~/.claude/skills/gstack && ./setup`

Available gstack skills:
`/office-hours`, `/plan-ceo-review`, `/plan-eng-review`, `/plan-design-review`, `/design-consultation`, `/review`, `/ship`, `/land-and-deploy`, `/canary`, `/benchmark`, `/browse`, `/qa`, `/qa-only`, `/design-review`, `/setup-browser-cookies`, `/setup-deploy`, `/retro`, `/investigate`, `/document-release`, `/codex`, `/cso`, `/autoplan`, `/careful`, `/freeze`, `/guard`, `/unfreeze`, `/gstack-upgrade`

---

# Project State — Stock Analysis Dashboard v0.38

## What this is

Offline-first stock analysis dashboard for retail swing traders. Svelte 5 + Vite. No backend. All data via Finnhub free API (+ optional TwelveData). Deployed to GitHub Pages. Live: https://hutuleac.github.io/Stock_Anaysis_Dashboard/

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

## Key files

```
src/lib/
  indicators.js       — all indicator math (RSI, MACD, EMA, ATR, BB, ADX, Stoch) + priceReturn/computeRelativeStrength (RS vs SPY)
  scoring.js          — 9-signal scoring engine, thesis generator, badge logic, market-context holder (set/getMarketContext)
  signals.js          — weekly leading-signal engine (divergence, squeeze, volume, structure → Pullback + Momentum setups)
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
    EntryPanel.svelte       — Entry & Risk: one-line entry→stop→target + R:R, price ladder (1R/2R/3R), daily ATR line
    PriceChart.svelte       — candlestick + MACD/RSI/BB sub-panes
    FundamentalsBar.svelte  — all indicators displayed inline
    ThesisSummary.svelte    — plain-English score explanation
    MarketContextBar.svelte — 4 tiles: Volatility / SPY / F&G / Macro; rotation, breadth, BTC in the SPY tile's hover card
    DipRadar.svelte         — Dip Hunter collapsible watchlist-scan panel
    SetupRadar.svelte       — Setup Radar panel (radar.js)
    LongTermScanPanel.svelte — Long-Term Setup watchlist scan (longTermSetup.js)
    EtfDashboard.svelte     — UCITS ETF table (Stocks|ETFs header toggle) + catalog search add bar
    HighlightsStrip.svelte  — "Today": what changed in your companies, then chart setups (closed) + in-browser notifications
    ScanSummary.svelte      — one-line "Scans" summary; opens one scan panel + filters the watchlist to its tickers
    ListMoves.svelte        — "Your list" panel (listMoves.js)
    SettingsPanel.svelte    — API keys, AI prompts, notification toggle
    TooltipOverlay.svelte
  stores/
    watchlist.svelte.js     — ticker list, fetch orchestration
    etflist.svelte.js       — UCITS ETF catalog (+US proxy mapping) + proxy candle data
    prompts.svelte.js       — AI prompt templates (localStorage, seeded from DEFAULT_TEMPLATES)
    tooltip.svelte.js
tests/                — 43 files, 684 tests (~1s). One test file per lib module, same basename.
```

## Scoring engine (scoring.js)

- **Weights (v0.30):** Technical 35% / Fundamental 55% / Sentiment 10% (default). Horizon is months to years: fundamentals lead, sentiment (keyword headlines + sector momentum) is small because it rises with hype.
- **Fundamental (v0.30):** F1 PEG via `computePEG` (≤1 → 1.0 · ≤1.5 .85 · ≤2 .65 · ≤3 .4 · else .15), P/E bands only when PEG is undefined · F2 EPS growth · F3 Quality Score ×2 (≥75 1.0 · ≥65 .8 · ≥60 .65 · ≥50 .45 · ≥40 .3 · else .1; missing/INSUFFICIENT → neutral). Without quality loaded, fundamental is capped near 75 — Dip Hunter's fallback gate (fund ≥ 60) is therefore stricter than before.
- **Technical (v0.30):** strength is not penalised — 52w position ≥ 0.4 → 0.8 flat (a new high on solid numbers can be an entry), RSI ≥ 70 → 0.5 (was 0.25), Stoch ≥ 60 → 0.4 (was 0.2 above 75). T4 is now **3-month RS vs SPY** (`data.rs.rs3m`: >10 1.0 · >3 .8 · >−3 .55 · >−10 .35 · else .15); it replaced the one-day % move.
- **Regime shift:** VIX > 25 → 28/62/10; VIX > 35 → 22/68/10 (T/F/S)
- **SPY penalty:** downtrend → LONG scores pulled 20% toward 50
- **F&G modifier:** extreme greed > 75 → −2 only. The fear penalty (< 25 → −3, < 35 → −1) was dropped in v0.31 (a falling SPY is already penalised). Don't reintroduce it.
- **Badges:** STRONG_LONG ≥ 72 · LEAN_LONG ≥ 58 · NEUTRAL ≥ 42 · LEAN_SHORT ≥ 28 · STRONG_SHORT < 28. **What the user sees is `scoreTicker(symbol, data)`** (v0.36): `stableBadge` keeps the last label until the score is `BADGE_MARGIN` (3) points past the band edge. Last labels live in localStorage `scoreBadges`, written once at the end of `handleRefresh` (`saveBadges`, idempotent, so reloads and offline runs are safe). Use `computeScore().badge` only for the raw band. Tones are neutral/waiting, never green or red: the score showed no edge in the backtest.
- **Conviction:** % of signals aligned with score direction; HIGH ≥ 75% / MODERATE ≥ 55% / LOW ≥ 35% / MIXED

## Indicator math (indicators.js)

- **RSI(14):** Wilder's smoothing (RMA). Matches TradingView.
- **EMA:** SMA seed for first `period` values, then k=2/(n+1) multiplier.
- **MACD(12,26,9):** EMA crossover; crossover event = histogram sign flip.
- **ATR(14):** Simple average of last 14 true ranges — NOT Wilder's RMA. Small divergence vs TradingView ATR; fine for stop-loss guidance.
- **Bollinger Bands(20,2):** Population std dev (÷period). Matches TradingView.
- **ADX(14):** Full Wilder-smoothed +DM/−DM/TR pipeline. Final ADX is the Wilder RMA (average) of DX, bounded [0,100] — NOT the running sum (that bug inflated it ~period×; fixed v0.10).
- **Stochastic(14,3,3):** Raw %K, 3-bar SMA for %D, crossover on sign change.
- **Display-only signals (v0.12), all in `computeIndicatorsFromCandles` unless noted:** `computeEmaStack` (BULL STACK/BROKEN), `computeOversoldConfluence` (RSI<35 + price ≤ lower BB), `priceReturn`→`roc20`/`roc60`, daily `atr` (EntryPanel shows it as one "a normal day's move" line). `proximityTo52wHigh` runs at display time off the Finnhub `52WeekHigh` metric. EntryPanel's suggested stop uses **weekly** ATR (`data.weekly.atr`), entry − 2×ATR; R:R = (target − entry)/(entry − stop), target = `anchors.fib.swingHigh` when above entry — all in `entryPlan.js`. Position Size (2% rule, beta-adjusted) and the portfolio-value setting were removed in v0.26 — don't reintroduce.

## Setup signals (signals.js)

Leading-signal layer on **weekly** candles (adapted from the range-finder crypto project's signal engine). Two separately-scored setups per ticker:
- **Pullback / Accumulation** (0–10): bullish RSI divergence + downtrend exhaustion + volume dry-up + lower-half range position. Buy weakness before the turn.
- **Momentum / Breakout** (0–10): BB squeeze resolving + structure breakout + volume expansion + weekly EMA reclaim. Buy strength as a trend starts.

Each returns `{ score, label, components[], readiness: WAIT/WATCH/SOON/ACT, etaWeeks }`. Entry point `computeSetupSignals(weeklyRaw)`; returns null if < 20 weekly bars. Wired into App.svelte on the existing weekly candle fetch (all three paths: TwelveData, Finnhub, cache-hydrate) — zero new API calls. Range position is computed from the weekly candles themselves, not Finnhub 52w metrics, keeping signals.js self-contained.

**Momentum C2 structure ladder (v0.24):** `BREAKOUT 3.0 > RANGE_FORMING 2.0 > STABLE 1.5 > TREND_EXHAUSTION 0.5`. Exhaustion and range-forming previously shared one `else if (Bullish)` branch worth 2.0, which scored a topping trend above a clean one — they mean opposite things to a breakout setup, so they are scored separately. Don't re-merge them.

**Inversions from the crypto source** (grid bots want chop; we want trends): high ADX/trend is positive for momentum, divergence is used long-only (bullish at lows), and everything runs on weekly not 4H. Crypto-only inputs (funding, OI, order-flow CVD) were dropped. Squeeze COMPRESSING is gated on bandwidth percentile (scale-agnostic across tickers), not an absolute bandwidth level.

## Setup Radar (radar.js)

Watchlist-wide surface for the weekly setups above (`computeSetupSignals`), display-only. `computeRadar(list)` picks the stronger active (WATCH/SOON/ACT) setup per ticker and tags it with a **`category`** (v0.21):
- **ACCUMULATION** (Pullback setup — buy weakness before the wave): the leaders `rs3m > 0` gate is **deliberately NOT applied** — laggards/red names are exactly what a buy-weakness setup wants, so they're allowed and `rs3m` may be null/negative.
- **BREAKOUT** (Momentum setup — confirmation as a leader's trend starts): leaders gate **kept** (`rs3m > 0`, finite required).

Both buckets still require revenue growth > 0 and PEG < 3 (quality). `SetupRadar.svelte` renders the two as separate labelled sections; null/negative RS is guarded in the UI. AVWAP-reclaimed + POC-not-below nudges readiness one tier (never demotes). Rejected (Jul 2026, deliberate): A) an overbought/extension guard on Momentum and B) relaxing the leaders gate globally — Peter watches entries manually instead. The split (C) + Dip fear gate (D) shipped; A/B did not.

Each hit carries **`waitingOn`** (v0.25) — the active setup's own `components[]` ranked by points left (`rankGaps` in `readiness.js`), e.g. `Bullish Divergence +2.5`. No score-based `tierHint` here: readiness is gated on `score + urgencyBonus` in `signals.js` (its own 8/6/3.5 bands, not the shared 7/5/3) and then can be nudged a tier by AVWAP/POC above — the displayed `setupScore` alone doesn't determine the badge, so a distance-to-tier hint on it would mislead. `etaWeeks` already covers "when" for this panel.

## Dip Hunter (dip.js)

Watchlist-wide scan for early entries in quality names on sale — display-only, does not feed `computeScore`. Two stages, entry point `computeDipRadar(list, marketCtx)`:

1. **Quality gate** (`gateMetrics`): when `data.qualityScore` is known, it is the gate — total ≥ `QUALITY_GATE` (60, exported from `longTermSetup.js`), one definition of "quality company" shared with Long-Term. A good name with one down year (negative EPS/revenue growth) stays eligible. Fallback while quality isn't loaded (or INSUFFICIENT_DATA), ALL must pass: EPS growth > 0, revenue growth > 0, net margin > 0, PEG < 3 (via `valuation.js`, skipped if growth ≤ 0), fundamental score ≥ 60.
2. **Dip score**, 0–10 across 9 components, rebalanced whenever a component is added — always keep the maxes summing to 10:

| Component | Max | Signal |
|---|---|---|
| Market Fear | 1.5 | F&G in fear zone + SPY below EMA50 — **gated on stock-specific weakness (v0.21):** only counts when this ticker's own Oversold / Drawdown / 52w-Low fired, else 0. Stops a rising, high-RSI name banking the market-wide 1.5 and masquerading as a dip in a fearful tape |
| Oversold | 1.5 | RSI tiers + z-score ≤ −1.5 + BB confluence |
| Drawdown | 1.0 | 60d/20d ROC decline |
| 52w Low | 1.0 | proximity to 52-week low (own tiers, not folded into Drawdown) |
| Turn | 1.0 | MACD histogram just crossed bullish — leading reversal, complements the coincident Oversold reading |
| Rel. Strength | 1.0 | mild RS underperformance vs SPY (−5% to −15%) reads as overreaction; beyond −15% or positive RS scores 0 — extreme weakness is a flag, not a discount |
| Value | 1.0 | grades PEG *within* the gate's <3 band — PEG<1 scores higher than PEG 2–3 |
| Smart Money | 1.0 | insider net-buying (MSPR) + ≥60% analyst buy ratio, not deteriorating |
| OBV | 1.0 | OBV rising while price is still declining (60d ROC ≤ −8%) signals accumulation — a more real-time smart-money tell than the 7d-cached insider/analyst data |

**Risk context (not scored, never gates):** a strong-ADX (>35) downtrend that hasn't stalled (60d ROC ≤ −8%) caps readiness at WATCH. A broken most-recent swing-low support level (`data.indicators.swingLows`) is flagged in the UI. Both surface as warnings only — they never add or remove score points.

Readiness: `ACT` needs score ≥ 7 **and** a non-zero Fear component — which now (v0.21) requires *both* a fearful market **and** this ticker being genuinely down, so ACT never fires on a greedy market or on a name that isn't itself on sale · `SOON` ≥ 5 · `WATCH` ≥ 3 (below 3, excluded entirely). All inputs are already computed elsewhere on the ticker object (`data.indicators`, `data.rs`, `data.smartMoney`, `data.metrics`) — zero new API calls.

Each hit also carries **`tierHint`** and **`waitingOn`** (v0.25, `readiness.js`'s `scoreTierHint`/`rankGaps`): a 6.2 shows `+0.8 to Confirmed`; a score ≥ 7 stuck below ACT names the actual reason — `needs market fear` or, taking precedence since it wins the readiness gate outright, `capped by downtrend` (mirrors the risk-context caps above) — instead of leaving the gate to be reverse-engineered from the source.

## ETF section (etf.js)

Dedicated `Stocks | ETFs` header-toggle view for Ireland-domiciled accumulating UCITS ETFs, months-to-a-year horizon. **Key decision:** Finnhub/TwelveData free tiers have no European-exchange candles, so every UCITS ETF is mapped to a US-listed proxy tracking the same index (CSPX/VUAA→SPY, CNDX/EQQQ→QQQ, SMGB→SMH, AIAI→THNQ, AIRO→BOTZ, IUES→XLE, INRG→ICLN); all math runs on the proxy — zero new APIs. Displayed price is the proxy's (USD). Spec: `docs/superpowers/specs/2026-07-06-etf-section-design.md`.

Entry point `computeEtfSignals(list, spyCloses)` — per proxy `{ price, rs, groupMedianRs3m, entry, exit }`, null under 20 weekly bars. Two 0–10 scores (component maxes sum to 10, dip.js convention):

- **Entry** (buy weakness): Oversold 3.0 (weekly RSI tiers + weekly BB touch) · Rotation 3.0 (mild RS3m lag vs SPY + vs group median; **0 if rs3m < −25** — falling knife) · Turn 2.0 (weekly MACD bull cross + bull divergence) · Drawdown 2.0 (off 52w daily high).
- **Exit** (sell exhaustion): Overbought 3.0 (weekly RSI ≥65/70/75) · Extension 3.0 (% above weekly EMA30) · Rotation Loss 2.0 (rs1m negative while rs3m positive = capital rotating out) · Climax Vol 2.0 (weekly volume ≥1.5×/2× avg, only when wRSI ≥ 60).
- **Entry calibration (Oct 2026 replay, 11 proxies × 19 months):** before it, SPY/QQQ never got past 3.8 even at the Mar-2026 dip. Now: Rotation is dropped for `CORE_PROXIES` (SPY/QQQ/RSP) and the score rescaled to 10; Drawdown is in σ of the fund's own 252-day realized vol (0.6/0.45/0.3/0.15), fixed % bands only without a vol reading; Oversold and Turn use the min weekly RSI / any MACD bull cross over the last 3 weeks (the low and the turn are weeks apart on weekly bars). Result: ACT 1.8% of fund-weeks, SOON+ 7.3%; SPY reaches SOON at a 9% oversold dip. A V-bottom still can't reach ACT — the weekly MACD crosses after the discount is gone. Don't tune further on that one event.
- Readiness both: ACT ≥ 7 · SOON ≥ 5 · WATCH ≥ 3 · else WAIT (no filtering — table shows all). Both scores also carry **`tierHint`**/**`waitingOn`** (v0.25) — these bands match the shared `scoreTone()` exactly, so unlike Setup Radar there's no rank/nudge divergence to worry about.

Display-only (does not feed `computeScore`). Catalog in `etflist.svelte.js`, localStorage key `etfList`, user-editable (add needs UCITS ticker + US proxy). Proxy candles fetched in `handleRefresh` per unique proxy (SPY/QQQ usually cache hits) and hydrated on startup from `td_ts_1day_<proxy>_1day_250`.

Each proxy also carries display-only `indicators { trendState, wRsi, rangePos52w, roc13w }` feeding `generateEtfThesis()` in the expanded row. The add panel searches a curated ~55-fund UCITS catalog (`etfCatalog.js`). The Today strip (`HighlightsStrip.svelte`) has two lines. **What changed** (`companyChanges.js`): `updateLog(log, list, now)` compares each company with the last visit and logs a new report (earnings-history year+quarter, only forwards), Quality crossing 60 with a ±2 margin (skipped when a component is missing), and `epsGrowthQuarterlyYoy` / `revenueGrowthQuarterlyYoy` changing sign. The first reading is the baseline, never news; events live 21 days. State is per browser in localStorage `companyLog` (kept by "Clear cache"), written only when App passes `ready` (not demo, not mid-refresh). Opt-in notifications fire on the fresh events. **Chart setups**: `computeHighlights` = the SOON/ACT setups, dips and ETF rows, closed by default. The v0.33 "good companies below their usual price" list was removed after `npm run backtest:quality` showed no edge; don't bring it back.

**Published snapshots (deploy.yml + scripts/snapshot.mjs):** the reliable clock is an **external pinger** (cron-job.org, set up by Peter outside the repo, README has the settings) calling `workflow_dispatch` with `mode=auto` every 20 min, 09:30–16:50 ET weekdays. The workflow's own crons (`17,47 13-21 * * 1-5`, every 30 min across the session in EDT and EST) are **backup only**: GitHub starts them 3–18 h late or drops them (none ran during market hours Dec 7–9 2026). The `gate` classifies scheduled and `auto` runs by the New York time they actually start: weekday 09:30–16:25 → `open` (intraday, ~40 Finnhub calls, 0 TD), anything else → `close`. A timed close (`SNAPSHOT_TIMED=true`: cron or `auto`) in a session that already has one becomes `reuse` (16:25 → 16:25 ET session day); a manual dispatch with the default `mode=close` always refetches. Skipping runs lost whole days twice (Oct 19–Nov 7, Dec 1–3 2026) while reporting green — **never add a skip to the gate again**. `deploy-pages` runs after a wait and retries once: it can fail to find the just-uploaded artifact. `snapshot.mjs` throws when no quote came back this run, so a dead key fails the job (red run, live site untouched) instead of publishing old prices under a fresh `generatedAt`. GitHub disables scheduled workflows in public repos after 60 days without a push; the header's ⚠ age label is how that would show. `snapshot.mjs` loads the **real** `finnhub.svelte.js` / `twelvedata.svelte.js` through Vite `ssrLoadModule` against an in-memory localStorage, runs the same fetches the app does for `watchlist.json` + ETF proxies + SPY, and publishes the resulting `fh_*` / `td_*` cache entries as `snapshot.json` (it aborts if a key string would leak). `close` = a fresh run; `open` = start from the live snapshot so only expired entries refetch (quotes, F&G, BTC); push deploys `reuse` the live file and make zero calls. `scripts/fetch-macro.mjs` → `macro.json` runs on every deploy. Secrets: `FINNHUB_API_KEY`, `TWELVEDATA_API_KEY`, `FRED_API_KEY`. Deploys queue (`cancel-in-progress: false`) so a push never kills a snapshot run.

**Daily input archive (`scripts/archive.mjs`, v0.32.3):** the last steps of `deploy.yml` save each session's close to the private repo `hutuleac/dashboard-data` as `YYYY/YYYY-MM-DD.json.gz` (~37 KB): every `fh_*` entry, `macro.json` and the engine version + commit, without candles (refetchable). It exists because Quality / PEG / news can't be rebuilt as they were on the day. The day comes from the quotes' own timestamps, not the run time; already saved = skipped, so any later deploy that still carries the close fills a failed push. Pushes with a write deploy key scoped to that repo (secret `DATA_REPO_DEPLOY_KEY`). Never put archive data in `public/` or this repo — both are public.

**Backtest (`scripts/backtest.mjs`, `npm run backtest`, v0.32.4):** local only. Replays setups (readiness as shown, via `tickerSetups`, plus the 3m-RS leaders gate), Timing Score and ETF entry/exit week by week on ~10y of daily bars, each week seeing only the live `TD_DAILY_BARS` window, entry on the next close. Groups: the watchlist, the Dow 30 of January 2016 (control without hindsight) and the ETF proxies. Edge is measured against the same ticker's average week; p comes from sliding all signals together in time. Key in `.env.local`; data and `report.md` in `.backtest.local/` (git-ignored, never publish). Not covered: revenue/PEG gates, Quality, news, F&G (Timing falls back to volatility). Re-run with `-- --cached` after changing an engine, and before claiming a signal works.

**Fundamentals backtest (`scripts/backtest-quality.mjs` + `scripts/edgar.mjs`, `npm run backtest:quality`, v0.33.1):** local only, same `.backtest.local/`. `edgar.mjs` turns SEC company facts into the Finnhub metric shape as known on a past date (rows count from `filed`; TTM = annual + YTD − prior YTD; per-share figures adjusted by the hand-kept `SPLITS` table — **a new split in a tested ticker must be added there**; `OLD_CIK` for re-registered companies). Every 4 weeks since 2016 each rule's stocks are compared with the group average on the same date (S&P 100 of Jan 2016, and the watchlist); p comes from shuffling tickers. Checked against live on Dec 23 2026: all 14 watchlist names on the same side of the Quality 60 gate. Not reproducible from EDGAR: earnings beats (Quality is rescaled from 90 points) and Finnhub's forward-looking `pegTTM`. Outcome: no rule that picks cheap or high-quality names beat the average reliably.

**Risk notes backtest (`scripts/backtest-risk.mjs`, `npm run backtest:risk`, v0.37):** local only, no network. Backs the two risk notes in the summary. A low P/E against the company's own median was followed by lower profit far more often, step by step and in both halves; that finding came from a follow-up, and the check on companies outside the sample was too small to confirm it. The planned version (low P/E plus a quarter below last year) missed its pass mark, so it was not built. Deeper past falls go with deeper falls in the next year, moderately.

**Past falls (`data.pastFalls`, v0.37):** `fetchPastFalls` asks TwelveData for 5000 daily bars (one credit) and stores only the summary under `td_falls_<SYM>`, 7-day TTL. Never cache the raw series, it would fill localStorage. The close snapshot carries it for `watchlist.json` and keeps entries under a week old; `handleRefresh` only reads the cache, and opening a row fetches it for other stocks (TD key needed).

**List and index (v0.38):** `listMoves(series, spy)` works on `cachedDailyCloses` (the engines' own 400-bar cache or the demo series, zero calls); App recomputes it when a refresh ends, because the cache isn't reactive. Bets = n / (1 + (n−1) × average correlation), equal amounts assumed. `updateListLog` keeps one entry per list (edits of one day joined, max 12), written by App only outside demo mode and refreshes; a stock that merely lost its prices never counts as removed, and "Clear cache" keeps the log. `td_falls_<SYM>` also stores `ret` (1/5/10-year price returns, no dividends), and `cachedPastFalls` adds SPY's as `spy`. The close snapshot fetches SPY too and refetches entries without `ret`.

**Waiting is not advice (v0.38):** `scripts/backtest-index.mjs` (`npm run backtest:index`, local, no network) found that holding cash for a 10–30% drop did no better than buying every month. So no text may suggest waiting for a price: say "missing", not "waiting on"; `timingHint` names the next band without a countdown. Don't bring the countdown back.

**Fear & Greed backtest (`scripts/backtest-fear.mjs`, `npm run backtest:fear`):** local only; index history since 2011 from the public whit3rabbit/fear-greed-data set (CNN's own endpoint refuses automated requests). Main question: does SPY do better after extreme fear? It missed its pass mark: a small lift over the next months, gone after a year. The F&G < 30 boost (WATCHLIST → ACCUMULATE), run on the app's own statuses, picked names that did no better than the group, and the reading over 75 was not followed by weaker 6 or 12 months. So the boost was removed in v0.38.3 (don't bring it back; the script keeps a copy), and no text may present fear as a reason to buy. F&G still gives up to 15 Timing points.

**News backtest (`scripts/backtest-news.mjs`, `npm run backtest:news`):** local only; needs `FINNHUB_API_KEY` in `.env.local`, about half an hour of downloads the first time, then `-- --cached`. Tests the app's headline score (one year), insider net buying as Dip Hunter reads it (since 2016) and results against estimates (4 quarters). None passed its mark. Taking the Fear & Greed points out of Timing was tried too and did not help, so they stay.

**Main score backtest (`scripts/backtest-score.mjs`, `npm run backtest:score`):** local only, no network, on the data `backtest:quality` downloaded. Runs the real `computeScore` through `replayQuality`'s `visit` hook and compares the top and bottom fifth by score, each badge band, and the score without PEG/P/E or without Quality. Sentiment stays at 50 (no news, sector or macro history), so bands are approximate; read the fifths first. Report: `.backtest.local/report-score.md`. Outcome: a high score did not beat the group average, so describe it as a summary of the company, never as a forecast. Don't tune weights on this one sample.

In the browser (prod only), `seedSnapshot` writes the entries that are newer than this browser's own. Then `handleRefresh({ offline: true })` recomputes every panel with `setNetworkEnabled(false)`: fetchers resolve from cache, quotes come back `stale` from the snapshot, and nothing is spent. That works **with no API keys**: it replaces demo mode whenever a snapshot exists. The header shows "Intraday/Close snapshot · <date time>", amber ⚠ past 4 days; Refresh (keys required) is the live path and clears the label. Offline runs skip `storeScoreSnapshot` (reloads would stack duplicates). F&G and BTC honour `setNetworkEnabled(false)` too — a snapshot view stays on the snapshot's clock. `pruneOrphanedCache` always keeps the sector ETFs (`ALL_SECTOR_ETFS`): it runs while the offline pass is suspended on its first `await`, and once deleted the seeded XLK…XLC quotes before `fetchMarketContext` read them. Sector momentum (`sm_<ETF>`) stores one sample per trading day keyed on the quote's `t`. The snapshot is skipped if this browser refreshed live after it was generated. Tickers not in `watchlist.json` need browser keys. `PriceChart` routes daily timeframes through `fetchTimeSeries` even without a TD key (the seeded cache has them); only intraday (1h) needs a live TD key.

**`HARDCODED_ETFS` additions are not migrated into existing installs** — `localStorage['etfList']` is written once and never reconciled, so a user from before the change (e.g. `XDEW`, added Aug 2026) has to re-add the fund via catalog search. Keep that in mind before assuming a catalog entry is visible to everyone.

All 8 Entry/Exit components and both section headers have `tipAction` tooltips (`TIPS.etf*Comp`, mapped via `EtfDashboard.svelte`'s `COMPONENT_TIPS`) — the same "what it measures / exact thresholds / why it matters" pattern as the Long-Term chips.

## Long-Term Dip Buying framework (timingScore.js / qualityScore.js / longTermSetup.js)

Three-slice framework for long-horizon accumulation, all display-only:

- **Timing Score** `computeTimingScore({ dailyCandles, weeklyCandles, marketContext })` → 0–100 = drawdown 25 + **phase 50** + market 25 (caps exported as `TIMING_MAX`; `longTermIndicators.js` imports them). **Phase is the best of three paths, not their sum (v0.28):** Oversold (D/W/M RSI + capitulation volume), Reversal (divergence, EMA20 reclaim, MACD, up/down volume — scored 0 unless drawdown ≥ 8, i.e. something to turn from), Base (BB-width percentile, base length, volume breakout; the base is measured to the *prior* bar so a breakout can fire). Result carries `paths` + winning `phase`; the UI names the Phase row after the winner. Summing the paths capped real data at ~60 (Oct 2026 sweep: 26 symbols × 19 months, never ≥ 70), so ACCUMULATE could only come from the panic boost of the time. After: STRONG on ~2% of days in a calm bull, ~10% in a fearful bull. Market = trend (BULL 10 / LATE 6 / CHOP 4 / BEAR 0, or SPY>EMA50 6) + sentiment (F&G <25 15 · <35 11 · <45 7 · <55 3; volatility fallback when F&G is missing) — systemic risk is the credit-stress gate's job. Null-safe: missing components are omitted, all-null → total null. Primitives live in `technicalPatterns.js`. Market ctx comes from App.svelte's `timingMarketContext()`.
- **Quality Score** `computeQualityScore({ metric, marketCap, financials, earnings })` → 0–100 across profitability 30 / cashFlow 25 / balanceSheet 25 / shareholderReturn 10 / earningsQuality 10. Label INSUFFICIENT_DATA under 3 non-null components. Computed at refresh **from cache only** (`peekCache`, zero calls — the published snapshot carries financials + earnings for `watchlist.json`); a ticker with nothing cached still loads lazily on row expand (`loadQualityScoreForTicker`, 2 cached Finnhub calls: financials-reported 7d + earnings 24h). Both paths go through `qualityFrom()` in App.svelte. The cached path must run **before** the per-ticker `setMarketData` in `handleRefresh`: the store copies, so later writes to `results` never reach the UI (until v0.32.2 every score ran without quality until the row was expanded; `tests/refreshOrder.test.js` guards the order). `QUALITY_GATE` (60, `longTermSetup.js`) is also Dip Hunter's gate. `parseFinancials` extracts FCF/buyback/diluted shares from the raw financials-reported payload by concept substring.
- **Revenue history (v0.21):** `parseRevenueHistory(reported, years=5)` in `qualityScore.js` reuses the exact same financials-reported payload as `parseFinancials` (zero new API calls) to extract annual revenue + YoY growth per fiscal year, oldest→newest. Revenue concept tag varies by filer/era, tried in priority order (`REVENUE_CONCEPTS`: ASC 606 tags → `salesrevenuenet` → generic `revenues`) via the same `findConcept` substring-match helper. Stored as `data.revenueHistory` alongside `qualityScore` in `loadQualityScoreForTicker` (App.svelte). Rendered as a 5-bar mini chart (green/red by YoY sign, hover tooltip per bar) in the WatchlistTable Long-Term Setup card, right of "Why this score" (bottom row) — answers "is growth accelerating or decelerating", which the single YoY number in FundamentalsBar's `revenueGrowthTTMYoy` chip can't show on its own. Not surfaced in `LongTermScanPanel`.
- **Long-Term Setup** `buildLongTermSetup(timingScore, qualityScore, { creditStress })` — fixed gate matrix (never blends the totals): timing STRONG×quality ≥60 → ACCUMULATE; STRONG×weak/unknown → OVERSOLD_BUT_CAUTION (UI: "CHECK QUALITY"); WATCH×good → WATCHLIST; WEAK → WAIT. Rendered in the WatchlistTable expanded row + `LongTermScanPanel`.
- **Indicator breakdown:** `longTermIndicators.js` (`timingChips` / `qualityChips`) maps the component sub-scores into labelled chips — pure formatting, zero new compute; colours come from the shared ramp (see Colour system). The expanded card uses `timingRows` / `qualityRows` instead (see Long-Term Setup card below); scan-panel rows show T/Q totals + timing chips. Timing chip maxes are imported from `TIMING_MAX`; the quality ones are mirrored literals — `tests/longTermIndicators.test.js` asserts both sets sum to 100.
- **HY credit-stress gate (FRED `BAMLH0A0HYM2`):** `deriveMacroRegime` adds `creditStress` — STRESS when HY spread > 5% or Δ ≥ +0.5pp over ~20 sessions, ELEVATED 4–5%, CALM below. STRESS demotes ACCUMULATE → OVERSOLD_BUT_CAUTION (systemic risk, not a dip); ELEVATED appends a staged-entries reason. This is the **only macro input that changes classification** — everything else in the Macro tile is context-only. Deliberately rejected as redundant/YAGNI (Jul 2026): T10Y3M, DFF, ICSA, Alpha Vantage fallback, CBOE vol indices, direct SEC EDGAR (Finnhub financials-reported *is* EDGAR data).
- **Where it renders:** the Long-Term Setup card and the `ThesisSummary` / Trade-Window block are **one** card in `WatchlistTable.svelte`'s `expandedPanel` snippet. `ThesisSummary` is rendered only from there — `EntryPanel.svelte` does not import it. Every element in the card (status badge, both totals, all 8 component rows) has a `TIPS.lt*` tooltip; the chip→tooltip mapping is `WatchlistTable.svelte`'s `LT_CHIP_TIPS` — keep it in sync with `longTermIndicators.js`'s component keys.

## UI conventions

- **Text sizing.** `html { font-size: 130% }` in `app.css` stays, which makes `1rem = 20.8px` — so `text-xs` is 15.6px and `text-sm` 18.2px, too large for dense rows. Dense UI (table rows, scan panels, chips) uses absolute-px literals with a floor of **`text-[12px]` / `text-[13px]`**; prose and cards use the rem scale. Do not sweep the literals to `text-xs`: it's a 1.56x jump that blows out every `sm:w-*` column.
- **Token ramp is AA-calibrated:** `text-muted #94a3b8`, `text-secondary #cbd5e1`, `border #2b3a4f`. The earlier muted (#64748b) was ~4.1:1 on `surface-900` and failed AA. Move the three together or the hierarchy collapses.
- **Mobile (≤ sm):** dense rows use `flex-wrap` with fixed column widths gated behind `sm:` (`sm:w-16 shrink-0`) so they wrap on a phone and keep desktop alignment; `MarketContextBar` sub-lines are `sm:truncate` so they wrap rather than ellipsing mid-sentence. The bar for any mobile change: rendered at 402x874, `scrollWidth === clientWidth`.
- **Version badge is derived** from `package.json` `version` — App.svelte renders `v{major.minor}`. Bump the minor for a feature round; patch bumps don't move the badge. Never hardcode a version string.
- **Tooltips:** every indicator uses the rich `tipAction` card, not a native `title=`. Labels and colours that appear both inline and in a tooltip are single-sourced from one const (RSI bands, Score-Z) — the class/hex pairs drifting apart is a recurring bug in this codebase.

## Colour system (tone.js / readiness.js / longTermIndicators.js)

`tone.js` holds **the** palette — `good` green · `partial` amber · `caution` orange · `danger` red · `waiting` slate · `none` grey — plus `toneColor()` / `toneStyle()`. Everything that colours a state imports from here; nothing redefines a hex locally for a shared state.

**Setups are descriptions, not calls (v0.33).** The engines keep ACT / SOON / WATCH / WAIT internally; `readiness.js` is the only place that turns them into a label (`readinessLabel`: Confirmed / Forming / Early / None) and a colour. ACT is `neutral` (near-white), SOON and WATCH `waiting`, WAIT `none`. The backtest found no proven timing value, so **never give a setup, dip or ETF entry/exit green, amber or red**, and never print the raw tier. This replaced `signalTone` and the direction argument of `scoreTone`. Don't reintroduce a local readiness ramp.

- **Per-engine score bands stay per-engine.** Setup Radar's 4.5 cutoff mirrors `signals.js`'s own FORMING band and is deliberately *not* the 5.0 that Dip/ETF use — only the colour resolution is shared, not the thresholds.
- Class-vs-hex disagreements inside `FundamentalsBar` (RSI, ADX, Stoch, Conviction, Volume, support proximity) and `EtfDashboard` (PULLBACK trend state) were the same defect in miniature — the inline text said purple `uncertain`, the tooltip hex said amber, for the same condition. The class now follows the hex. `uncertain` (purple) is no longer used for a "middle" state anywhere.

### Long-Term Setup card

One colour ramp across the whole card so a colour means the same thing on every element — status badge, Timing/Quality totals, all 8 component rows, the verdict line, and the scan-panel rows. Display-only, zero new math.

- **`TONE`** (now in `tone.js`, shared with every readiness badge) is the single source: `good` #22c55e (working for you) · `partial` #f59e0b (partly there) · `caution` #f97316 (timing is there, quality gate is not) · `waiting` #94a3b8 (not contributing yet — what you're waiting on) · `none` #6b7280 (no data). A real **0 is `waiting`, a null is `none`** — a zero is information, a missing input is not. Both components render the tint via `chipStyle()` / `statusStyle()`, which return inline `color:…;background:…` strings, not Tailwind classes, so the ramp can't drift between the two panels.
- **`statusTone`** gives ACCUMULATE (neutral) / WATCHLIST (amber) / OVERSOLD_BUT_CAUTION (orange) three different colours. They used to share one purple `uncertain`, which hid the most important distinction in the matrix: a good name waiting on timing vs a cheap name that failed the quality gate.
- **Totals use the gate bands, not the fill ratio** (`timingTone` / `qualityTone`): 70 is the timing gate, 60 the quality gate, so a 62 quality reads `partial`, not `waiting`. These mirror `timingBand`/`qualityBand` in `longTermSetup.js` — if those thresholds move, move these.
- **`timingHint` / `qualityHint`** name the next band next to a total: "watchlist timing starts at 50" (no countdown, see v0.38 above) and "3 pts to good quality (65+)". Null at the top band.
- **Card layout (read top-down, no cross-referencing):** status badge + `reasons[0]` verdict sentence once at the top → Timing | Quality side by side (`lg:grid-cols-2`, stacked on phones) → "Why this score" + trade window | Revenue (5y) (same 2-col grid; full width when no revenue data). Each section is a total + band hint, then **one row per component**: label · fill bar · `score/max` · `+gap left`, with the reading behind it on an indented second line. Rows come from `timingRows` / `qualityRows` (longTermIndicators.js) sorted by gap, biggest first — the top row *is* what the entry is waiting on, so there's no separate "waiting on" line, no free-floating signals list and no colour legend. Null components sink to the bottom.
- **`computeTimingScore` returns `notes`** — the same `signals` / `warnings` strings keyed by component (`{ text, warn }`), so a warning like "Broad market trend is still negative" sits on the Market row. `signals` / `warnings` stay flat for export and the scan panel.

## Deep-dive expanded row (WatchlistTable.svelte, v0.26)

The expanded row is the primary surface. Desktop order (v0.35): **summary → chart → Entry & Risk | Setups (side by side) → Indicators (closed) → Long-term details (`ltCard`, closed) → AI export**. Mobile: the same order, with Chart and Entry & Risk also collapsible (open). The open/closed state is shared across stocks for the session.

- **Summary** (`companySummary.js`, `summaryCard` snippet): headline + four rows, from data already loaded. `riskNotes` lists what applies and the summary shows the first: losing money, revenue shrinking, EPS down > 10%, quality < 60, P/E ≥ 25% below own median (`LOW_PE_PCT`, "Cheap, maybe for a reason"), P/E ≥ 50% above own median, price > 10% below EMA200. It describes, never advises.
- **`statusLabel`** (longTermIndicators.js) is the only way to print a long-term status: ACCUMULATE → "QUALITY + TIMING" (neutral tone, never green), OVERSOLD_BUT_CAUTION → "CHECK QUALITY".

- **Verdict sentence**: `reconcileVerdict(badge, rows)`, one line under the summary, shown only when the short-term score and a chart setup need reconciling. Only setups the radar surfaces (`inRadar`) count. Badge + score + bar live once, in the row above.
- **Setup rows** come from `tickerSetups(symbol, data, dipCtx)` (radar.js): same AVWAP/POC nudge and gates as `computeRadar`, dip row straight from `computeDipRadar`. **Never derive a row's readiness from `data.setups` directly** — that is how the row and the radar contradicted each other.
- **`BADGE_BANDS`** (scoring.js) is the one source for badge, row score colour, the bar's band tints and `TIPS.score` ranges. The row colour used 70/30 while the badge used 72/28 before.
- FundamentalsBar takes `defaultView` — the active setup's playbook (`trend` for a breakout, `pullback` otherwise, `all` when none).
- **Colour only verdicts**: neutral facts (Mkt Cap, Div Yield, EMA values, un-thresholded metrics) are `text-secondary`; ADX is green only on the Trend tab; below-EMA is neutral on the Pullback tab; lagging RS in an ACCUMULATION radar row is `waiting`, not red.
- Stale quotes are flagged once in the header (`⚠ Quotes 12 min old`), not per row.

**Table-first (v0.26):** Setup Radar / Dip Hunter / Long-Term panels are closed behind `ScanSummary` (`Setups 1 Forming · Dips 0 · Long-term 0 of 13 quality + timing`). Clicking an item opens that panel (App `openScan`, bound via function bindings to each panel's `collapsed`) and filters the watchlist (`tableFilter` → `WatchlistTable filterSymbols`); clicking again, the panel header, or "clear filter" closes both. The table's **Signals** column (and the mobile card's chip row) is `signalChips(rows, ltSetup)` from readiness.js — only radar-surfaced setups, no WAIT chips. On phones Market Context starts collapsed and the Today strip is one scrollable line: acceptance is the first watchlist card above the fold at 402×874 and 1440×900.

## Two-view playbooks (FundamentalsBar.svelte)

The expanded row's indicator bar carries ~29 cards. An `All | Trend Setup | Pullback Setup` toggle filters the **technical** cards down to the playbook being considered — display-only, zero new math, zero new API calls.

- Membership is two string sets in the component: `VIEW_CARDS.trend` / `VIEW_CARDS.pullback`, plus `CORE` (T/F/S, Conviction, Score Z) which is shown in every tab because it's score context, not setup-specific. Cards in both playbooks (MACD, OBV, Volume, 52W Range) are simply listed in both sets.
- Each card block is wrapped in `{#if show('<key>')}`; the key is the card's identity. **`tests/fundamentalsBarViews.test.js` parses the source** and asserts every rendered key is declared and every declared key is rendered — a typo would otherwise hide a card from a tab forever with no error.
- Fundamentals (`{#each metrics}`) live in their own grid above the toggle and are never filtered — quality context applies to both playbooks.
- `view` defaults to `'all'`, so the panel looks exactly as it did before a tab is picked. Mobile gets the same toggle for free (same component, rendered inside the collapsible Indicators section).
- The weekly-setups block was split into two `{#if setups}` blocks so the Pullback and Momentum cards can be tagged separately.
- ATR stop / R:R stayed in `EntryPanel` — deliberately not pulled into the Pullback tab; it's its own section.

## AI export (export.js)

"Copy for AI" — formats the full dashboard reading for a ticker as plain text and merges it into a user-editable prompt template, for pasting into any external LLM chat. Display-only, zero new API calls. Also: `buildWatchlistPrompt` ("Rank watchlist with AI" above the table, one `buildWatchlistLine` per shown ticker) and `buildEtfPrompt` (Copy for AI in the expanded ETF row) — both fixed templates, not user-editable. The stock snapshot carries LONG-TERM, revenue history, valuation vs 5y median and score trend (`getScoreHistory` passed in). Shipped template bodies from before v0.38 live in `legacyPrompts.js`: a stored template still equal to one is upgraded on load, edits are kept. Mobile picks the template via a `<select>` in the action row at the end of the opened stock (not sticky: it covered the content). Clipboard write is `clipboard.js`. Risk notes (v0.37.1): `riskNotes(data)` in companySummary.js returns every note that applies; the screen shows the first, both stock prompts list them all with `pastFalls`, and the templates ask the AI to confirm or reject each. Changing a template body means adding the old one to `legacyPrompts.js`. Setup and dip readiness in both stock prompts come from `tickerSetups` (radar.js), never `d.setups`, so the prompt matches the table.

- `buildStockSnapshot(ticker, d, marketCtx)` — plain-text snapshot: price/52w range, score + badge + conviction, technicals with interpretation labels (RSI/MACD/ADX/etc.), weekly Pullback + Momentum setups, fundamentals, RS vs SPY, smart money, dip score, market context (VIX/F&G/SPY trend), days-to-earnings. Every missing/null field renders `n/a` — never throws, so a thin ticker (few bars, no fundamentals) still produces a usable snapshot.
- `buildPrompt(body, snapshot, symbol)` — substitutes `{{DATA}}`, `{{TICKER}}`, `{{DATE}}` into a template body. Unknown placeholders are left untouched (no silent data loss if a template typos a token).
- `DEFAULT_TEMPLATES` — 4 shipped presets: deep-dive, trade-setup, risk-check, news-scan.
- Templates live in `stores/prompts.svelte.js`: localStorage key `promptTemplates` (seeded from `DEFAULT_TEMPLATES` on first load), `promptDefault` holds the default template id. `updateTemplate` / `resetTemplate` / `setDefaultId` are the only mutators.
- UI: `WatchlistTable.svelte` expanded row has a "🤖 Copy for AI" button + a ▾ template dropdown (click-outside overlay). Copies the merged prompt via `navigator.clipboard` with a `<textarea>`/`execCommand` fallback; flashes "Copied ✓" / "Copy failed". `SettingsPanel` has an "AI Prompts" section to edit (textarea, saves on blur), reset to shipped, and pick the default template.
- **Mobile copy/share:** when both clipboard paths fail (silently, in mobile in-app browsers like the Instagram/Facebook webview), a `copyFallback` state opens a modal with the prompt in a `<textarea>` the user can tap-to-select and copy manually. A 📤 share button (feature-detected on `navigator.share`, shown next to Copy for AI in both toolbars) sends the prompt through the native share sheet instead — more reliable than clipboard on mobile and drops it straight into Messages/Notes/an AI app. All 4 templates now end with a "keep it skimmable, I'm often on my phone" instruction.
- Phase 2 (parked, not built): optional Gemini free-tier API key in Settings + an "Analyze" button that sends the same merged prompt and renders the response inline. See `BACKLOG.md`.

## Demo mode (demoData.js)

Shown when no API key is set. It used to be static quote/metric literals only, which left Setup Radar, Dip Hunter, Long-Term Setup and the whole ETF table empty — about a third of the dashboard — because those panels need candle series, not summary fields.

- **`DEMO_CANDLES`** generates 480 weekday bars (so 252 bars = one year, as the engines assume) per demo ticker and per ETF proxy from a seeded mulberry32 PRNG (deterministic: same series every load, so screenshots and `tests/demoData.test.js` are stable). `App.svelte`'s demo branch runs them through the **real** engines — `resampleWeekly` → `computeSetupSignals` / `computeWeeklyTrend` / `computeTimingScore` / `computeRelativeStrength` / `computeChartAnchors` — so demo mode exercises production code paths rather than faked outputs.
- **`SHAPES`** bends the per-bar drift (uptrend / pullback / dip / downtrend / range) so the panels show *different* states side by side. **`TAILS`** then overwrites the last 120 bars of two shapes with a scripted pattern: `dip` ends in a lower low on drying volume (bullish divergence + dry-up → Pullback setup), `uptrend` ends in a tight range that breaks out on expanding volume (squeeze + structure → Momentum setup). A plain random walk produces neither, and every ticker reads `WAIT 0.0`.
- **Charts (v0.34.2):** App calls `setDemoSeries(DEMO_CANDLES)` (twelvedata.svelte.js) on entering demo and `null` on leaving; `fetchTimeSeries` serves daily bars from it without touching the cache. Demo market caps are in millions USD, like Finnhub.
- **`demoReadings(symbol)`** computes `indicators` and the 52-week range from the same series (v0.35.1). Don't hand-write them in `DEMO_MARKET_DATA`: the summary then contradicts the chart.
- **`end` rescales the finished series** so the last close lands on the price in `DEMO_MARKET_DATA` — otherwise the chart disagrees with the quote above it, and an uptrend shape walks a proxy to 3× its starting price.
- **SPY carries `noTail: true`.** It is the RS benchmark; giving it the same breakout tail as the uptrend names cancels every ticker's relative strength to ~0 and the leaders gates then filter the whole watchlist out.
- `DEMO_QUALITY` / `DEMO_REVENUE_HISTORY` are the exception — they'd normally come from the lazy financials-reported fetch, so the *computed* results are hardcoded rather than a fake XBRL payload.
- Demo timing is not tuned for ACCUMULATE (NVDA reads ~65 WATCH). Deliberate stopping point: pushing further is tuning a synthetic market, not building the product.

## Known conventions / gotchas

- `sectorTrend === true` means the sector ETF is in a **downtrend** (confusing name — do not invert). Consistent across `computeScore` and `generateThesis`.
- **Earnings proximity is not shown in the UI (removed v0.30):** no trade-window box, no Earnings column, no `E 5d` chip, no thesis warning. It never fed a score. `getDaysToEarnings` survives only for the AI export's `days-to-earnings` line — don't reintroduce it as a trade window; the horizon here is months to years.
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
- All persistent state lives in localStorage. Score history keys: `sv_<SYMBOL>` (90-day retention, max 300 snapshots — Score-Z window). Refresh snapshot: `dashboard_supplement`. (Paper trades, price alerts, and the News UI were removed in the post-v0.19 mobile-fit round; the Settings portfolio-positions box and its store, which nothing read, in v0.31 — don't re-document them.)

## Running locally

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # 684 unit tests, ~1s
npm run build     # production build → dist/
npx vite preview --base /Stock_Anaysis_Dashboard/   # prod preview (snapshot path is prod-only); without --base the JS 404s — vite.config sets base for `build` only
```

Vitest is scoped to `tests/**` in vite.config.js — do not remove that `include`, or it also runs suite copies inside `.claude/worktrees/` (and node_modules tests) whenever worktrees exist. Remove merged worktrees with `git worktree remove .claude/worktrees/<name>`.

## What's next (BACKLOG.md)

Open queue: **#1 Gemini inline analysis** (new outbound call, opt-in) · **#2 encrypted snapshot**. Dec 2026 replays rejected valuation in the Long-Term status, a higher STRONG cut-off, and more weight for news, insiders or beats. Details in `BACKLOG.md`.

`BACKLOG.md` also carries the parked/rejected decisions and the per-iteration rules: one feature = one branch = one PR, zero new API calls by default, display-only unless agreed, tests gate the merge.

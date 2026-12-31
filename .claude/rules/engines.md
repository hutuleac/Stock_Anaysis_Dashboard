---
paths:
  - "src/lib/scoring.js"
  - "src/lib/indicators.js"
  - "src/lib/signals.js"
  - "src/lib/radar.js"
  - "src/lib/dip.js"
  - "src/lib/entryPlan.js"
  - "src/lib/exitPlan.js"
  - "src/lib/stores/positions.svelte.js"
  - "scripts/backtest-exit.mjs"
  - "scripts/backtest-short.mjs"
  - "src/lib/valuation.js"
  - "src/lib/components/SetupRadar.svelte"
  - "src/lib/components/DipRadar.svelte"
  - "tests/{scoring,indicators,signals,radar,dip}*"
---

# Scoring and setup engines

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
- **Display-only signals (v0.12), all in `computeIndicatorsFromCandles` unless noted:** `computeEmaStack` (BULL STACK/BROKEN), `computeOversoldConfluence` (RSI<35 + price ≤ lower BB), `priceReturn`→`roc20`/`roc60`, daily `atr` (EntryPanel shows it as one "a normal day's move" line). `proximityTo52wHigh` runs at display time off the Finnhub `52WeekHigh` metric. EntryPanel's stop uses **weekly** ATR (`data.weekly.atr`) through `stopDistance` (exitPlan.js); R:R = (target − entry)/(entry − stop), target = `anchors.fib.swingHigh` when above entry — all in `entryPlan.js`. Position Size (2% rule, beta-adjusted) and the portfolio-value setting were removed in v0.26 — don't reintroduce.

## Exit plans (exitPlan.js, v0.39)

- `PLANS`: weeks = 1.5× weekly ATR, review at 21 trading days; months = 2×, review at 42; both trail 3× below the highest close; first stop at most `MAX_STOP` (15%) away. **Change them only after `npm run backtest:exit`**, which runs the same `walkExit`.
- A position is fixed when added: entry, stop, trailing distance and `ref` (the close before the purchase, used to spot splits: that close only changes when the series is re-adjusted). Everything else is recomputed from the daily bars + quote, so nothing has to be saved at each refresh. The time limit is a flag, not an exit: the stop keeps being followed.
- `readPosition` states: stop / trail (crossed) > company (Quality, profit or revenue worse than when it was added) > time > near (one daily ATR away) > ok. It reports the user's own plan and never says sell. Red, amber and orange are allowed here: they are facts about the user's stop, not signals.
- The first position turns auto-refresh on (15 min) when the user never chose. `PositionsPanel` stays mounted in the ETFs view (`show`), because it sends the notifications. Nothing runs while the page is closed; the text points to a stop order at the broker.
- Stocks only: ETF prices are US proxies in USD. No position size.
- **Backtest outcome (S&P 100 of 2016, purchases on ordinary dates):** both plans pass the mark set before the first run at 63 days, its main length (21 and 126 are exploratory; the plans were put together after that run): smaller worst trades, no lower return when the money went to SPY. Not higher returns. On the watchlist the worst trades shrank too, but at the cost of part of the gains. The cap was added after seeing the watchlist, so it is less certain. Fixed targets added nothing, hence no colour on R:R.
- **`npm run backtest:short`:** 14 readings at 10-63 days, none passed. Don't retune scores for short horizons on this sample.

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

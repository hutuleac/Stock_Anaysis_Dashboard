---
paths:
  - "src/**/*.svelte"
  - "src/**/*.css"
  - "src/lib/tone.js"
  - "src/lib/readiness.js"
  - "src/lib/longTermIndicators.js"
  - "src/lib/tooltipDefs.js"
---

# UI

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

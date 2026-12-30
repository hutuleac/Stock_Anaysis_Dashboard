---
paths:
  - "src/lib/export.js"
  - "src/lib/demoData.js"
  - "src/lib/stores/prompts.svelte.js"
  - "tests/{export,demo}*"
---

# AI export and demo mode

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

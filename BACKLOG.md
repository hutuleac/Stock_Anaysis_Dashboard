# Backlog

Forward-looking work only. Shipped features live in the README changelog; current architecture lives in CLAUDE.md.

**Trade style this serves:** medium-term positions (2 months – 1 year), large-cap growth + mid/small cap.
**North star:** two views — **Momentum / Trend Following** and **Pullback / Mean Reversion**.

---

## How we work (so iterations stay cheap)

1. **One feature = one branch = one PR.** Branch off `main` (`feat/<slug>`), never commit to `main` directly.
2. **Zero new API calls is the default.** GitHub Pages is static (no backend) and Finnhub free tier is rate-limited — prefer computing from candles/metrics already fetched. If a feature needs a new endpoint, call it out explicitly (cost column below) and get a yes first.
3. **Display-only unless agreed.** New signals render in the UI but do **not** feed `computeScore` or the weekly setups — the scoring engine is calibrated; changing its inputs is a separate, deliberate decision.
4. **Tests gate the merge.** Add unit tests in `tests/` for any new `indicators.js` / `scoring.js` / `signals.js` / `valuation.js` math. `npm test` green before PR.
5. **On ship:** delete the item from this file, add a README changelog entry, bump the version badge + test count in README and CLAUDE.md.

---

## Open queue (priority order)

### 1. AI export phase 2: Gemini inline analysis
- v0.18 shipped "Copy for AI" (`export.js` snapshot + editable prompt templates, clipboard-only). Phase 2: optional Gemini free-tier API key in Settings, an "Analyze" button next to "Copy for AI" that sends the same merged prompt to Gemini and renders the response inline in the expanded row (no external paste step).
- Needs a new outbound API call (Gemini), so it's an explicit exception to the zero-new-calls default — opt-in and gated behind a user-supplied key, never called without one.
- Spec reference: `docs/superpowers/specs/2026-07-11-ai-export-prompt-design.md`.
- Cost: **1 call per "Analyze" click, opt-in only**.

### 2. Test news and analyst signals
- Quality, P/E vs history, PEG and ACCUMULATE are done, from SEC filings (`npm run backtest:quality`, Dec 2026). Still untested: news, analyst beats, Fear & Greed.
- **Waiting for the archive won't answer it.** It holds only `watchlist.json`, and a simulation (Dec 2026) showed that a year of so few stocks, which move together, can only prove an edge too large to be realistic. About 90 stocks could show a modest one in the same year. Fear & Greed is one reading for the whole market, so a year of it is too short whatever the number of stocks.
- **Way forward:** Finnhub's free tier should serve about a year of past company news (check first), enough to test the headline signal now on the S&P 100 group. Local and one-off, needs `FINNHUB_API_KEY` in `.env.local`. The archive stays useful as a record of what the app knew on a day.
- Cost: about 1,200 calls once, zero in the app.

### 3. Encrypted snapshot
- Encrypt `snapshot.json` in the deploy job (AES-GCM, key derived from a passphrase kept as a repo secret); the browser asks for the passphrase once per device and decrypts before `seedSnapshot`. Without it, visitors get demo mode instead of real data.
- The job has to decrypt too: `open` and `reuse` start from the live snapshot, and `archive.mjs` reads the plain one.
- Trade-off: the no-keys view with real data goes away for anyone without the passphrase. Cost: zero calls.

---

## Parked / decided against

- **Valuation vs own history in the Long-Term status (Dec 2026):** replayed in `npm run backtest:quality`. Promoting WATCHLIST names with a low P/E would have promoted stocks that did no better than average. Demoting ACCUMULATE names with a high P/E almost never applies, so there is nothing to judge it on. It stays display-only.
- **STRONG from 77 instead of 72 (Dec 2026):** replayed in `npm run backtest:score`. Stocks at 77+ did no better than those at 72-76, nor than the group. The cut-off stays; the label describes the company, it doesn't pick winners.
- **Dip Hunter's scored components are frozen** after the OBV addition. Further ideas (Stochastic cross, EMA stack, volume confirmation) are risk-context candidates, not new score components, unless a future session revisits it deliberately.
- **Setup Radar (Jul 2026):** an overbought/extension guard on Momentum, and relaxing the leaders gate globally. Peter watches entries manually instead.
- **Macro inputs (Jul 2026):** T10Y3M, DFF, ICSA, Alpha Vantage fallback, CBOE vol indices, direct SEC EDGAR — redundant or YAGNI. HY credit spread is the only macro input that changes a classification.
- **Short interest:** shipped in v0.15, removed in the Jul 2026 audit when Finnhub moved `/stock/short-interest` behind the paid tier (403 on free). Restore only if it re-opens.

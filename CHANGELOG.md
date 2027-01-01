# Changelog

All notable changes to the Stock Analysis Dashboard. Newest first. The version badge in the app header is read from `package.json`: the minor number moves for each feature round, and patch releases don't change the badge.

## v0.41.0 (2027-01-01): trends, not just numbers

- **A one-year line and a trend word** on every Macro number and on the Volatility, SPY, Fear & Greed and Macro tiles. The word compares now with 3 months ago ("Falling, was rising"); small moves count as flat.
- The Macro panel also shows the credit spread and the 10Y–2Y gap.
- The Fear & Greed line appears once its one-year history has been saved.
- For information only: no score changed.

## v0.40.1 (2027-01-01): the Macro panel fills in without a refresh

- In a browser that had refreshed live after the last snapshot, the panel showed 3 of its 12 numbers until the next refresh.

## v0.40.0 (2027-01-01): the economy, in plain numbers

- **Macro panel.** Tap the Macro tile for rates (Fed, 2-year, 10-year, 10-year after inflation), inflation (CPI, CPI without food and energy, PPI), jobs (new jobs, unemployment, weekly claims) and money (M2, Fed balance sheet). Each has its date, a comparison and one plain sentence.
- **Coming up.** Days until the next jobs report, CPI, PPI and Fed decision.
- For information only: no score changed.

## v0.39.2 (2027-01-01): two default stocks removed

- SNOW and PANW leave the default list and the published snapshot. A list already saved in your browser stays as it is.

## v0.39.1 (2027-01-01): ten more default stocks

- PLTR, TSM, FTNT, SKM, SNOW, CRWD, ANT, SPCX, PANW and CBRS join the default list and the published snapshot. A list already saved in your browser stays as it is.
- The backtests keep the 14 stocks they were run on.

## v0.39.0 (2027-01-01): a plan for getting out

- **My positions.** Press "I bought this" on a stock, and its exit plan is fixed: a first stop that never moves down, a trailing stop behind the highest close, and a review when time passes without a gain or the company gets worse. The list sits above the scans, most urgent first, with optional notifications. Kept in this browser only.
- **Levels that fit the stock and the holding time.** Entry & Risk now has Weeks and Months, a stop sized to the stock's normal weekly move (at most 15% away), and how often that stock reached such a stop before. The old stop moved down with the price, so it could never be hit.
- **R:R is no longer green or red.** A stock far below its old high always looked good, and a fixed target added nothing in the test.
- The next report date shows on open positions only.
- **Two new tests.** `npm run backtest:exit`: stops made the worst trades smaller on large US companies without raising returns; on jumpy growth stocks they also cost part of the gains. `npm run backtest:short`: no reading passed the mark over 2 to 13 weeks, so no score changed.

## v0.38.3 (2026-12-26): fear no longer promotes a stock

- **Extreme market fear no longer lifts WATCHLIST to QUALITY + TIMING.** Tested on the S&P 100 since 2016 (`npm run backtest:fear`), the lifted stocks did no better than the rest. Fear & Greed stays on screen and still counts inside the Timing score.

## v0.38.2 (2026-12-25): every span counts

- **"Against SPY" names every span.** It judged only by the longest one, so a stock behind the index for the last 1 and 5 years could read "Ahead". It now says "Ahead over 10 years, behind over 1 and 5 years", on screen and in the AI prompt.
- New README screenshots and demo GIF, in the current neutral colours.

## v0.38.1 (2026-12-25): cleanup

- **"Clear API cache" clears only the cache.** It also deleted edited AI prompts, the ETF list, chart drawings, notification and auto-refresh settings. All of those now stay.
- **Old data is removed on load**: daily prices saved at an older length and leftovers of removed features.
- Unused tooltips and an unused icon file are gone.

## v0.38 (2026-12-25): how many bets, and against what

- **"Your list"**, next to the scans, says how many separate bets the watchlist really is, what it does on days the market falls, and which stock each one moves with. It remembers, in this browser, how the number changed when you added or removed stocks, and how much the market moved it on its own. Nothing extra is downloaded for it.
- **Against SPY**: an opened stock shows its price change over 1, 5 and 10 years next to the index. Prices only, no dividends.
- **No more nudges to wait.** We tested holding cash for a drop against buying every month, and waiting did no better. "Waiting on" is now "missing", the Timing score no longer counts down to the next band, and tooltips dropped their "wait for" advice. The scores are unchanged.
- **AI prompts**: Entry Plan asks for a concrete reason not to start now, and what the stock adds over a broad index fund. The ranking prompt knows how the list moves together. Prompts you edited keep your text.
- **`npm run backtest:index`** holds the test behind this.

## v0.37.1 (2026-12-25): a second opinion on the risks

- **"Copy for AI" carries the risk notes**: every note that applies (the screen shows only the main one), the past falls and the latest quarter against a year ago. All four stock prompts ask the AI to check each note against current sources and say confirmed, not confirmed or unclear.
- **When the P/E is far below usual**, Deep Dive and Risk Check ask why: one-off gains, profit at a peak, lower estimates or guidance.
- **"Rank watchlist with AI"** lists each stock's risks and worst fall.
- Prompts you edited keep your text. They still get the new data lines; reset one in Settings to get the new questions.

## v0.37 (2026-12-25): know the risk first

- **"Cheap, maybe for a reason"** shows as the main risk when a stock's P/E is 25% or more below its own five-year median. On ten years of company filings, profit fell in the year after such a low P/E far more often than for other stocks.
- **Past falls**: an opened stock shows its deepest fall in up to 20 years, how long it took to come back, and how many times it fell 30% or more. It helps you pick an amount you can live with. It is not a forecast.
- **`npm run backtest:risk`** holds the test behind both notes.
- For stocks outside the published list, past falls need a TwelveData key and cost one call a week each.

## v0.36 (2026-12-25): the score describes, it doesn't predict

- **The score label is neutral.** STRONG is no longer green and WEAK no longer orange or red. We replayed the score on ten years of history and a high one did not beat the average.
- **The label is steadier.** It changes only when the score is 3 points past a cut-off, so a score moving between 71 and 73 no longer flips it. The number itself is unchanged.
- **Score explanations** no longer mention position size or expected returns.
- **`npm run backtest:score`** replays the main score locally, on the data `backtest:quality` downloads.

## v0.35.1 (2026-12-24): polish

- **The chart ends on today's price.** It used to stop at the last close while the price above it was from today.
- **On phones**, the "Copy for AI" bar sits at the end of the row instead of covering it. Chart buttons are tall enough to tap: timeframes first, then the tools on one row that scrolls sideways.
- **Volume reads 800M**, not 800000000.00.
- **ETFs without a setup** show a dash instead of "Entry · None".
- **Demo mode agrees with itself**: the indicators and the 52-week range now come from the same sample series as the chart.
- **The README** has a short GIF tour, new screenshots and a section on what the backtests found. All images come from demo mode.

## v0.35 (2026-12-24): the short answer first

- **An opened stock starts with a summary**: one sentence, then quality, valuation, growth and the main risk. Business problems (losses, falling revenue or profit) come before price ones. When nothing stands out, it says so.
- **Indicators and Long-term details are closed by default** on desktop too; one click opens them, and they stay open for the next stock.
- **New Quality column** in the table, sortable. Companies not checked yet go last.
- **"ACCUMULATE" is now "QUALITY + TIMING"**, in a neutral colour. It means both scores pass; in our tests that did not beat the market. The Long-term scan and the AI prompts use the same words.
- Scores and API calls are unchanged.

## v0.34.3 (2026-12-24): the right P/E, and no more mixed messages

- **P/E now covers the last 12 months everywhere.** It used to show the last fiscal year while the growth next to it covered 12 months, so the same panel could show two different P/Es. This also feeds PEG and the score, so a few scores move slightly.
- A company that lost money over the last 12 months shows no P/E.
- **Score labels are now STRONG, GOOD, NEUTRAL, WEAK and VERY WEAK** instead of LEAN LONG, LEAN SHORT and STRONG SHORT. The score is about months to years, not about betting on a fall. The bands are the same.
- **The texts no longer promise or forbid an entry.** "Quality on sale, long-term entry window" and "avoid until reclaimed" could appear in the same panel. A stock near its 52-week high is no longer listed as a negative, because the score doesn't count it as one.
- The explanation on the Setup column described labels that no longer existed; it now matches.

## v0.34.2 (2026-12-24): demo mode shows its charts

- In demo mode (no API key and no published snapshot) the price chart was empty. It now draws the sample series the scores are computed from. Intraday views still need a TwelveData key.
- Demo market caps were a thousand times too small (Microsoft read $2.8B, now $2.8T).

## v0.34.1 (2026-12-24): valuation without a verdict

- On the Long-Term card, "Valuation vs own 5y" is no longer green when low or orange when high. In our test, stocks priced below their usual level did not beat the average. The numbers are the same; the explanation now says so.

## v0.34 (2026-12-24): Today says what changed

- **The first line of Today is now "What changed in your companies"**: a new quarterly report, the Quality Score crossing 60, or quarterly profit or revenue turning from growth to decline or back. Orange means something got worse. Each change stays for three weeks; when there is nothing, it says since when.
- It replaces "Good companies, below their usual price", which did not beat the average in our test.
- Changes are found by comparing with your last visit on the same device, so the first visit only sets the starting point. Quality has to pass 60 by 2 points, so daily price moves don't trigger it.
- **Notifications** follow the same list. Scores, badges and API calls are unchanged.

## v0.33.1 (2026-12-24): a backtest for the fundamentals

- **`npm run backtest:quality`** replays the Quality Score, P/E vs own history, PEG and Long-Term ACCUMULATE since 2016, using the companies' own filings from SEC EDGAR, each counted only from the day it was published. It runs locally; data and results stay out of the repo.
- **What it says:** the "good companies, below their usual price" rule did not beat the average large US company over the following 6 or 12 months. Read that list as names to study, not as an advantage.
- The footer carries the notice the FRED API terms ask for.

## v0.33 (2026-12-24): companies first, chart setups second

- **Today starts with good companies below their usual price**: Quality 60 or more and a P/E at least 15% below its own 5-year median. A name is left out when P/S says it is expensive, and marked when it has under three years of history. Some days the list is empty. It is a list to study: this rule is not tested yet either.
- **Chart setups moved to a second, closed line** and read as a description: Confirmed / Forming / Early instead of ACT / SOON / WATCH, in neutral colours instead of green and amber. The 10-year backtest found no proven timing value in them. ETF signals say Entry / Exit instead of BUY / SELL.
- **Notifications** fire only when a good company enters the list, not for every setup.
- **AI prompts** tell the AI that setups describe the chart and are not a reason to buy. Prompts you edited are kept as they are.
- Scores, the STRONG / LEAN badges and the Long-Term status are unchanged.

## v0.32.4 (2026-12-24): a backtest for the price-based signals

- **`npm run backtest`** replays the weekly setups, the Timing Score and the ETF entry/exit scores on about 10 years of prices, using the app's own engines, and compares what followed with an ordinary week of the same ticker. It runs locally with your TwelveData key (about 7 minutes the first time) and keeps data and results out of the repo. Nothing changes in the app.

## v0.32.3 (2026-12-24): a daily archive of the inputs

- **Each close is now saved** to a private repo: quotes, metrics, financials, earnings, news, analysts, Fear & Greed and macro, about 37 KB a day. Quality and PEG can't be reconstructed for a past date, so this is what makes it possible to check later whether the signals worked. No extra API calls; price history is left out because it can be downloaded again.

## v0.32.2 (2026-12-24): the table shows the right scores

- **Scores in the table include the Quality Score.** It was calculated but only reached the table once you opened a row, so scores, badges, the Today strip, the Long-Term scan and "Rank watchlist with AI" ran without it. On the Dec 23 close all 14 scores and 8 of 14 badges were wrong: NVDA read 63 LEAN LONG instead of 77 STRONG with Long-Term ACCUMULATE; RKLB, HOOD, TSLA and AAOI read NEUTRAL instead of LEAN SHORT.
- **AI prompts match the table**: setup readiness is the one the dashboard shows (RKLB was ACT on screen, SOON in the prompt), and the ranking prompt's long-term status takes Fear & Greed and credit stress into account.
- **"Ready" in the Long-term scan counts only ACCUMULATE**, not names that failed the quality gate.
- **Early closes**: the header counts down to 13:00 on Christmas Eve, Black Friday and July 3.
- A support level the price has fallen through reads "broken" instead of "+-32.6%"; the phone header shows the snapshot's date; a strong day no longer claims "institutional buying".

## v0.32.1 (2026-12-09): snapshots on time

- **Intraday updates actually happen.** GitHub started the scheduled snapshot runs 3–18 h late or not at all (none during market hours Dec 7–9; Monday's close landed Tuesday 01:53 ET), so the site looked 1–2 days old. The workflow now accepts an external trigger (`mode=auto`, picked by New York time), meant for a free cron-job.org job every 20 min during the session; setup is in the README. GitHub's own schedule stays as a backup, every 30 min instead of 4 times a day (#86).
- **Budget:** ~40 Finnhub calls per intraday update and no TwelveData calls; extra runs after the close reuse it at zero calls.
- Old build artifacts and a stale local snapshot were deleted.

## v0.32 (2026-12-09): better AI prompts, on every screen

- **The four stock prompts are rewritten** for a months-to-years horizon (they were written for swing trades). Each one explains how to read the dashboard's scores, asks the AI to check the live price first, separate your data from web findings with dated sources, and answer phone-first: a bold verdict, then bullets. Trade Setup Review is now Entry Plan and News Catalyst Scan is now News Scan (#85).
- **Pick the prompt on mobile**: a dropdown in the bottom bar of an expanded stock; Copy and Share both use it (#85).
- **Rank watchlist with AI**: one prompt with every shown stock, asking which 3 to add to now, which to wait on, which to drop, and where risks overlap (#85).
- **ETF prompts**: Copy for AI and Share in the expanded ETF row, covering costs, cheaper funds on the same index and overlap (#85).
- **The stock prompt carries more**: the Long-Term status with Quality and Timing, revenue history, P/E and P/S vs their own 5-year median, and the score trend over about 30 days (#85).
- Prompts you never edited upgrade automatically; edited ones are kept (reset in Settings to get the new version).

## v0.31.1 (2026-11-07): lighter page, holidays, cleanup

- **The page loads lighter**: the price chart and its library load when you first open a row, not with the page. Main bundle 569 → 390 KB (#81).
- **Market holidays read as closed**: the header said OPEN on Thanksgiving, Christmas and the other NYSE holidays, and auto-refresh spent API calls on them. Holidays come from the exchange's rules, so there is no list to keep up to date. Early closes are not modelled (#83).
- **Escape closes Settings, the search dropdown and the copy dialog**; they had no keyboard way out before. The build has no warnings left (#80).
- **Dead code removed**: an orphaned onboarding modal, unused helpers, and a MACD the ETF table computed for every fund and never read (#80).
- **Dependencies updated** within their ranges (Svelte, Vite, Tailwind, lightweight-charts, Vitest), clearing two security advisories (#82).

## v0.31 (2026-11-07): the published snapshot is alive again, and says how old it is

- **Snapshots ship again.** From Oct 19 to Nov 7, every scheduled run skipped while reporting green: GitHub started the crons 3–6 h late, outside the gate's narrow New York windows. Visitors without keys saw 19-day-old prices, and the credit-stress gate sat on Oct 16 data. The gate now picks the mode by New York time of day (intraday, after the close), and a second close on the same day reuses the first (#77).
- **Failures are loud.** A run where no quote comes back fails instead of publishing old prices as new, and `npm test` now runs before every deploy (#77).
- **The header shows the snapshot's date**, amber ⚠ past 4 days. It used to show a weekday and time only, so a 19-day-old snapshot read "Mon 11:27 PM" (#77).
- **The snapshot view stays on one clock**: sector data is no longer wiped on load (9 of 11 sectors were empty, and sector momentum missing for 13 of 14 tickers), and Fear & Greed and BTC no longer load live over snapshot prices (#77).
- **Sector momentum counts each trading day once**; reloads used to stack copies of the same day (#77).
- **Fear no longer lowers the overall score.** It took up to 3 points off while the Long-Term view read the same fear as a buying chance. Extreme greed still takes 2 (#78).
- **Removed the Settings portfolio positions**: they were saved but nothing in the app used them (#79).

## v0.30 (2026-10-09): the score looks for strong companies, not swing trades

- **Fundamentals lead the overall score**: weights are now 35 / 55 / 10 (Technical / Fundamental / Sentiment), was 35 / 45 / 20. Sentiment (headlines + sector momentum) is cut to 10% because it rises with hype (#76).
- **Fundamental = PEG + EPS growth + Quality Score ×2.** PEG replaces the fixed P/E bands, so a 30× compounder growing 30% no longer reads as "premium" (#76).
- **A new high is not penalised**: a high 52-week position, RSI ≥ 70 and a high Stochastic no longer lower the score. **3-month strength vs SPY** replaces the one-day price move (#76).
- Same-day replay: NVDA 60 → 83, LLY 67 → 78, AAPL 63 → 75, AVGO 48 → 68; HOOD 58 → 42, AAOI 55 → 42, NET 56 → 47. STRONG_LONG covers 6 of 14 watchlist names (was 1); the threshold stays at 72.
- **Trade windows removed**: no "days before earnings" box, warning, column or chip. It never fed a score; the horizon is months to years (#75).

## v0.29 (2026-10-09): long-term entries you get told about

**The long-term view can now find, rank and announce an entry.** v0.28 made the signal reachable; this round makes it visible and checks the price.

- **Today strip + notifications include Long-Term Setup**: ACCUMULATE is an ACT item, WATCHLIST a SOON item. A move from WATCHLIST to ACCUMULATE notifies once (#71).
- **Valuation vs the stock's own 5-year history** on the Long-Term card: P/E and P/S against their own median (e.g. NVDA P/E −43%, TSLA +194% on the day it shipped). Taken from the metric call the app already makes; display-only (#72).
- **ETF entry score fires on core index funds**: SPY/QQQ/RSP no longer lose 3 of 10 points to "lagging SPY", drawdown is measured in each fund's own volatility, and Oversold + Turn remember 3 weeks. SPY now reaches SOON at a real dip; it never got past 3.8 before (#70).
- **One definition of "quality company"**: Dip Hunter gates on the Quality Score ≥ 60, the same bar as Long-Term. A good company with one down year stays eligible (#73).
- **Quality reads the real filings**: capex tags for NVDA/AMZN/LLY and GOOGL's share count (derived from net income ÷ diluted EPS), checked against live data. GOOGL 67 → 70 (#73).
- **The snapshot carries Fear & Greed**: CNN rejected the bare Node request ("418 You're a bot") (#74).

## v0.28 (2026-10-09): the long-term signal can fire

- **Timing scores the best entry phase, not the sum** (#68): Drawdown 25 + Phase 50 (best of Oversold / Reversal / Base) + Market 25. Before, real data never reached the 70 gate (26 symbols × 19 months), so ACCUMULATE only came from the panic boost. Now STRONG fires on ~2% of days in a calm bull market and ~10% in a fearful one. The volume-breakout bonus can now fire. Fear counts as opportunity in the Market component.
- **Quality stops scoring missing data as zero** (#69): FCF from P/FCF when the filing lacks it, interest coverage uses the better of TTM and annual, negative equity no longer scores as low debt, and the balance sheet reaches its 25-point cap. AMZN 51 → 61 (clears the gate), NVDA 75 → 84. Quality is computed at refresh from cached data, so the Long-Term scan no longer needs every row expanded. The market regime is restored on reload.
- **Fear & Greed tile** uses CNN's bands (25/45/55/75): a "greed" reading of 56–60 no longer shows grey (#67).

## v0.27 (2026-09-24): snapshots, and the site works without keys

**Open the site and it just works.** A scheduled job now publishes the whole dashboard's data twice every weekday, so visitors see real scores, scans, charts and ETFs without entering an API key.

- **Open + close snapshots**: `snapshot.json` is published around 10:00 ET (market open) and 16:30 ET (close). The job runs the app's own Finnhub and TwelveData fetchers in Node, so the snapshot is byte-identical to what a browser would cache. With no keys the page loads in ~0.3 s and makes 0 API calls.
- **Refresh is the live path.** With your own keys, Refresh only spends the 26 quote calls (~34 s instead of 106 s). Everything else is already fresh from the snapshot.
- **The Macro tile works again in production.** corsproxy.io started requiring a paid key. FRED now comes from a same-origin `macro.json` built at deploy time, and the key is a repo secret.
- **Cold load**: ~5 min → instant (no keys) or ~34 s (live refresh).
- **Fewer wasted calls**: the TwelveData quote duplicate is gone (13 credits per refresh), sector ETF quotes are no longer fetched once per ticker, and TwelveData rate-limit errors returned inside the response body are now retried.
- **Smaller cache**: reported financials are trimmed to the fields the Quality Score reads (1,023 KB → 34 KB for 14 tickers, identical results).
- **`watchlist.json`** (repo root) is the default watchlist and the ticker list the job snapshots.
- **Fixes**: the chart crashed on a fast Stocks⇄ETFs switch; the chart was blank without a TwelveData key even when the snapshot had the data; default ticker `AOI` corrected to `AAOI`; a first run with keys now loads automatically; the Indicators step shows an ETA.
- QA report with measurements: [`docs/QA_2026-09-24_improvements.md`](docs/QA_2026-09-24_improvements.md).

## v0.26 (2026-09-23 → 2026-09-24): table-first, deep-dive review round

- **Table-first**: Setup Radar, Dip Hunter and Long-Term panels sit behind one `Scans` summary line. Clicking one opens that panel and filters the watchlist to its tickers. A new **Signals** column shows radar-surfaced setups per row.
- **Deep-dive expanded row**: a single verdict sentence (shown only when the score and a setup disagree), chart, **Entry & Risk in four lines**, setup rows that match the radar exactly, and a banded score bar (`BADGE_BANDS` is the single source).
- **Long-Term card reads top-down**: one row per component, sorted by points left, with Timing | Quality side by side and Revenue (5y) beside "Why this score".
- **Less noise**: 4 market tiles (Volatility · SPY · F&G · Macro), one stale-quote flag in the header, and colour used only for verdicts.
- **Data**: 400 daily bars, so monthly RSI renders; 1-year lookbacks kept; one refresh at a time; the cache stores only the fields the app reads (stops localStorage filling up).
- Position Size and the portfolio-value setting were removed.

## v0.25 (2026-09-13) — distance-to-next-tier and "waiting on" for Dip Hunter, Setup Radar, ETF
- **"+X to next tier"** on Dip Hunter and ETF entry/exit scores — a `6.2 SOON` now shows `+0.8 to ACT`, the same fix the Long-Term Setup card got in v0.24. Dip Hunter's hidden ACT gates are named explicitly: a score ≥7 that's still SOON reads `needs market fear` or `capped by downtrend` instead of leaving the rule buried in the source. (Setup Radar's readiness runs on an urgency-adjusted rank, not the displayed score, so it keeps its own `~Xw to full setup` hint rather than borrowing this one — see CLAUDE.md.)
- **"Waiting on"** — the component with the most points left on the table, e.g. `Waiting on: Turn +1.0, Smart Money +0.6`, now shows on Dip Hunter (9 components), Setup Radar (4 per setup) and both ETF entry/exit scores (4 each). The ranking helper (`waitingOn`/`qualityWaitingOn` in `longTermIndicators.js`) is unchanged for callers; its ranking logic moved into the shared `readiness.js` layer (`rankGaps`) so every panel's own `components[]` can reuse it.
- Display-only, zero new API calls, zero new math — pure formatting of scores already computed.

## v0.24 (2026-09-12) — two-view playbooks + dashboard-wide colour ramp
- **Demo mode shows the whole dashboard** — without API keys, Setup Radar, Dip Hunter, Long-Term Setup and the ETF table were all empty, because they need price history rather than summary fields. Demo mode now generates deterministic synthetic candle series per ticker and ETF proxy and runs them through the real engines, so every panel shows a plausible reading and both Setup Radar buckets, the dip scan and the ETF entry/exit table populate.
- **A strong SELL no longer looks green** — the ETF table rendered `SELL ACT` and a high Exit score through the same green as a buy signal, so the colour said "good" when the signal said "get out". Sell signals now have their own red/orange ramp, and the Exit score's ramp is inverted.
- **One readiness ramp** — ACT / SOON / WATCH / WAIT colours were duplicated in four components and had drifted: SOON rendered purple in one place and amber in another, WATCH grey in two panels and near-white in a third. All four now read from one palette (`tone.js` + `readiness.js`), so a colour means the same thing wherever you see it. Same for the class-vs-hex mismatches inside the indicator bar (RSI, ADX, Stochastic, Conviction, Volume).
- **Long-Term Setup reads at a glance** — one colour ramp across the status badge, the Timing/Quality totals, all 11 chips and the verdict: green = working for you, amber = partly there, orange = caution, slate = not yet (what you're waiting on), grey = no data. ACCUMULATE, WATCHLIST and CHECK QUALITY now have three distinct colours instead of sharing one.
- **"X pts to the next band"** — a bare `Timing: 42` now reads `42 (WEAK) · 8 pts to watchlist timing (50+)`, so the gap to a better entry is explicit.
- **"Waiting on"** — the components with the most points still on the table, shown as `Oversold +18 · Drawdown +16`. When the quality total is below the ≥60 gate it names the quality components instead, since that's what's actually blocking. Hidden on ACCUMULATE. A five-dot legend at the bottom of the card explains the ramp.
- **Trend Setup / Pullback Setup tabs** — the expanded row's indicator bar (~29 cards) now has an `All | Trend Setup | Pullback Setup` toggle that narrows the technical cards to the playbook being considered: Trend shows weekly trend, Momentum setup, RS vs SPY, ADX, ROC, AVWAP, OBV; Pullback shows RSI, Stochastic, BB position, oversold confluence, swing-low support, POC, the Pullback setup. Fundamentals and the score-context cards (T/F/S, Conviction, Score Z) stay visible in every tab. `All` is the default — nothing is hidden until a playbook is picked. Same tabs on mobile.
- **Docs + dead-code sweep** — `BACKLOG.md` holds only open items (shipped ones live here), `CLAUDE.md` dropped its per-release narrative for durable rules, the README's feature list now matches the app (the News panel, price alerts and the Notes field it still advertised were removed rounds ago), and the orphaned `stores/notes.svelte.js` was deleted.

## v0.23.1 (2026-09-12) — chart no longer hijacks page scroll
- **Click-to-activate scroll-zoom** — wheel over the candlestick chart used to zoom it while trying to scroll the page. Wheel zoom is now off until the chart is clicked and releases when the pointer leaves (hint badge shown while inactive); on touch, a vertical drag scrolls the page instead of panning the chart. Drag-pan, pinch and double-click reset unchanged.

## v0.23 (2026-09-11) — AI export: mobile copy & share
- **Manual-copy fallback** — "Copy for AI" now shows a selectable-text panel when the Clipboard API write silently fails (common in mobile in-app browsers like the Instagram/Facebook webview), so the prompt is never a dead end.
- **Share sheet button** — a 📤 button (shown only where `navigator.share` is supported) drops the prompt straight into the phone's native share sheet — Messages, Notes, an AI app — skipping the clipboard entirely.
- **Mobile-skimmable prompts** — all 4 export templates now ask for short paragraphs/bullets, since the AI's reply is usually read on a phone too.

## v0.22 (2026-09-03 → 2026-09-10) — readability, regime-adaptive timing, mobile fit
- **Readability + contrast pass** — sector moved under the ticker symbol (its own table column dropped), the muted/secondary/border color tokens lifted to meet AA contrast, dense-UI text floor raised from 10/11px to 12/13px.
- **Setup Radar / Dip Hunter mobile wrap** — rows wrap instead of scrolling sideways on a phone; RS spans are self-labelled ("vs SPY") instead of a bare percentage.
- **Regime-adaptive Timing Score** — a new composite market-regime detector (`detectMarketRegime` in `macro.js`) widens/narrows the Timing Score's drawdown and oversold bands and adds a market-context bonus, so quality names pulling back in a bull market score higher without loosening the gate in a real downturn.
- **Mobile perf + polish** — the ETF dashboard gained stacked mobile cards, the ticker-expansion panel now mounts only the active breakpoint's markup (was double-mounting chart/news), and duplicated FundamentalsBar empty-state markup was deduped.
- **Ticker-search race guard** — typing fast enough to overlap two in-flight searches could show a stale result; a request token now discards out-of-order responses.

## v0.21 (2026-07-20 → 2026-08) — Long-Term Setup UI + ETF/valuation polish
- **Long-Term Setup card merged into the main expanded row** — previously split across two components, now one card with larger text and a rich hover tooltip on every status badge, score, and chip explaining the underlying thresholds.
- **Indicator breakdown chips** — timing and quality sub-scores render as labelled, fill-coloured chips (`longTermIndicators.js`); a missing component reads muted grey, distinct from a real 0.
- **HY credit-spread risk gate** — FRED `BAMLH0A0HYM2` feeds a `creditStress` regime (CALM/ELEVATED/STRESS) that can demote an ACCUMULATE verdict when the broader credit market is stressed, overriding the Fear & Greed panic boost.
- **Setup Radar split into Accumulation / Breakout** — the "leaders only" (RS > 0) gate no longer suppresses laggards in the buy-the-dip Pullback setup; it still applies to the Momentum/Breakout setup.
- **Dip Hunter fear-gate fix** — the market-fear score component now only fires when the *stock itself* is oversold, not just because the tape is fearful.
- **Revenue history mini-chart** — 5-year YoY revenue bars in the Long-Term Setup card, reusing the financials-reported payload already fetched for the Quality Score (zero new API calls).
- **XDEW added to the ETF catalog** (S&P 500 Equal Weight); every Entry/Exit score component in the ETF expanded row gained a hover tooltip.

## v0.20 (2026-07-18 → 2026-07-20) — Long-Term Dip Buying framework
- **Timing Score (0–100)** — drawdown, oversold (daily+weekly+monthly RSI), reversal, consolidation, volume, and market-context components computed from candles already fetched.
- **Quality Score (0–100)** — profitability, cash flow, balance sheet, shareholder return, and earnings quality; fetched lazily on row expand (2 extra Finnhub calls, cached, never on a batch refresh).
- **Long-Term Setup** — a fixed timing×quality gate matrix producing ACCUMULATE / WATCHLIST / OVERSOLD_BUT_CAUTION / WAIT, with a Fear & Greed panic boost for oversold-but-cautious names.
- **Data enrichment** — dividend yield, watchlist breadth, and sector momentum surfaced in the Fundamentals Bar and AI export snapshot.
- **Deep code-review fixes** — Finnhub metric percent-vs-fraction unit bugs and a metric-object unwrap bug (both silently produced wrong scores) found and fixed; stale git worktrees removed from the repo. 424 tests.

## v0.19 (2026-07-12 → 2026-07-15) — mobile pass
- **Touch tooltips** — tap-to-open on iOS/Android, desktop hover unchanged; one shared expanded-row layout used by both breakpoints for parity.
- **Mobile card redesign** — collapsible sections (Chart/Indicators open by default, Entry Plan closed), a sticky bottom action bar (Copy for AI · Alert · Remove), and a horizontally scrollable chip rail.
- **Dedup** — the four duplicated TD-candle-mapping blocks in `App.svelte` became one `candles.js` helper; a shared `scoreStyle`/chip-row snippet replaced separate desktop/mobile copies.
- **Mobile-fit follow-up** — News, Notes, and score history dropped from the mobile card (desktop-only from here on), 3-column indicator grid, one-line ticker header, the Alerts feature removed entirely, Market Context's rotation tile made readable, and the Entry Panel compacted to a single column.

## v0.18 (2026-07-12) — Copy-for-AI export
- **Copy for AI** — one click formats a ticker's full dashboard reading (price, score, technicals, weekly setups, fundamentals, relative strength, smart money, dip score, market context) into a plain-text snapshot, merges it into an editable prompt template, and copies it for pasting into any external LLM chat.
- **4 starter templates** — Deep Dive, Trade Setup Review, Risk Check, News Catalyst Scan — editable and resettable from Settings.
- Zero new API calls; Stocks view only for now (ETF export is a future round).

## v0.17 (2026-07-10) — ETF refinement round
- **UCITS catalog search** — searchable curated catalog (55 funds pre-mapped to US proxies) in the ETF add bar: one-click add, already-added entries disabled, manual entry stays as fallback.
- **Tooltip viewport clamp** — tooltips measure their real height, flip above the cursor near the bottom edge, clamp to the viewport, and close on scroll. No more clipped hover info.
- **Setup Radar weekly RSI** — each radar row shows the raw weekly RSI value (display-only, not part of either setup score).
- **ETF decision indicators** — the ETF expanded row gains trend state (weekly close vs EMA10/EMA30), weekly RSI, 52-week range position, and 13-week momentum — all computed from candles already fetched, none feed any score.
- **ETF thesis + highlights + notifications** — plain-English thesis sentence per ETF, a cross-view "Today" highlights strip (ACT/SOON digest with click-through), and opt-in in-browser notifications for newly arrived signals.

## v0.16 (2026-07-02) — Dip Hunter
- **Dip Hunter card** — finds early entries when quality stocks go on sale. A strict quality gate must pass first (EPS growth > 0, revenue growth > 0, profitability, PEG < 3, fundamental score ≥ 60); survivors are scored 0–10 on **Market Fear** (F&G zone + SPY below EMA50), **Oversold** (RSI tiers, RSI z-score, BB confluence), **Drawdown** (60d/20d decline, lower half of 52w range), and **Smart Money** (insider net buying + analyst buy ratio). ACT requires an active fear component — the card never says ACT in a greedy market. Display-only; the composite score is untouched.
- **Smart-money data** — two new free Finnhub endpoints (`/stock/recommendation`, `/stock/insider-sentiment`), combined into one 7-day cache entry: +2 calls/ticker on the first refresh of a week, zero after.
- 16 new unit tests (210 total).

## v0.15.1 (2026-07-02) — audit fixes
- **Real weekly bars** — daily candles are now aggregated into true weekly OHLCV (max high / min low / last close / summed volume, current partial week included) instead of sampling every 5th bar. Weekly ATR is now a true weekly value (Entry Panel suggested stops widen accordingly) and setup signals always reflect the latest trading day.
- **Volatility regime proxy** — Finnhub free tier returns zeros for VIX, so the regime logic silently never fired. The market bar now shows **VOL**: SPY 20-day realized volatility (annualized, VIX-comparable), computed from already-fetched SPY closes. Two dead API calls per refresh removed.
- **SPY trend** — the "SPY downtrend" score penalty now uses SPY below its EMA50 instead of a single red day (dp < −0.5%).
- **Short Interest removed** — `/stock/short-interest` regressed to 403 (premium) on the free tier; the dead cell and fetch are gone.
- Full audit report: `docs/audit-2026-07-02.md`. 7 new unit tests (194 total).

## v0.15 (2026-06-20)
- **OBV** — On-Balance Volume with 20-bar EMA trend; Accumulation / Neutral / Distribution cell in Fundamentals Bar.
- **52w-High Volume Confirmation** — breakout chip in the watchlist table now shows `· ↑ vol` / `· low vol` based on recent vs baseline average volume ratio.
- **Swing-Low Support Levels** — S1/S2/S3 pivot lows in Fundamentals Bar (price + % above); SUP toggle on price chart draws dashed green lines.
- **Beta-Adjusted Position Sizing** — tiered risk % (β ≤ 0.8 → 2.5%, normal → 2%, elevated → 1.5%, β > 1.8 → 1%); Entry Panel shows β value colour-coded by tier.
- **Short Interest** — days-to-cover from Finnhub `/stock/short-interest` (free tier); "Short" cell in Fundamentals Bar; 7-day cache.
- 24 new unit tests (187 total); all backlog items 1–5 shipped.

## v0.14 (2026-06-20)
- **Interface cleanup** — removed four features that were non-functional on the Finnhub free tier: **Insider 90d** (endpoint always returned empty), **Pre-Buy Checklist** (friction with no payoff), **Trade Log**, and **Paper Trades** (including the Paper Trades Overview panel and Settings backup). **Replay / Backtest** panel also removed.
- **Entry Panel always unlocked** — no longer gated behind the checklist. Stop-loss input replaced by the ATR-derived suggested stop (2× weekly ATR) which now drives all risk math: risk/share, risk %, position sizing, and the scenario table.
- ~500 lines of dead UI removed; scoring engine, indicators, and test suite unchanged (163 tests).

## v0.13 (2026-06-19)
- **Chart anchors** — four price-anchored signals from one zero-API-call module (`chartAnchors.js`, computed on daily candles). **AVWAP** (anchored to the most significant swing low — institutional cost basis) and **POC + value area** surface as Fundamentals-Bar pills; **Fibonacci retracements** and **Fair Value Gaps** are optional daily-only chart overlays (FIB/FVG toggles). AVWAP-reclaimed + POC-not-below nudge a name's Setup-Radar readiness one tier (WATCH→SOON→ACT); the calibrated `computeScore` and `signals.js` are untouched.
- 19 new unit tests (163 total).

## v0.12 (2026-06-17)
- **Free signal batch** — four zero-API-call signals computed in `computeIndicatorsFromCandles` (52w at display): **EMA Stack** (`BULL STACK`/`BROKEN` chip), **Oversold Confluence** (RSI < 35 + lower-BB badge), **ROC 20d/60d** momentum cell, and **52-week-high proximity** chip. All display-only with tooltips. *Deferred:* the 52w-high volume-confirmation overlay (proximity only for now).
- **ATR-based stop + R:R** — EntryPanel now shows a suggested long stop (entry − 2× *weekly* ATR; weekly over daily so the stop isn't inside the noise on a 2mo–1yr hold) and R:R to the analyst target (keys off the manual stop when set, else the suggested stop; guarded for no-upside/inverted-stop). Daily `atr` exposed from `computeIndicatorsFromCandles`, letting EntryPanel drop its own daily candle fetch — one fewer Finnhub call per ticker.
- 13 new unit tests (136 total).

## v0.11 (2026-06-14)
- **Relative Strength vs SPY (1M/3M)** — each stock's return minus the S&P 500's over ~21 and ~63 trading days; outperform/underperform chip on watchlist rows + Fundamentals Bar cell. SPY daily closes fetched once per refresh (cached).
- **Revenue growth, P/S, PEG** — growth-and-valuation metrics for cases where P/E misleads (growth names, ADRs). Fundamentals Bar cells + "so what" tooltips. PEG computed client-side (`valuation.js`), guarded against zero/negative growth.
- Display-only — no change to the scoring engine. 13 new unit tests (123 total).

## v0.10 (2026-06-14)
- **Weekly Setup Signals** — leading-indicator layer adapted from grid-bot signal research: Pullback (accumulation) and Momentum (breakout) setups scored 0–10 on weekly candles, with readiness (WATCH/SOON/ACT) + ETA in weeks. Surfaced as a table badge and Fundamentals Bar cells with "so what" tooltips. Built from the weekly candles already fetched — no new API calls.
- **Test suite expanded** — 32 new unit tests for `signals.js` (111 total).

## v0.9 (2026-04-01)
- **Paper Trades** — record a hypothetical BUY/SELL, snapshot score + thesis at entry, track live P&L and CONFIRMED/AGAINST verdict over weeks/months; close with exit score snapshot; Paper Trades Overview panel on main dashboard
- **Chart sub-panes** — Volume bars (default on), MACD histogram/line/signal, RSI(14) with 30/70 lines, Bollinger Bands overlay; VOL and MACD are exclusive (one at a time); dynamic chart height
- **Configurable default watchlist** — editable in Settings (chip UI, add/remove/reset); updated to AMZN · GOOGL · SKM · TSLA · HOOD · NVDA · SOFI
- **TwelveData rate limiter** — sliding-window queue (8 calls/min) prevents hitting free tier limits; progressive retry on 429
- **Finnhub 403 tombstone** — restricted endpoints cached for 24h to stop repeated console errors
- **ADR ticker search** — SKM and other ADRs now appear in search results
- **Score arrow/sparkline fix** — shows → flat arrow and center line even with just 1 snapshot; `sv_*` keys now preserved by Clear API Cache

## v0.8 (2026-03-28)
- **Score z-score display** — surfaced in WatchlistTable (desktop, lg+) and Fundamentals Bar; shows how many std-devs current score is above/below its 90-day mean
- **Correlation warning** — Portfolio Stats now flags when 2+ open positions share the same sector with ⚡ warning and plain-English guidance
- **README + changelog** synced to v0.8

## v0.7 (2026-03-28)
- **Mobile card layout** — single-column morning scan mode for < sm breakpoint with expandable rows
- **"So what" tooltips** — hover RSI, MACD, ADX, Stochastic, Conviction, or Score for plain-English interpretation
- **Volume profile** — horizontal histogram SVG overlay on chart right side (toggle ▣ button)
- **Earnings annotations** — past earnings markers on chart coloured by surprise % (fetch from Finnhub `/stock/earnings`)
- **Analyst price target zone** — PT↓ / PT / PT↑ dashed lines on chart from Finnhub price target data
- **Drawing tools** — horizontal line (─), trend line (╱), rectangle (▭) drawn directly on chart and persisted to localStorage per symbol

## v0.6 (2026-03-28)
- **Fear & Greed index** — CNN F&G gauge in Market Context Bar; integrates into score modifier (extreme fear −3, extreme greed −2)
- **SPY downtrend penalty** — when SPY dp < −0.5%, all LONG scores pulled 20% toward neutral; ⚡ shown in table
- **Regime-aware weights** — VIX > 25: fund 55%; VIX > 35: fund 60%; regimeNote shown in thesis + score tooltip
- **Conviction scoring** — signal agreement % separate from directional score; HIGH/MODERATE/LOW/MIXED labels in table + Fundamentals Bar
- **RSI z-score** — 90-day rolling z-score in Fundamentals Bar with "unusually high/low vs history" tooltip

## v0.5 (2026-03-28)
- **Default watchlist** — first-time users see TSLA · SKM · SOFI · GOOGL · AMZN · HOOD immediately; no empty state
- **Startup hydration** — on every open the app loads last-cached quotes, scores, indicators, and news instantly without hitting any API; data only updates when Refresh is clicked
- **Intraday candles** — 1D (1h bars) and 5D (1h bars) timeframes on the price chart with 15-min cache
- **TwelveData as primary chart source** — all 6 timeframes (1D/5D/1M–1Y) via `/time_series`; 365 daily bars fetched once, `setVisibleRange` zooms per timeframe; shared cache eliminates duplicate API calls
- **ADX(14) signal (T7)** — trend strength scoring: strong trending + MACD direction = high conviction; Ranging/Emerging/Trending/Strong pill in Fundamentals Bar
- **Stochastic(14,3,3) signal (T8)** — %K/%D oversold/overbought zones + crossover detection; bull/bear cross badge in Fundamentals Bar
- **EMA50 + MA200 local fallback** — computed from cached candles so Fundamentals Bar always shows values even without Finnhub metrics
- **Credit budget** — 6 indicators × ~6 tickers = 36 credits/refresh (~22 full refreshes/day on free tier)

## v0.4 (2026-03-28)
- **Local RSI(14) + MACD** computed from Finnhub candles — T5/T6 scoring active for all users with no extra API key
- **TwelveData integration** — optional second key adds BB position + higher-precision indicator values; overrides local computation when available
- **ATR(14) volatility card** in Entry Panel — intraday range, stop-too-tight warnings (< 0.5 ATR)
- **High-volatility day warning** — |dp| ≥ 5% nudge in Entry Panel with contextual copy
- **Score history chart** — full-width SVG in expanded row with area fill, delta, 50-pt reference line
- **Edge Analysis** in Portfolio Stats — Expectancy, Kelly %, 5/10 loss streak probability (≥ 5 closed trades)
- **Per-ticker notes** — auto-saved textarea, 📝 badge on table row, survives cache clear

## v0.3 (2026-03-28)
- **Morning Brief** — top setups, earnings warnings, movers, blocked tickers at a glance
- **Thesis Summary** — plain-English score explanation per ticker (bulls ▲, bears ▼, warnings ⚠)
- **Trade Window card** — explicit earnings countdown in Entry Panel with risk colour coding
- **MA50/MA200 overlays** on price chart with toggle
- **Score sparkline** — inline SVG trend chart per row (last 7 snapshots)
- **Sector sort** + sortable Earnings column header
- **Sector concentration risk** warning + exposure breakdown bars
- **Portfolio beta** (weighted) + unrealized P&L in Portfolio Stats
- **BLOCKED badge** wired to hard warning state
- **CSV export** — watchlist with all metrics
- **j/k keyboard navigation** through watchlist rows
- **Auto-refresh** setting (5/15/30 min, market hours only) in Settings

## v0.2 (2026-03-28)
- 9-signal scoring engine (Technical/Fundamental/Sentiment) with T/F/S sub-score bars + velocity
- Candlestick chart (1M–1Y), news panel, fundamentals bar
- Trade log (FIFO P&L + CSV), portfolio stats (win rate, R:R, best/worst)
- Price alerts, bulk import, drag-and-drop reorder
- Market hours indicator, mobile responsive, position sizing (2% rule)
- Stop-loss quick-picks (3/5/8%), portfolio concentration risk

## v0.1 (2026-03-27)
- Watchlist, pre-buy checklist (friction layer), entry panel, market context bar (VIX + sectors)
- 3-signal score, onboarding modal, settings panel, GitHub Pages deploy

<div align="center">

# 📈 Stock Analysis Dashboard

### Know what changed in the companies you follow.

Scores every stock on your watchlist, separates good companies from good charts,<br/>
and explains each score in plain English. Free, private, no backend.

[![Open the dashboard](https://img.shields.io/badge/Open_the_dashboard-no_signup-2ea043?style=for-the-badge&logo=githubpages&logoColor=white)](https://hutuleac.github.io/Stock_Anaysis_Dashboard/)
&nbsp;
[![Deploy](https://img.shields.io/github/actions/workflow/status/hutuleac/Stock_Anaysis_Dashboard/deploy.yml?style=for-the-badge&label=snapshot&logo=github)](https://github.com/hutuleac/Stock_Anaysis_Dashboard/actions/workflows/deploy.yml)

![Version](https://img.shields.io/github/package-json/v/hutuleac/Stock_Anaysis_Dashboard?label=version&color=blue)
![Svelte 5](https://img.shields.io/badge/Svelte_5-FF3E00?logo=svelte&logoColor=white)
![Cost](https://img.shields.io/badge/cost-%240_·_free_API_tiers-555)

<img src="docs/screenshots/demo.gif" alt="A short tour: the watchlist, a stock opened with its summary, chart and risk, the long-term details, then the ETF view" width="100%"/>

<sub>All images show the built-in demo mode. Prices, scores and events are sample data.</sub>

**[What it answers](#-what-it-answers)** · **[Does it beat the market?](#-does-it-beat-the-market)** · **[How it works](#%EF%B8%8F-how-it-works)** · **[Get started](#-get-started)** · **[Privacy](#-privacy)**

</div>

---

## ✨ Open it. That's it.

**[→ hutuleac.github.io/Stock_Anaysis_Dashboard](https://hutuleac.github.io/Stock_Anaysis_Dashboard/)**

No account, no API key, no install. A scheduled job refreshes the data during US market hours and after the close, so the page opens instantly with real numbers.

Want live prices mid-session? Add your own free API keys in ⚙ Settings and press **Refresh**.

---

## 🎯 What it answers

### "What deserves my attention today?"

The **Today** strip compares each company with your last visit and tells you what is new: a quarterly report, the Quality Score crossing 60, profit or revenue turning. Orange means something got worse.

<img src="docs/screenshots/01-overview.png" alt="Overview: market context, what changed in your companies, scans and the scored watchlist" width="100%"/>

### "What does the chart look like across my list?"

The **Scans** line sums up three watchlist-wide radars. Click one to open it, and the table filters to just those tickers. Labels such as `Confirmed` and `Forming` describe the chart; they are not buy signals.

<img src="docs/screenshots/03-scans.png" alt="Setup Radar open, with the watchlist filtered to its tickers" width="100%"/>

| Radar | Looks for |
|---|---|
| **Setup Radar** | Weekly **Pullback** (weakness that may be ending) and **Breakout** (a trend that may be starting) setups, each gated on growth and valuation |
| **Dip Hunter** | Quality companies on sale: a strict quality gate first, then a 0–10 dip score (oversold, drawdown, fear, turn, insider buying…) |
| **Long-term** | Names where **timing** and **quality** line up at the same time |

### "How many different things do I really own?"

**Your list**, next to the scans, turns the daily moves of your stocks into a number of separate bets, and shows which stock each one moves with. Ten good companies that fall on the same days are closer to one bet than to ten.

### "What is the risk if I buy here?"

Click any row. It opens with a summary: how good the company is, how it is priced against its own past, how fast it grows, and the main risk. Below it are the chart, where a stop and a target would sit, how much you risk for what you could gain, and which setups are active. Every setup shows what is still **missing**, e.g. `missing: Structure Breakout +3`.

<img src="docs/screenshots/02-deep-dive.png" alt="Opened stock: a summary of quality, valuation, growth, main risk, past falls and the index, then the chart, Entry and Risk, setups" width="100%"/>

### "When do I get out?"

Pick **Weeks** or **Months** and the panel shows a stop sized to how much that stock normally moves, never more than 15% away. Press **I bought this**, and the plan is fixed: the stop never moves down, a trailing stop follows the price up, and the position asks for a review when time passes without a gain or the company gets worse. **My positions** at the top lists them, most urgent first. It checks while the page is open, so place the same stop at your broker.

### "Is it a company worth holding?"

The **Long-Term** card splits the decision into two scores that never blend: **Timing** (has the price pulled back and steadied?) and **Quality** (cash, balance sheet, profit, earnings). Every row shows how many points are left and the reading behind it. It also shows five years of revenue and a plain-English "why this score".

<img src="docs/screenshots/04-long-term.png" alt="Long-Term card: timing and quality breakdown, why this score, revenue 5y" width="100%"/>

### "Which ETF do I add, and which do I trim?"

A dedicated view for **Ireland-domiciled UCITS ETFs**, the kind European investors can actually buy. Signals run on the matching US fund (CSPX → SPY, CNDX → QQQ…), and every fund gets an **Entry** and an **Exit** score.

<img src="docs/screenshots/05-etfs.png" alt="UCITS ETF table with entry and exit scores" width="100%"/>

<details>
<summary><b>📱 Works on your phone too</b></summary>
<br/>
<div align="center"><img src="docs/screenshots/06-mobile.png" alt="Mobile view" width="320"/></div>
</details>

---

## 🧪 Does it beat the market?

**Not that we could show, and the app says so.** We replayed its own rules on about ten years of history, using only what was known on each date:

- **Chart setups, timing and ETF scores** did no better than buying the same stock or fund in an average week.
- **Quality and valuation rules**, rebuilt from SEC filings, did not reliably beat the average large US company.
- **The 0–100 score**, replayed without news and sector data, did not beat that average either.
- **Over weeks**, none of 14 readings (score, setups, momentum, RSI…) passed the mark we set before the test.
- **Exit rules** did help with risk, not with return: on large US companies, a stop sized to the stock made the worst trades clearly smaller. On jumpy growth stocks it also cost part of the gains.

So the score label and chart setups are shown in neutral colours, the "cheap good companies" list was removed, and the Today strip reports news about your companies instead of buy ideas. Use the dashboard to understand a company and size up the risk, not as a signal service.

The code is in [`scripts/backtest.mjs`](scripts/backtest.mjs), [`scripts/backtest-quality.mjs`](scripts/backtest-quality.mjs) and [`scripts/backtest-score.mjs`](scripts/backtest-score.mjs), so you can run it yourself.

---

## ⚙️ How it works

```mermaid
flowchart LR
    FH[("Finnhub<br/>prices · fundamentals<br/>news")]
    TD[("TwelveData<br/>price history")]
    FR[("FRED<br/>macro")]
    JOB["⏰ GitHub Actions<br/>market hours · after the close<br/>weekdays"]
    SNAP["📦 snapshot.json<br/>on GitHub Pages"]
    YOU["💻 Your browser<br/>computes every score"]
    REF["🔄 Refresh (optional)<br/>live prices with<br/>your own keys"]

    FH --> JOB
    TD --> JOB
    FR --> JOB
    JOB --> SNAP --> YOU
    YOU -.- REF
```

The job runs the dashboard's **own** fetch code, so the snapshot holds exactly what your browser would have cached. Your browser loads it, fills in anything newer it already has, and does all the maths itself: indicators, scores, setups. There is no server.

**From raw data to one verdict:**

```mermaid
flowchart LR
    RAW["Price history<br/>Fundamentals<br/>News · market mood"] --> IND["Indicators<br/>RSI · MACD · ADX · EMAs<br/>Bollinger · ATR · OBV"]
    IND --> SC["Score 0–100<br/>technical · fundamental · sentiment"]
    IND --> SU["Weekly setups<br/>Pullback · Breakout"]
    IND --> DIP["Dip Hunter"]
    IND --> TI["Timing score"]
    RAW --> QU["Quality score"]
    TI --> LT["Long-term verdict"]
    QU --> LT
    SC --> V["✅ One plain-English verdict<br/>per ticker"]
    SU --> V
    DIP --> V
    LT --> V
```

The score is built for a months-to-years horizon: fundamentals lead (55% — PEG, EPS growth and the Quality Score), a new high on solid numbers is not penalised, and headline sentiment counts only 10%. It adapts to the market: in high volatility it leans further on fundamentals, a falling S&P 500 pulls bullish scores toward neutral, and extreme greed nudges them down. Fear is not penalised. A **conviction** figure shows how many signals agree, which is separate from how bullish the score is.

---

## 💸 Runs entirely on free tiers

| Provider | Free limit | The scheduled job uses | Your Refresh uses |
|---|---|---|---|
| [Finnhub](https://finnhub.io/register) | 60 calls/min | ~200 at close, ~50 intraday | ~26 price calls (~34 s) |
| [TwelveData](https://twelvedata.com/register) | 800/day · 8/min | ~57 at close | 0 (price history comes from the snapshot) |
| [FRED](https://fred.stlouisfed.org/docs/api/api_key.html) | 120/min | 17 per deploy | 0 |

---

## 🚀 Get started

**1 · Just use it.** Open the [live dashboard](https://hutuleac.github.io/Stock_Anaysis_Dashboard/). No keys needed.

**2 · Go live.** Get free [Finnhub](https://finnhub.io/register) and [TwelveData](https://twelvedata.com/register) keys, paste them into ⚙ Settings, and press **Refresh** (or `R`). Keys stay in your browser and are only ever sent to those two providers.

**3 · Run your own copy.** Fork the repo, then:

1. Put your tickers in [`watchlist.json`](watchlist.json). That is the list the job snapshots.
2. Add three repo secrets: `FINNHUB_API_KEY`, `TWELVEDATA_API_KEY`, `FRED_API_KEY`.
3. Set **Settings → Pages → Source** to *GitHub Actions*.
4. In `.github/workflows/deploy.yml`, point `LIVE_URL` at your own Pages URL.
5. Run the workflow once (`gh workflow run deploy.yml`). After that the schedule takes over. GitHub can start scheduled runs hours late; for on-time data, have an external cron service trigger the workflow with `mode=auto`.

**Develop locally:**

```bash
git clone https://github.com/hutuleac/Stock_Anaysis_Dashboard
cd Stock_Anaysis_Dashboard
npm install
npm run dev     # http://localhost:5173 (demo data until you add keys)
npm test        # 641 unit tests, ~1 s
```

---

## 🔒 Privacy

- **Your keys** live in your browser's localStorage and go only to Finnhub and TwelveData.
- **Your watchlist, positions and settings** never leave your browser.
- **The published snapshot** (the tickers in `watchlist.json`) is public, like the site itself.
- No analytics, no tracking, no server of our own.

---

## ⌨️ Handy extras

- **Keyboard**: `R` refresh · `/` search · `J` `K` move between tickers · `Esc` close
- **🤖 Copy for AI**: turns the full reading of a ticker into a ready-to-paste prompt (editable templates in Settings), with a share-sheet button on mobile
- **CSV export**, bulk ticker import, drag-and-drop ordering
- **Auto-refresh** every 5 / 15 / 30 min while the market is open
- **Notifications** when a position reaches a point in its exit plan, or something changes in one of your companies (opt-in, while the page is open)

---

## 🧰 Under the hood

| Layer | Choice |
|---|---|
| Framework | Svelte 5 (runes) |
| Build | Vite 8 + Tailwind v4 |
| Charts | TradingView lightweight-charts v5 |
| Data | Finnhub + TwelveData + FRED free tiers |
| Storage | Browser localStorage only |
| Hosting | GitHub Pages, deployed and snapshotted by GitHub Actions |
| Tests | Vitest: 641 tests over every engine (indicators, scoring, setups, dips, ETFs, long-term, snapshot) |

<details>
<summary><b>Indicator maths notes</b></summary>

- **RSI(14)**: Wilder smoothing, matches TradingView. A flat series reads 50, not 100.
- **EMA**: SMA seed for the first `period` values, then `k = 2/(n+1)`.
- **MACD(12,26,9)**: a crossover is a histogram sign flip.
- **ATR(14)**: simple average of 14 true ranges, not Wilder. It diverges slightly from TradingView; fine for stop placement.
- **Bollinger Bands(20,2)**: population standard deviation, matches TradingView.
- **ADX(14)**: full Wilder-smoothed +DM/−DM/TR pipeline, bounded 0–100.
- **Stochastic(14,3,3)**: raw %K, 3-bar SMA for %D.

</details>

---

<div align="center">

**[Changelog](CHANGELOG.md)** · **[Backlog](BACKLOG.md)**

<sub>Built for learning and decision support. Not financial advice: always do your own research.</sub>

</div>

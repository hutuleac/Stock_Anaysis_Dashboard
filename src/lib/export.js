// AI export — formats a ticker's full dashboard reading as a plain-text
// snapshot and merges it into a prompt template for external LLMs.
// Pure logic, display-only: reads data already on the ticker object,
// no API calls, nothing here feeds computeScore or the setup engines.
import { scoreTicker, getBadgeStyle, getDaysToEarnings } from './scoring.js';
import { statusLabel } from './longTermIndicators.js';
import { computePEG, trailingPE, valuationVsHistory } from './valuation.js';
import { pct52wRange } from './indicators.js';
import { tickerSetups } from './radar.js';
import { readinessLabel } from './readiness.js';
import { buildLongTermSetup } from './longTermSetup.js';
import { pastFallsRow, riskNotes } from './companySummary.js';
import { vsSpyRow } from './longReturns.js';
import { betsText } from './listMoves.js';

const NA = 'n/a';
// Shared by every template: how to read the snapshot, and the answer shape (phone-first).
const CONTEXT = `How to read it: I invest on a months-to-years horizon. DASHBOARD SCORE is 0–100 (72+ strong, 58+ good, 42+ neutral, 28+ weak, below that very weak) weighted 55% fundamentals / 35% technicals / 10% sentiment. LONG-TERM is a quality gate (0–100, ≥60 passes) × entry timing (0–100, ≥70 strong). Setup and dip scores are 0–10 with stages None < Early < Forming < Confirmed. They describe the chart pattern; my own backtest found no proven timing value in them, so do not treat them as a reason to buy or sell now. The data is cached and may be a day old — check the live price first and say if it moved materially.
RISK NOTES are simple rules on that data, not conclusions. "Cheap, maybe for a reason" means the P/E is far below the company's own 5-year median; in my backtest that often came before lower profit, but it is not confirmed on other companies and says nothing about the price. PAST FALLS shows how deep this stock has dropped before, a sense of risk and not a forecast. If a line is n/a, look it up.`;
// Asked wherever the answer depends on the notes: the point of the export is a second opinion.
const CHECK_NOTES = `For every note under RISK NOTES, check it against current sources and say confirmed / not confirmed / unclear, with the figure and its date.`;
const CHECK_CHEAP = `If the P/E is far below its own median, find out why: one-off gains in the last 12 months, profit at a cyclical peak, forward EPS estimates and how they were revised over the last 90 days, guidance.`;
const FORMAT = `Answer format (I read this on my phone): start with a one-line verdict in bold, then short bullets, under 300 words. Mark what came from my snapshot vs. what you found online, give sources with dates, and say "unknown" rather than guess.`;

function num(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
function fmt(v, suffix = '') { const n = num(v); return n === null ? NA : `${n}${suffix}`; }
function fmtSigned(v, suffix = '%') { const n = num(v); return n === null ? NA : `${n > 0 ? '+' : ''}${n}${suffix}`; }

// Same 5 bands as FundamentalsBar's rsiLabel — keep in sync.
function rsiLabel(rsi) {
  if (rsi < 30) return 'Oversold';
  if (rsi < 40) return 'Mild Oversold';
  if (rsi <= 60) return 'Neutral';
  if (rsi <= 70) return 'Extended';
  return 'Overbought';
}

function fgZone(fg) {
  if (fg < 25) return 'Extreme Fear';
  if (fg < 45) return 'Fear';
  if (fg < 55) return 'Neutral';
  if (fg < 75) return 'Greed';
  return 'Extreme Greed';
}

function setupLine(name, su) {
  if (!su) return `${name} ${NA}`;
  const eta = su.etaWeeks != null ? `, ~${su.etaWeeks}w` : '';
  return `${name} ${fmt(su.score)}/10 (${su.readiness ? readinessLabel(su.readiness) : NA}${eta})`;
}

export function buildStockSnapshot(ticker, d, marketCtx, scoreHistory = []) {
  const symbol = ticker?.symbol ?? '?';
  const q = d?.quote?.data ?? {};
  const m = d?.metrics?.data?.metric ?? {};
  const ind = d?.indicators ?? {};
  const s = scoreTicker(symbol, d ?? {});

  const price = num(q.c);
  const rangePos = pct52wRange(price, num(m['52WeekLow']), num(m['52WeekHigh']));
  const rsi = num(ind.rsi);
  const macdLine = ind.macdCrossover
    ? `${ind.macdCrossover.replaceAll('_', ' ')}${num(ind.macd?.histogram) !== null ? `, hist ${ind.macd.histogram > 0 ? '+' : ''}${ind.macd.histogram}` : ''}`
    : NA;
  const bbLine = num(ind.bb?.upper) !== null && price !== null
    ? (price > ind.bb.upper ? 'above upper band' : num(ind.bb?.lower) !== null && price < ind.bb.lower ? 'below lower band' : 'inside bands')
    : NA;
  const pe = num(trailingPE(m));
  const eps = num(m.epsGrowthTTMYoy);
  const peg = eps !== null && pe !== null ? computePEG(pe, eps) : null;
  const sm = d?.smartMoney?.data;
  const buyPct = num(sm?.rec?.buyRatio) !== null ? Math.round(sm.rec.buyRatio * 100) : null;
  // tickerSetups, not d.setups: the readiness the table shows (AVWAP/POC nudge included)
  const su = d ? tickerSetups(symbol, d, { fearGreedValue: marketCtx?.fearGreedValue ?? null, spyBelowEma50: marketCtx?.spyDowntrend === true }) : null;
  const dipHit = su?.dip ?? null;
  const fg = num(marketCtx?.fearGreedValue);
  const days = getDaysToEarnings(d?.earnings);
  const t = d?.timingScore, qs = d?.qualityScore;
  const lt = d ? buildLongTermSetup(t ?? null, qs ?? null, { fearGreed: fg, creditStress: marketCtx?.macro?.creditStress ?? null }) : null;

  const lines = [
    `=== ${symbol}${ticker?.name ? ` — ${ticker.name}` : ''}${ticker?.sector ? ` (${ticker.sector})` : ''} ===`,
    `Snapshot date: ${new Date().toISOString().slice(0, 10)} (data from my offline dashboard — verify anything time-sensitive)`,
    '',
    `PRICE: ${price !== null ? `$${price}` : NA} (${fmtSigned(q.dp)} today) · 52w range position: ${fmt(rangePos, '%')} · 20d ROC ${fmtSigned(ind.roc20)} · 60d ROC ${fmtSigned(ind.roc60)}`,
    `DASHBOARD SCORE: ${fmt(s.score)}/100 — ${s.badge ? getBadgeStyle(s.badge).label : NA}, conviction ${s.convictionLabel ?? NA}` +
      ` (technical ${fmt(s.technical)}, fundamental ${fmt(s.fundamental)}, sentiment ${fmt(s.sentiment)})` +
      (s.regimeNote ? ` · note: ${s.regimeNote}` : ''),
    `TECHNICALS (daily): RSI ${rsi !== null ? `${rsi} (${rsiLabel(rsi)}, ${ind.rsiDirection ?? NA})` : NA} · MACD ${macdLine} · ADX ${fmt(ind.adx)} · Stoch %K ${fmt(ind.stochK)} · EMA stack: ${ind.emaStack ?? NA} · Bollinger: ${bbLine} · ATR ${fmt(ind.atr)} (weekly ${fmt(d?.weekly?.atr)})`,
    `SETUPS (weekly): ${setupLine('Pullback', d?.setups?.pullback && su.pullback)} · ${setupLine('Momentum', d?.setups?.momentum && su.momentum)} · weekly RSI ${fmt(d?.setups?.meta?.wRsi)}`,
    `FUNDAMENTALS: P/E ${fmt(pe)} · PEG ${peg !== null ? Math.round(peg * 10) / 10 : NA} · EPS growth ${fmtSigned(eps)} · Rev growth ${fmtSigned(m.revenueGrowthTTMYoy)} · Net margin ${fmt(m.netProfitMarginTTM, '%')} · P/S ${fmt(m.psTTM)} · Div yield ${fmt(m.dividendYieldIndicatedAnnual, '%')}`,
    `REL. STRENGTH vs SPY: 1M ${fmtSigned(d?.rs?.rs1m)} · 3M ${fmtSigned(d?.rs?.rs3m)}`,
    `SMART MONEY: insider MSPR ${fmtSigned(sm?.mspr3m, '')} · analysts ${fmt(buyPct, '% buy')}${sm?.rec?.deteriorating === true ? ' (deteriorating)' : ''}`,
    `LONG-TERM: ${lt ? statusLabel(lt.status) : NA} · quality ${fmt(qs?.total)}/100 (${qs?.label ?? NA}) · timing ${fmt(t?.total)}/100 (${t?.label ?? NA})${lt?.reasons?.[0] ? ` — ${lt.reasons[0]}` : ''}`,
    `DIP SCORE: ${dipHit ? `${dipHit.score}/10 (${readinessLabel(dipHit.readiness)})` : 'none (no qualifying dip)'}`,
    `MARKET CONTEXT: vol proxy ${fmt(marketCtx?.vixPrice)} · Fear&Greed ${fg !== null ? `${fg} (${fgZone(fg)})` : NA} · ${marketCtx?.spyDowntrend === true ? 'SPY downtrend' : marketCtx?.spyDowntrend === false ? 'SPY uptrend' : `SPY trend ${NA}`}`,
    `EARNINGS: ${days !== null ? `in ${days} days` : NA}`,
    ...historyLines(d, m, s.score, scoreHistory),
    ...riskLines(d, m),
  ];
  return lines.join('\n');
}

// Direction, not just level: revenue trend, multiple vs its own past, score drift.
function historyLines(d, m, scoreNow, scoreHistory) {
  const out = [];
  const rev = Array.isArray(d?.revenueHistory) ? d.revenueHistory : [];
  if (rev.length) out.push(`REVENUE (annual): ${rev.map(r => `${r.year} $${(r.revenue / 1e9).toFixed(1)}B${r.growthPct != null ? ` (${fmtSigned(Math.round(r.growthPct))})` : ''}`).join(' → ')}`);
  const v = valuationVsHistory(m, d?.metrics?.data?.valuationHistory);
  if (v) out.push(`VALUATION vs own 5y median: ${[['P/E', v.pe], ['P/S', v.ps]].filter(([, x]) => x).map(([k, x]) => `${k} ${x.now} vs ${x.median} (${fmtSigned(x.pct)})`).join(' · ')}`);
  const old = scoreHistory.find(e => Date.now() - e.ts >= 25 * 864e5) ?? scoreHistory[0];
  if (old && num(scoreNow) !== null && num(old.score) !== null) {
    const daysAgo = Math.round((Date.now() - old.ts) / 864e5);
    if (daysAgo >= 1) out.push(`SCORE TREND: ${old.score} → ${scoreNow} over ${daysAgo} days`);
  }
  return out;
}

// The notes the opened row shows, all that apply, plus the latest quarter to check them against.
function riskLines(d, m) {
  const r1 = (v) => (num(v) === null ? null : Math.round(v * 10) / 10);
  const notes = riskNotes(d), falls = d?.pastFalls ? pastFallsRow(d.pastFalls) : null, vsSpy = vsSpyRow(d?.pastFalls?.ret, d?.pastFalls?.spy);
  return [
    `LATEST QUARTER vs a year ago: EPS ${fmtSigned(r1(m.epsGrowthQuarterlyYoy))} · revenue ${fmtSigned(r1(m.revenueGrowthQuarterlyYoy))}`,
    `RISK NOTES: ${!notes ? NA : notes.length ? notes.map(([k, v]) => (v ? `${k} (${v})` : k)).join(' · ') : 'none flagged by the data I have'}`,
    `PAST FALLS: ${falls ? `${falls[0]} (${falls[1]})` : NA}`,
    `AGAINST SPY: ${vsSpy ? `${vsSpy[0]} (${vsSpy[1]})` : NA}`,
  ];
}

// One line per ticker for the watchlist-ranking prompt.
export function buildWatchlistLine(ticker, d, marketCtx) {
  const q = d?.quote?.data ?? {}, m = d?.metrics?.data?.metric ?? {};
  const s = scoreTicker(ticker.symbol, d ?? {});
  const pe = num(trailingPE(m));
  const peg = pe !== null && num(m.epsGrowthTTMYoy) !== null ? computePEG(pe, m.epsGrowthTTMYoy) : null;
  const lt = d ? buildLongTermSetup(d.timingScore ?? null, d.qualityScore ?? null, { fearGreed: num(marketCtx?.fearGreedValue), creditStress: marketCtx?.macro?.creditStress ?? null }) : null;
  const setups = d ? tickerSetups(ticker.symbol, d) : null;
  const notes = riskNotes(d);
  const su = (key) => d?.setups?.[key] ? `${fmt(setups[key].score)}/10 ${readinessLabel(setups[key].readiness)}` : NA;
  return `${ticker.symbol}${ticker.sector ? ` (${ticker.sector})` : ''}: ${num(q.c) !== null ? `$${q.c}` : NA} · score ${fmt(s.score)} ${s.badge ? getBadgeStyle(s.badge).label : ''} · LT ${lt ? statusLabel(lt.status) : NA} Q${fmt(d?.qualityScore?.total)} T${fmt(d?.timingScore?.total)} · PEG ${peg !== null ? Math.round(peg * 10) / 10 : NA} · rev ${fmtSigned(m.revenueGrowthTTMYoy)} · RS3m ${fmtSigned(d?.rs?.rs3m)} · pullback ${su('pullback')} · momentum ${su('momentum')} · risks: ${!notes ? NA : notes.map(n => n[0]).join('; ') || 'none flagged'} · worst fall ${d?.pastFalls ? `−${d.pastFalls.worst.pct}%` : NA}`;
}

export const WATCHLIST_TEMPLATE = `You are my portfolio strategist. Below is my whole watchlist from my dashboard, taken {{DATE}}, one line per stock.

{{DATA}}

My current holdings (optional — fill in or delete): 

How to read it: score 0–100 (≥72 strong long); LT = long-term status, Q = quality (≥60 passes), T = entry timing (≥70 strong); setups 0–10 with stages None < Early < Forming < Confirmed. They describe the chart pattern; my own backtest found no proven timing value in them, so do not treat them as a reason to buy or sell now. Risks are simple rules on the data, not conclusions: "Cheap, maybe for a reason" = P/E at least 25% below its own 5-year median, which in my backtest often came before lower profit (not confirmed on other companies). Worst fall = deepest drop in up to 20 years. Data may be a day old.

I add money monthly and hold for months to years. Using the data plus current web research:
1. Top 3 to add money to now, ranked, one line each on why now. First check their listed risks against current sources: confirmed, not confirmed or unclear.
2. Good companies I should not add to now, and the business reason (not only the price).
3. Names to drop from the watchlist, and why.
4. Concentration: where several names carry the same risk (sector, theme, macro factor); use the WHOLE LIST line. What kind of company would add something different?
5. If I had one amount to invest this month, how would you split it, and is any of it better placed in a broad index fund?

${FORMAT}`;

const closestPairs = (m) => [...new Set([...m.stocks].sort((a, b) => b.corr - a.corr).map(s => `${[s.symbol, s.partner].sort().join('-')} ${s.corr.toFixed(2)}`))].slice(0, 5);

export function buildWatchlistPrompt(items, marketCtx, moves = null) {
  const fg = num(marketCtx?.fearGreedValue);
  const ctx = `MARKET: Fear&Greed ${fg !== null ? `${fg} (${fgZone(fg)})` : NA} · ${marketCtx?.spyDowntrend === true ? 'SPY downtrend' : marketCtx?.spyDowntrend === false ? 'SPY uptrend' : `SPY trend ${NA}`}`;
  const list = moves ? [`WHOLE LIST: ${moves.count} stocks act like ${betsText(moves)} (daily moves, last year, equal amounts) · closest pairs: ${closestPairs(moves).join(', ')} · most on their own: ${moves.stocks.slice(0, 3).map(s => s.symbol).join(', ')}`] : [];
  const data = [ctx, ...list, ...items.map(({ ticker, data }) => buildWatchlistLine(ticker, data, marketCtx))].join('\n');
  return buildPrompt(WATCHLIST_TEMPLATE, data, 'watchlist');
}

// ETF prompt: signals run on a US proxy tracking the same index — the AI should know that.
export function buildEtfPrompt(etf, sig) {
  const ind = sig?.indicators ?? {};
  const comps = (x) => x?.components?.map(c => `${c.label} ${c.score}/${c.max}`).join(', ') ?? NA;
  const data = [
    `=== ${etf.ucits}${etf.name ? ` — ${etf.name}` : ''} ===`,
    `ISIN ${etf.isin || NA} · TER ${etf.ter ? `${etf.ter}%` : NA} · category ${etf.category || NA} · signals computed on US proxy ${etf.proxy} (same index, USD)`,
    `PROXY: price ${fmt(sig?.price)} · trend ${ind.trendState ?? NA} · weekly RSI ${fmt(ind.wRsi)} · 52w range position ${fmt(ind.rangePos52w, '%')} · 13w change ${fmtSigned(ind.roc13w)}`,
    `REL. STRENGTH vs SPY: 1M ${fmtSigned(sig?.rs?.rs1m)} · 3M ${fmtSigned(sig?.rs?.rs3m)} (group median 3M ${fmtSigned(sig?.groupMedianRs3m)})`,
    `ENTRY SCORE: ${fmt(sig?.entry?.score)}/10 ${sig ? readinessLabel(sig.entry?.readiness) : ''} — ${comps(sig?.entry)}`,
    `EXIT SCORE: ${fmt(sig?.exit?.score)}/10 ${sig ? readinessLabel(sig.exit?.readiness) : ''} — ${comps(sig?.exit)}`,
  ].join('\n');
  return buildPrompt(ETF_TEMPLATE, data, etf.ucits);
}

export const ETF_TEMPLATE = `You are an ETF analyst for a European investor. Here is my dashboard's reading of {{TICKER}} (an Ireland-domiciled accumulating UCITS ETF), taken {{DATE}}:

{{DATA}}

How to read it: entry and exit scores are 0–10 with stages None < Early < Forming < Confirmed. They describe the chart pattern; my own backtest found no proven timing value in them, so do not treat them as a reason to buy or sell now. A high exit score means overheated. I hold for months to a year.
1. Is this a good time to add, hold or trim? Use the scores plus the live price.
2. The fund itself: TER vs. alternatives, fund size, tracking difference, replication method. Is there a cheaper or better UCITS fund on the same index?
3. What drives this index over the next 6–12 months, and the main risk.
4. Overlap: what large positions would this duplicate in a typical S&P 500 / MSCI World core holding?
5. Verdict: add now / spread over N months / hold / trim.

${FORMAT}`;

export function buildPrompt(templateBody, snapshot, symbol) {
  return String(templateBody ?? '')
    .replaceAll('{{DATA}}', snapshot ?? '')
    .replaceAll('{{TICKER}}', symbol ?? '')
    .replaceAll('{{DATE}}', new Date().toISOString().slice(0, 10));
}

export const DEFAULT_TEMPLATES = [
  {
    id: 'deep-dive',
    name: 'Deep Dive',
    body: `You are a buy-side equity analyst. Here is my dashboard's snapshot of {{TICKER}} taken {{DATE}}:

{{DATA}}

${CONTEXT}

Using the snapshot plus current web research:
1. Thesis: the 2–3 things that drive this stock over the next 1–3 years — bull case and bear case.
2. Business quality: moat, growth durability, balance sheet. Do you agree with my quality reading?
3. Valuation: is the P/E / PEG / P/S fair for that growth vs. peers and its own history? ${CHECK_CHEAP}
4. Where my dashboard is wrong or blind: anything in recent news that contradicts the score. ${CHECK_NOTES}
5. Verdict: accumulate / hold / avoid, and the one fact that would flip it.

${FORMAT}`,
  },
  {
    id: 'trade-setup',
    name: 'Entry Plan',
    body: `You are a disciplined position trader. Here is my dashboard's snapshot of {{TICKER}} taken {{DATE}}:

{{DATA}}

${CONTEXT}

I want to build a long position held for months or longer. Using the snapshot plus the live chart and news:
1. Is the price stretched or not? Use the setups, RSI, 52w position and relative strength.
2. Plan: a first amount now or equal monthly amounts, stop or thesis-invalidation level (respect the weekly ATR), first target, risk:reward. Size it so that a repeat of the worst past fall would be bearable.
3. Is there a concrete reason not to start now (a report in days, an open question about the business)? In my 10-year test, holding cash for a 10–30% drop did no better than buying every month, so "it may get cheaper" is not a reason by itself. ${CHECK_NOTES}
4. Verdict: start now / spread over N months / not until a named event / skip. Say what it adds over a broad index fund.

${FORMAT}`,
  },
  {
    id: 'risk-check',
    name: 'Risk Check',
    body: `Act as a skeptical risk manager whose job is to talk me out of this. My dashboard's snapshot of {{TICKER}} taken {{DATE}}:

{{DATA}}

${CONTEXT}

Assume I want to buy and hold. Using current web research:
1. My own notes first. ${CHECK_NOTES} ${CHECK_CHEAP}
2. Top 3–5 risks (company, sector, macro), each rated likelihood × impact.
3. Red flags my price-and-ratio data cannot see: guidance cuts, accounting or legal issues, insider selling, dilution, debt maturities, customer concentration, competitive threats.
4. Earnings: date of the next report and how the stock reacted to the last few.
5. Pre-mortem: what caused the worst past fall, could it happen again, and if this is down 40% in a year, what most likely caused it?
6. Conclusion: full / half / starter / no position, and the early-warning signal to watch.

${FORMAT}`,
  },
  {
    id: 'news-scan',
    name: 'News Scan',
    body: `Here is my dashboard's snapshot of {{TICKER}} taken {{DATE}}:

{{DATA}}

${CONTEXT}

Search for {{TICKER}} news from the last 30 days: results and guidance, analyst rating and target changes, insider transactions, product or regulatory news, sector moves.
1. List the 3–6 items that matter most, newest first, each with date, source and bullish / bearish / neutral.
2. Did anything happen that my numbers do not reflect yet?
3. Does the news confirm or contradict the dashboard score? ${CHECK_NOTES}
4. One line: has the story changed, and in which direction?

${FORMAT}`,
  },
];

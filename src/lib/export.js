// AI export — formats a ticker's full dashboard reading as a plain-text
// snapshot and merges it into a prompt template for external LLMs.
// Pure logic, display-only: reads data already on the ticker object,
// no API calls, nothing here feeds computeScore or the setup engines.
import { computeScore, getDaysToEarnings } from './scoring.js';
import { computePEG } from './valuation.js';
import { pct52wRange } from './indicators.js';
import { computeDipRadar } from './dip.js';
import { buildLongTermSetup } from './longTermSetup.js';

const NA = 'n/a';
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
  return `${name} ${fmt(su.score)}/10 (${su.readiness ?? NA}${eta})`;
}

export function buildStockSnapshot(ticker, d, marketCtx) {
  const symbol = ticker?.symbol ?? '?';
  const q = d?.quote?.data ?? {};
  const m = d?.metrics?.data?.metric ?? {};
  const ind = d?.indicators ?? {};
  const s = computeScore(d ?? {});

  const price = num(q.c);
  const rangePos = pct52wRange(price, num(m['52WeekLow']), num(m['52WeekHigh']));
  const rsi = num(ind.rsi);
  const macdLine = ind.macdCrossover
    ? `${ind.macdCrossover.replaceAll('_', ' ')}${num(ind.macd?.histogram) !== null ? `, hist ${ind.macd.histogram > 0 ? '+' : ''}${ind.macd.histogram}` : ''}`
    : NA;
  const bbLine = num(ind.bb?.upper) !== null && price !== null
    ? (price > ind.bb.upper ? 'above upper band' : num(ind.bb?.lower) !== null && price < ind.bb.lower ? 'below lower band' : 'inside bands')
    : NA;
  const pe = num(m.peNormalizedAnnual) ?? num(m.peBasicExclExtraTTM);
  const eps = num(m.epsGrowthTTMYoy);
  const peg = eps !== null && pe !== null ? computePEG(pe, eps) : null;
  const sm = d?.smartMoney?.data;
  const buyPct = num(sm?.rec?.buyRatio) !== null ? Math.round(sm.rec.buyRatio * 100) : null;
  const dipHit = d ? (computeDipRadar(
    [{ symbol, data: d }],
    { fearGreedValue: marketCtx?.fearGreedValue ?? null, spyBelowEma50: marketCtx?.spyDowntrend === true }
  )[0] ?? null) : null;
  const fg = num(marketCtx?.fearGreedValue);
  const days = getDaysToEarnings(d?.earnings);
  const t = d?.timingScore, qs = d?.qualityScore;
  const lt = d ? buildLongTermSetup(t ?? null, qs ?? null, { fearGreed: fg, creditStress: marketCtx?.macro?.creditStress ?? null }) : null;

  const lines = [
    `=== ${symbol}${ticker?.name ? ` — ${ticker.name}` : ''}${ticker?.sector ? ` (${ticker.sector})` : ''} ===`,
    `Snapshot date: ${new Date().toISOString().slice(0, 10)} (data from my offline dashboard — verify anything time-sensitive)`,
    '',
    `PRICE: ${price !== null ? `$${price}` : NA} (${fmtSigned(q.dp)} today) · 52w range position: ${fmt(rangePos, '%')} · 20d ROC ${fmtSigned(ind.roc20)} · 60d ROC ${fmtSigned(ind.roc60)}`,
    `DASHBOARD SCORE: ${fmt(s.score)}/100 — ${s.badge ?? NA}, conviction ${s.convictionLabel ?? NA}` +
      ` (technical ${fmt(s.technical)}, fundamental ${fmt(s.fundamental)}, sentiment ${fmt(s.sentiment)})` +
      (s.regimeNote ? ` · note: ${s.regimeNote}` : ''),
    `TECHNICALS (daily): RSI ${rsi !== null ? `${rsi} (${rsiLabel(rsi)}, ${ind.rsiDirection ?? NA})` : NA} · MACD ${macdLine} · ADX ${fmt(ind.adx)} · Stoch %K ${fmt(ind.stochK)} · EMA stack: ${ind.emaStack ?? NA} · Bollinger: ${bbLine} · ATR ${fmt(ind.atr)} (weekly ${fmt(d?.weekly?.atr)})`,
    `SETUPS (weekly): ${setupLine('Pullback', d?.setups?.pullback)} · ${setupLine('Momentum', d?.setups?.momentum)} · weekly RSI ${fmt(d?.setups?.meta?.wRsi)}`,
    `FUNDAMENTALS: P/E ${fmt(pe)} · PEG ${peg !== null ? Math.round(peg * 10) / 10 : NA} · EPS growth ${fmtSigned(eps)} · Rev growth ${fmtSigned(m.revenueGrowthTTMYoy)} · Net margin ${fmt(m.netProfitMarginTTM, '%')} · P/S ${fmt(m.psTTM)} · Div yield ${fmt(m.dividendYieldIndicatedAnnual, '%')}`,
    `REL. STRENGTH vs SPY: 1M ${fmtSigned(d?.rs?.rs1m)} · 3M ${fmtSigned(d?.rs?.rs3m)}`,
    `SMART MONEY: insider MSPR ${fmtSigned(sm?.mspr3m, '')} · analysts ${fmt(buyPct, '% buy')}${sm?.rec?.deteriorating === true ? ' (deteriorating)' : ''}`,
    `LONG-TERM: ${lt?.status ?? NA} · quality ${fmt(qs?.total)}/100 (${qs?.label ?? NA}) · timing ${fmt(t?.total)}/100 (${t?.label ?? NA})${lt?.reasons?.[0] ? ` — ${lt.reasons[0]}` : ''}`,
    `DIP SCORE: ${dipHit ? `${dipHit.score}/10 (${dipHit.readiness})` : 'none (no qualifying dip)'}`,
    `MARKET CONTEXT: vol proxy ${fmt(marketCtx?.vixPrice)} · Fear&Greed ${fg !== null ? `${fg} (${fgZone(fg)})` : NA} · ${marketCtx?.spyDowntrend === true ? 'SPY downtrend' : marketCtx?.spyDowntrend === false ? 'SPY uptrend' : `SPY trend ${NA}`}`,
    `EARNINGS: ${days !== null ? `in ${days} days` : NA}`,
  ];
  return lines.join('\n');
}

export function buildPrompt(templateBody, snapshot, symbol) {
  return String(templateBody ?? '')
    .replaceAll('{{DATA}}', snapshot ?? '')
    .replaceAll('{{TICKER}}', symbol ?? '')
    .replaceAll('{{DATE}}', new Date().toISOString().slice(0, 10));
}

// Shared by every template: how to read the snapshot, and the answer shape (phone-first).
const CONTEXT = `How to read it: I invest on a months-to-years horizon. DASHBOARD SCORE is 0–100 (≥72 strong long, ≤28 strong short) weighted 55% fundamentals / 35% technicals / 10% sentiment. LONG-TERM is a quality gate (0–100, ≥60 passes) × entry timing (0–100, ≥70 strong). Setup and dip scores are 0–10 with readiness WAIT < WATCH < SOON < ACT. The data is cached and may be a day old — check the live price first and say if it moved materially.`;
const FORMAT = `Answer format (I read this on my phone): start with a one-line verdict in bold, then short bullets, under 300 words. Mark what came from my snapshot vs. what you found online, give sources with dates, and say "unknown" rather than guess.`;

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
3. Valuation: is the P/E / PEG / P/S fair for that growth vs. peers and its own history?
4. Where my dashboard is wrong or blind: anything in recent news that contradicts the score.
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
1. Is now a good entry, or is it extended? Use the setups, RSI, 52w position and relative strength.
2. Plan: entry zone (all-in or 2–3 tranches), stop or thesis-invalidation level (respect the weekly ATR), first target, risk:reward.
3. What would make you wait: a level to buy at, or an event to see first (earnings date, macro data).
4. Verdict: buy now / buy on a pullback to $X / wait for trigger Y / skip.

${FORMAT}`,
  },
  {
    id: 'risk-check',
    name: 'Risk Check',
    body: `Act as a skeptical risk manager whose job is to talk me out of this. My dashboard's snapshot of {{TICKER}} taken {{DATE}}:

{{DATA}}

${CONTEXT}

Assume I want to buy and hold. Using current web research:
1. Top 3–5 risks (company, sector, macro), each rated likelihood × impact.
2. Red flags my price-and-ratio data cannot see: guidance cuts, accounting or legal issues, insider selling, dilution, debt maturities, customer concentration, competitive threats.
3. Earnings: date of the next report and how the stock reacted to the last few.
4. Pre-mortem: if this is down 40% in a year, what most likely caused it?
5. Conclusion: full / half / starter / no position, and the early-warning signal to watch.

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
3. Does the news confirm or contradict the dashboard score?
4. One line: has the story changed, and in which direction?

${FORMAT}`,
  },
];

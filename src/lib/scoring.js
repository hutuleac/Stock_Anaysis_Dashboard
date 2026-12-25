import { computePEG, trailingPE } from './valuation.js';

// Scoring engine — Technical 35% / Fundamental 55% / Sentiment 10% (v0.30:
// months-to-years horizon). Fundamental = PEG (P/E fallback) + EPS growth +
// Quality Score ×2; Technical includes 3-month RS vs SPY.
// Missing data → signal neutral (0.5), not penalised. Factor count tracks completeness.
// Regime-aware: VIX > 25 shifts weight toward fundamentals.
// Market-context penalties: SPY downtrend (-20% pull toward neutral) + F&G adjustments.

// ─── MARKET CONTEXT (module-level, set once per refresh) ──────────────────────
// Consumed by computeScore() so all callers get regime-aware scores automatically.

let _marketContext = null;

// Score → badge bands, highest first. The single source for the badge, the row's
// score colour and the banded score bar — they drifted apart before (70/30 vs 72/28).
export const BADGE_BANDS = [
  { min: 72, badge: 'STRONG_LONG',  tone: 'neutral', label: 'STRONG' },
  { min: 58, badge: 'LEAN_LONG',    tone: 'neutral', label: 'GOOD' },
  { min: 42, badge: 'NEUTRAL',      tone: 'none',    label: 'NEUTRAL' },
  { min: 28, badge: 'LEAN_SHORT',   tone: 'waiting', label: 'WEAK' },
  { min: 0,  badge: 'STRONG_SHORT', tone: 'waiting', label: 'VERY WEAK' },
];

// A label only moves when the score is BADGE_MARGIN points past the edge of its band,
// so a score hovering around a cut-off doesn't flip it. `prev` = the label shown last time.
export const BADGE_MARGIN = 3;
export function stableBadge(score, prev) {
  const i = BADGE_BANDS.findIndex(b => b.badge === prev);
  if (i >= 0 && score > BADGE_BANDS[i].min - BADGE_MARGIN && (i === 0 || score < BADGE_BANDS[i - 1].min + BADGE_MARGIN)) return prev;
  return BADGE_BANDS.find(b => score >= b.min).badge;
}

// The labels shown last time, per symbol. Saving the same score twice changes nothing,
// so reloads and offline runs are safe.
const BADGES_KEY = 'scoreBadges';
function savedBadges() {
  try { return JSON.parse(localStorage.getItem(BADGES_KEY)) ?? {}; } catch { return {}; }
}

// computeScore with the label the user sees. Anything that prints a label uses this.
export function scoreTicker(symbol, data, ctx = _marketContext) {
  const s = computeScore(data, ctx);
  return s.score == null ? s : { ...s, badge: stableBadge(s.score, savedBadges()[symbol]) };
}

// scores: { SYMBOL: score }. Drops symbols that are gone, keeps the label of one without a score.
export function saveBadges(scores) {
  const old = savedBadges(), out = {};
  for (const [sym, score] of Object.entries(scores)) {
    const b = score == null ? old[sym] : stableBadge(score, old[sym]);
    if (b) out[sym] = b;
  }
  try { localStorage.setItem(BADGES_KEY, JSON.stringify(out)); } catch { /* noop */ }
}

export function setMarketContext(ctx) { _marketContext = ctx; }

export function getMarketContext() { return _marketContext; }

// ─── NEWS SENTIMENT ────────────────────────────────────────────────────────────

const BULLISH_WORDS = ['beat', 'beats', 'raised', 'upgrade', 'upgraded', 'buy', 'strong', 'record', 'growth', 'profit', 'surge', 'rally', 'bullish', 'outperform', 'exceed', 'exceeded', 'positive', 'boost'];
const BEARISH_WORDS = ['miss', 'misses', 'missed', 'cut', 'downgrade', 'downgraded', 'sell', 'weak', 'loss', 'decline', 'fall', 'drop', 'bearish', 'underperform', 'concern', 'warning', 'risk', 'negative', 'layoff', 'layoffs'];

// Whole-word matchers, built once. Substring matching (the previous `includes`)
// fired on the wrong words constantly: "executive" contains "cut", "Armstrong"
// contains "strong", "brisk" contains "risk", "fallout" contains "fall".
const wordRe = (w) => new RegExp(`\\b${w}\\b`);
const BULLISH_RE = BULLISH_WORDS.map(wordRe);
const BEARISH_RE = BEARISH_WORDS.map(wordRe);

export function scoreNewsHeadlines(newsData) {
  const headlines = newsData?.data?.slice?.(0, 5) || [];
  if (!headlines.length) return null;

  let score = 0;
  for (const item of headlines) {
    const text = ((item.headline || '') + ' ' + (item.summary || '')).toLowerCase();
    const bull = BULLISH_RE.filter(re => re.test(text)).length;
    const bear = BEARISH_RE.filter(re => re.test(text)).length;
    score += (bull - bear);
  }

  // Normalise to 0–1 (clamp ±3 total swing)
  return Math.max(0, Math.min(1, (score + 3) / 6));
}

// ─── MAIN SCORING ENGINE ───────────────────────────────────────────────────────
// marketContext: { vixPrice, spyDowntrend, fearGreedValue } — all optional.
// Defaults to module-level _marketContext (set via setMarketContext on each refresh).

export function computeScore(tickerData, marketContext = _marketContext) {
  // No price (unknown/delisted symbol, Finnhub returns c: 0) → no score at all,
  // not a fake NEUTRAL 50 built from zero inputs.
  if (!tickerData?.quote?.data?.c) {
    return { score: null, badge: 'NO_DATA', factors: 0, total: 10, technical: null, fundamental: null, sentiment: null, conviction: null, convictionLabel: null, regimeNote: null, spyPenaltyApplied: false, macroRegime: null, rsiZScore: null, scoreZScore: null };
  }

  const quote   = tickerData.quote.data;
  const metrics = tickerData.metrics?.data?.metric || {};
  const news    = tickerData.news;

  const ind = tickerData.indicators || null;
  let techScore = 0, techFactors = 0, techTotal = 4;
  if (ind?.rsi    != null) techTotal++;
  if (ind?.macd   != null) techTotal++;
  if (ind?.adx    != null) techTotal++;
  if (ind?.stochK != null) techTotal++;
  let fundScore = 0, fundFactors = 0, fundTotal = 4; // PEG/PE 1 + EPS growth 1 + Quality 2
  let sentScore = 0, sentFactors = 0, sentTotal = 2;

  // Collect individual signal values for conviction scoring (only when data present)
  const signals = [];

  // ── TECHNICAL (35%) ─────────────────────────────────────────────────────────
  // Horizon is months to years: strength near highs is not penalised (a new
  // high on solid fundamentals can be an entry) — only weakness scores low.

  // T1: Price vs EMA50
  const ema50 = metrics['50DayMovingAverage'] ?? ind?.ema50;
  if (ema50 && quote.c) {
    const pct = ((quote.c - ema50) / ema50) * 100;
    const v = pct > 5 ? 1 : pct > 0 ? 0.65 : pct > -5 ? 0.35 : 0;
    techScore += v; techFactors++; signals.push(v);
  } else techScore += 0.5;

  // T2: Price vs EMA200 (long-term regime)
  const ma200 = metrics['200DayMovingAverage'] ?? ind?.ema200;
  if (ma200 && quote.c) {
    const pct = ((quote.c - ma200) / ma200) * 100;
    const v = pct > 5 ? 1 : pct > 0 ? 0.7 : pct > -10 ? 0.3 : 0;
    techScore += v; techFactors++; signals.push(v);
  } else techScore += 0.5;

  // T3: 52-week position (price vs high/low range)
  const high52 = metrics['52WeekHigh'];
  const low52  = metrics['52WeekLow'];
  if (high52 && low52 && quote.c && high52 > low52) {
    const pos = (quote.c - low52) / (high52 - low52);
    const v = pos >= 0.4 ? 0.8 : pos >= 0.2 ? 0.4 : 0.1;
    techScore += v; techFactors++; signals.push(v);
  } else techScore += 0.5;

  // T4: 3-month relative strength vs SPY — the momentum factor. Replaced the
  // one-day % move, which is noise on this horizon.
  const rs3m = tickerData.rs?.rs3m;
  if (Number.isFinite(rs3m)) {
    const v = rs3m > 10 ? 1 : rs3m > 3 ? 0.8 : rs3m > -3 ? 0.55 : rs3m > -10 ? 0.35 : 0.15;
    techScore += v; techFactors++; signals.push(v);
  } else techScore += 0.5;

  // T5: RSI(14) — oversold = buying opportunity for swing traders
  if (ind?.rsi != null) {
    const rsi = ind.rsi;
    const v = rsi < 30 ? 1.0 : rsi < 40 ? 0.8 : rsi < 55 ? 0.55 : rsi < 70 ? 0.75 : 0.5; // ≥70 in a strong trend is neutral, not a sell
    techScore += v; techFactors++; signals.push(v);
  }

  // T6: MACD — histogram direction + line vs signal
  if (ind?.macd != null) {
    const { histogram, macd, signal } = ind.macd;
    const cross = ind.macdCrossover;
    let v;
    if (cross === 'bullish_cross')                   v = 1.0;
    else if (cross === 'bearish_cross')              v = 0.0;
    else if (histogram > 0 && macd > signal)         v = 0.75;
    else if (histogram > 0)                          v = 0.55;
    else if (histogram < 0 && macd < signal)         v = 0.2;
    else                                             v = 0.4;
    techScore += v; techFactors++; signals.push(v);
  }

  // T7: ADX trend strength (>25 = trending, <20 = ranging)
  if (ind?.adx != null) {
    const adx = ind.adx;
    const histPos = ind?.macd?.histogram != null ? ind.macd.histogram > 0 : null;
    let v;
    if (adx > 30)       v = histPos === true ? 1.0 : histPos === false ? 0.0 : 0.5;
    else if (adx > 25)  v = histPos === true ? 0.8 : histPos === false ? 0.2 : 0.5;
    else if (adx > 20)  v = 0.5;
    else                v = 0.45;
    techScore += v; techFactors++; signals.push(v);
  }

  // T8: Stochastic %K momentum (oversold/overbought zones + crossover)
  if (ind?.stochK != null) {
    const k = ind.stochK;
    const cross = ind.stochCross;
    let v;
    if (cross === 'bullish_cross' && k < 30)    v = 1.0;
    else if (cross === 'bullish_cross')          v = 0.75;
    else if (cross === 'bearish_cross' && k > 70) v = 0.0;
    else if (cross === 'bearish_cross')          v = 0.25;
    else if (k < 20)  v = 0.85;
    else if (k < 35)  v = 0.65;
    else if (k < 60)  v = 0.5;
    else              v = 0.4; // high %K in a trend: neutral-ish, not a penalty
    techScore += v; techFactors++; signals.push(v);
  }

  const techNorm = techScore / techTotal;

  // ── FUNDAMENTAL (55%) ────────────────────────────────────────────────────────

  // F1: PEG (P/E ÷ EPS growth) where it exists — growth-adjusted, so a 30×
  // compounder isn't marked down as "premium". P/E bands only when PEG is
  // undefined (growth ≤ 0 or no P/E).
  const pe = trailingPE(metrics);
  const epsGrowth = metrics['epsGrowthTTMYoy'] ?? metrics['epsGrowth3Y'];
  const peg = computePEG(pe ?? null, epsGrowth ?? null);
  if (peg != null) {
    const v = peg <= 1 ? 1 : peg <= 1.5 ? 0.85 : peg <= 2 ? 0.65 : peg <= 3 ? 0.4 : 0.15;
    fundScore += v; fundFactors++; signals.push(v);
  } else if (pe != null && pe > 0) {
    let v;
    if (pe >= 10 && pe <= 25)      v = 1;
    else if (pe > 25 && pe <= 40)  v = 0.65;
    else if (pe > 40 && pe <= 60)  v = 0.4;
    else if (pe > 60)              v = 0.15;
    else                           v = 0.8; // pe < 10 — cheap
    fundScore += v; fundFactors++; signals.push(v);
  } else fundScore += 0.5;

  // F2: EPS growth
  if (epsGrowth != null) {
    const v = epsGrowth > 20 ? 1 : epsGrowth > 5 ? 0.75 : epsGrowth > 0 ? 0.55 : epsGrowth > -10 ? 0.3 : 0;
    fundScore += v; fundFactors++; signals.push(v);
  } else fundScore += 0.5;

  // F3: Quality Score (ROIC, margins, FCF, balance sheet, buybacks, earnings
  // beats) — the broadest read on "strong company", weighted ×2.
  const q = tickerData.qualityScore;
  if (q?.total != null && q.label !== 'INSUFFICIENT_DATA') {
    const v = q.total >= 75 ? 1 : q.total >= 65 ? 0.8 : q.total >= 60 ? 0.65 : q.total >= 50 ? 0.45 : q.total >= 40 ? 0.3 : 0.1;
    fundScore += 2 * v; fundFactors++; signals.push(v);
  } else fundScore += 1; // neutral 0.5 × 2

  const fundNorm = fundScore / fundTotal;

  // ── SENTIMENT (10%) ──────────────────────────────────────────────────────────

  const newsSent = scoreNewsHeadlines(news);
  if (newsSent !== null) {
    sentScore += newsSent; sentFactors++; signals.push(newsSent);
  } else sentScore += 0.5;

  if (tickerData.sectorMomentum !== undefined && tickerData.sectorMomentum !== null) {
    const sm = tickerData.sectorMomentum;
    const v = sm > 3 ? 0.9 : sm > 1 ? 0.7 : sm > -1 ? 0.5 : sm > -3 ? 0.3 : 0.1;
    sentScore += v; sentFactors++; signals.push(v);
  } else sentScore += 0.5;

  const sentNorm = sentScore / sentTotal;

  // ── REGIME-AWARE WEIGHTS ─────────────────────────────────────────────────────
  // When VIX is elevated, fundamentals are more reliable than technical noise.

  const vixPrice = marketContext?.vixPrice ?? null;
  // Fundamentals lead (months-to-years horizon); sentiment (headlines + sector
  // momentum) is cut to 10% — it rises with hype, not with value.
  let techWeight = 0.35, fundWeight = 0.55, sentWeight = 0.10;
  let regimeNote = null;

  if (vixPrice !== null && vixPrice > 35) {
    techWeight = 0.22; fundWeight = 0.68; sentWeight = 0.10;
    regimeNote = `VIX ${vixPrice.toFixed(0)} extreme — fundamentals heavily weighted (68%)`;
  } else if (vixPrice !== null && vixPrice > 25) {
    techWeight = 0.28; fundWeight = 0.62; sentWeight = 0.10;
    regimeNote = `VIX ${vixPrice.toFixed(0)} elevated — fundamentals weighted higher (62%)`;
  }

  // Macro regime (FRED): a rising Fed funds rate makes technical momentum less
  // reliable — shift weight toward fundamentals, same rationale as the VIX shift.
  const macro = marketContext?.macro ?? null;
  if (macro?.fedRising) {
    const shift = Math.min(0.07, techWeight - 0.20); // never below the VIX-extreme floor
    if (shift > 0) {
      techWeight -= shift; fundWeight += shift;
      const note = 'Fed funds rising — technical weight reduced';
      regimeNote = regimeNote ? `${regimeNote}; ${note}` : note;
    }
  }

  // ── COMPOSITE ────────────────────────────────────────────────────────────────

  let score = Math.max(0, Math.min(100, Math.round(
    ((techNorm * techWeight) + (fundNorm * fundWeight) + (sentNorm * sentWeight)) * 100
  )));

  // ── SPY DOWNTREND PENALTY ────────────────────────────────────────────────────
  // In a market downtrend, pull LONG scores 20% toward neutral (50).

  let spyPenaltyApplied = false;
  if ((marketContext?.spyDowntrend ?? false) && score > 50) {
    score = Math.round(score - (score - 50) * 0.20);
    spyPenaltyApplied = true;
  }

  // ── FEAR & GREED MODIFIER ────────────────────────────────────────────────────
  // Extreme Greed: contrarian caution — market likely extended. Fear is not
  // penalised: on a months-to-years horizon it is opportunity, the same read the
  // Long-Term engine's panic boost makes (a falling SPY is already the penalty above).

  const fg = marketContext?.fearGreedValue ?? null;
  if (fg !== null && fg > 75 && score > 50) score = Math.max(50, score - 2);

  // ── MACRO REGIME PENALTY ────────────────────────────────────────────────────
  // Inverted yield curve (T10Y2Y < 0) is a recession signal — pull LONG scores
  // 15% toward neutral, on top of any SPY downtrend penalty.

  let macroPenaltyApplied = false;
  if (macro?.curveInverted && score > 50) {
    score = Math.round(score - (score - 50) * 0.15);
    macroPenaltyApplied = true;
  }

  // ── CONVICTION SCORE ────────────────────────────────────────────────────────
  // Measures signal agreement, independent of directional strength.
  // "How bullish" (score) vs "how many signals agree" (conviction).

  let conviction = null;
  let convictionLabel = null;
  if (signals.length > 0) {
    const isBullish = score > 50;
    const aligned = signals.filter(v => isBullish ? v > 0.6 : v < 0.4).length;
    conviction = Math.round((aligned / signals.length) * 100);
    convictionLabel = conviction >= 75 ? 'HIGH'
                    : conviction >= 55 ? 'MODERATE'
                    : conviction >= 35 ? 'LOW'
                    :                    'MIXED';
  }

  // ── BADGE ────────────────────────────────────────────────────────────────────

  const factors = techFactors + fundFactors + sentFactors;
  const total   = techTotal + fundTotal + sentTotal;

  const badge = BADGE_BANDS.find(b => score >= b.min).badge;

  return {
    score,
    badge,
    factors,
    total,
    technical:   Math.round(techNorm * 100),
    fundamental: Math.round(fundNorm * 100),
    sentiment:   Math.round(sentNorm * 100),
    weights:     { tech: techWeight, fund: fundWeight, sent: sentWeight },
    conviction,
    convictionLabel,
    regimeNote,
    spyPenaltyApplied,
    macroRegime: macro
      ? { curveInverted: macro.curveInverted, fedRising: macro.fedRising, t10y2y: macro.t10y2y, penaltyApplied: macroPenaltyApplied }
      : null,
    rsiZScore:   ind?.rsiZScore ?? null,
    scoreZScore: null, // computed separately via computeScoreZScore(symbol)
  };
}

// ─── SCORE VELOCITY ───────────────────────────────────────────────────────────
// Stores daily score snapshots in localStorage, returns delta vs ~3 days ago.

const VELOCITY_KEY = (symbol) => `sv_${symbol}`;
const THREE_DAYS_MS = 3 * 86400000;
const NINETY_DAYS_MS = 90 * 86400000;
const MAX_SNAPSHOTS = 300; // ~3/day over 90d; bounds localStorage growth

export function storeScoreSnapshot(symbol, score) {
  if (score === null) return;
  const key = VELOCITY_KEY(symbol);
  let history = [];
  try {
    const raw = localStorage.getItem(key);
    if (raw) history = JSON.parse(raw);
  } catch { /* noop */ }

  const now = Date.now();
  // Prune entries older than 90 days (Score-Z window)
  history = history.filter(e => now - e.ts < NINETY_DAYS_MS);
  // Don't add a duplicate within 1 hour of the last entry
  const last = history[history.length - 1];
  if (!last || now - last.ts > 3600000) {
    history.push({ score, ts: now });
  }
  if (history.length > MAX_SNAPSHOTS) history = history.slice(-MAX_SNAPSHOTS);

  try {
    localStorage.setItem(key, JSON.stringify(history));
  } catch { /* noop */ }
}

export function getScoreHistory(symbol, maxPoints = 7) {
  const key = VELOCITY_KEY(symbol);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const history = JSON.parse(raw);
    const now = Date.now();
    return history
      .filter(e => now - e.ts < NINETY_DAYS_MS)
      .slice(-maxPoints);
  } catch { return []; }
}

export function getScoreVelocity(symbol) {
  const key = VELOCITY_KEY(symbol);
  let history = [];
  try {
    const raw = localStorage.getItem(key);
    if (raw) history = JSON.parse(raw);
  } catch { return null; }

  if (history.length === 0) return null;
  // Only 1 snapshot — can't compute direction yet, show flat
  if (history.length === 1) return { delta: 0, direction: 'flat' };

  const now = Date.now();
  const current = history[history.length - 1];

  // Find the entry closest to 3 days ago (accepting 1–5 day range)
  const target = now - THREE_DAYS_MS;
  let best = null;
  for (const entry of history.slice(0, -1)) {
    const age = now - entry.ts;
    if (age < 86400000) continue; // must be at least 1 day old
    if (!best || Math.abs(entry.ts - target) < Math.abs(best.ts - target)) {
      best = entry;
    }
  }

  // Fallback: oldest entry if nothing within range
  if (!best) best = history[0];
  if (!best || best.ts === current.ts) return null;

  const delta = current.score - best.score;
  return {
    delta,
    direction: delta > 2 ? 'up' : delta < -2 ? 'down' : 'flat',
  };
}

// ─── SECTOR MOMENTUM ────────────────────────────────────────────────────────
// Smoothed replacement for the old single-day sector-trend boolean. Stores a
// rolling window of the sector ETF's daily % change (already fetched for the
// Market Context rotation tile — zero new API calls), same localStorage
// pattern as the sv_<SYMBOL> score-velocity history above.

const SECTOR_MOMENTUM_KEY = (etf) => `sm_${etf}`;
const MOMENTUM_WINDOW = 10;

// One sample per trading day, keyed by the quote's own timestamp (Finnhub `t`,
// seconds): re-reading the same session — snapshot reloads, weekend or intraday
// refreshes — replaces that day's sample instead of stacking duplicates.
export function storeSectorMomentumSnapshot(etf, dp, quoteTs) {
  if (!Number.isFinite(dp)) return;
  const key = SECTOR_MOMENTUM_KEY(etf);
  let history = [];
  try {
    const raw = localStorage.getItem(key);
    if (raw) history = JSON.parse(raw);
  } catch { /* noop */ }

  const now = Date.now();
  const day = new Date(quoteTs > 0 ? quoteTs * 1000 : now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  if (history[history.length - 1]?.day === day) history[history.length - 1] = { dp, ts: now, day };
  else history.push({ dp, ts: now, day });
  if (history.length > MOMENTUM_WINDOW) history = history.slice(-MOMENTUM_WINDOW);

  try {
    localStorage.setItem(key, JSON.stringify(history));
  } catch { /* noop */ }
}

export function getSectorMomentumHistory(etf) {
  const key = SECTOR_MOMENTUM_KEY(etf);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const history = JSON.parse(raw);
    return Array.isArray(history) ? history : [];
  } catch {
    return [];
  }
}

// Cold start (< 3 snapshots — new install, or a sector newly appearing because
// a ticker was just added): fall back to today's single-day dp so scoring is
// never undefined on day one.
export function computeSectorMomentum(history, todayDp) {
  const valid = (Array.isArray(history) ? history : []).filter(e => Number.isFinite(e?.dp));
  if (valid.length < 3) {
    return Number.isFinite(todayDp) ? todayDp : null;
  }
  const sum = valid.reduce((acc, e) => acc + e.dp, 0);
  return Math.round((sum / valid.length) * 100) / 100;
}

// ─── SCORE Z-SCORE ────────────────────────────────────────────────────────────
// Returns how many std-devs the current score sits above/below its recent mean.
// Window is 90 days: storeScoreSnapshot prunes to NINETY_DAYS_MS (capped at
// MAX_SNAPSHOTS entries) and getScoreHistory filters to the same window.
// Requires prior refreshes to have snapshotted; null under 5 points.

export function computeScoreZScore(symbol) {
  const history = getScoreHistory(symbol, 90);
  if (history.length < 5) return null;

  const values  = history.map(e => e.score);
  const current = values[values.length - 1];
  const mean     = values.reduce((s, v) => s + v, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  const stddev   = Math.sqrt(variance);

  if (stddev < 0.1) return 0;
  return Math.round(((current - mean) / stddev) * 10) / 10;
}

// ─── THESIS GENERATOR ─────────────────────────────────────────────────────────
// Produces 2–4 plain-English sentences explaining the score. Returns { bulls, bears, warnings }.

export function generateThesis(tickerData, scoreResult) {
  if (!tickerData?.quote?.data || !scoreResult) return null;

  const quote   = tickerData.quote.data;
  const metrics = tickerData.metrics?.data?.metric || {};
  const bulls   = [];
  const bears   = [];
  const warnings = [];

  // ── TECHNICAL ──
  const ind = tickerData.indicators || null;
  const ema50 = metrics['50DayMovingAverage'] ?? ind?.ema50;
  if (ema50 && quote.c) {
    const pct = ((quote.c - ema50) / ema50) * 100;
    if (pct > 5)       bulls.push(`Price is ${pct.toFixed(1)}% above the EMA50 — momentum is intact.`);
    else if (pct > 0)  bulls.push(`Just above the EMA50 — the short-term trend is holding.`);
    else if (pct > -5) bears.push(`Trading ${Math.abs(pct).toFixed(1)}% below the EMA50 — trend is weakening.`);
    else               bears.push(`Price is well below the EMA50 (${Math.abs(pct).toFixed(1)}%) — technical structure is broken.`);
  }

  const ma200 = metrics['200DayMovingAverage'] ?? ind?.ema200;
  if (ma200 && quote.c) {
    const pct = ((quote.c - ma200) / ma200) * 100;
    if (pct > 5)       bulls.push(`Above the EMA200 — long-term bull regime confirmed.`);
    else if (pct > 0)  bulls.push(`Just above the EMA200 — long-term trend borderline bullish.`);
    else if (pct > -10) bears.push(`Below the EMA200 — long-term trend is bearish.`);
    else               bears.push(`Deep below the EMA200 (${Math.abs(pct).toFixed(1)}%) — the long-term trend is down.`);
  }

  const high52 = metrics['52WeekHigh'];
  const low52  = metrics['52WeekLow'];
  if (high52 && low52 && quote.c && high52 > low52) {
    const pos = Math.round(((quote.c - low52) / (high52 - low52)) * 100);
    if (pos > 85)      bulls.push('Near its 52-week high — the trend is strong.');
    else if (pos < 20) bears.push('Near its 52-week low — the price has not recovered.');
  }

  if (quote.dp !== undefined && quote.dp !== null) {
    if (quote.dp > 3)       bulls.push(`Strong session today (+${quote.dp.toFixed(1)}%).`);
    else if (quote.dp < -3) bears.push(`Down ${Math.abs(quote.dp).toFixed(1)}% today — selling pressure is elevated.`);
  }

  // ── FUNDAMENTAL ──
  const pe = trailingPE(metrics);
  if (pe != null && pe > 0) {
    if (pe >= 10 && pe <= 25)     bulls.push(`P/E of ${pe.toFixed(1)}× — a reasonable valuation.`);
    else if (pe > 40)             bears.push(`P/E of ${pe.toFixed(1)}× — premium multiple, needs earnings upside to justify.`);
    else if (pe > 0 && pe < 10)   bulls.push(`Cheap valuation at ${pe.toFixed(1)}× earnings.`);
  }

  const epsGrowth = metrics['epsGrowthTTMYoy'] ?? metrics['epsGrowth3Y'];
  if (epsGrowth != null) {
    if (epsGrowth > 20)       bulls.push(`Earnings growing ${epsGrowth.toFixed(0)}% YoY — strong fundamental tailwind.`);
    else if (epsGrowth > 5)   bulls.push(`EPS up ${epsGrowth.toFixed(0)}% YoY — fundamentals trending in the right direction.`);
    else if (epsGrowth < -10) bears.push(`Earnings declining ${Math.abs(epsGrowth).toFixed(0)}% YoY — fundamental headwind.`);
  }

  // ── SENTIMENT ──
  if (tickerData.sectorMomentum != null) {
    const sm = tickerData.sectorMomentum;
    if (sm < 0)      bears.push(`Sector momentum ${sm.toFixed(1)}% (10d) — headwind for individual names.`);
    else if (sm > 0) bulls.push(`Sector momentum +${sm.toFixed(1)}% (10d) — tailwind for this setup.`);
  }



  // ── WARNINGS ──
  if (scoreResult.regimeNote)
    warnings.push(scoreResult.regimeNote + ' — weight technicals lightly.');
  if (scoreResult.spyPenaltyApplied)
    warnings.push('SPY in downtrend — the score is pulled toward neutral.');

  return { bulls: bulls.slice(0, 3), bears: bears.slice(0, 2), warnings };
}

// ─── BADGE STYLES ─────────────────────────────────────────────────────────────

export function getBadgeStyle(badge) {
  switch (badge) {
    case 'STRONG_LONG':  return { bg: 'bg-surface-600 border border-text-secondary', text: 'text-text-primary', label: 'STRONG' };
    case 'LEAN_LONG':    return { bg: 'bg-transparent border border-text-secondary', text: 'text-text-primary', label: 'GOOD' };
    case 'NEUTRAL':      return { bg: 'bg-surface-600', text: 'text-neutral', label: 'NEUTRAL' };
    case 'LEAN_SHORT':   return { bg: 'bg-transparent border border-border', text: 'text-text-secondary', label: 'WEAK' };
    case 'STRONG_SHORT': return { bg: 'bg-transparent border border-border border-dashed', text: 'text-text-muted', label: 'VERY WEAK' };
    case 'BLOCKED':      return { bg: 'bg-danger', text: 'text-white', label: 'BLOCKED' };
    case 'NO_DATA':      return { bg: 'bg-transparent border border-border', text: 'text-text-muted', label: 'NO DATA' };
    default:             return { bg: 'bg-surface-600', text: 'text-neutral', label: '—' };
  }
}

// ─── EARNINGS HELPER ──────────────────────────────────────────────────────────

export function getDaysToEarnings(earningsData) {
  if (!earningsData?.data?.earningsCalendar?.length) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Nearest upcoming date, not the first one listed — Finnhub's calendar order
  // isn't contractually ascending, and a far-future entry first would silently
  // push the earnings warning out by months.
  let nearest = null;
  for (const e of earningsData.data.earningsCalendar) {
    const d = new Date(e.date);
    const diff = Math.ceil((d - today) / 86400000);
    if (diff >= 0 && (nearest === null || diff < nearest)) nearest = diff;
  }
  return nearest;
}

// Stage of every chart setup on the dashboard (Setup Radar, Dip Hunter, ETF
// entry + exit, the FundamentalsBar setup cards): one label and one colour each.
//
// The engines keep their ACT / SOON / WATCH / WAIT tiers; on screen they read as a
// description of the chart, in neutral colours. `npm run backtest` found no proven
// timing value in them, so they must not look like a buy (green) or sell (red) call.
import { toneColor, toneStyle } from './tone.js';

const READINESS = {
  ACT:   { label: 'Confirmed', tone: 'neutral' },
  SOON:  { label: 'Forming',   tone: 'waiting' },
  WATCH: { label: 'Early',     tone: 'waiting' },
  WAIT:  { label: 'None',      tone: 'none' },
};

export const readinessLabel = (readiness) => READINESS[readiness]?.label ?? '—';
export const readinessTone = (readiness) => READINESS[readiness]?.tone ?? 'none';
export const readinessColor = (readiness) => toneColor(readinessTone(readiness));
export const readinessStyle = (readiness) => toneStyle(readinessTone(readiness));

// A 0–10 setup score on the shared ≥7 / ≥5 tiers, in the same neutral ramp.
export function scoreTone(score) {
  if (score == null || !Number.isFinite(score)) return 'none';
  return score >= 7 ? 'neutral' : 'waiting';
}

export const scoreColor = (score) => toneColor(scoreTone(score));

// ─── Distance to next tier ──────────────────────────────────────────────────
// The engines' ≥7 / ≥5 / ≥3 bands. A 6.2 should say "+0.8 to Confirmed", not
// leave the user to guess the gap.
const SCORE_BANDS = [[7, 'ACT'], [5, 'SOON'], [3, 'WATCH']];
const round1 = (v) => Math.round(v * 10) / 10;

// `blocked`: a reason string when a hidden non-score gate (e.g. Dip Hunter's
// fear requirement) is what's actually holding the badge back at the top
// band — shown instead of "already there" so a 7.5 stuck at SOON explains why.
export function scoreTierHint(score, { blocked = null } = {}) {
  if (score == null || !Number.isFinite(score)) return null;
  if (score >= 7) return blocked;
  const [need, name] = SCORE_BANDS.filter(([n]) => n > score).pop();
  return `+${round1(need - score)} to ${readinessLabel(name)}`;
}

// ─── "Waiting on" ────────────────────────────────────────────────────────────
// Ranks a panel's own `components[]` ({label, score, max}) by points still on
// the table — what has to improve before the score gets better. Pure ranking
// of numbers the caller already computed; a null score means the input isn't
// known, not that it's zero, so it's skipped rather than counted as a gap.
export function rankGaps(components, limit = 3) {
  return (components ?? [])
    .filter(c => c.score != null && c.score < c.max)
    .map(c => ({ ...c, gap: round1(c.max - c.score) }))
    .sort((a, b) => b.gap - a.gap || a.label.localeCompare(b.label))
    .slice(0, limit);
}

// ─── Verdict reconciler ─────────────────────────────────────────────────────
// The row badge is a short-term score; the setups are forward-looking. They can
// legitimately disagree (WEAK today, Pullback SOON in the radar) — this
// names the disagreement in one sentence instead of leaving two contradicting
// labels side by side. `rows` is radar.js's tickerSetups() + the long-term
// status; only setups the radar actually surfaces (inRadar) count.
const BEARISH = new Set(['LEAN_SHORT', 'STRONG_SHORT']);
const BULLISH = new Set(['LEAN_LONG', 'STRONG_LONG']);

export function reconcileVerdict(badge, rows) {
  if (!rows) return null;
  const { pullback, momentum, longTerm } = rows;
  if (BEARISH.has(badge) && pullback?.inRadar && (pullback.readiness === 'SOON' || pullback.readiness === 'ACT')) {
    return { tone: 'waiting', text: 'Weak now, with a pullback setup on the weekly chart' };
  }
  if (BULLISH.has(badge) && momentum?.inRadar && momentum.readiness === 'ACT') {
    return { tone: 'neutral', text: 'Strong score, with a confirmed breakout on the weekly chart' };
  }
  if (longTerm?.status === 'ACCUMULATE') {
    return { tone: 'neutral', text: 'Good company with strong timing, though timing has not beaten the market in our tests' };
  }
  return null;
}

// ─── Signal chips ───────────────────────────────────────────────────────────
// One chip per live signal for a watchlist row — the ticker's "one home" for
// what the scan panels say about it. Same rules as the panels: a setup counts
// only if the radar surfaces it; WAIT and quiet long-term statuses are omitted.
const LT_SIGNAL = new Set(['ACCUMULATE', 'OVERSOLD_BUT_CAUTION', 'WATCHLIST']);

export function signalChips(rows, ltSetup) {
  const out = [];
  const add = (label, readiness) => { if (readiness && readiness !== 'WAIT') out.push({ label, readiness }); };
  add('PULLBACK', rows?.pullback?.inRadar ? rows.pullback.readiness : null);
  add('BREAKOUT', rows?.momentum?.inRadar ? rows.momentum.readiness : null);
  add('DIP', rows?.dip?.readiness);
  if (LT_SIGNAL.has(ltSetup?.status)) out.push({ label: 'LT', status: ltSetup.status });
  return out;
}

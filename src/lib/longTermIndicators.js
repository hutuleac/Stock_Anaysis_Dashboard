// Display helpers for the Long-Term Setup UI: turn the timing/quality score
// component objects into labeled chips, mirroring how Setup Radar and Dip Hunter
// surface their own contributing indicators. Pure formatting — no new computation,
// no API calls. Component sub-scores are already produced by computeTimingScore /
// computeQualityScore; here we only label, cap, and colour them.

// [componentKey, short label, max] — order = display order. Timing maxes are
// imported from the engine itself so a cap change can't drift the UI; quality's
// caps are inline Math.min() literals in qualityScore.js and are mirrored here
// (tests/longTermIndicators.test.js asserts both sets still sum to 100).
import { TIMING_MAX, PATH_LABELS } from './timingScore.js';
import { toneColor, toneStyle } from './tone.js';

const TIMING = [
  ['drawdown', 'Drawdown', TIMING_MAX.drawdown],
  ['phase', 'Phase', TIMING_MAX.phase],
  ['marketContext', 'Market', TIMING_MAX.marketContext],
];

const QUALITY = [
  ['profitability', 'Profit', 30],
  ['cashFlow', 'Cash', 25],
  ['balanceSheet', 'Balance', 25],
  ['shareholderReturn', 'Payout', 10],
  ['earningsQuality', 'Earnings', 10],
];

function chips(defs, components) {
  const c = components ?? {};
  return defs.map(([key, label, max]) => ({
    key, label, max,
    // null = the component's inputs were missing (omitted from the total).
    score: typeof c[key] === 'number' && Number.isFinite(c[key]) ? c[key] : null,
  }));
}

export const timingChips = (components) => chips(TIMING, components);
export const qualityChips = (components) => chips(QUALITY, components);

// ─── Colour coding ──────────────────────────────────────────────────────────
// The ramp itself lives in tone.js — shared with every readiness badge on the
// dashboard so a colour means the same thing here as it does in Setup Radar.

// Fill ratio → tone. A null component (missing input) is 'none', visibly distinct
// from a real zero, which is 'waiting' — a zero is information, a null is not.
export function chipTone(score, max) {
  if (score == null || !max) return 'none';
  const r = score / max;
  if (r >= 0.6) return 'good';
  if (r >= 0.3) return 'partial';
  return 'waiting';
}

export const chipColor = (score, max) => toneColor(chipTone(score, max));

// Inline style for a chip: text colour plus a matching background tint, so the
// row is scannable without reading each number.
export const chipStyle = (score, max) => toneStyle(chipTone(score, max));

// Status → tone. ACCUMULATE means both gates pass; it showed no edge in the
// backtest, so it is neutral, never green; WATCHLIST is a good name
// waiting on timing; OVERSOLD_BUT_CAUTION is the opposite (timing is there, the
// quality gate is not) and gets its own colour so the two are never confused.
const STATUS_TONE = {
  ACCUMULATE: 'neutral',
  WATCHLIST: 'partial',
  OVERSOLD_BUT_CAUTION: 'caution',
  NEUTRAL: 'waiting',
  WAIT: 'waiting',
  INSUFFICIENT_DATA: 'none',
};

// The words on screen; the internal ids must not be printed.
const STATUS_LABEL = { ACCUMULATE: 'QUALITY + TIMING', OVERSOLD_BUT_CAUTION: 'CHECK QUALITY', INSUFFICIENT_DATA: 'NO DATA' };
export const statusLabel = (status) => STATUS_LABEL[status] ?? status;

export const statusTone = (status) => STATUS_TONE[status] ?? 'none';
export const statusColor = (status) => toneColor(statusTone(status));
export const statusStyle = (status) => toneStyle(statusTone(status));

// ─── Band hints: what the score has to reach next ───────────────────────────
// The gate thresholds live in longTermSetup.js (timingBand / qualityBand). These
// mirror them for display only — the point is that a 42 reads as "18 short of the
// 50 that puts this on the watchlist", not as a bare number.
const TIMING_BANDS  = [[70, 'strong timing'], [50, 'watchlist timing']];
const QUALITY_BANDS = [[75, 'high quality'], [65, 'good quality'], [60, 'the quality gate']];

function bandHint(total, bands) {
  if (total == null) return null;
  if (total >= bands[0][0]) return null;              // already at the top band
  const [need, name] = bands.filter(([n]) => n > total).pop();
  return `${need - total} pts to ${name} (${need}+)`;
}

// Timing names the next band without counting down to it: waiting for it earned nothing in our test.
export const timingHint  = (total) => bandHint(total, TIMING_BANDS)?.replace(/^\d+ pts to (.*) \((\d+)\+\)$/, '$1 starts at $2') ?? null;
export const qualityHint = (total) => bandHint(total, QUALITY_BANDS);

// Totals use the gate bands, not the generic fill ratio: 70 is the timing gate
// and 60 the quality gate, so a 62 quality is 'partial' rather than 'waiting'.
export const timingTone  = (total) => total == null ? 'none' : total >= 70 ? 'good' : total >= 50 ? 'partial' : 'waiting';
export const qualityTone = (total) => total == null ? 'none' : total >= 65 ? 'good' : total >= 60 ? 'partial' : 'caution';

// ─── One row per component ──────────────────────────────────────────────────
// Score, the reading behind it and the points still on the table, ranked by
// that gap. A null component sinks to the bottom.
const rows = (list, notes) => list
  .map(c => ({ ...c, gap: c.score == null ? null : Math.round((c.max - c.score) * 10) / 10, notes: notes?.[c.key] ?? [] }))
  .sort((a, b) => (b.gap ?? -1) - (a.gap ?? -1));
// The Phase row names the path that won (Oversold / Reversal / Base).
export const timingRows  = (ts) => rows(timingChips(ts?.components)
  .map(c => c.key === 'phase' && ts?.phase ? { ...c, label: PATH_LABELS[ts.phase] } : c), ts?.notes);
export const qualityRows = (qs) => rows(qualityChips(qs?.components));

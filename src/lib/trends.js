// One-year trends for the Market Context tiles and the Macro panel: a thin line plus one
// word for now against three months ago. Describes the past, never feeds a score (pure).
import { realizedVol } from './indicators.js';

const WORDS = { up: 'Rising', down: 'Falling', flat: 'Flat' };
// A yearly change that goes up is prices speeding up, not "rising prices".
export const PACE = { up: 'Speeding up', down: 'Slowing', flat: 'Steady' };

const monthsBefore = (date, n) => {
  const [y, m, d] = date.split('-').map(Number), k = y * 12 + m - 1 - n, last = new Date(Date.UTC(Math.floor(k / 12), (k % 12) + 1, 0)).getUTCDate();
  return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};
const days = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000;
// The last value on or before that day, at most a month older: a month can be missing.
const valueAt = (pts, date) => { const hit = pts.findLast(p => p[0] <= date); return hit && days(date, hit[0]) <= 31 ? hit[1] : null; };

// points: [['2026-12-30', 5.06], …] oldest first. flat: the smallest change that counts;
// with { relative: true } it is a share of the earlier value.
// → { word, points } over the last year (word null without a value three months ago), or null.
export function trendOf(points, flat, { relative = false, words = WORDS } = {}) {
  const pts = (points ?? []).filter(p => p && Number.isFinite(p[1]));
  if (pts.length < 3) return null;
  const [date, now] = pts.at(-1), quarter = valueAt(pts, monthsBefore(date, 3)), year = valueAt(pts, monthsBefore(date, 12));
  const dir = (from, to) => {
    if (from == null) return null;
    const change = relative ? (to - from) / Math.abs(from) : to - from;
    return Math.abs(change) < flat - 1e-9 ? 'flat' : change > 0 ? 'up' : 'down';
  };
  const recent = dir(quarter, now), earlier = quarter == null ? null : dir(year, quarter);
  const turned = earlier && earlier !== 'flat' && earlier !== recent;
  const start = monthsBefore(date, 12);
  return {
    word: recent && `${words[recent]}${turned ? `, was ${words[earlier].toLowerCase()}` : ''}`,
    points: thin(pts.filter(p => p[0] >= start)),
  };
}

// About weekly points are enough for a small line; the newest always stays.
function thin(pts, max = 60) {
  const step = Math.ceil(pts.length / max);
  return step < 2 ? pts : pts.filter((_, i) => (pts.length - 1 - i) % step === 0);
}

// SVG points in a w × h box, placed by date.
export function linePoints(points, w = 100, h = 20, pad = 2) {
  const t = points.map(p => Date.parse(p[0])), v = points.map(p => p[1]);
  const t0 = t[0], dt = t.at(-1) - t0 || 1, lo = Math.min(...v), range = Math.max(...v) - lo;
  return points.map((_, i) => `${((t[i] - t0) / dt * w).toFixed(1)},${(range ? h - pad - (v[i] - lo) / range * (h - 2 * pad) : h / 2).toFixed(1)}`).join(' ');
}

// The tiles that come from SPY's own prices: { dates, closes } → { volatility, spy }.
export function marketTrends(daily) {
  const { dates, closes } = daily ?? {};
  if (!(closes?.length > 21)) return { volatility: null, spy: null };
  const day = (d) => String(d).slice(0, 10);
  const vol = closes.map((_, i) => (i < 20 ? null : [day(dates[i]), realizedVol(closes.slice(i - 20, i + 1))])).filter(p => p?.[1] != null);
  return {
    volatility: trendOf(vol, 3),
    spy: trendOf(closes.map((c, i) => [day(dates[i]), c]), 0.03, { relative: true }),
  };
}

// CNN's own year of readings. Its four past values alone would draw slopes that never happened.
export const fearGreedTrend = (fg) => trendOf(fg?.history, 10);

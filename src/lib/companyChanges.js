// What changed in the companies on the watchlist: a new report, Quality crossing its
// gate, quarterly profit or revenue turning. It says what is worth rereading, not what
// to buy: the backtests found no edge in our price or valuation rules.
// Pure; the log lives in localStorage ('companyLog') and is written by HighlightsStrip.
import { QUALITY_GATE } from './longTermSetup.js';

const KEEP_MS = 21 * 864e5; // a change stays on screen for three weeks
const MARGIN = 2;           // Quality moves a little with the price every day; 59 ↔ 60 is not news

const pct = (v) => `${v > 0 ? '+' : ''}${Math.abs(v) < 1 ? v.toFixed(1) : Math.round(v)}%`;

export function reading(data) {
  const m = data?.metrics?.data?.metric, q = data?.qualityScore, e = data?.earningsHistory?.[0];
  // A score with a part missing (a failed call) would look like a drop.
  const whole = q?.total != null && ['profitability', 'cashFlow', 'earningsQuality'].every(k => q.components?.[k] != null);
  return {
    report: e?.actual != null && e.year && e.quarter ? e : null,
    quality: whole ? q.total : null,
    profit: Number.isFinite(m?.epsGrowthQuarterlyYoy) ? m.epsGrowthQuarterlyYoy : null,
    revenue: Number.isFinite(m?.revenueGrowthQuarterlyYoy) ? m.revenueGrowthQuarterlyYoy : null,
  };
}

// log: { since, seen: { SYM: { report, good, profitUp, revenueUp } }, events: [] } or null.
// The first reading of anything is the starting point, never news.
export function updateLog(log, list, now) {
  const seen = { ...log?.seen }, fresh = [];
  for (const { symbol, data } of list) {
    const r = reading(data), was = seen[symbol] ?? {}, is = { ...was };
    const add = (kind, worse, text) => fresh.push({ symbol, kind, worse, text, ts: now });

    if (r.report) {
      const id = r.report.year * 10 + r.report.quarter;
      if (was.report && id > was.report) {
        const { actual, estimate } = r.report;
        add('report', false, `New report: EPS ${actual}${estimate != null ? `, ${Math.round(estimate * 100) / 100} expected` : ''}`);
      }
      is.report = Math.max(id, was.report ?? 0);
    }
    if (r.quality != null) {
      if (was.good == null) is.good = r.quality >= QUALITY_GATE;
      else if (!was.good && r.quality >= QUALITY_GATE + MARGIN) { is.good = true; add('quality', false, `Quality rose above ${QUALITY_GATE} (now ${r.quality})`); }
      else if (was.good && r.quality < QUALITY_GATE - MARGIN) { is.good = false; add('quality', true, `Quality fell below ${QUALITY_GATE} (now ${r.quality})`); }
    }
    for (const [key, name] of [['profit', 'Quarterly profit'], ['revenue', 'Quarterly revenue']]) {
      if (r[key] == null) continue;
      const up = r[key] >= 0, k = `${key}Up`;
      if (was[k] != null && was[k] !== up) add(key, !up, `${name} ${up ? 'growing again' : 'now falling'} (${pct(r[key])} vs a year ago)`);
      is[k] = up;
    }
    if (Object.keys(is).length) seen[symbol] = is;
  }
  const events = [...fresh, ...(log?.events ?? []).filter(e => now - e.ts < KEEP_MS)];
  return { log: { since: log?.since ?? now, seen, events }, fresh };
}

// One row per company, newest first (bad news first on the same day), only for companies still on the list.
export function groupChanges(events, symbols) {
  const rows = new Map();
  for (const e of events ?? []) {
    if (!symbols.includes(e.symbol)) continue;
    const r = rows.get(e.symbol) ?? { symbol: e.symbol, view: 'stocks', worse: false, ts: 0, texts: [] };
    r.texts.push(e.text); r.worse ||= e.worse; r.ts = Math.max(r.ts, e.ts);
    rows.set(e.symbol, r);
  }
  return [...rows.values()].sort((a, b) => Math.floor(b.ts / 864e5) - Math.floor(a.ts / 864e5) || b.worse - a.worse || b.ts - a.ts);
}

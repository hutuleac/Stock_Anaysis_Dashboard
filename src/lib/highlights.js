// The "Today" strip — pure functions, display-only, no API calls.
// First the companies worth studying (quality on sale vs their own history), then
// the chart setups from radar.js / dip.js / etf.js, which are context, not advice.
import { QUALITY_GATE } from './longTermSetup.js';
import { valuationVsHistory } from './valuation.js';

const CHEAP_PCT = -15;   // P/E at least this far below its own 5y median (valuationTone's "good")
const RICH_PCT = 15;     // P/S this far above its median contradicts a cheap P/E
const BACK_PCT = -10;    // a name must recover to here before it can notify again
const SHORT_HISTORY = 12; // quarters; below three years the median says little

// list: [{ symbol, data }]. Returns { items, known } — known = tickers with both a
// Quality Score and a P/E history, so the UI can tell "none today" from "not loaded".
export function cheapQuality(list) {
  const items = [], recovered = [];
  let known = 0;
  for (const { symbol, data } of list ?? []) {
    const q = data?.qualityScore, m = data?.metrics?.data;
    const v = valuationVsHistory(m?.metric, m?.valuationHistory);
    if (q?.total == null || q.label === 'INSUFFICIENT_DATA' || !v?.pe) continue;
    known++;
    if (v.pe.pct > BACK_PCT) recovered.push(symbol);
    if (q.total < QUALITY_GATE || v.pe.pct > CHEAP_PCT || v.ps?.pct >= RICH_PCT) continue;
    items.push({ symbol, view: 'stocks', quality: q.total, pePct: v.pe.pct, quarters: v.pe.n < SHORT_HISTORY ? v.pe.n : null });
  }
  // Names judged on a short history go last, then the better company first.
  items.sort((a, b) => (a.quarters != null) - (b.quarters != null) || b.quality - a.quality);
  return { items, known, recovered };
}

const READINESS_RANK = { SOON: 1, ACT: 2 };

// radarHits: computeRadar() output · dipHits: computeDipRadar() output
// etfRows: [{ ucits, sig }] — etflist store rows joined with computeEtfSignals
export function computeHighlights({ radarHits = [], dipHits = [], etfRows = [] }) {
  const items = [];
  const add = (kind, symbol, view, name, score, readiness) => {
    if (READINESS_RANK[readiness]) items.push({ kind, symbol, view, score, readiness, label: `${symbol} ${name}` });
  };
  for (const h of radarHits) add('setup', h.symbol, 'stocks', h.setupType === 'MOMENTUM' ? 'breakout' : 'pullback', h.setupScore, h.readiness);
  for (const h of dipHits) add('dip', h.symbol, 'stocks', 'dip', h.score, h.readiness);
  for (const { ucits, sig } of etfRows) {
    if (!sig) continue;
    add('etf-entry', ucits, 'etfs', 'ETF weakness', sig.entry.score, sig.entry.readiness);
    add('etf-exit', ucits, 'etfs', 'ETF overheating', sig.exit.score, sig.exit.readiness);
  }
  return items.sort((a, b) =>
    (READINESS_RANK[b.readiness] - READINESS_RANK[a.readiness]) || (b.score - a.score));
}

// seen: symbols already notified. A name notifies when it enters the list, and
// again only after its P/E went back to normal — a P/E hovering around the limit,
// or a list that is empty because data is still loading, stays silent.
export function computeNotifications(seen, { items, recovered }) {
  const prev = new Set(Array.isArray(seen) ? seen : []);
  const newItems = items.filter(it => !prev.has(it.symbol));
  for (const s of recovered) prev.delete(s);
  for (const it of items) prev.add(it.symbol);
  return { newItems, seen: [...prev] };
}

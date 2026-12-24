// The chart setups line of the "Today" strip — pure, display-only, no API calls.
// Setups come from radar.js / dip.js / etf.js; they are context, not advice.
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

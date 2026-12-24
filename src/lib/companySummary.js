// The first thing an opened row says: one sentence and four facts (quality,
// valuation, growth, main risk). Pure, built only from data already loaded.
// It describes the company; it never says buy, sell or wait.
import { QUALITY_GATE } from './longTermSetup.js';
import { qualityChips, qualityTone } from './longTermIndicators.js';
import { trailingPE, valuationVsHistory } from './valuation.js';

const PART = { profitability: 'profit', cashFlow: 'cash flow', balanceSheet: 'balance sheet', shareholderReturn: 'shareholder payout', earningsQuality: 'results vs estimates' };
const num = (v) => (Number.isFinite(v) ? v : null);
const pct = (v) => `${v > 0 ? '+' : ''}${Math.abs(v) < 1 ? v.toFixed(1) : Math.round(v)}%`;

// "strong profit, balance sheet" / "weak cash flow" / '' for the parts in that range.
function qualityParts(q, word, test) {
  const names = qualityChips(q.components).filter(c => c.score != null && test(c.score / c.max)).map(c => PART[c.key]);
  return names.length ? `${word} ${names.join(', ')}` : '';
}
const strongParts = (q) => qualityParts(q, 'strong', r => r >= 0.8);
const weakParts = (q) => qualityParts(q, 'weak', r => r < 0.4);

// Business problems first, then price. The first one that applies wins.
function mainRisk({ m, q, eps, rev, val, price, ema200 }) {
  if (num(m.epsTTM) !== null && m.epsTTM <= 0) return ['Losing money', 'over the last 12 months'];
  if (rev !== null && rev < 0) return ['Revenue is shrinking', `down ${pct(-rev).slice(1)} over the last 12 months`];
  if (eps !== null && eps < -10) return ['Profit is falling', `EPS down ${pct(-eps).slice(1)} over the last 12 months`];
  if (q?.total != null && q.total < QUALITY_GATE) return [`Quality is below ${QUALITY_GATE}`, weakParts(q)];
  if (val?.pe?.pct >= 50) return ['Priced well above usual', `P/E ${val.pe.now.toFixed(1)}, usually ${val.pe.median}`];
  if (price !== null && ema200 && price < ema200 * 0.9) return ['Long-term trend is down', `price is ${Math.round((1 - price / ema200) * 100)}% below its 200-day average`];
  return eps === null && rev === null && !q ? null : ['None flagged', 'by the data we have'];
}

export function companySummary(data) {
  if (!data) return null;
  const m = data.metrics?.data?.metric ?? {}, q = data.qualityScore?.total != null ? data.qualityScore : null;
  const price = num(data.quote?.data?.c), high = num(m['52WeekHigh']);
  const eps = num(m.epsGrowthTTMYoy), rev = num(m.revenueGrowthTTMYoy), pe = trailingPE(m), ps = num(m.psTTM);
  const val = valuationVsHistory(m, data.metrics?.data?.valuationHistory);
  const losing = num(m.epsTTM) !== null && m.epsTTM <= 0;

  const company = !q ? 'Quality not checked yet' : q.total >= QUALITY_GATE ? 'Good company' : `Quality is below our bar of ${QUALITY_GATE}`;
  const down = price && high ? Math.round((1 - price / high) * 100) : null; // the stored high can be days old
  const headline = down === null ? company : `${company}, price ${down >= 5 ? `down ${down}% from its high` : 'near its high'}`;

  const valuation = pe > 0
    ? [`P/E ${pe.toFixed(1)}`, val?.pe ? `usually ${val.pe.median}` : '']
    : ps > 0 ? [`P/S ${ps.toFixed(1)}`, losing ? 'no P/E, the company is losing money' : val?.ps ? `usually ${val.ps.median}` : ''] : null;
  const growth = eps !== null
    ? [`EPS ${pct(eps)}`, `${rev !== null ? `revenue ${pct(rev)}, ` : ''}last 12 months`]
    : rev !== null ? [`Revenue ${pct(rev)}`, 'last 12 months'] : null;
  const risk = mainRisk({ m, q, eps, rev, val, price, ema200: num(data.indicators?.ema200) });

  const row = (label, pair, tone) => ({ label, value: pair?.[0] ?? 'n/a', detail: pair?.[1] ?? '', tone: pair ? tone : 'none' });
  return {
    headline,
    rows: [
      row('Quality', q && [`${q.total} / 100`, [strongParts(q), weakParts(q)].filter(Boolean).join('; ')], qualityTone(q?.total ?? null)),
      row('Valuation', valuation, 'neutral'),
      row('Growth', growth, (eps ?? 0) < 0 || (rev ?? 0) < 0 ? 'caution' : 'neutral'),
      row('Main risk', risk, risk?.[0] === 'None flagged' ? 'neutral' : 'caution'),
    ],
  };
}

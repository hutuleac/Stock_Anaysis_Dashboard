// SEC EDGAR company facts → what the dashboard would have known on a past date.
// Every number carries the date it was filed, so `asOf` never sees a later report.
// Data is public (sec.gov/privacy: may be copied and distributed); no key, max 10 requests/s.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const DAY = 864e5;
// First tag with the freshest data wins.
const TAGS = {
  revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenuesNetOfInterestExpense', 'SalesRevenueNet', 'SalesRevenueGoodsNet', 'RevenueFromContractWithCustomerIncludingAssessedTax'],
  netIncome: ['NetIncomeLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'ProfitLoss'],
  eps: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted'],
  opIncome: ['OperatingIncomeLoss'],
  pretax: ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments'],
  interest: ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt', 'InterestAndDebtExpense'],
  ocf: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsToAcquireOtherPropertyPlantAndEquipment'],
  dps: ['CommonStockDividendsPerShareDeclared', 'CommonStockDividendsPerShareCashPaid'],
  shares: ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfShareOutstandingBasicAndDiluted'],
  equity: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  longDebt: ['LongTermDebtNoncurrent', 'LongTermDebt', 'LongTermDebtAndCapitalLeaseObligations'],
  shortDebt: ['LongTermDebtCurrent', 'DebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent'],
  curAssets: ['AssetsCurrent'],
  curLiab: ['LiabilitiesCurrent'],
};
const PER_SHARE = new Set(['eps', 'dps']);

// Companies that re-registered: the older filings sit under another number.
const OLD_CIK = { GOOGL: [1288776], AVGO: [1649338, 1441634], DIS: [1001039], XOM: [34088], MRVL: [1058057], MDT: [64670], BLK: [1364742], WBA: [104207] };

export async function downloadEdgar(symbols, dir) {
  mkdirSync(dir, { recursive: true });
  const get = async (u) => { const r = await fetch(u, { headers: { 'User-Agent': 'personal-research-script/1.0' } }); return r.ok ? r.json() : null; };
  const missing = symbols.filter(s => !existsSync(new URL(`${s}.json`, dir)));
  if (!missing.length) return;
  const list = Object.values(await get('https://www.sec.gov/files/company_tickers.json') ?? {});
  for (const s of missing) {
    const cik = list.find(x => x.ticker === s.replace('.', '-'))?.cik_str;
    const all = [];
    for (const c of [...new Set([cik, ...(OLD_CIK[s] ?? [])])].filter(Boolean)) {
      const f = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(c).padStart(10, '0')}.json`);
      if (f) all.push(f);
      await new Promise(r => setTimeout(r, 200));
    }
    if (!all.length) { console.log(`${s}: no EDGAR data`); continue; }
    writeFileSync(new URL(`${s}.json`, dir), JSON.stringify({ names: all.map(f => f.entityName), ...trimFacts(all) }));
  }
}
export const loadEdgar = (s, dir) => { const f = new URL(`${s}.json`, dir); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; };

export function trimFacts(all) {
  const out = {};
  for (const [k, tags] of Object.entries(TAGS)) out[k] = tags.map(tag => all.flatMap(f =>
    Object.values(f.facts?.['us-gaap']?.[tag]?.units ?? {}).flat()
      .filter(x => x.filed && /^(10-[KQ]|20-F|40-F)/.test(x.form ?? '')).map(({ start, end, val, filed }) => ({ start, end, val, filed }))));
  return out;
}

// Splits since 2010 of the companies we test: [date, ratio]. Prices come adjusted to today,
// filings don't, so a per-share figure is divided by every split after it was filed.
export const SPLITS = {
  AAPL: [['2014-06-09', 7], ['2020-08-31', 4]], NVDA: [['2021-07-20', 4], ['2024-06-10', 10]], AMZN: [['2022-06-06', 20]],
  GOOGL: [['2014-04-03', 2], ['2022-07-18', 20]], TSLA: [['2020-08-31', 5], ['2022-08-25', 3]], AVGO: [['2024-07-15', 10]],
  WMT: [['2024-02-26', 3]], NKE: [['2012-12-26', 2], ['2015-12-24', 2]], V: [['2015-03-19', 4]], MA: [['2014-01-22', 10]],
  GE: [['2021-08-02', 1 / 8]], KO: [['2012-08-13', 2]], SBUX: [['2015-04-09', 2]], GILD: [['2013-01-28', 2]], 
  C: [['2011-05-09', 1 / 10]], UNP: [['2014-06-09', 2]], CMCSA: [['2017-02-21', 2]], BKNG: [['2026-04-06', 25]], HON: [['2026-06-29', 1 / 2]], DUK: [['2012-07-03', 1 / 3]], NEE: [['2020-10-27', 4]], 
  CL: [['2013-05-16', 2]],
};
const ms = (d) => Date.parse(d);
export const splitAfter = (sym, date, splits = SPLITS) => (splits[sym] ?? []).reduce((f, [d, r]) => (ms(d) > ms(date) ? f * r : f), 1);

const near = (a, b, days) => Math.abs(ms(a) - b) <= days * DAY;
const span = (x) => (ms(x.end) - ms(x.start)) / DAY;

// Rows known on `date`: the last filed version of each period.
function known(rows, date) {
  const m = new Map();
  for (const x of rows) if (x.filed <= date) { const k = `${x.start}|${x.end}`, o = m.get(k); if (!o || x.filed >= o.filed) m.set(k, x); }
  return [...m.values()];
}
// Twelve months ending at `end`: the annual figure, or last year + this year to date − same months last year.
export function ttm(rows, end) {
  const e = ms(end), at = rows.filter(x => x.start && near(x.end, e, 6));
  const year = at.find(x => span(x) > 340 && span(x) < 385);
  if (year) return year.val;
  const ytd = at.filter(x => span(x) < 300).sort((a, b) => span(b) - span(a))[0];
  if (!ytd) return null;
  const last = rows.find(x => x.start && near(x.end, ms(ytd.start) - DAY, 7) && span(x) > 340 && span(x) < 385);
  const prior = rows.find(x => x.start && near(x.end, e - 364.5 * DAY, 10) && Math.abs(span(x) - span(ytd)) < 12);
  return last && prior ? last.val + ytd.val - prior.val : null;
}
const at = (rows, end) => rows.find(x => !x.start && near(x.end, ms(end), 6))?.val ?? null;
const pick = (tags, f) => { for (const rows of tags) { const v = f(rows); if (v != null) return v; } return null; };
const pct = (a, b) => (a != null && b ? (a / b) * 100 : null);
const growth = (a, b, years = 1) => (a > 0 && b > 0 ? ((a / b) ** (1 / years) - 1) * 100 : years === 1 && a != null && b ? ((a - b) / Math.abs(b)) * 100 : null);

// The price-free part: everything filed by `date`, per share figures in today's shares.
export function fundamentals(sym, facts, date, splits = SPLITS) {
  const F = {};
  for (const k of Object.keys(TAGS)) F[k] = (facts[k] ?? []).map(rows => known(rows, date).map(x => {
    const f = PER_SHARE.has(k) ? 1 / splitAfter(sym, x.filed, splits) : k === 'shares' ? splitAfter(sym, x.filed, splits) : 1;
    return f === 1 ? x : { ...x, val: x.val * f };
  }));
  const ends = [...new Set(F.netIncome.flat().filter(x => x.start && ms(x.end) > ms(date) - 7.5 * 365 * DAY).map(x => x.end))].sort().reverse()
    .filter((e, i, a) => !i || ms(a[i - 1]) - ms(e) > 20 * DAY);
  const T = (k, e) => (e ? pick(F[k], r => ttm(r, e)) : null);
  const quarters = ends.map(end => ({ end, ni: T('netIncome', end) })).filter(q => q.ni != null).slice(0, 29).map(q => {
    const eps = T('eps', q.end);
    const tagged = pick(F.shares, r => r.filter(x => x.start && near(x.end, ms(q.end), 6)).sort((a, b) => span(a) - span(b))[0]?.val ?? null);
    // Some filings give the share count in thousands or millions (KO, COP, MRK): trust income ÷ EPS then.
    const implied = eps && q.ni / eps > 0 ? q.ni / eps : null;
    const sh = tagged > 0 && !(implied && (tagged / implied > 50 || tagged / implied < 1 / 50)) ? tagged : implied;
    return { ...q, eps: eps ?? (sh ? q.ni / sh : null), shares: sh, revenue: T('revenue', q.end) };
  });
  const q = quarters[0];
  if (!q || ms(date) - ms(q.end) > 230 * DAY) return null; // stopped filing
  const B = (k) => pick(F[k], r => at(r, q.end));
  const back = (years) => quarters.find(x => near(x.end, ms(q.end) - years * 365.25 * DAY, 20));
  const equity = B('equity'), longDebt = B('longDebt') ?? 0, debt = longDebt + (B('shortDebt') ?? 0);
  // The dashboard reads cash flow and share count from the last two annual reports.
  const annual = (tags, e) => pick(tags, r => r.find(x => x.start && near(x.end, ms(e), 6) && span(x) > 340 && span(x) < 385)?.val ?? null);
  const years = [...new Set(F.netIncome.flat().filter(x => x.start && span(x) > 340 && span(x) < 385).map(x => x.end))].sort().reverse().filter((e, i, a) => !i || ms(a[i - 1]) - ms(e) > 300 * DAY);
  const pretax = T('pretax', q.end), curL = B('curLiab');
  // Some filers skip the operating line (LLY) or the interest line (AAPL): derive one from the other.
  const opTag = T('opIncome', q.end), intTag = T('interest', q.end);
  const lastInt = intTag ?? (years[0] ? annual(F.interest, years[0]) : null);
  const op = opTag ?? (pretax != null && lastInt != null ? pretax + lastInt : null);
  const interest = lastInt ?? (opTag != null && pretax != null ? Math.max(opTag - pretax, opTag / 999) : null);
  const ocf = years[0] ? annual(F.ocf, years[0]) : null, capex = years[0] ? annual(F.capex, years[0]) : null;
  const sharesOf = (e) => (e ? annual(F.shares, e) ?? ((n, p) => (n > 0 && p > 0 ? n / p : null))(annual(F.netIncome, e), annual(F.eps, e)) : null);
  const eps5 = growth(q.eps, back(5)?.eps, 5), eps3 = growth(q.eps, back(3)?.eps, 3);
  return {
    quarters, dps: T('dps', q.end),
    base: {
      roiTTM: equity > 0 ? pct(q.ni, equity + longDebt) : null, roeTTM: equity > 0 ? pct(q.ni, equity) : null,
      operatingMarginTTM: q.revenue > 0 ? pct(op, q.revenue) : null,
      epsGrowthTTMYoy: growth(q.eps, back(1)?.eps), epsGrowth3Y: eps3, epsGrowth5Y: eps5,
      'totalDebt/totalEquityQuarterly': equity ? debt / equity : null,
      currentRatioQuarterly: curL ? B('curAssets') / curL : null,
      netInterestCoverageTTM: op != null && interest > 0 ? op / interest : null,
    },
    financials: { fcf: ocf != null && capex != null ? ocf - capex : null, dilutedShares: sharesOf(years[0]), dilutedSharesPrior: sharesOf(years[1]) },
  };
}

// Adds the price: the same shapes the dashboard reads from Finnhub. priceAt(isoDate) → close.
export function valuation(f, price, priceAt) {
  const q = f.quarters[0], series = (g) => f.quarters.slice(0, 24).map(x => ({ period: x.end, v: g(x, priceAt(x.end)) })).filter(p => Number.isFinite(p.v));
  const ratio = (x, p, num, den) => (p && den ? num / den : NaN);
  const pe = q.eps ? price / q.eps : null, cap = q.shares ? price * q.shares : null;
  const g = [f.base.epsGrowth5Y, f.base.epsGrowth3Y, f.base.epsGrowthTTMYoy].find(x => x != null);
  return {
    marketCap: cap != null ? cap / 1e6 : null,
    metric: { ...f.base, peTTM: pe > 0 ? pe : null, psTTM: cap && q.revenue > 0 ? cap / q.revenue : null, pegTTM: pe > 0 && g > 0 ? pe / g : null,
      dividendYieldIndicatedAnnual: pct(f.dps, price), payoutRatioTTM: q.eps > 0 ? pct(f.dps, q.eps) : null },
    valuationHistory: { pe: series((x, p) => ratio(x, p, p, x.eps)), ps: series((x, p) => ratio(x, p, p * x.shares, x.shares ? x.revenue : 0)) },
  };
}

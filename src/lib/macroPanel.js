// The Macro panel: rates, inflation, jobs and money as plain numbers, plus the next
// release dates. Information only: nothing here feeds a score (pure, no network).
import { PACE, trendOf } from './trends.js';

// Used until the deploy finds newer dates (FRED, and the Fed's own calendar), which
// win per release. 2027 sources: the White House schedule of principal federal economic
// indicators, and federalreserve.gov (second day of each meeting).
const SCHEDULE = {
  jobs: ['2027-01-08', '2027-02-05', '2027-03-05', '2027-04-02', '2027-05-07', '2027-06-04', '2027-07-02', '2027-08-06', '2027-09-03', '2027-10-08', '2027-11-05', '2027-12-03'],
  cpi:  ['2027-01-13', '2027-02-11', '2027-03-10', '2027-04-13', '2027-05-12', '2027-06-10', '2027-07-14', '2027-08-11', '2027-09-14', '2027-10-14', '2027-11-10', '2027-12-10'],
  ppi:  ['2027-01-14', '2027-02-12', '2027-03-12', '2027-04-14', '2027-05-13', '2027-06-11', '2027-07-15', '2027-08-10', '2027-09-10', '2027-10-15', '2027-11-12', '2027-12-15'],
  fed:  ['2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-10-27', '2027-11-17'],
};
const RELEASE_LABEL = { jobs: 'Jobs report', cpi: 'CPI', ppi: 'PPI', fed: 'Fed decision' };
// FRED release ids, for scripts/fetch-macro.mjs.
export const FRED_RELEASES = { jobs: 50, cpi: 10, ppi: 46 };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The date in New York, where the releases happen.
export const nyDay = (now = Date.now()) => new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

// The next date of each release, soonest first: [{ key, label, date, days }].
export function nextReleases(live = null, today = nyDay()) {
  return Object.keys(SCHEDULE).map(key => {
    const next = (l) => (Array.isArray(l) ? l : []).filter(d => d >= today).sort()[0];
    const date = next(live?.[key]) ?? next(SCHEDULE[key]);
    return date && { key, label: RELEASE_LABEL[key], date, days: Math.round((Date.parse(date) - Date.parse(today)) / 86400000) };
  }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
}

// Decision days from the text of federalreserve.gov's calendar page: "2027 FOMC Meetings January 26-27 …".
export function parseFedMeetings(html) {
  const text = String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), out = [];
  for (const [, year, body] of text.matchAll(/(20\d\d) FOMC Meetings(.*?)(?=20\d\d FOMC Meetings|Last Update|$)/g)) {
    // "April 30-May 1" style meetings are written "Apr/May 30-1"; a note about another year ends in ", 2028".
    for (const [, month, day] of body.matchAll(/(?:[A-Z][a-z]+\/)?([A-Z][a-z]{2})[a-z]* \d{1,2}-(\d{1,2})(?!\d|, 20)/g)) {
      const m = MONTHS.indexOf(month);
      if (m >= 0) out.push(`${year}-${String(m + 1).padStart(2, '0')}-${day.padStart(2, '0')}`);
    }
  }
  return [...new Set(out)].sort();
}

const signed = (v, d = 1) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(d)}`;
const count = (v) => `${v < 0 ? '−' : ''}${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
const yearBefore = (date) => `${+date.slice(0, 4) - 1}${date.slice(4)}`;
// Daily and weekly series rarely have the same day a year earlier, so take the last one before it, within ten days.
const yearAgo = (s, from = s?.[0]) => {
  if (!from) return null;
  const day = yearBefore(from.date), hit = s.find(o => o.date <= day);
  return hit && Date.parse(day) - Date.parse(hit.date) <= 10 * 86400000 ? hit : null;
};
const growth = (s, from = s?.[0]) => { const a = yearAgo(s, from); return a?.value > 0 ? (from.value / a.value - 1) * 100 : null; };
const day = (d) => `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}`;
const month = (d) => `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;

const line = (s, f = (o) => o.value) => (s ?? []).map((o, i) => [o.date, f(o, i)]).reverse();
const average = (s, n) => line(s, (_, i) => (i + n <= s.length ? s.slice(i, i + n).reduce((a, o) => a + o.value, 0) / n : null));

const rate = (s, dated) => s?.[0] && {
  trend: trendOf(line(s), 0.15),
  value: `${s[0].value.toFixed(2)}%`, date: dated(s[0].date),
  compare: yearAgo(s) && `${yearAgo(s).value.toFixed(2)}% a year ago`,
};
const yearly = (s) => {
  const now = growth(s); if (now == null) return null;
  const before = growth(s, yearAgo(s));
  return { trend: trendOf(line(s, o => growth(s, o)), 0.3, { words: PACE }), value: `${signed(now)}%`, date: `year to ${month(s[0].date)}`, compare: before == null ? null : `${signed(before)}% a year ago` };
};

function twoYearNote(two, fed) {
  if (two == null || fed == null) return 'Follows where markets expect the Fed rate to go.';
  if (two - fed >= 0.25) return 'Above the Fed rate, which usually means markets expect increases.';
  if (two - fed <= -0.25) return 'Below the Fed rate, which usually means markets expect cuts.';
  return 'Close to the Fed rate, so markets expect little change.';
}

// [{ title, rows: [{ key, label, value, date, compare, note }] }]; a series without data leaves its row out.
export function macroGroups(series) {
  const s = series ?? {}, jobs = s.PAYEMS, claims = s.ICSA?.[0], fed = s.WALCL?.[0], out = s.UNRATE?.[0];
  const row = (key, label, data, note) => data && { key, label, note, compare: null, trend: null, ...data };
  const groups = [
    ['Rates', [
      row('fed', 'Fed rate', rate(s.FEDFUNDS, month), 'Set by the Fed. Other borrowing costs follow it.'),
      row('two', '2-year yield', rate(s.DGS2, day), twoYearNote(s.DGS2?.[0]?.value, s.FEDFUNDS?.[0]?.value)),
      row('ten', '10-year yield', rate(s.DGS10, day), 'The base for long-term borrowing, and for what investors pay for future profits.'),
      row('real', '10-year after inflation', rate(s.DFII10, day), 'When it rises, expensive growth stocks usually feel it most.'),
    ]],
    ['Inflation', [
      row('cpi', 'Consumer prices (CPI)', yearly(s.CPIAUCSL), 'What households pay. The Fed aims for about 2% on a similar measure.'),
      row('core', 'CPI without food and energy', yearly(s.CPILFESL), 'Steadier, so it shows the trend better.'),
      row('ppi', 'Producer prices (PPI)', yearly(s.PPIFIS), 'What producers charge. It can reach consumer prices later.'),
    ]],
    ['Jobs', [
      row('jobs', 'New jobs', jobs?.length >= 2 && {
        value: count((jobs[0].value - jobs[1].value) * 1000).replace(/^(?=[1-9])/, '+'), date: month(jobs[0].date),
        trend: trendOf(line(jobs, (o, i) => (i + 3 < jobs.length ? (o.value - jobs[i + 3].value) / 3 : null)), 30),
        compare: jobs.length >= 4 ? `${count((jobs[0].value - jobs[3].value) * 1000 / 3).replace(/^(?=[1-9])/, '+')} a month over 3 months` : null,
      }, 'Jobs added or lost in the month. Often revised later, so the line is a 3-month average.'),
      row('unemployment', 'Unemployment', out && { trend: trendOf(line(s.UNRATE), 0.2), value: `${out.value.toFixed(1)}%`, date: month(out.date), compare: yearAgo(s.UNRATE) && `${yearAgo(s.UNRATE).value.toFixed(1)}% a year ago` }, 'Moves slowly, and usually rises after a slowdown has started.'),
      row('claims', 'Weekly jobless claims', claims && { trend: trendOf(average(s.ICSA, 4), 0.05, { relative: true }), value: count(claims.value), date: `week to ${day(claims.date)}`, compare: yearAgo(s.ICSA) && `${count(yearAgo(s.ICSA).value)} a year ago` }, 'New requests for unemployment pay. The quickest sign of layoffs. The line is a 4-week average.'),
    ]],
    ['Money and credit', [
      row('m2', 'Money supply (M2)', yearly(s.M2SL), 'Cash, deposits and similar money in the economy.'),
      row('balance', 'Fed balance sheet', fed && { trend: trendOf(line(s.WALCL), 0.01, { relative: true }), value: `$${(fed.value / 1e6).toFixed(2)}T`, date: day(fed.date), compare: growth(s.WALCL) == null ? null : `${signed(growth(s.WALCL))}% in a year` }, 'Grows when the Fed adds money, shrinks when it takes money out.'),
      row('credit', 'Credit spread', rate(s.BAMLH0A0HYM2, day), 'Extra interest that weaker companies pay. It jumps when lenders get nervous.'),
      row('gap', '10Y–2Y gap', rate(s.T10Y2Y, day), 'Ten-year minus two-year yield. Below zero has often come before a recession.'),
    ]],
  ];
  return groups.map(([title, rows]) => ({ title, rows: rows.filter(Boolean) })).filter(g => g.rows.length);
}

import { describe, it, expect } from 'vitest';
import { macroGroups, nextReleases, parseFedMeetings } from '../src/lib/macroPanel.js';

const obs = (...l) => l.map(([date, value]) => ({ date, value }));
const row = (series, key) => macroGroups(series).flatMap(g => g.rows).find(r => r.key === key);

describe('macroGroups', () => {
  it('compares a daily rate with the last trading day a year earlier', () => {
    const r = row({ DGS10: obs(['2026-12-30', 5.06], ['2026-12-29', 5.07], ['2025-12-31', 4.18], ['2025-12-29', 4.12]) }, 'ten');
    expect(r).toMatchObject({ value: '5.06%', date: 'Dec 30', compare: '4.12% a year ago' });
  });

  it('gives the yearly change of an index, now and a year ago, by date', () => {
    // 110/100 = +10%; 100/80 = +25%. The missing month must not shift the comparison.
    const r = row({ CPIAUCSL: obs(['2026-11-01', 110], ['2026-09-01', 109], ['2025-11-01', 100], ['2024-11-01', 80]) }, 'cpi');
    expect(r).toMatchObject({ value: '+10.0%', date: 'year to Nov 2026', compare: '+25.0% a year ago' });
  });

  it('leaves the row out when the year-ago month is missing', () => {
    expect(row({ CPIAUCSL: obs(['2026-11-01', 110], ['2025-10-01', 100]) }, 'cpi')).toBeUndefined();
  });

  it('turns payroll levels (thousands) into jobs added or lost', () => {
    const r = row({ PAYEMS: obs(['2026-11-01', 159209], ['2026-10-01', 159215], ['2026-09-01', 159100], ['2026-08-01', 159068]) }, 'jobs');
    expect(r).toMatchObject({ value: '−6,000', compare: '+47,000 a month over 3 months' }); // (159209 - 159068) / 3 = 47
  });

  it('shows the Fed balance sheet in trillions', () => {
    const r = row({ WALCL: obs(['2026-12-30', 6600000], ['2025-12-24', 6000000]) }, 'balance');
    expect(r).toMatchObject({ value: '$6.60T', compare: '+10.0% in a year' });
  });

  it('reads the 2-year yield against the Fed rate', () => {
    const note = (two) => row({ DGS2: obs(['2026-12-30', two]), FEDFUNDS: obs(['2026-11-01', 3.88]) }, 'two').note;
    expect(note(4.83)).toContain('increases');
    expect(note(3.5)).toContain('cuts');
    expect(note(3.9)).toContain('little change');
  });

  it('is empty without data', () => {
    expect(macroGroups(null)).toEqual([]);
    expect(macroGroups({ DGS10: null, PAYEMS: [] })).toEqual([]);
  });
});

describe('nextReleases', () => {
  it('lists the next date of each release, soonest first', () => {
    expect(nextReleases(null, '2027-01-08').map(r => [r.key, r.date, r.days])).toEqual([
      ['jobs', '2027-01-08', 0], ['cpi', '2027-01-13', 5], ['ppi', '2027-01-14', 6], ['fed', '2027-01-27', 19],
    ]);
  });

  it('prefers live dates, and falls back when they are all past', () => {
    const live = { cpi: ['2026-12-10', '2027-01-15'], ppi: ['2026-12-11'] };
    const by = Object.fromEntries(nextReleases(live, '2027-01-09').map(r => [r.key, r.date]));
    expect(by).toMatchObject({ cpi: '2027-01-15', ppi: '2027-01-14', jobs: '2027-02-05' });
  });

  it('drops a release it has no date for', () => {
    expect(nextReleases({ cpi: ['2028-01-12'] }, '2028-01-01').map(r => r.key)).toEqual(['cpi']);
  });
});

describe('parseFedMeetings', () => {
  it('takes the decision day, also across months, and skips notes about another year', () => {
    const html = '<h4>2027 FOMC Meetings</h4><div>January</div><div>26-27</div><div>Apr/May</div> <div>30-1*</div> Minutes: (Released February 17, 2027)'
      + '<p>Note: A two-day meeting is scheduled for January 25-26, 2028.</p><h4>2026 FOMC Meetings</h4> December 8-9* Last Update: December 30, 2026';
    expect(parseFedMeetings(html)).toEqual(['2026-12-09', '2027-01-27', '2027-05-01']);
  });
  it('gives nothing on an unexpected page', () => { expect(parseFedMeetings(null)).toEqual([]); });
});

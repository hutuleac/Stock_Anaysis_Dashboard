// Deploy-time FRED snapshot → public/macro.json (read by src/lib/api/fred.js in
// production). FRED has no CORS, so the browser can't call it; fetching here
// keeps the key in a repo secret. Missing key or a failed series never fails
// the deploy — the Macro tile just degrades to cache/empty like before.
import { writeFileSync } from 'node:fs';
import { FRED_SERIES, PANEL_SERIES, SERIES_LIMIT } from '../src/lib/macro.js';
import { FRED_RELEASES, nyDay, parseFedMeetings } from '../src/lib/macroPanel.js';

const key = process.env.FRED_API_KEY;
if (!key) { console.warn('FRED_API_KEY not set — skipping macro.json'); process.exit(0); }

const out = {}, ids = [...FRED_SERIES, ...PANEL_SERIES], today = nyDay();
for (const id of ids) {
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${key}&file_type=json&sort_order=desc&limit=${SERIES_LIMIT[id] ?? 13}`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { observations } = await res.json();
    out[id] = { observations: observations.map(({ date, value }) => ({ date, value })) };
  } catch (err) {
    console.warn(`${id}: ${err.message}`);
  }
}

// Release dates still to come. A source that fails or has none yet leaves its key out,
// and the app falls back to the schedule in macroPanel.js.
out.releases = {};
for (const [name, id] of Object.entries(FRED_RELEASES)) {
  try {
    const res = await fetch(`https://api.stlouisfed.org/fred/release/dates?release_id=${id}&api_key=${key}&file_type=json&realtime_start=${today}&realtime_end=9999-12-31&include_release_dates_with_no_data=true&sort_order=asc&limit=24`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const dates = (await res.json()).release_dates.map(d => d.date).filter(d => d >= today);
    if (dates.length) out.releases[name] = dates;
  } catch (err) {
    console.warn(`release dates ${name}: ${err.message}`);
  }
}
try {
  const res = await fetch('https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const dates = parseFedMeetings(await res.text()).filter(d => d >= today);
  if (dates.length) out.releases.fed = dates;
} catch (err) {
  console.warn(`Fed meetings: ${err.message}`);
}
writeFileSync(new URL('../public/macro.json', import.meta.url), JSON.stringify(out));
console.log(`macro.json: ${Object.keys(out).length - 1}/${ids.length} series, release dates: ${Object.keys(out.releases).join(', ') || 'none'}`);

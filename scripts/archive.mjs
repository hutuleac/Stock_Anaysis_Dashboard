// Point-in-time archive: the inputs behind each session's close (quotes, metrics,
// financials, earnings, news, analysts, Fear & Greed, macro), one gzipped file per
// session in a private repo. These can't be refetched later as they were on the day;
// daily candles can, so they are left out (1.6 MB → ~40 KB).
//
// deploy.yml runs it on every deploy: a session already archived is skipped, so a
// failed push is picked up by the next run that still carries that close.
// Usage: node scripts/archive.mjs <checkout of the data repo>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { getMarketStatus } from '../src/lib/marketHours.js';

const nyDay = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

// The session the prices belong to, from the quotes' own timestamps (a run on a
// weekend or holiday still carries the last session). Null when the snapshot is
// not a finished session: intraday, or a manual "close" run while the market is open.
export function closeSession(snap) {
  if (snap?.mode !== 'close' || getMarketStatus(new Date(snap.generatedAt)).isOpen) return null;
  const times = Object.entries(snap.entries)
    .filter(([k]) => k.startsWith('fh_quote_'))
    .map(([, raw]) => JSON.parse(raw).data?.t ?? 0);
  const last = Math.max(0, ...times);
  return last ? nyDay(last * 1000) : null;
}

export function buildArchive(snap, macro, engine) {
  const entries = Object.fromEntries(Object.entries(snap.entries)
    .filter(([k]) => !k.startsWith('td_ts_'))
    .map(([k, raw]) => [k, JSON.parse(raw)]));
  return { session: closeSession(snap), generatedAt: snap.generatedAt, engine, entries, macro };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
  const snap = read('../public/snapshot.json');
  const session = closeSession(snap);
  const file = session && join(process.argv[2], session.slice(0, 4), `${session}.json.gz`);
  if (!session) console.log(`archive: ${snap.mode} snapshot is not a finished session — nothing to save`);
  else if (existsSync(file)) console.log(`archive: ${session} already saved`);
  else {
    const engine = { version: read('../package.json').version, commit: process.env.GITHUB_SHA ?? null };
    const gz = gzipSync(JSON.stringify(buildArchive(snap, read('../public/macro.json'), engine)));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, gz);
    console.log(`archive: ${session} saved, ${Math.round(gz.length / 1024)} KB`);
  }
}

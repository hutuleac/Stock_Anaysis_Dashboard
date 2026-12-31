// Exit rules for a stock you own, one day at a time. The backtest (scripts/backtest-exit.mjs)
// and the app run this same walk, so what was tested is what is shown. Pure; purchases live in localStorage
// ('positions'), see stores/positions.svelte.js.
import { computeATR, resampleWeekly } from './indicators.js';
import { QUALITY_GATE } from './longTermSetup.js';

// Walks the daily bars after the entry bar `from`. Distances are in price units; leave one out to
// switch that rule off. A stop is checked against the day's low and fills at the open when the
// price jumped past it. The trailing level follows the highest close and only counts from the next day.
// stallBars: out at that day's close when it is not above entry. closeBelow: an average, by bar.
export function walkExit({ candles: c, from, entry, stopDist = null, trailDist = null, target = null, stallBars = null, closeBelow = null, last = c.c.length - 1 }) {
  const stop = stopDist == null ? -Infinity : entry - stopDist;
  let high = entry;
  const levelNow = () => Math.max(stop, trailDist == null ? -Infinity : high - trailDist);
  const done = (reason, i, price) => ({ hit: { reason, i, price }, level: levelNow(), high });
  for (let i = from + 1; i <= last; i++) {
    const level = levelNow();
    if (c.l[i] <= level) return done(level > stop ? 'trail' : 'stop', i, Math.min(c.o[i], level));
    if (target != null && c.h[i] >= target) return done('target', i, Math.max(c.o[i], target));
    if (closeBelow?.[i] != null && c.c[i] < closeBelow[i]) return done('average', i, c.c[i]);
    if (stallBars != null && i - from === stallBars && c.c[i] <= entry) return done('time', i, c.c[i]);
    high = Math.max(high, c.c[i]);
  }
  return { hit: null, level: levelNow(), high };
}

// Distances in weekly ATR, limits in trading days. Backed by `npm run backtest:exit`: change them
// only after running it again. hold = the length each plan was tested for.
export const PLANS = {
  weeks:  { label: 'Weeks',  stop: 1.5, trail: 3, review: 21, hold: 21 },
  months: { label: 'Months', stop: 2,   trail: 3, review: 42, hold: 63 },
};
// Two weekly ATR can be 30% on a jumpy stock, too far to protect much: the first stop stops here.
export const MAX_STOP = 0.15;
export const stopDistance = (plan, price, atr, max = MAX_STOP) => Math.min(PLANS[plan].stop * atr, max * price);
const ATR_BARS = 80; // 15 weeks of daily bars, and a little more
const dayOf = (t) => new Date(t * 1000).toISOString().slice(0, 10);

// Normal weekly move as known after `n` bars.
function weeklyAtr(c, n) {
  if (n < ATR_BARS) return null;
  const w = resampleWeekly({ s: 'ok', ...Object.fromEntries(['t', 'o', 'h', 'l', 'c'].map(k => [k, c[k].slice(Math.max(0, n - 120), n)])) });
  return computeATR(w.h, w.l, w.c);
}

// Adds today's quote to the daily bars, or updates today's unfinished bar with it.
export function addQuote(c, quote) {
  const { o, h, l, c: p, t } = quote ?? {};
  if (!c?.t?.length || ![o, h, l, p, t].every(v => v > 0)) return c;
  const day = new Date(t * 1000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), last = dayOf(c.t.at(-1));
  if (day < last) return c;
  const n = day === last ? c.t.length - 1 : c.t.length, put = (a, v) => [...a.slice(0, n), v];
  const was = day === last ? { h: c.h[n], l: c.l[n] } : { h, l };
  return { ...c, t: put(c.t, Date.parse(day) / 1000), o: put(c.o, c.o[n] ?? o), h: put(c.h, Math.max(h, was.h)), l: put(c.l, Math.min(l, was.l)), c: put(c.c, p) };
}

// How often this stock reached the stop within the plan's length, over the prices we have.
export function stopHistory(c, plan) {
  const { trail, hold } = PLANS[plan];
  let n = 0, hit = 0;
  for (let from = ATR_BARS; from + hold < (c?.c?.length ?? 0); from += 5) {
    const atr = weeklyAtr(c, from); if (!atr) continue;
    n++; if (walkExit({ candles: c, from, entry: c.c[from], stopDist: stopDistance(plan, c.c[from], atr), trailDist: trail * atr, last: from + hold }).hit) hit++;
  }
  return n >= 20 ? { pct: Math.round(hit / n * 100) } : null;
}

// A purchase with its plan fixed. Returns { position } or { error }.
// was: how the company looked when it was added (companyChanges reading). ref: the close before the purchase,
// so a later split can be recognised in the adjusted prices.
export function newPosition({ symbol, price, date, plan, candles: c, was = null, today }) {
  if (!(price > 0) || !/^\d{4}-\d\d-\d\d$/.test(date ?? '')) return { error: 'Enter the price you paid and the date.' };
  if (date > today) return { error: 'The date is in the future.' };
  if (!c?.t?.length) return { error: 'No daily prices for this stock yet. Refresh first.' };
  const next = c.t.findIndex(t => dayOf(t) >= date), n = next < 0 ? c.t.length : next, atr = weeklyAtr(c, n);
  if (!atr) return { error: 'That date is too old for the prices loaded here.' };
  const ref = { day: dayOf(c.t[n - 1]), close: c.c[n - 1] };
  if (price > ref.close * 1.6 || price < ref.close * 0.6) return { error: `The price was about $${ref.close.toFixed(2)} then. Check the price, or adjust it for a split.` };
  const stop = price - stopDistance(plan, price, atr);
  return { position: { symbol, date, entry: price, plan, stop, trailDist: PLANS[plan].trail * atr, ref, was } };
}

const usd = (v) => `$${v.toFixed(2)}`;
const nice = (day) => new Date(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function companyWorse(was, is) {
  const out = [];
  if (was?.quality >= QUALITY_GATE && is?.quality != null && is.quality < QUALITY_GATE - 2) out.push(`Quality fell from ${was.quality} to ${is.quality}`);
  if (was?.profit >= 0 && is?.profit < 0) out.push('quarterly profit is now falling');
  if (was?.revenue >= 0 && is?.revenue < 0) out.push('quarterly revenue is now falling');
  return out;
}

// Where a position stands today. It reports the plan the user fixed; it never gives advice.
export function readPosition(p, { candles: c, is = null, dailyAtr = null, daysToReport = null }) {
  const days = c?.t?.map(dayOf) ?? [], refAt = days.indexOf(p.ref.day);
  if (refAt < 0) return { status: 'none', tone: 'none', label: 'No prices', text: days.length ? 'The purchase is older than the prices loaded here.' : 'Not followed: keep the stock on your watchlist and refresh.' };
  const ratio = c.c[refAt] / p.ref.close, f = Math.abs(ratio - 1) > 0.1 ? ratio : 1; // finished days only change after a split
  const entry = p.entry * f, stop = p.stop * f, trailDist = p.trailDist * f, plan = PLANS[p.plan];
  const bought = days.indexOf(p.date), from = bought < 0 ? refAt : bought;
  const { hit, level, high } = walkExit({ candles: c, from, entry, stopDist: entry - stop, trailDist });
  const price = c.c.at(-1), held = c.c.length - 1 - from, trailing = level > stop;
  const out = { entry, price, level, high, trailing, trailDist, trailFrom: stop + trailDist, held, split: f !== 1,
    gainPct: (price / entry - 1) * 100, toLevelPct: (level / price - 1) * 100, lockedPct: (level / entry - 1) * 100,
    report: daysToReport != null && daysToReport <= 14 ? `Report ${daysToReport <= 0 ? 'today' : daysToReport === 1 ? 'tomorrow' : `in ${daysToReport} days`}: the price can jump past a stop.` : null };
  const say = (status, tone, label, text) => ({ ...out, status, tone, label, text });
  if (hit) return say(hit.reason, 'danger', 'Stop crossed', `Your ${hit.reason === 'trail' ? 'trailing stop' : 'stop'} at ${usd(level)} was crossed on ${nice(days[hit.i])}.`);
  const worse = companyWorse(p.was, is);
  if (worse.length) return say('company', 'caution', 'Review', `Since you added it: ${worse.join(', ')}.`);
  if (held >= plan.review && price <= entry) return say('time', 'caution', 'Time is up', `No gain after ${held} trading days; your plan allowed ${plan.review}.`);
  if (dailyAtr > 0 && price - level <= dailyAtr) return say('near', 'partial', 'Near stop', `One normal day could reach your stop at ${usd(level)}.`);
  return say('ok', 'neutral', 'On plan', trailing ? `The stop has moved up to ${usd(level)}.` : `The stop stays at ${usd(level)}.`);
}

const ORDER = ['stop', 'trail', 'company', 'time', 'near', 'ok', 'none'];
export const byUrgency = (a, b) => ORDER.indexOf(a.now.status) - ORDER.indexOf(b.now.status) || a.symbol.localeCompare(b.symbol);

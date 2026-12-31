import { describe, it, expect } from 'vitest';
import { addQuote, newPosition, readPosition, stopHistory, walkExit } from '../src/lib/exitPlan.js';

// [open, high, low, close] per day; day 0 is the entry day, bought at its close.
const bars = (...d) => ({ o: d.map(x => x[0]), h: d.map(x => x[1]), l: d.map(x => x[2]), c: d.map(x => x[3]) });
const walk = (candles, rule) => walkExit({ candles, from: 0, entry: 100, ...rule });

describe('walkExit', () => {
  it('fills a stop at its level, or at the open when the price jumped past it', () => {
    expect(walk(bars([99, 101, 80, 100], [98, 99, 91, 95]), { stopDist: 8 }).hit).toEqual({ reason: 'stop', i: 1, price: 92 });
    expect(walk(bars([99, 101, 80, 100], [85, 88, 84, 86]), { stopDist: 8 }).hit).toEqual({ reason: 'stop', i: 1, price: 85 });
  });
  it('trails the highest close, never moves down, and counts from the next day', () => {
    const c = bars([100, 100, 100, 100], [101, 121, 101, 120], [119, 119, 112, 113], [113, 114, 109, 111]);
    expect(walk(c, { stopDist: 10, trailDist: 10, last: 2 })).toEqual({ hit: null, level: 110, high: 120 });
    expect(walk(c, { stopDist: 10, trailDist: 10 }).hit).toEqual({ reason: 'trail', i: 3, price: 110 });
  });
  it('leaves at the time limit only without progress', () => {
    expect(walk(bars([100, 100, 100, 100], [99, 101, 98, 99], [99, 101, 98, 99]), { stallBars: 2 }).hit).toEqual({ reason: 'time', i: 2, price: 99 });
    expect(walk(bars([100, 100, 100, 100], [99, 101, 98, 99], [99, 103, 98, 102]), { stallBars: 2 }).hit).toBeNull();
  });
  it('takes a target at its level, or at a higher open; the stop goes first on the same day', () => {
    expect(walk(bars([100, 100, 100, 100], [118, 119, 117, 118]), { target: 116 }).hit.price).toBe(118);
    expect(walk(bars([100, 100, 100, 100], [100, 120, 90, 118]), { stopDist: 8, target: 116 }).hit.reason).toBe('stop');
  });
});

// 100 weekdays at 100 with a 98-102 range: the normal weekly move is 4.
const START = Date.parse('2026-01-05') / 1000; // a Monday
const flat = (n = 100) => { const c = { s: 'ok', t: [], o: [], h: [], l: [], c: [] }; for (let i = 0; i < n; i++) add(c, [100, 102, 98, 100]); return c; };
function add(c, [o, h, l, p]) { const i = c.t.length; c.t.push(START + (Math.floor(i / 5) * 7 + i % 5) * 86400); c.o.push(o); c.h.push(h); c.l.push(l); c.c.push(p); return c; }
const day = (c, i) => new Date(c.t[i] * 1000).toISOString().slice(0, 10);
const buy = (c, over = {}) => newPosition({ symbol: 'X', price: 100, date: day(c, 90), plan: 'months', candles: c, today: '2027-01-01', ...over });

describe('newPosition', () => {
  it('fixes the stop and the trailing distance from the normal weekly move on that day', () => {
    const c = flat();
    expect(buy(c).position).toMatchObject({ entry: 100, stop: 92, trailDist: 12, ref: { day: day(c, 89), close: 100 } }); // 2 × 4, 3 × 4
    expect(buy(c, { plan: 'weeks' }).position.stop).toBe(94); // 1.5 × 4
  });
  it('never puts the first stop further than 15% away', () => {
    const c = flat(); c.h = c.h.map(() => 110); c.l = c.l.map(() => 90); // weekly move 20: 2 × 20 = 40%
    expect(buy(c).position).toMatchObject({ stop: 85, trailDist: 60 });
  });
  it('refuses what cannot be right', () => {
    const c = flat();
    for (const bad of [{ price: 0 }, { price: 10 }, { date: '2027-02-01' }, { date: day(c, 10) }, { candles: null }]) expect(buy(c, bad).error).toBeTruthy();
  });
});

describe('readPosition', () => {
  const read = (c, p = buy(flat()).position, more = {}) => readPosition(p, { candles: c, ...more });
  it('keeps the stop still while the price falls, then reports the day it was crossed', () => {
    expect(read(add(flat(), [96, 97, 93, 94]))).toMatchObject({ status: 'ok', level: 92 });
    const c = add(add(flat(), [96, 97, 91, 95]), [99, 100, 98, 99]);
    expect(read(c)).toMatchObject({ status: 'stop', level: 92 });
    expect(read(c).text).toContain('crossed on May 25'); // bar 100 = week 20, Monday
  });
  it('moves the stop up behind the highest close', () => {
    const r = read(add(flat(), [118, 121, 117, 120]));
    expect(r).toMatchObject({ status: 'ok', level: 108, trailing: true }); expect(r.lockedPct).toBeCloseTo(8);
  });
  it('warns when a normal day could reach the stop, and when time ran out without a gain', () => {
    expect(read(add(flat(), [96, 97, 93, 94]), undefined, { dailyAtr: 3 }).status).toBe('near');
    expect(read(flat(131)).status).toBe('ok');   // bought on bar 90: 40 days held
    expect(read(flat(133)).status).toBe('time'); // 42 days held
  });
  it('asks for a review when the company got worse, but the stop comes first', () => {
    const p = buy(flat(), { was: { quality: 70, profit: 5, revenue: 5 } }).position, is = { quality: 55, profit: -3, revenue: 5 };
    expect(read(flat(), p, { is })).toMatchObject({ status: 'company', text: 'Since you added it: Quality fell from 70 to 55, quarterly profit is now falling.' });
    expect(read(add(flat(), [96, 97, 91, 95]), p, { is }).status).toBe('stop');
  });
  it('follows a 2-for-1 split', () => {
    const c = flat(), half = { ...c, ...Object.fromEntries(['o', 'h', 'l', 'c'].map(k => [k, c[k].map(v => v / 2)])) };
    expect(read(half)).toMatchObject({ status: 'ok', entry: 50, level: 46, split: true });
  });
  it('says when it cannot follow a position', () => {
    expect(read(null).status).toBe('none');
  });
  it('never tells the user what to do', () => {
    const texts = [read(flat()), read(flat(133)), read(add(flat(), [96, 97, 91, 95])), read(null)].map(r => `${r.label} ${r.text}`).join(' ');
    expect(texts).not.toMatch(/\b(sell|buy|exit now|get out|avoid)\b/i);
  });
});

describe('addQuote', () => {
  const at = (iso) => Date.parse(iso) / 1000;
  it('adds today, updates an unfinished bar, and ignores an old quote', () => {
    const c = flat(1); // 2026-01-05
    expect(addQuote(c, { o: 101, h: 103, l: 99, c: 102, t: at('2026-01-06T16:00:00Z') }).c).toEqual([100, 102]);
    expect(addQuote(c, { o: 100, h: 101, l: 90, c: 95, t: at('2026-01-05T20:00:00Z') })).toMatchObject({ h: [102], l: [90], c: [95] });
    expect(addQuote(c, { o: 1, h: 1, l: 1, c: 1, t: at('2026-01-02T16:00:00Z') })).toBe(c);
  });
});

it('counts how often a stock reached the stop', () => {
  expect(stopHistory(flat(300), 'months')).toEqual({ pct: 0 });
  expect(stopHistory(flat(100), 'months')).toBeNull(); // too little history
});

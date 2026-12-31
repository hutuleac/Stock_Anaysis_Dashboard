// Stocks the user owns, each with the plan fixed on the day it was added. localStorage
// 'positions', this browser only: never in the published snapshot, never sent anywhere.
import { cachedDailyCandles } from '../api/twelvedata.svelte.js';
import { reading } from '../companyChanges.js';
import { addQuote, byUrgency, newPosition, readPosition } from '../exitPlan.js';
import { getDaysToEarnings } from '../scoring.js';
import { getTickerData } from './watchlist.svelte.js';

let positions = $state.raw((() => { try { const p = JSON.parse(localStorage.getItem('positions')); return Array.isArray(p) ? p : []; } catch { return []; } })());
let demo = $state(false); // sample prices must not touch real positions
export const setPositionsDemo = (v) => { demo = v; };
export const positionsAllowed = () => !demo;

function write(next) {
  localStorage.setItem('positions', JSON.stringify(next)); // throws when storage is full: better than a purchase that is gone after a reload
  positions = next;
}

const companyNow = (data) => { const { quality, profit, revenue } = reading(data); return { quality, profit, revenue }; };

// The cache isn't reactive; reading the ticker's data makes this rerun after each refresh.
export function dailyWithQuote(symbol) {
  const quote = getTickerData(symbol)?.quote?.data;
  return addQuote(cachedDailyCandles(symbol), quote);
}

export function addPosition({ symbol, price, date, plan }) {
  const { position, error } = newPosition({ symbol, price, date, plan, candles: dailyWithQuote(symbol), was: companyNow(getTickerData(symbol)), today: new Date().toLocaleDateString('en-CA') });
  if (error) return error;
  try {
    write([...positions.filter(p => p.symbol !== symbol), position]);
    // Following a plan needs fresh prices: turn auto-refresh on unless the user has already chosen.
    if (localStorage.getItem('autoRefreshInterval') === null) localStorage.setItem('autoRefreshInterval', '15');
  } catch { return 'Browser storage is full, so this was not saved. Clear the cache in Settings.'; }
  return null;
}
export const removePosition = (symbol) => write(positions.filter(p => p.symbol !== symbol));

// Every position with where it stands now, most urgent first.
export function getPositions() {
  if (demo) return [];
  return positions.map(p => {
    const data = getTickerData(p.symbol);
    return { ...p, now: readPosition(p, { candles: data ? dailyWithQuote(p.symbol) : null, is: companyNow(data), dailyAtr: data?.indicators?.atr ?? null, daysToReport: getDaysToEarnings(data?.earnings) }) };
  }).sort(byUrgency);
}
export const getPosition = (symbol) => getPositions().find(p => p.symbol === symbol) ?? null;

// Positions whose state changed since the last look. The first look is the baseline.
export function takeChanges() {
  const now = getPositions(), told = new Map(now.filter(p => p.now.status !== 'none').map(p => [p.symbol, p.now.status]));
  const fresh = now.filter(p => p.told && told.has(p.symbol) && p.told !== p.now.status && p.now.status !== 'ok');
  if (positions.some(p => told.has(p.symbol) && p.told !== told.get(p.symbol))) {
    try { write(positions.map(p => (told.has(p.symbol) ? { ...p, told: told.get(p.symbol) } : p))); } catch { /* told again next time */ }
  }
  return fresh;
}

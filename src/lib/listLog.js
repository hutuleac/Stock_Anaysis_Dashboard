// How the watchlist's number of separate bets changed: what you added or removed, and what
// the market did to the same list. Pure; the log lives in localStorage ('listLog'), per browser.
export const MAX_ENTRIES = 12;

const same = (a, b) => a.length === b.length && a.every(s => b.includes(s));

// One entry per list: { from, to, symbols, start, bets }, oldest first. start = bets when that
// list began, bets = the latest reading. Edits made on one day end up as one entry.
// Returns the same array when there is nothing to write.
export function updateListLog(log, moves, today) {
  if (!moves) return log;
  const last = log.at(-1), symbols = moves.stocks.map(s => s.symbol).sort(), bets = moves.exact;
  // A stock still on the list but without prices right now (failed fetch) was not removed.
  if (last?.symbols.some(s => moves.skipped.includes(s))) return log;
  if (last && same(last.symbols, symbols)) {
    return last.to === today && last.bets === bets ? log : [...log.slice(0, -1), { ...last, to: today, bets }];
  }
  const kept = log.length > 1 && last.from === today ? log.slice(0, -1) : log;
  const before = kept.at(-1);
  if (before && kept !== log && same(before.symbols, symbols)) return [...kept.slice(0, -1), { ...before, to: today, bets }]; // edit undone
  return [...kept, { from: today, to: today, symbols, start: bets, bets }].slice(-MAX_ENTRIES);
}

// Newest first: { day, added, removed, before, after } per change, and what happened since.
export function listStory(log) {
  const changes = log.slice(1).map((e, i) => {
    const p = log[i];
    return { day: e.from, added: e.symbols.filter(s => !p.symbols.includes(s)), removed: p.symbols.filter(s => !e.symbols.includes(s)), before: p.bets, after: e.start };
  }).reverse();
  const last = log.at(-1);
  const since = last && last.from !== last.to ? { day: last.from, before: last.start, after: last.bets } : null;
  return { changes, since };
}

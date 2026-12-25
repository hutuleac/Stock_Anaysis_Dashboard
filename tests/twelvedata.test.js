import { it, expect, vi } from 'vitest';

vi.stubGlobal('localStorage', {
  store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; }, key() { return null; }, length: 0,
});

const { setTDApiKey, fetchTimeSeries, fetchPastFalls, cachedPastFalls, cachedDailyCloses } = await import('../src/lib/api/twelvedata.svelte.js');

// TwelveData reports its rate limit as HTTP 200 + { code: 429 } in the body —
// that must take the wait-and-retry path, not fail the fetch.
it('retries after a rate-limit reported in the response body', async () => {
  vi.useFakeTimers();
  const ok = (body) => ({ ok: true, status: 200, json: async () => body });
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(ok({ code: 429, status: 'error', message: 'run out of API credits' }))
    .mockResolvedValueOnce(ok({ values: [{ datetime: '2026-09-24', close: '1' }] }));
  vi.stubGlobal('fetch', fetchMock);
  setTDApiKey('k');

  const p = fetchTimeSeries('SPY', '1day', 5);
  await vi.advanceTimersByTimeAsync(61_000);
  const res = await p;

  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(res.data).toHaveLength(1);
  expect(res.stale).toBe(false);
  vi.useRealTimers();
});

it('stores only the summary of 20 years of prices, and asks once a week', async () => {
  const values = Array.from({ length: 300 }, (_, i) => ({ datetime: new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10), close: i < 100 ? '100' : '70' }));
  const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ values }) }));
  vi.stubGlobal('fetch', fetchMock);
  setTDApiKey('k');
  expect((await fetchPastFalls('AAA')).data.worst.pct).toBe(30);
  await fetchPastFalls('AAA');
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(cachedPastFalls('AAA').big).toBe(1);
  expect(localStorage.getItem('td_falls_AAA').length).toBeLessThan(250);
  expect(cachedPastFalls('BBB')).toBeNull();
});

it('puts SPY next to the stock, and reads the cached daily closes', () => {
  const put = (k, data) => localStorage.setItem(k, JSON.stringify({ data, ts: 1 }));
  put('td_falls_CCC', { big: 0, ret: { 1: 10 } });
  expect(cachedPastFalls('CCC').spy).toBeNull();
  put('td_falls_SPY', { big: 1, ret: { 1: 18 } });
  expect(cachedPastFalls('CCC')).toEqual({ big: 0, ret: { 1: 10 }, spy: { 1: 18 } });
  put('td_ts_1day_CCC_1day_400', [{ datetime: '2026-12-23', close: '10.5' }, { datetime: '2026-12-24', close: '11' }]);
  expect(cachedDailyCloses('CCC')).toEqual({ dates: ['2026-12-23', '2026-12-24'], closes: [10.5, 11] });
  expect(cachedDailyCloses('DDD')).toBeNull();
});

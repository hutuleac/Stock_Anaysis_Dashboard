import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// The store copies what setMarketData receives; later writes to the raw `results`
// objects never reach the UI. Quality used to be attached after the per-ticker
// commit, so every score, badge and scan ran without it until the row was expanded
// (all 14 scores wrong, Dec 2026). App.svelte isn't mountable here, hence a source check.
const src = readFileSync(new URL('../src/App.svelte', import.meta.url), 'utf8');
const refresh = src.slice(src.indexOf('async function handleRefresh('), src.indexOf('function persistSupplement('));

describe('handleRefresh', () => {
  it('attaches the cached Quality Score before the ticker is committed to the store', () => {
    const quality = refresh.indexOf('qualityFrom(');
    const lastCommit = refresh.lastIndexOf('setMarketData(');
    expect(quality).toBeGreaterThan(-1);
    expect(lastCommit).toBeGreaterThan(quality);
  });
});

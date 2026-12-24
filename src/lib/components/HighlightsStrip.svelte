<script>
  import { untrack } from 'svelte';
  import { getTickers, getTickerData } from '../stores/watchlist.svelte.js';
  import { getEtfs, getEtfProxyData, getEtfSpyCloses, getUniqueProxies } from '../stores/etflist.svelte.js';
  import { computeRadar } from '../radar.js';
  import { computeDipRadar } from '../dip.js';
  import { computeEtfSignals } from '../etf.js';
  import { groupChanges, updateLog } from '../companyChanges.js';
  import { computeHighlights } from '../highlights.js';
  import { readinessLabel, readinessStyle } from '../readiness.js';
  import { toneStyle } from '../tone.js';
  import { tooltip as tipAction } from '../actions/tooltip.js';
  import { TIPS } from '../tooltipDefs.js';

  // ready: real data, refresh finished — half-loaded or demo numbers must not enter the log.
  let { marketData = null, ready = false, onNavigate } = $props();
  let showSetups = $state(false);

  const stockList = $derived(getTickers().map(t => ({ symbol: t.symbol, data: getTickerData(t.symbol) })));
  let log = $state.raw(readLog());
  const changes = $derived(groupChanges(log?.events, stockList.map(x => x.symbol)));
  const day = (ts) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  function readLog() {
    try { return JSON.parse(localStorage.getItem('companyLog') || 'null'); } catch { return null; }
  }

  const setups = $derived.by(() => {
    const proxyList = getUniqueProxies()
      .map(proxy => ({ proxy, ...(getEtfProxyData(proxy) ?? {}) }))
      .filter(p => p.weeklyRaw && p.dailyCloses);
    const signals = computeEtfSignals(proxyList, getEtfSpyCloses());
    return computeHighlights({
      radarHits: computeRadar(stockList),
      dipHits: computeDipRadar(stockList, {
        fearGreedValue: marketData?.fearGreed?.data?.score ?? null,
        spyBelowEma50:  marketData?.spyBelowEma50 ?? null,
      }),
      etfRows: getEtfs().map(e => ({ ucits: e.ucits, sig: signals[e.proxy] ?? null })),
    });
  });

  // Compare with the last visit, keep the result, and notify (opt-in) what is new.
  $effect(() => {
    if (!ready) return;
    const list = stockList;
    const { log: next, fresh } = updateLog(untrack(() => log), list, Date.now());
    log = next;
    try { localStorage.setItem('companyLog', JSON.stringify(next)); } catch { /* noop */ }
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    if (localStorage.getItem('notifyEnabled') !== 'true') return;
    for (const c of groupChanges(fresh, list.map(x => x.symbol)).slice(0, 5)) new Notification(c.symbol, { body: c.texts.join(' · ') });
  });
</script>

{#snippet heading(text)}
  <span class="text-[12px] uppercase tracking-wider text-text-muted cursor-default">{text}</span>
{/snippet}

{#if ready && log}
  <section class="mb-3">
    <div class="mb-1.5" use:tipAction={() => TIPS.companyChanges}>{@render heading('What changed in your companies')}</div>
    <!-- One scrollable line on phones (the watchlist must stay above the fold); wraps on desktop. -->
    <div class="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto sm:overflow-visible whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {#each changes as c (c.symbol)}
        <button
          class="text-[13px] px-2 py-1 rounded-md shrink-0 sm:whitespace-normal text-left transition-[filter] hover:brightness-125"
          style={toneStyle(c.worse ? 'caution' : 'neutral')}
          onclick={() => onNavigate?.(c)}
        ><span class="font-semibold">{c.symbol}</span> · {c.texts.join(' · ')}{' '}<span class="text-text-muted">· {day(c.ts)}</span></button>
      {:else}
        <span class="text-[13px] text-text-secondary">Nothing new since {day(Math.max(log.since, Date.now() - 21 * 864e5))}</span>
      {/each}
    </div>
  </section>
{/if}

{#if setups.length}
  <section class="mb-4">
    <button class="flex items-center gap-2 text-text-muted hover:text-text-secondary" aria-expanded={showSetups} onclick={() => showSetups = !showSetups}>
      {@render heading('Chart setups (not proven as timing)')}
      <span class="text-[13px] font-mono text-text-secondary">{setups.length} {showSetups ? '▾' : '▸'}</span>
    </button>
    {#if showSetups}
      <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
        {#each setups as it (it.kind + ':' + it.symbol)}
          <button
            class="text-[13px] px-2 py-1 rounded-md transition-[filter] hover:brightness-125"
            style={readinessStyle(it.readiness)}
            onclick={() => onNavigate?.(it)}
          >{it.label} · {readinessLabel(it.readiness)}</button>
        {/each}
      </div>
    {/if}
  </section>
{/if}

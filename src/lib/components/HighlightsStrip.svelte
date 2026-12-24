<script>
  import { getTickers, getTickerData } from '../stores/watchlist.svelte.js';
  import { getEtfs, getEtfProxyData, getEtfSpyCloses, getUniqueProxies } from '../stores/etflist.svelte.js';
  import { computeRadar } from '../radar.js';
  import { computeDipRadar } from '../dip.js';
  import { computeEtfSignals } from '../etf.js';
  import { cheapQuality, computeHighlights, computeNotifications } from '../highlights.js';
  import { readinessLabel, readinessStyle } from '../readiness.js';
  import { toneStyle } from '../tone.js';
  import { tooltip as tipAction } from '../actions/tooltip.js';
  import { TIPS } from '../tooltipDefs.js';

  let { marketData = null, onNavigate } = $props();
  let showSetups = $state(false);

  const stockList = $derived(getTickers().map(t => ({ symbol: t.symbol, data: getTickerData(t.symbol) })));
  const cheap = $derived(cheapQuality(stockList));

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

  const peText = (it) => `P/E ${-it.pePct}% below its 5y median`;

  // Opt-in browser notifications when a good company enters the list. The diff is
  // pure (highlights.js); this effect is the thin Notification wrapper.
  $effect(() => {
    const current = cheap;
    if (typeof Notification === 'undefined') return;
    if (localStorage.getItem('notifyEnabled') !== 'true') return;
    if (Notification.permission !== 'granted') return;
    let prev = [];
    try { prev = JSON.parse(localStorage.getItem('notifyCheapSeen') || '[]'); } catch { /* noop */ }
    const { newItems, seen } = computeNotifications(prev, current);
    for (const it of newItems.slice(0, 5)) {
      new Notification(`${it.symbol} is below its usual price`, { body: `Quality ${it.quality} · ${peText(it)}` });
    }
    try {
      localStorage.setItem('notifyCheapSeen', JSON.stringify(seen));
      localStorage.removeItem('notifySeen'); // pre-v0.33 list of ACT/SOON setups
    } catch { /* noop */ }
  });
</script>

{#snippet heading(text)}
  <span class="text-[12px] uppercase tracking-wider text-text-muted cursor-default">{text}</span>
{/snippet}

{#if cheap.known}
  <section class="mb-3">
    <div class="mb-1.5" use:tipAction={() => TIPS.cheapQuality}>{@render heading('Good companies, below their usual price')}</div>
    <!-- One scrollable line on phones (the watchlist must stay above the fold); wraps on desktop. -->
    <div class="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto sm:overflow-visible whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {#each cheap.items as it (it.symbol)}
        <button
          class="text-[13px] px-2 py-1 rounded-md shrink-0 transition-[filter] hover:brightness-125"
          style={toneStyle('good')}
          onclick={() => onNavigate?.(it)}
        ><span class="font-semibold">{it.symbol}</span> · Quality {it.quality} · {peText(it)}{#if it.quarters}{' '}<span class="text-text-muted">· only {it.quarters} quarters of history</span>{/if}</button>
      {:else}
        <span class="text-[13px] text-text-secondary">None today</span>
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

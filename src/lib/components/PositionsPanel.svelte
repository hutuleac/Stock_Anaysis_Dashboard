<script>
  // "My positions": every stock you own against the plan you fixed when you bought it.
  import { untrack } from 'svelte';
  import { getPositions, takeChanges } from '../stores/positions.svelte.js';
  import { toneStyle } from '../tone.js';
  import { tooltip as tipAction } from '../actions/tooltip.js';
  import { TIPS } from '../tooltipDefs.js';

  // ready: real data, refresh finished.
  let { show = true, ready = false, onNavigate = () => {} } = $props();
  const list = $derived(getPositions());
  // Only what needs a look stays open, so the watchlist keeps its place on the first screen.
  const urgent = $derived(list.filter(p => p.now.status !== 'ok' || p.now.report).slice(0, 3));
  const rest = $derived(list.filter(p => !urgent.includes(p)));
  let showAll = $state(false);
  const restText = $derived(rest.every(p => p.now.status === 'ok') ? `${rest.length} on plan` : `${rest.length} more`);
  const pct = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}%`;

  $effect(() => {
    if (!ready || !list.length) return;
    const fresh = untrack(takeChanges);
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || localStorage.getItem('notifyEnabled') !== 'true') return;
    for (const p of fresh) new Notification(`${p.symbol}: ${p.now.label}`, { body: p.now.text });
  });
</script>

{#if show && list.length}
  <section class="mb-4">
    <div class="flex items-center gap-3" class:mb-1.5={urgent.length || showAll}><span class="text-[12px] uppercase tracking-wider text-text-muted cursor-default" use:tipAction={() => TIPS.positions}>My positions</span>
      {#if rest.length}<button class="text-[13px] font-mono text-text-secondary hover:text-text-primary" aria-expanded={showAll} onclick={() => showAll = !showAll}>{restText} {showAll ? '▾' : '▸'}</button>{/if}
    </div>
    {#if urgent.length || showAll}<div class="border border-border/60 rounded-lg bg-surface-800/60 divide-y divide-border/40">
      {#each showAll ? list : urgent as p (p.symbol)}
        <button class="w-full flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-2 text-left text-[13px] hover:bg-surface-700/40 transition-colors" onclick={() => onNavigate({ view: 'stocks', symbol: p.symbol })}>
          <span class="w-14 shrink-0 font-mono font-semibold text-text-primary">{p.symbol}</span>
          <span class="sm:w-24 shrink-0"><span class="px-1.5 py-0.5 rounded whitespace-nowrap" style={toneStyle(p.now.tone)}>{p.now.label}</span></span>
          {#if p.now.price}
            <span class="sm:w-16 shrink-0 font-mono text-text-primary">{pct(p.now.gainPct)}</span>
            <span class="sm:w-44 shrink-0 font-mono text-text-secondary">stop ${p.now.level.toFixed(2)}{#if p.now.tone !== 'danger'}{' '}<span class="text-text-muted">({pct(p.now.toLevelPct)})</span>{/if}</span>
          {/if}
          <span class="basis-full sm:basis-0 sm:grow text-text-secondary">{p.now.text}{#if p.now.report}{' '}<span class="text-warning">{p.now.report}</span>{/if}</span>
        </button>
      {/each}
    </div>{/if}
  </section>
{/if}

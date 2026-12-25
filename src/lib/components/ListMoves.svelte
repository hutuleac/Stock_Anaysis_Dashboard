<script>
  // "How your list moves": how many separate bets the watchlist really is.
  import { selectTicker } from '../stores/watchlist.svelte.js';
  import { tooltip as tipAction } from '../actions/tooltip.js';
  import { TIPS } from '../tooltipDefs.js';
  import { betsText } from '../listMoves.js';
  import { listStory } from '../listLog.js';

  let { moves = null, log = [], onClose = () => {} } = $props();
  const story = $derived(listStory(log));
  const dayText = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const bets = (a, b) => `${a.toFixed(1)} → ${b.toFixed(1)} bets`;
  const edits = (c) => [c.added.length && `added ${c.added.join(', ')}`, c.removed.length && `removed ${c.removed.join(', ')}`].filter(Boolean).join('; ');
  const pct = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}%`;
</script>

<div class="mb-4 border border-border/60 rounded-lg overflow-hidden bg-surface-800/60">
  <button class="w-full flex items-center justify-between px-4 py-2.5 hover:bg-surface-700/30 transition-colors" onclick={onClose}>
    <span class="text-xs font-semibold text-text-muted uppercase tracking-wider">How your list moves</span>
    <span class="text-text-muted text-xs">▾</span>
  </button>
  <div class="px-4 pb-3 pt-3 border-t border-border/40 text-sm">
    {#if !moves}
      <p class="text-text-muted">Needs at least two stocks with half a year of daily prices.</p>
    {:else}
      <p class="font-semibold text-text-primary cursor-default" use:tipAction={TIPS.listMoves}>{moves.count} stocks, {betsText(moves)}</p>
      {#if moves.badDays}
        <p class="text-text-secondary mt-1">On the {moves.badDays.n} days SPY fell 1% or more in the last year, the list averaged {pct(moves.badDays.list)}, against {pct(moves.badDays.spy)} for SPY. About {moves.badDays.down} of {moves.count} went down together.</p>
      {/if}
      <div class="mt-3 mb-1 text-[12px] text-text-muted">Most on its own first. The number is how closely it moves with its nearest match: 1.00 is in step, 0 is unrelated.</div>
      <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6">
        {#each moves.stocks as s (s.symbol)}
          <button class="flex items-baseline gap-2 py-1.5 text-left text-[13px] hover:bg-surface-700/50 rounded px-1 -mx-1" onclick={() => selectTicker(s.symbol)}>
            <span class="w-14 shrink-0 font-mono font-semibold text-text-primary">{s.symbol}</span>
            <span class="text-text-muted">closest to <span class="text-text-secondary">{s.partner}</span></span>
            <span class="ml-auto font-mono text-text-secondary">{s.corr.toFixed(2)}</span>
          </button>
        {/each}
      </div>
      {#if story.changes.length || story.since}
        <div class="mt-3 pt-3 border-t border-border/40 text-[13px]">
          <div class="text-xs font-semibold text-text-muted uppercase tracking-wider mb-1">What changed</div>
          {#if story.since}
            <p class="text-text-secondary"><span class="font-mono text-text-primary">{bets(story.since.before, story.since.after)}</span> since {dayText(story.since.day)}, same list: only the market moved it</p>
          {/if}
          {#each story.changes as c (c.day)}
            <p class="text-text-secondary"><span class="font-mono text-text-primary">{bets(c.before, c.after)}</span> on {dayText(c.day)}: {edits(c)}</p>
          {/each}
          <p class="mt-1 text-[12px] text-text-muted">Kept in this browser only.</p>
        </div>
      {/if}
      {#if moves.skipped.length}<p class="mt-2 text-[12px] text-text-muted">Not enough prices yet: {moves.skipped.join(', ')}</p>{/if}
    {/if}
  </div>
</div>

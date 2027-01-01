<script>
  // One year as a small neutral line, with the word for the last three months.
  import { linePoints } from '../trends.js';
  let { trend = null } = $props();
</script>

{#if trend}
  <div class="flex items-center gap-3 h-5">
    {#if trend.word}<span class="text-[12px] text-text-secondary whitespace-nowrap">{trend.word}</span>{/if}
    <svg viewBox="0 0 100 20" preserveAspectRatio="none" class="flex-1 min-w-8 max-w-40 h-5 ml-auto text-text-secondary" aria-hidden="true">
      <polyline points={linePoints(trend.points)} fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
    </svg>
  </div>
{/if}

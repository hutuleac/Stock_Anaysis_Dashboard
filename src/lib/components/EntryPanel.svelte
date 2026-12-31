<script>
  import { getTickerData } from '../stores/watchlist.svelte.js';
  import { entryPlan } from '../entryPlan.js';
  import { MAX_STOP, PLANS, stopDistance, stopHistory } from '../exitPlan.js';
  import { addPosition, dailyWithQuote, getPosition, positionsAllowed, removePosition } from '../stores/positions.svelte.js';
  import { toneStyle } from '../tone.js';
  import { TIPS } from '../tooltipDefs.js';
  import { tooltip as tipAction } from '../actions/tooltip.js';

  let { symbol } = $props();

  const data = $derived(getTickerData(symbol));
  const price = $derived(data?.quote?.data?.c ?? null);
  const dp = $derived(data?.quote?.data?.dp ?? null);
  const weeklyAtr = $derived(data?.weekly?.atr ?? null);
  const dailyAtr = $derived(data?.indicators?.atr ?? null);
  let length = $state('months'); // which of PLANS
  const rules = $derived(PLANS[length]);
  const plan = $derived(entryPlan({ price, weeklyAtr, target: data?.anchors?.fib?.swingHigh ?? null, risk: price && weeklyAtr ? stopDistance(length, price, weeklyAtr) : undefined }));
  const capped = $derived(rules.stop * weeklyAtr > MAX_STOP * price);
  const history = $derived(data ? stopHistory(dailyWithQuote(symbol), length) : null);
  const own = $derived(getPosition(symbol));

  let form = $state(null); // { price, date, error } while adding a purchase
  let removing = $state(false);
  const today = () => new Date().toLocaleDateString('en-CA');
  function save() {
    const error = addPosition({ symbol, price: parseFloat(String(form.price).replace(',', '.')), date: form.date, plan: length });
    if (error) form.error = error; else form = null;
  }

  const usd = (v) => '$' + v.toFixed(2);
  const pct = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;

  const LEVEL_TIPS = {
    stop:   'Entry minus a multiple of this stock\'s normal weekly move, so a calm stock gets a close stop and a jumpy one a wider stop, at most 15% away.',
    entry:  'Current price — where you would enter today.',
    '1R':   'One unit of risk above entry: the gain equals what the stop would cost.',
    '2R':   'Two units of risk above entry.',
    '3R':   'Three units of risk above entry.',
    target: 'The most significant recent high. A reference, not an exit rule: in our test, selling at a fixed target added nothing over the stop alone.',
  };
  const levelTip = (l) => ({
    title: `${l.key === 'target' ? 'Earlier high' : l.key === 'stop' ? 'Stop' : l.key === 'entry' ? 'Entry' : l.key} · ${usd(l.price)}`,
    description: LEVEL_TIPS[l.key],
  });
</script>

<div class="space-y-2">
  <div class="flex items-center justify-between gap-2">
    <h3 class="text-sm font-semibold text-text-secondary uppercase tracking-wider">Entry &amp; Risk</h3>
    {#if !own && plan?.rr != null}
      <span class="font-mono text-sm text-text-secondary">R:R 1:{plan.rr.toFixed(1)}</span>
    {/if}
  </div>

  {#if own}
    <div class="rounded-lg border border-border/60 bg-surface-800/60 p-3 space-y-1.5 text-[13px]">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span class="px-1.5 py-0.5 rounded" style={toneStyle(own.now.tone)}>{own.now.label}</span>
        <span class="text-text-secondary">{own.now.text}</span>
      </div>
      {#if own.now.price}
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt class="text-text-muted">Bought</dt><dd class="font-mono text-text-secondary">{usd(own.now.entry)} on {own.date}, now {pct(own.now.gainPct)}{own.now.split ? ' (adjusted for a split)' : ''}</dd>
          <dt class="text-text-muted cursor-default" use:tipAction={() => TIPS.positionStop}>Stop now</dt><dd class="font-mono text-text-primary">{usd(own.now.level)} <span class="text-text-muted">({own.now.lockedPct >= 0 ? 'keeps a gain of' : 'a loss of'} {Math.abs(own.now.lockedPct).toFixed(1)}%)</span></dd>
          <dt class="text-text-muted">Highest close</dt><dd class="font-mono text-text-secondary">{usd(own.now.high)}</dd>
          <dt class="text-text-muted">Time</dt><dd class="text-text-secondary">{own.now.held} trading days; review at {PLANS[own.plan].review} if there is no gain</dd>
        </dl>
        {#if own.now.report}<p class="text-warning">{own.now.report}</p>{/if}
        {#if !['stop', 'trail'].includes(own.now.status)}
          <p class="text-text-muted">At your broker: {#if own.now.trailing}a trailing stop {usd(own.now.trailDist)} wide, starting at {usd(own.now.level)}.{:else}a stop order at {usd(own.now.level)}. Once the stock closes above {usd(own.now.trailFrom)}, a trailing stop {usd(own.now.trailDist)} wide takes over.{/if} Brokers usually trail the day's high, not the close, so theirs can trigger earlier. This page only checks while it is open.</p>
        {/if}
      {/if}
      {#if removing}
        <p>Remove this position and its plan? <button class="ml-2 text-danger" onclick={() => { removePosition(symbol); removing = false; }}>Remove</button> <button class="ml-2 text-text-secondary" onclick={() => removing = false}>Keep</button></p>
      {:else}
        <button class="text-text-muted hover:text-text-primary" onclick={() => removing = true}>I closed this position</button>
      {/if}
    </div>
  {:else}
    <div class="flex items-center gap-2 text-[13px]" role="group" aria-label="How long you plan to hold">
      <span class="text-text-muted">Hold for</span>
      {#each Object.entries(PLANS) as [key, p] (key)}
        <button class="px-2 py-1 rounded-md {length === key ? 'bg-surface-600 text-text-primary' : 'text-text-muted hover:text-text-secondary'}" aria-pressed={length === key} onclick={() => length = key}>{p.label}</button>
      {/each}
    </div>
  {/if}

  {#if !own && dp !== null && Math.abs(dp) >= 5}
    <p class="text-xs {dp >= 5 ? 'text-warning' : 'text-danger'}">
      🌊 High-volatility day ({pct(dp)}) — {dp >= 5 ? 'chasing a gap-up; consider letting it settle.' : 'entering a sharp selloff; could bounce or accelerate.'}
    </p>
  {/if}

  {#if own}
    <!-- the plan above is fixed; levels from today's price would contradict it -->
  {:else if plan}
    <p class="font-mono text-sm text-text-secondary leading-relaxed">
      <span class="text-text-primary">{usd(price)}</span>
      → stop <span class="text-danger">{usd(plan.stop)}</span> <span class="text-text-muted">({pct(plan.stopPct)})</span>
      {#if plan.target}
        · earlier high <span class="text-bull-strong">{usd(plan.target)}</span> <span class="text-text-muted">({pct(plan.targetPct)})</span>
      {/if}
    </p>

    <!-- Price ladder: red = risk (stop → entry), green = upside (entry → 3R / target) -->
    {@const entryPos = plan.levels[1].pos}
    <div class="relative h-11 mt-1 mx-4">
      <div class="absolute top-3 h-1.5 left-0 rounded-l bg-danger/60" style="width:{entryPos}%"></div>
      <div class="absolute top-3 h-1.5 right-0 rounded-r bg-bull-strong/40" style="left:{entryPos}%"></div>
      {#each plan.levels as l (l.key)}
        <div class="absolute top-0 -translate-x-1/2 flex flex-col items-center cursor-default" style="left:{l.pos}%" use:tipAction={() => levelTip(l)}>
          {#if l.key === 'entry'}
            <span class="mt-2 w-3.5 h-3.5 rounded-full bg-text-primary border-2 border-surface-800"></span>
          {:else if l.key === 'target'}
            <span class="text-bull-strong text-xs leading-none mt-0.5">▲</span>
            <span class="w-0.5 h-3 bg-bull-strong"></span>
          {:else}
            <span class="mt-2 w-0.5 h-3.5 {l.key === 'stop' ? 'bg-danger' : 'bg-text-muted'}"></span>
          {/if}
          {#if l.key !== 'target'}
            <span class="text-[12px] font-mono whitespace-nowrap {l.key === 'stop' ? 'text-danger' : 'text-text-muted'}">{l.key === 'entry' ? '' : l.key}</span>
          {/if}
        </div>
      {/each}
    </div>

    <p class="text-[13px] text-text-secondary cursor-default" use:tipAction={() => TIPS.exitPlan}>
      Then a trailing stop <span class="font-mono">{usd(rules.trail * weeklyAtr)} ({(rules.trail * weeklyAtr / price * 100).toFixed(0)}%)</span> below the highest close, and a review after {rules.review} trading days without a gain.
      {#if history}<span class="text-text-muted">Over the prices loaded here, {symbol} reached this stop in {history.pct}% of the {rules.hold}-day holds.</span>{/if}
    </p>

    {#if positionsAllowed()}
      {#if form}
        <form class="flex flex-wrap items-end gap-2 text-[13px]" onsubmit={(e) => { e.preventDefault(); save(); }}>
          <label class="text-text-muted">Price paid ($)<input class="block mt-0.5 w-28 bg-surface-700 border border-border rounded px-2 py-1 font-mono text-text-primary" inputmode="decimal" bind:value={form.price} /></label>
          <label class="text-text-muted">Date<input class="block mt-0.5 bg-surface-700 border border-border rounded px-2 py-1 text-text-primary [color-scheme:dark]" type="date" max={today()} bind:value={form.date} /></label>
          <button class="px-3 py-1.5 rounded bg-surface-600 text-text-primary" type="submit">Fix the plan</button>
          <button class="px-2 py-1.5 text-text-muted" type="button" onclick={() => form = null}>Cancel</button>
          {#if form.error}<p class="basis-full text-warning" role="alert">{form.error}</p>{/if}
        </form>
      {:else}
        <button class="px-3 py-1.5 text-[13px] rounded bg-surface-700 hover:bg-surface-600 text-text-primary" onclick={() => form = { price: price.toFixed(2), date: today(), error: '' }}>I bought this</button>
      {/if}
    {/if}
  {:else}
    <p class="text-xs text-text-muted">Weekly ATR unavailable — load candle data to see stop and targets.</p>
  {/if}

  {#if dailyAtr !== null && price}
    <p class="text-xs text-text-muted">
      Daily ATR <span class="font-mono text-text-secondary">{usd(dailyAtr)} ({(dailyAtr / price * 100).toFixed(1)}%)</span> — a normal day's move{#if weeklyAtr && !own}; {#if capped}{rules.stop}× weekly ATR would be more than {MAX_STOP * 100}% away, so the stop is held at {MAX_STOP * 100}%{:else}the stop sits {rules.stop}× weekly ATR (<span class="font-mono">{usd(weeklyAtr)}</span>) away{/if}{/if}.
    </p>
  {/if}
</div>

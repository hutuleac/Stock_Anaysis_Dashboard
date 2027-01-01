<script>
  import { tooltip as tipAction } from '../actions/tooltip.js';
  import { TIPS } from '../tooltipDefs.js';
  import { nextReleases } from '../macroPanel.js';
  import { fearGreedTrend } from '../trends.js';
  import TrendLine from './TrendLine.svelte';

  let { marketData = null, trends = null, collapsed = $bindable(false) } = $props();

  const SECTOR_NAMES = {
    XLK: 'Tech', XLF: 'Finance', XLV: 'Health', XLY: 'Consumer',
    XLP: 'Staples', XLE: 'Energy', XLI: 'Industrial', XLB: 'Materials',
    XLU: 'Utilities', XLRE: 'Real Estate', XLC: 'Comms'
  };

  // Every tile shares one anatomy: status dot + label / value + state / context
  // line. `dot` is a bg-* class, `color` a text-* class — always paired.
  const STATES = {
    good:    { dot: 'bg-bull-strong',    color: 'text-bull-strong' },
    neutral: { dot: 'bg-text-muted',     color: 'text-text-secondary' },
    warn:    { dot: 'bg-warning',        color: 'text-warning' },
    caution: { dot: 'bg-bear-weak',      color: 'text-bear-weak' },
    bad:     { dot: 'bg-bear-strong',    color: 'text-bear-strong' },
    unknown: { dot: 'bg-surface-600',    color: 'text-text-muted' },
  };

  function getVixInfo(vixPrice) {
    if (vixPrice == null) return { ...STATES.unknown, value: '—', label: '', sub: 'Refresh to load market data', level: 'unknown', hex: '#9ca3af' };
    if (vixPrice < 15) return { ...STATES.good,    value: vixPrice.toFixed(1), label: 'CALM',     sub: 'Momentum signals reliable',        level: 'calm',     hex: '#22c55e' };
    if (vixPrice < 20) return { ...STATES.neutral, value: vixPrice.toFixed(1), label: 'NORMAL',   sub: 'Standard conditions',              level: 'normal',   hex: '#9ca3af' };
    if (vixPrice < 25) return { ...STATES.warn,    value: vixPrice.toFixed(1), label: 'ELEVATED', sub: 'Tighten stops, reduce size',       level: 'elevated', hex: '#f59e0b' };
    if (vixPrice < 35) return { ...STATES.caution, value: vixPrice.toFixed(1), label: 'HIGH',     sub: 'Consider cash, widen stops 20%',   level: 'high',     hex: '#f97316' };
    return { ...STATES.bad, value: vixPrice.toFixed(1), label: 'EXTREME', sub: 'Cash is a position', level: 'extreme', hex: '#ef4444' };
  }

  function pct(dp) { return (dp > 0 ? '+' : '') + dp.toFixed(2) + '%'; }

  function getSpyInfo(spy) {
    if (spy?.dp == null) return { ...STATES.unknown, value: '—', label: '—', sub: null, hex: '#9ca3af' };
    const sub = spy.c != null ? '$' + spy.c.toFixed(2) : null;
    if (spy.dp > 0.5)  return { ...STATES.good,    value: pct(spy.dp), label: 'BULLISH', sub, hex: '#22c55e' };
    if (spy.dp > -0.5) return { ...STATES.neutral, value: pct(spy.dp), label: 'NEUTRAL', sub, hex: '#9ca3af' };
    return { ...STATES.bad, value: pct(spy.dp), label: 'BEARISH', sub, hex: '#ef4444' };
  }

  // BTC moves ~3x SPY, so risk-on/off thresholds are wider (±1.5% vs ±0.5%)
  function getBtcInfo(btc) {
    if (btc?.dp == null) return null;
    const sub = '$' + Math.round(btc.price).toLocaleString();
    if (btc.dp > 1.5)  return { ...STATES.good,    value: pct(btc.dp), label: 'RISK-ON',  sub, hex: '#22c55e' };
    if (btc.dp > -1.5) return { ...STATES.neutral, value: pct(btc.dp), label: 'NEUTRAL',  sub, hex: '#9ca3af' };
    return { ...STATES.bad, value: pct(btc.dp), label: 'RISK-OFF', sub, hex: '#ef4444' };
  }

  function getMacroInfo(macro) {
    if (!macro) return null;
    const value = macro.t10y2y != null ? (macro.t10y2y > 0 ? '+' : '') + macro.t10y2y.toFixed(2) : '—';
    const parts = [];
    // all three read as percent — units live in the tooltip, keep the line tight
    if (macro.fedFunds != null) parts.push(`Fed ${macro.fedFunds.toFixed(2)}${macro.fedRising ? '↑' : '→'}`);
    if (macro.cpiYoY != null) parts.push(`CPI ${macro.cpiYoY.toFixed(1)}`);
    if (macro.unemployment != null) parts.push(`U ${macro.unemployment.toFixed(1)}`);
    if (macro.hySpread != null) parts.push(`HY ${macro.hySpread.toFixed(2)}`);
    const sub = parts.join(' · ') || null;
    if (macro.creditStress === 'STRESS') return { ...STATES.bad, value, label: 'CREDIT STRESS', sub, hex: '#ef4444' };
    if (macro.curveInverted) return { ...STATES.bad,  value, label: 'INVERTED',   sub, hex: '#ef4444' };
    if (macro.creditStress === 'ELEVATED') return { ...STATES.warn, value, label: 'HY ELEVATED', sub, hex: '#f59e0b' };
    if (macro.fedRising)     return { ...STATES.warn, value, label: 'FED RISING', sub, hex: '#f59e0b' };
    return { ...STATES.good, value, label: 'NORMAL', sub, hex: '#22c55e' };
  }

  // CNN's own bands (same as export.js fgZone) — else a CNN "greed" 58 reads grey.
  // Sentiment is contrarian: heat rises away from neutral on both sides.
  const fgBand = (s) =>
    s < 25 ? { ...STATES.bad,     label: 'Extreme Fear',  hex: '#ef4444' } :
    s < 45 ? { ...STATES.caution, label: 'Fear',          hex: '#f97316' } :
    s < 55 ? { ...STATES.neutral, label: 'Neutral',       hex: '#9ca3af' } :
    s < 75 ? { ...STATES.warn,    label: 'Greed',         hex: '#f59e0b' } :
             { ...STATES.bad,     label: 'Extreme Greed', hex: '#ef4444' };

  function getFgInfo(fg) {
    if (fg?.score == null) return null;
    const base = fgBand(fg.score);
    const p = fg.prev ?? {};
    const sub = [['1W', p.week], ['1M', p.month], ['1Y', p.year]]
      .filter(([, v]) => v != null).map(([k, v]) => `${k} ${v}`).join(' · ') || null;
    return { ...base, score: fg.score, label: fg.rating ?? base.label, sub, components: fg.components ?? [] };
  }

  // What each CNN sub-indicator measures — shown in the F&G hover card.
  const FG_DESC = {
    'Momentum':       'S&P 500 vs its 125-day average.',
    'Price Strength': 'NYSE stocks at 52-week highs vs lows.',
    'Breadth':        'Volume in advancing vs declining stocks.',
    'Put/Call':       '5-day put/call options ratio.',
    'Volatility':     'VIX vs its 50-day average.',
    'Junk Bonds':     'Junk vs investment-grade bond yield spread.',
    'Safe Haven':     'Stocks vs Treasuries, last 20 days.',
  };

  // One Rotation tile replaces Leading/Lagging: breadth (advancers/total) is
  // the state, top/bottom sectors are the context lines.
  function getRotation(sectors) {
    const all = Object.entries(sectors ?? {})
      .filter(([, v]) => v?.data?.dp != null)
      .map(([etf, v]) => ({ name: SECTOR_NAMES[etf] || etf, dp: v.data.dp }))
      .sort((a, b) => b.dp - a.dp);
    if (!all.length) return null;
    const up = all.filter(s => s.dp > 0).length;
    const state = up >= 7 ? { ...STATES.good, label: 'BROAD' }
                : up <= 4 ? { ...STATES.bad,  label: 'WEAK' }
                :           { ...STATES.neutral, label: 'MIXED' };
    return { ...state, value: `${up}/${all.length}`, leaders: all.slice(0, 2), laggards: all.slice(-2).reverse() };
  }

  function getBreadthInfo(breadth) {
    const e50 = breadth?.ema50;
    if (!e50 || !e50.total) return null;
    const ratio = e50.above / e50.total;
    const state = ratio >= 0.7 ? { ...STATES.good, label: 'BULLISH' }
                : ratio <= 0.4 ? { ...STATES.bad,  label: 'BEARISH' }
                :                { ...STATES.neutral, label: 'MIXED' };
    return { ...state, value: `${e50.above}/${e50.total}`, ema50: e50, ema200: breadth.ema200 };
  }

  function getNudge(vixLevel, spyLabel, fg) {
    if (vixLevel === 'extreme') return { text: 'Extreme fear in the market — cash is a valid position today', type: 'danger' };
    if (fg?.score != null && fg.score <= 25) return { text: `Fear & Greed at ${fg.score} (Extreme Fear) — market in panic mode, tread carefully`, type: 'danger' };
    if (vixLevel === 'high') return { text: 'Market anxiety is high — consider reducing position sizes', type: 'warning' };
    if (fg?.score != null && fg.score >= 80) return { text: `Fear & Greed at ${fg.score} (Extreme Greed) — market extended, contrarian caution`, type: 'warning' };
    return null;
  }

  let vixInfo  = $derived(getVixInfo(marketData?.volProxy ?? null));
  let spyInfo  = $derived(getSpyInfo(marketData?.spy?.data ?? null));
  let btcInfo  = $derived(getBtcInfo(marketData?.btc?.data ?? null));
  let macroInfo = $derived(getMacroInfo(marketData?.macro ?? null));
  let macroPanel = $derived(marketData?.macroPanel ?? null);
  let showMacro = $state(false);
  let fgTrend = $derived(fearGreedTrend(marketData?.fearGreed?.data));
  let gapTrend = $derived(macroPanel?.groups.flatMap(g => g.rows).find(r => r.key === 'gap')?.trend ?? null);
  let releases = $derived(showMacro ? nextReleases(macroPanel?.releases) : []);
  const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
  const shortDay = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const macroTip = () => ({ ...TIPS.macro, current: { value: macroInfo.value, label: macroInfo.label, color: macroInfo.hex } });
  let fgInfo   = $derived(getFgInfo(marketData?.fearGreed?.data ?? null));
  let fgLevels = $derived((fgInfo?.components ?? []).map(c => ({
    range: c.name, label: `${c.score} ${c.rating}`, color: fgBand(c.score).hex, desc: FG_DESC[c.name] ?? '',
  })));
  let rotation = $derived(getRotation(marketData?.sectors));
  let breadthInfo = $derived(getBreadthInfo(marketData?.breadth ?? null));
  let nudge    = $derived(getNudge(vixInfo.level, spyInfo.label, fgInfo));

  // Rotation / Breadth / BTC used to be three more tiles. They are context, not
  // a read on today — they live in the SPY tile's hover card now.
  const TONE_HEX = { 'text-bull-strong': '#22c55e', 'text-bear-strong': '#ef4444', 'text-warning': '#f59e0b', 'text-bear-weak': '#f97316' };
  const hexOf = (info) => TONE_HEX[info.color] ?? '#9ca3af';
  const sectorList = (list) => list.map(s => `${s.name} ${s.dp > 0 ? '+' : ''}${s.dp.toFixed(1)}%`).join(', ');
  let internals = $derived([
    rotation && { range: 'Rotation', label: `${rotation.label} ${rotation.value}`, color: hexOf(rotation),
      desc: `Sectors up today. Leading: ${sectorList(rotation.leaders)}. Lagging: ${sectorList(rotation.laggards)}.` },
    breadthInfo && { range: 'Breadth', label: `${breadthInfo.label} ${breadthInfo.value}`, color: hexOf(breadthInfo),
      desc: `Your watchlist above EMA50: ${breadthInfo.ema50.above}/${breadthInfo.ema50.total} · above EMA200: ${breadthInfo.ema200.above}/${breadthInfo.ema200.total}.` },
    btcInfo && { range: 'BTC', label: `${btcInfo.label} ${btcInfo.value}`, color: btcInfo.hex,
      desc: `Crypto risk appetite (${btcInfo.sub}); moves ~3× SPY, so ±1.5% is the threshold.` },
  ].filter(Boolean));
</script>

{#snippet tileHeader(info, name)}
  <div class="flex items-center gap-1.5">
    <span class="w-1.5 h-1.5 rounded-full shrink-0 {info.dot}"></span>
    <span class="text-[13px] uppercase tracking-wider text-text-muted sm:truncate">{name}</span>
  </div>
  <div class="flex items-baseline gap-1.5 min-w-0">
    <span class="text-sm font-bold font-mono {info.color}">{info.value}</span>
    <span class="text-[12px] font-semibold {info.color} sm:truncate">{info.label}</span>
  </div>
{/snippet}

<!-- Nudge Banner -->
{#if nudge && !collapsed}
  <div class="px-4 py-2 text-center text-sm border-b {nudge.type === 'danger' ? 'bg-bear-strong/10 border-bear-strong/30 text-bear-strong' : 'bg-warning/10 border-warning/30 text-warning'}">
    {nudge.text}
  </div>
{/if}

<!-- Market Context Bar -->
<div class="border-b border-border bg-surface-800/30">
  <div class="max-w-[1800px] mx-auto px-4">
    <button
      class="w-full flex items-center justify-between py-2 text-left"
      onclick={() => collapsed = !collapsed}
    >
      <span class="text-[13px] uppercase tracking-widest text-text-muted font-medium">Market Context</span>
      <span class="text-xs text-text-muted transition-transform {collapsed ? '' : 'rotate-180'}">▾</span>
    </button>

    {#if !collapsed}
      <!-- Hairline grid: gap-px over the border color draws the dividers.
           auto-fit keeps it responsive — 2-up on phones, one row on desktop. -->
      <div class="grid gap-px bg-border/60 border border-border/60 rounded-lg overflow-hidden mb-3 [grid-template-columns:repeat(auto-fit,minmax(160px,1fr))]">

        <!-- Volatility (SPY 20d realized, annualized — VIX proxy) -->
        <div class="bg-surface-800 px-3 py-2 flex flex-col gap-0.5 cursor-default min-w-0"
          use:tipAction={() => ({ ...TIPS.vix, current: vixInfo.level !== 'unknown' ? { value: vixInfo.value, label: vixInfo.label, color: vixInfo.hex } : undefined })}>
          {@render tileHeader(vixInfo, 'Volatility')}
          <span class="text-[12px] text-text-muted sm:truncate">{vixInfo.sub}</span>
          <TrendLine trend={trends?.volatility} />
        </div>

        <!-- SPY Trend -->
        <div class="bg-surface-800 px-3 py-2 flex flex-col gap-0.5 cursor-default min-w-0"
          use:tipAction={() => ({ ...TIPS.spyTrend, levels: internals.length ? internals : TIPS.spyTrend.levels, current: spyInfo.sub ? { value: spyInfo.value, label: spyInfo.label, color: spyInfo.hex } : undefined })}>
          {@render tileHeader(spyInfo, 'SPY Trend')}
          {#if spyInfo.sub}<span class="text-[12px] text-text-muted font-mono sm:truncate">{spyInfo.sub}{#if internals.length}<span class="font-sans"> · + {internals.map(i => i.range.toLowerCase()).join(', ')}</span>{/if}</span>{/if}
          <TrendLine trend={trends?.spy} />
        </div>

        <!-- Fear & Greed -->
        {#if fgInfo}
          <div class="bg-surface-800 px-3 py-2 flex flex-col gap-0.5 cursor-default min-w-0"
            use:tipAction={() => ({ ...TIPS.fearGreed, levels: fgLevels.length ? fgLevels : TIPS.fearGreed.levels, current: { value: String(fgInfo.score), label: fgInfo.label, color: fgInfo.hex } })}>
            {@render tileHeader({ ...fgInfo, value: String(fgInfo.score) }, 'Fear & Greed')}
            <span class="text-[12px] text-text-muted font-mono sm:truncate">
              {#if fgInfo.sub}{fgInfo.sub}&nbsp;·&nbsp;{/if}<a href="https://edition.cnn.com/markets/fear-and-greed" target="_blank" rel="noopener noreferrer" class="font-sans underline hover:text-text-secondary">CNN ↗</a>
            </span>
            <TrendLine trend={fgTrend} />
          </div>
        {/if}

        <!-- Macro Regime (FRED) -->
        {#if macroInfo && macroPanel}
          <button class="relative bg-surface-800 hover:bg-surface-700/60 transition-colors px-3 py-2 flex flex-col gap-0.5 min-w-0 text-left"
            aria-expanded={showMacro} aria-controls="macro-panel" onclick={() => showMacro = !showMacro}>
            {@render tileHeader(macroInfo, 'Macro · 10Y–2Y')}
            {#if macroInfo.sub}<span class="text-[12px] text-text-muted font-mono sm:truncate max-w-full">{macroInfo.sub}</span>{/if}
            <div class="w-full"><TrendLine trend={gapTrend} /></div>
            <span class="absolute right-3 top-2 text-xs text-text-muted transition-transform {showMacro ? 'rotate-180' : ''}">▾</span>
          </button>
        {:else if macroInfo}
          <div class="bg-surface-800 px-3 py-2 flex flex-col gap-0.5 cursor-default min-w-0" use:tipAction={macroTip}>
            {@render tileHeader(macroInfo, 'Macro · 10Y–2Y')}
            {#if macroInfo.sub}<span class="text-[12px] text-text-muted font-mono sm:truncate">{macroInfo.sub}</span>{/if}
          </div>
        {/if}

      </div>

      {#if showMacro && macroPanel && macroInfo}
        <div id="macro-panel" class="mb-3 border border-border/60 rounded-lg bg-surface-800/60 px-4 py-3">
          {#if releases.length}
            <p class="text-[13px] text-text-muted flex flex-wrap gap-x-5 gap-y-1">
              <span class="text-xs font-semibold uppercase tracking-wider">Coming up</span>
              {#each releases as r (r.key)}
                <span>{r.label} <span class="text-text-primary font-semibold">{inDays(r.days)}</span> ({shortDay(r.date)})</span>
              {/each}
            </p>
          {/if}
          <div class="grid sm:grid-cols-2 xl:grid-cols-4 gap-x-8 gap-y-4 mt-3">
            {#each macroPanel.groups as g (g.title)}
              <section class="min-w-0">
                <h3 class="text-xs font-semibold text-text-muted uppercase tracking-wider border-b border-border/40 pb-1">{g.title}</h3>
                {#each g.rows as r (r.key)}
                  <div class="py-2">
                    <div class="flex items-baseline justify-between gap-3">
                      <span class="text-[13px] text-text-secondary">{r.label}</span>
                      <span class="text-sm font-mono font-semibold text-text-primary shrink-0">{r.value}</span>
                    </div>
                    <div class="flex justify-between gap-3 text-[12px] text-text-muted"><span>{r.date}</span>{#if r.compare}<span class="text-right">{r.compare}</span>{/if}</div>
                    <TrendLine trend={r.trend} />
                    <p class="text-[12px] text-text-muted mt-0.5">{r.note}</p>
                  </div>
                {/each}
              </section>
            {/each}
          </div>
          <p class="mt-2 pt-2 border-t border-border/40 text-[12px] text-text-muted">
            Lines show the last year. The word compares now with 3 months ago; small moves count as flat.
            For information: these numbers do not change the scores, except the
            <span class="underline decoration-dotted cursor-help" use:tipAction={macroTip}>Fed rate, 10Y–2Y gap and credit spread</span>. Source: FRED.
          </p>
        </div>
      {/if}
    {/if}
  </div>
</div>

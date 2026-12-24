<script>
  import { readinessColor, readinessLabel } from '../readiness.js';
  import { getTickerData } from '../stores/watchlist.svelte.js';
  import { computeScore, computeScoreZScore } from '../scoring.js';
  import { computePEG } from '../valuation.js';
  import { pct52wRange } from '../indicators.js';
  import { tooltip as tipAction } from '../actions/tooltip.js';
  import { TIPS } from '../tooltipDefs.js';

  let { symbol, defaultView = 'all' } = $props();

  const data = $derived(getTickerData(symbol));
  const m = $derived(data?.metrics?.data?.metric ?? {});
  const price = $derived(data?.quote?.data?.c ?? null);
  const anchors = $derived(data?.anchors ?? null);

  function fmt(val, prefix = '', suffix = '', decimals = 1) {
    if (val == null || isNaN(val)) return '—';
    return `${prefix}${Number(val).toFixed(decimals)}${suffix}`;
  }

  function fmtBig(val) {
    if (val == null) return '—';
    if (val >= 1e12) return `$${(val / 1e12).toFixed(1)}T`;
    if (val >= 1e9)  return `$${(val / 1e9).toFixed(1)}B`;
    if (val >= 1e6)  return `$${(val / 1e6).toFixed(1)}M`;
    return `$${val.toFixed(0)}`;
  }

  // 52-week position bar width %
  const pos52w = $derived(() => pct52wRange(price, m['52WeekLow'], m['52WeekHigh']));

  const tdQuote  = $derived(data?.tdQuote ?? null);
  const weekly   = $derived(data?.weekly ?? null);
  const setups   = $derived(data?.setups ?? null);
  // Prefer profile2 market cap (USD) over the metrics value, which is in the
  // company's reporting currency (e.g. KRW for ADRs like SKM). Both in millions.
  const mktCap   = $derived(data?.profile?.marketCapitalization ?? m['marketCapitalization'] ?? null);
  const rs       = $derived(data?.rs ?? null);
  const peg      = $derived(computePEG(
    m['peNormalizedAnnual'] ?? m['peBasicExclExtraTTM'] ?? null,
    m['epsGrowthTTMYoy'] ?? m['epsGrowth3Y'] ?? null,
  ));
  const score    = $derived(computeScore(data));
  const scoreZ   = $derived(computeScoreZScore(symbol));


  function fmtVol(v) {
    if (!v) return '—';
    if (v >= 1e9) return (v / 1e9).toFixed(1) + 'B';
    if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(0) + 'K';
    return String(v);
  }

  // ─── Playbook views ─────────────────────────────────────────────────────────
  // Two-view architecture: the same cards, narrowed to the setup being considered.
  // Opens on the playbook of the ticker's active setup (WatchlistTable passes it);
  // 'all' when there is none. The panel remounts per ticker, so the initial value is enough.
  // svelte-ignore state_referenced_locally
  let view = $state(defaultView);

  // Cards that are score/context, not setup-specific — always shown.
  const CORE = new Set(['tfs', 'conviction', 'scorez']);
  const VIEW_CARDS = {
    trend:    new Set(['wtrend', 'momentum', 'rs', 'adx', 'roc', 'avwap', 'macd', 'obv', 'volume', 'range52w']),
    pullback: new Set(['pullback', 'rsi', 'stoch', 'bb', 'confluence', 'support', 'poc', 'macd', 'obv', 'volume', 'range52w']),
  };
  const show = (key) => view === 'all' || CORE.has(key) || VIEW_CARDS[view].has(key);

  const metrics = $derived([
    {
      label: 'Mkt Cap',
      value: fmtBig(mktCap ? mktCap * 1e6 : null),
      note: null,
    },
    {
      label: 'P/E',
      value: fmt(m['peNormalizedAnnual'] ?? m['peBasicExclExtraTTM'], '', 'x'),
      note: null,
      color: (() => {
        const pe = m['peNormalizedAnnual'] ?? m['peBasicExclExtraTTM'];
        if (!pe) return '';
        return pe >= 10 && pe <= 25 ? 'text-bull-strong' : pe > 60 ? 'text-bear-strong' : '';
      })(),
    },
    {
      label: 'EPS Growth',
      value: fmt(m['epsGrowthTTMYoy'] ?? m['epsGrowth3Y'], '', '%'),
      color: (() => {
        const g = m['epsGrowthTTMYoy'] ?? m['epsGrowth3Y'];
        if (g == null) return '';
        return g > 5 ? 'text-bull-strong' : g < 0 ? 'text-bear-strong' : '';
      })(),
    },
    {
      label: 'Rev Growth',
      value: fmt(m['revenueGrowthTTMYoy'], '', '%'),
      color: (() => {
        const g = m['revenueGrowthTTMYoy'];
        if (g == null) return '';
        return g > 10 ? 'text-bull-strong' : g < 0 ? 'text-bear-strong' : '';
      })(),
    },
    {
      label: 'P/S',
      value: fmt(m['psTTM'] ?? m['psAnnual'], '', 'x'),
      color: (() => {
        const ps = m['psTTM'] ?? m['psAnnual'];
        if (ps == null) return '';
        return ps < 4 ? 'text-bull-strong' : ps > 15 ? 'text-bear-strong' : '';
      })(),
    },
    {
      label: 'PEG',
      value: peg != null ? fmt(peg, '', 'x', 2) : '—',
      color: peg == null ? '' : peg < 1 ? 'text-bull-strong' : peg > 2 ? 'text-bear-strong' : '',
    },
    {
      label: 'Div Yield',
      value: fmt(m['dividendYieldIndicatedAnnual'], '', '%'),
      note: null,
    },
    {
      label: 'EMA50',
      value: fmt(m['50DayMovingAverage'] ?? data?.indicators?.ema50, '$'),
      note: (() => {
        const v = m['50DayMovingAverage'] ?? data?.indicators?.ema50;
        return (v && price) ? (((price - v) / v) * 100).toFixed(1) + '%' : null;
      })(),
      noteColor: (() => {
        const v = m['50DayMovingAverage'] ?? data?.indicators?.ema50;
        // Below the EMA is the premise of a pullback entry, not a warning.
        return (v && price) ? (price > v ? 'text-bull-strong' : view === 'pullback' ? 'text-text-secondary' : 'text-bear-strong') : '';
      })(),
    },
    {
      label: 'EMA200',
      value: fmt(m['200DayMovingAverage'] ?? data?.indicators?.ema200, '$'),
      note: (() => {
        const v = m['200DayMovingAverage'] ?? data?.indicators?.ema200;
        return (v && price) ? (((price - v) / v) * 100).toFixed(1) + '%' : null;
      })(),
      noteColor: (() => {
        const v = m['200DayMovingAverage'] ?? data?.indicators?.ema200;
        // Below the EMA is the premise of a pullback entry, not a warning.
        return (v && price) ? (price > v ? 'text-bull-strong' : view === 'pullback' ? 'text-text-secondary' : 'text-bear-strong') : '';
      })(),
    },
  ]);
</script>

{#snippet emptyMetric(label, minWClass, tip)}
  <div class="flex flex-col {minWClass} cursor-default" use:tipAction={tip}>
    <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">{label}</span>
    <span class="text-[13px] sm:text-sm font-mono font-semibold text-text-muted">—</span>
    <span class="text-[12px] text-text-muted">—</span>
  </div>
{/snippet}

<div class="bg-surface-800/60 border border-border/50 rounded-lg px-2.5 py-2.5 sm:px-4 sm:py-3">
  <!-- Fundamentals — quality context, applies to both playbooks, never filtered -->
  <div class="grid grid-cols-3 gap-x-2 gap-y-2 sm:flex sm:flex-wrap sm:gap-x-6 sm:gap-y-2">
    {#each metrics as metric}
      {@const metricTip = metric.label === 'EMA50' ? TIPS.ema50 : metric.label === 'EMA200' ? TIPS.ema200 : metric.label === 'P/E' ? TIPS.pe : metric.label === 'EPS Growth' ? TIPS.epsGrowth : metric.label === 'Mkt Cap' ? TIPS.mktCap : metric.label === 'Rev Growth' ? TIPS.revenueGrowth : metric.label === 'P/S' ? TIPS.priceToSales : metric.label === 'PEG' ? TIPS.peg : metric.label === 'Div Yield' ? TIPS.dividendYield : null}
      <div class="flex flex-col sm:min-w-[80px] cursor-default" use:tipAction={metricTip ?? undefined}>
        <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">{metric.label}</span>
        <div class="flex items-baseline gap-1.5 mt-0.5">
          <span class="text-[13px] sm:text-sm font-mono font-semibold {metric.color || 'text-text-secondary'}">{metric.value}</span>
          {#if metric.note}
            <span class="text-[13px] {metric.noteColor ?? 'text-text-muted'}">{metric.note}</span>
          {/if}
        </div>
      </div>
    {/each}

  </div>

  <!-- Playbook toggle — filters the technical cards below -->
  <div class="flex items-center gap-1 mt-3 pt-3 border-t border-border/50">
    {#each [['all', 'All'], ['trend', 'Trend Setup'], ['pullback', 'Pullback Setup']] as [id, label]}
      <button
        class="px-2.5 py-1 rounded text-[12px] sm:text-[13px] transition-colors {view === id ? 'bg-surface-600 text-text-primary font-semibold' : 'text-text-muted hover:text-text-secondary'}"
        onclick={() => view = id}
      >{label}</button>
    {/each}
  </div>

  <div class="grid grid-cols-3 gap-x-2 gap-y-2 mt-2.5 sm:flex sm:flex-wrap sm:gap-x-6 sm:gap-y-2">
    {#if show('rsi')}
      <!-- RSI(14) — from TwelveData if available -->
      {#if data?.indicators?.rsi != null}
        {@const rsi = data.indicators.rsi}
        {@const rsiDir = data.indicators.rsiDirection}
        {@const rsiZ = data.indicators.rsiZScore}
        {@const rsiColor = rsi < 30 ? 'text-bull-strong' : rsi < 40 ? 'text-warning' : rsi > 70 ? 'text-danger' : rsi > 60 ? 'text-warning' : 'text-text-primary'}
        {@const rsiCssColor = rsi < 30 ? '#22c55e' : rsi < 40 ? '#f59e0b' : rsi > 70 ? '#ef4444' : rsi > 60 ? '#f59e0b' : '#9ca3af'}
        {@const rsiLabel = rsi < 30 ? 'Oversold' : rsi < 40 ? 'Mild OS' : rsi > 70 ? 'Overbought' : rsi > 60 ? 'Extended' : 'Neutral'}
        <div class="flex flex-col sm:min-w-[70px] cursor-default" use:tipAction={() => ({ ...TIPS.rsi, current: { value: rsi.toFixed(1), label: rsiLabel, color: rsiCssColor } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">RSI 14</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold {rsiColor}">{rsi.toFixed(1)}</span>
            <span class="text-[13px] text-text-muted">{rsiDir === 'rising' ? '↑' : rsiDir === 'falling' ? '↓' : '→'}</span>
          </div>
          <div class="flex items-center gap-1.5">
            <span class="text-[12px] {rsiColor}">{rsiLabel}</span>
            {#if rsiZ != null}
              {@const rsiZCssColor = rsiZ > 2 ? '#ef4444' : rsiZ < -2 ? '#22c55e' : rsiZ > 1 ? '#f59e0b' : rsiZ < -1 ? '#f59e0b' : '#6b7280'}
              {@const rsiZLabel = rsiZ > 2 ? 'Unusually High' : rsiZ < -2 ? 'Deeply Depressed' : rsiZ > 1 ? 'Above baseline' : rsiZ < -1 ? 'Below baseline' : 'Normal'}
              <span class="text-[12px] text-text-muted font-mono cursor-default" use:tipAction={() => ({ ...TIPS.rsiZ, current: { value: `z${rsiZ >= 0 ? '+' : ''}${rsiZ.toFixed(1)}`, label: rsiZLabel, color: rsiZCssColor } })}>z{rsiZ >= 0 ? '+' : ''}{rsiZ.toFixed(1)}</span>
            {/if}
          </div>
        </div>
      {:else}
        {@render emptyMetric('RSI 14', 'sm:min-w-[70px]', TIPS.rsi)}
      {/if}
    {/if}

    {#if show('macd')}
      <!-- MACD — from TwelveData if available -->
      {#if data?.indicators?.macd != null}
        {@const macd = data.indicators.macd}
        {@const cross = data.indicators.macdCrossover}
        {@const histColor = macd.histogram > 0 ? 'text-bull-strong' : 'text-bear-strong'}
        {@const macdCssColor = macd.histogram > 0 ? '#22c55e' : '#ef4444'}
        {@const macdLabel = cross === 'bullish_cross' ? 'Bull cross' : cross === 'bearish_cross' ? 'Bear cross' : macd.histogram > 0 ? 'Bullish' : 'Bearish'}
        <div class="flex flex-col sm:min-w-[80px] cursor-default" use:tipAction={() => ({ ...TIPS.macd, current: { value: (macd.histogram > 0 ? '+' : '') + macd.histogram.toFixed(3), label: macdLabel, color: macdCssColor } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">MACD</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold {histColor}">{macd.histogram > 0 ? '+' : ''}{macd.histogram.toFixed(2)}</span>
          </div>
          <span class="text-[12px] {cross === 'bullish_cross' ? 'text-bull-strong font-semibold' : cross === 'bearish_cross' ? 'text-danger font-semibold' : 'text-text-muted'}">
            {cross === 'bullish_cross' ? '⚡ Bull cross' : cross === 'bearish_cross' ? '⚡ Bear cross' : macd.histogram > 0 ? 'Bullish' : 'Bearish'}
          </span>
        </div>
      {:else}
        {@render emptyMetric('MACD', 'sm:min-w-[80px]', TIPS.macd)}
      {/if}
    {/if}

    {#if show('adx')}
      <!-- ADX — trend strength -->
      {#if data?.indicators?.adx != null}
        {@const adx = data.indicators.adx}
        {@const adxLabel = adx > 40 ? 'Strong' : adx > 25 ? 'Trending' : adx > 20 ? 'Emerging' : 'Ranging'}
        <!-- Trend strength is only "good" for the trend playbook — a strong downtrend
             also reads ADX 40. Elsewhere it's a neutral fact. -->
        {@const adxColor = view !== 'trend' ? 'text-text-secondary' : adx > 25 ? 'text-bull-strong' : adx > 20 ? 'text-warning' : 'text-text-muted'}
        {@const adxCssColor = view !== 'trend' ? '#cbd5e1' : adx > 25 ? '#22c55e' : adx > 20 ? '#f59e0b' : '#6b7280'}
        <div class="flex flex-col sm:min-w-[70px] cursor-default" use:tipAction={() => ({ ...TIPS.adx, current: { value: adx.toFixed(1), label: adxLabel, color: adxCssColor } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">ADX 14</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold {adxColor}">{adx.toFixed(1)}</span>
          </div>
          <span class="text-[12px] {adxColor}">{adxLabel}</span>
        </div>
      {:else}
        {@render emptyMetric('ADX 14', 'sm:min-w-[70px]', TIPS.adx)}
      {/if}
    {/if}

    {#if show('stoch')}
      <!-- Stochastic %K/%D -->
      {#if data?.indicators?.stochK != null}
        {@const k = data.indicators.stochK}
        {@const d = data.indicators.stochD}
        {@const cross = data.indicators.stochCross}
        {@const stochColor = k < 20 ? 'text-bull-strong' : k > 80 ? 'text-danger' : k < 35 ? 'text-warning' : 'text-text-primary'}
        {@const stochCssColor = k < 20 ? '#22c55e' : k > 80 ? '#ef4444' : k < 35 ? '#f59e0b' : '#f3f4f6'}
        {@const stochLabel = cross === 'bullish_cross' ? 'Bull cross' : cross === 'bearish_cross' ? 'Bear cross' : k < 20 ? 'Oversold' : k > 80 ? 'Overbought' : k < 35 ? 'Approaching' : 'Neutral'}
        <div class="flex flex-col sm:min-w-[80px] cursor-default" use:tipAction={() => ({ ...TIPS.stoch, current: { value: k.toFixed(1), label: stochLabel, color: stochCssColor } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">Stoch %K</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold {stochColor}">{k.toFixed(1)}</span>
            {#if d != null}
              <span class="text-[13px] text-text-muted">/ {d.toFixed(1)}</span>
            {/if}
          </div>
          <span class="text-[12px] {cross === 'bullish_cross' ? 'text-bull-strong font-semibold' : cross === 'bearish_cross' ? 'text-danger font-semibold' : stochColor}">
            {cross === 'bullish_cross' ? '⚡ Bull cross' : cross === 'bearish_cross' ? '⚡ Bear cross' : k < 20 ? 'Oversold' : k > 80 ? 'Overbought' : k < 35 ? 'Mild OS' : 'Neutral'}
          </span>
        </div>
      {:else}
        {@render emptyMetric('Stoch %K', 'sm:min-w-[80px]', TIPS.stoch)}
      {/if}
    {/if}

    {#if show('tfs')}
      <!-- T/F/S sub-scores + regime weights -->
      {#if score.score != null}
        {@const wT = Math.round((score.weights?.tech ?? 0.35) * 100)}
        {@const wF = Math.round((score.weights?.fund ?? 0.55) * 100)}
        {@const wS = Math.round((score.weights?.sent ?? 0.10) * 100)}
        {@const isRegime = score.regimeNote != null}
        <div class="flex flex-col sm:min-w-[120px] cursor-default" use:tipAction={TIPS.tfsScore}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">T / F / S</span>
          <div class="flex items-center gap-2 mt-1">
            {#each [['T', score.technical, wT], ['F', score.fundamental, wF], ['S', score.sentiment, wS]] as [lbl, val, wt]}
              {#if val !== null}
                <div class="flex flex-col items-center gap-0.5" title="{lbl === 'T' ? 'Technical' : lbl === 'F' ? 'Fundamental' : 'Sentiment'}: {val} (weight {wt}%)">
                  <span class="text-[12px] text-text-muted">{lbl}</span>
                  <div class="w-6 h-8 bg-surface-600 rounded-sm overflow-hidden flex flex-col-reverse">
                    <div class="w-full rounded-sm {val >= 60 ? 'bg-bull-strong' : val >= 40 ? 'bg-neutral' : 'bg-bear-strong'}" style="height:{val}%"></div>
                  </div>
                  <span class="text-[12px] font-mono {isRegime ? 'text-warning' : 'text-text-muted'}">{wt}%</span>
                </div>
              {/if}
            {/each}
          </div>
        </div>
      {/if}
    {/if}

    {#if show('conviction')}
      <!-- Conviction — signal agreement score -->
      {#if score.conviction != null}
        {@const convColor = score.convictionLabel === 'HIGH' ? 'text-bull-strong' : score.convictionLabel === 'MODERATE' ? 'text-warning' : score.convictionLabel === 'MIXED' ? 'text-danger' : 'text-text-muted'}
        {@const convCssColor = score.convictionLabel === 'HIGH' ? '#22c55e' : score.convictionLabel === 'MODERATE' ? '#f59e0b' : score.convictionLabel === 'MIXED' ? '#ef4444' : '#6b7280'}
        <div class="flex flex-col sm:min-w-[80px] cursor-default" use:tipAction={() => ({ ...TIPS.conviction, current: { value: score.conviction + '%', label: score.convictionLabel, color: convCssColor } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">Conviction</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold {convColor}">{score.conviction}%</span>
          </div>
          <span class="text-[12px] {convColor}">{score.convictionLabel}</span>
        </div>
      {/if}
    {/if}

    {#if show('scorez')}
      <!-- Score z-score vs 90-day history -->
      {#if scoreZ != null}
        {@const szColor = scoreZ > 1.5 ? 'text-bull-strong' : scoreZ < -1.5 ? 'text-bear-strong' : 'text-text-muted'}
        {@const szCssColor = scoreZ > 1.5 ? '#22c55e' : scoreZ < -1.5 ? '#ef4444' : '#6b7280'}
        {@const szLabel = scoreZ > 2 ? 'Extended' : scoreZ < -2 ? 'Depressed' : scoreZ > 1 ? 'Above avg' : scoreZ < -1 ? 'Below avg' : 'In range'}
        <div class="flex flex-col sm:min-w-[60px] cursor-default" use:tipAction={() => ({ ...TIPS.scoreZ, current: { value: (scoreZ >= 0 ? '+' : '') + scoreZ.toFixed(1), label: szLabel, color: szCssColor } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">Score Z</span>
          <span class="text-[13px] sm:text-sm font-mono font-semibold mt-0.5 {szColor}">{scoreZ >= 0 ? '+' : ''}{scoreZ.toFixed(1)}</span>
          <span class="text-[12px] {szColor}">{szLabel}</span>
        </div>
      {/if}
    {/if}

    {#if show('wtrend')}
      <!-- Weekly trend (multi-timeframe) -->
      {#if weekly}
        {@const trendColor = weekly.trend === 'up' ? 'text-bull-strong' : weekly.trend === 'down' ? 'text-bear-strong' : 'text-text-muted'}
        {@const trendIcon = weekly.trend === 'up' ? '↑' : weekly.trend === 'down' ? '↓' : '→'}
        {@const wTrendCssColor = weekly.trend === 'up' ? '#22c55e' : weekly.trend === 'down' ? '#ef4444' : '#6b7280'}
        <div class="flex flex-col sm:min-w-[80px] cursor-default" use:tipAction={() => ({ ...TIPS.weeklyTrend, current: { value: weekly.trend.toUpperCase(), label: weekly.trend === 'up' ? 'Uptrend' : weekly.trend === 'down' ? 'Downtrend' : 'Neutral', color: wTrendCssColor } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">W.Trend</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold {trendColor}">{trendIcon} {weekly.trend.toUpperCase()}</span>
          </div>
          <div class="flex flex-col gap-0.5 mt-0.5">
            {#if weekly.rsi !== null}
              <span class="text-[12px] text-text-muted">W.RSI {weekly.rsi}</span>
            {/if}
            {#if weekly.ema10 !== null && price}
              {@const aboveW = price > weekly.ema10}
              <span class="text-[12px] {aboveW ? 'text-bull-strong' : 'text-bear-strong'}" title="Weekly EMA10: ${weekly.ema10.toFixed(2)}">
                {aboveW ? '▲' : '▼'} W.EMA10
              </span>
            {/if}
            {#if weekly.macd !== null}
              <span class="text-[12px] {weekly.macd.histogram > 0 ? 'text-bull-strong' : 'text-bear-strong'}">
                W.MACD {weekly.macd.histogram > 0 ? 'bull' : 'bear'}
              </span>
            {/if}
          </div>
        </div>
      {:else}
        {@render emptyMetric('W.Trend', 'sm:min-w-[80px]', TIPS.weeklyTrend)}
      {/if}
    {/if}

    {#if show('pullback')}
      <!-- Weekly Pullback setup (leading) -->
      {#if setups}
        {@const su = setups.pullback}
        <div class="flex flex-col sm:min-w-[95px] cursor-default" use:tipAction={() => ({ ...TIPS.setupPullback, current: { value: su.score.toFixed(1) + '/10', label: readinessLabel(su.readiness), color: readinessColor(su.readiness) } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">Pullback</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold" style="color:{readinessColor(su.readiness)}">{su.score.toFixed(1)}</span>
            <span class="text-[12px]" style="color:{readinessColor(su.readiness)}">{readinessLabel(su.readiness)}</span>
          </div>
          <span class="text-[12px] text-text-muted">{su.label}{su.etaWeeks ? ` · ~${su.etaWeeks}w` : ''}</span>
        </div>
      {/if}
    {/if}

    {#if show('momentum')}
      <!-- Weekly Momentum setup (leading) -->
      {#if setups}
        {@const sm = setups.momentum}
        <div class="flex flex-col sm:min-w-[95px] cursor-default" use:tipAction={() => ({ ...TIPS.setupMomentum, current: { value: sm.score.toFixed(1) + '/10', label: readinessLabel(sm.readiness), color: readinessColor(sm.readiness) } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">Momentum</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold" style="color:{readinessColor(sm.readiness)}">{sm.score.toFixed(1)}</span>
            <span class="text-[12px]" style="color:{readinessColor(sm.readiness)}">{readinessLabel(sm.readiness)}</span>
          </div>
          <span class="text-[12px] text-text-muted">{sm.label}{sm.etaWeeks ? ` · ~${sm.etaWeeks}w` : ''}</span>
        </div>
      {/if}
    {/if}

    {#if show('rs')}
      <!-- Relative Strength vs SPY (1M / 3M) -->
      {#if rs && (rs.rs1m !== null || rs.rs3m !== null)}
        {@const rsColor = (v) => v == null ? 'text-text-muted' : v > 0 ? 'text-bull-strong' : 'text-bear-strong'}
        {@const rsFmt = (v) => v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(1) + '%'}
        {@const rsCss = (rs.rs1m ?? rs.rs3m ?? 0) >= 0 ? '#22c55e' : '#ef4444'}
        <div class="flex flex-col sm:min-w-[95px] cursor-default" use:tipAction={() => ({ ...TIPS.relativeStrength, current: { value: rsFmt(rs.rs1m), label: (rs.rs1m ?? 0) > 0 ? 'Outperforming' : 'Underperforming', color: rsCss } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">RS vs SPY</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold {rsColor(rs.rs1m)}">{rsFmt(rs.rs1m)}</span>
            <span class="text-[12px] text-text-muted">1M</span>
          </div>
          <span class="text-[12px] {rsColor(rs.rs3m)}">{rsFmt(rs.rs3m)} 3M</span>
        </div>
      {/if}
    {/if}

    {#if show('avwap')}
      <!-- AVWAP — price vs anchored VWAP (swing-low cost basis) -->
      {#if anchors?.avwap}
        {@const av = anchors.avwap}
        {@const avColor = av.reclaimed ? 'text-bull-strong' : 'text-bear-strong'}
        <div class="flex flex-col sm:min-w-[95px] cursor-default" use:tipAction={() => ({ ...TIPS.avwap, current: { value: (av.pctFromPrice >= 0 ? '+' : '') + av.pctFromPrice.toFixed(1) + '%', label: av.reclaimed ? 'Reclaimed' : 'Below', color: av.reclaimed ? '#22c55e' : '#ef4444' } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">AVWAP</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold {avColor}">{(av.pctFromPrice >= 0 ? '+' : '') + av.pctFromPrice.toFixed(1)}%</span>
          </div>
          <span class="text-[12px] {avColor}">{av.reclaimed ? 'reclaimed' : 'below'}</span>
        </div>
      {/if}
    {/if}

    {#if show('poc')}
      <!-- POC — point of control + value-area position -->
      {#if anchors?.poc}
        {@const pc = anchors.poc}
        {@const vaLabel = pc.position === 'above' ? 'upper VA' : pc.position === 'below' ? 'lower VA' : 'in VA'}
        <div class="flex flex-col sm:min-w-[95px] cursor-default" use:tipAction={() => ({ ...TIPS.poc, current: { value: `$${pc.pocPrice.toFixed(2)}`, label: vaLabel, color: pc.position === 'above' ? '#f59e0b' : pc.position === 'below' ? '#22c55e' : '#9ca3af' } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">POC</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold text-text-secondary">${pc.pocPrice.toFixed(2)}</span>
          </div>
          <span class="text-[12px] text-text-muted">{vaLabel}</span>
        </div>
      {/if}
    {/if}

    {#if show('roc')}
      <!-- Rate of Change (20d / 60d) — momentum acceleration -->
      {#if data?.indicators?.roc20 != null || data?.indicators?.roc60 != null}
        {@const roc20 = data.indicators.roc20}
        {@const roc60 = data.indicators.roc60}
        {@const rocColor = (v) => v == null ? 'text-text-muted' : v > 0 ? 'text-bull-strong' : 'text-bear-strong'}
        {@const rocFmt = (v) => v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(1) + '%'}
        {@const accelerating = roc20 != null && roc60 != null && roc20 > roc60}
        <div class="flex flex-col sm:min-w-[90px] cursor-default" use:tipAction={() => ({ ...TIPS.roc, current: { value: rocFmt(roc20), label: accelerating ? 'Accelerating' : 'Decelerating', color: accelerating ? '#22c55e' : '#9ca3af' } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">ROC</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold {rocColor(roc20)}">{rocFmt(roc20)}</span>
            <span class="text-[12px] text-text-muted">20d</span>
          </div>
          <span class="text-[12px] {rocColor(roc60)}">{rocFmt(roc60)} 60d</span>
        </div>
      {/if}
    {/if}

    {#if show('obv')}
      <!-- OBV — accumulation/distribution from candle volume -->
      {#if data?.indicators?.obv != null}
        {@const obv = data.indicators.obv}
        {@const trend = obv.trend}
        {@const obvColor = trend === 'rising' ? 'text-bull-strong' : trend === 'falling' ? 'text-bear-strong' : 'text-text-muted'}
        {@const obvCssColor = trend === 'rising' ? '#22c55e' : trend === 'falling' ? '#ef4444' : '#9ca3af'}
        {@const obvLabel = trend === 'rising' ? 'Accumulation' : trend === 'falling' ? 'Distribution' : 'Neutral'}
        <div class="flex flex-col sm:min-w-[90px] cursor-default" use:tipAction={() => ({ ...TIPS.obv, current: { value: obvLabel, label: obvLabel, color: obvCssColor } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">OBV</span>
          <span class="text-sm font-semibold mt-0.5 {obvColor}">{obvLabel}</span>
          <span class="text-[12px] {obvColor}">{trend === 'rising' ? '▲' : trend === 'falling' ? '▼' : '→'} trend</span>
        </div>
      {/if}
    {/if}

    {#if show('support')}
      <!-- Swing-low support levels — last 3 significant pivot lows -->
      {#if data?.indicators?.swingLows?.length}
        {@const levels = data.indicators.swingLows}
        {@const labels = ['S1', 'S2', 'S3']}
        {@const pctAbove = (p) => price ? Math.round((price - p) / p * 100 * 10) / 10 : null}
        <div class="flex flex-col sm:min-w-[90px] cursor-default" use:tipAction={() => ({ ...TIPS.swingLows, current: { value: `$${levels[0].price}`, label: price && levels[0].price > price ? 'Broken — price is below it' : 'Most recent support', color: price && levels[0].price > price ? '#ef4444' : '#22c55e' } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">Support</span>
          <div class="flex flex-col gap-0.5 mt-0.5">
            {#each levels as lvl, i}
              {@const pct = pctAbove(lvl.price)}
              <div class="flex items-baseline gap-1">
                <span class="text-[13px] text-text-muted font-mono w-[14px]">{labels[i]}</span>
                <span class="text-[12px] font-mono text-text-primary">${lvl.price}</span>
                {#if pct !== null}
                  <span class="text-[13px] {pct < 0 ? 'text-danger' : pct < 3 ? 'text-warning' : 'text-text-muted'}">{pct < 0 ? `${pct}% broken` : `+${pct}%`}</span>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      {/if}
    {/if}

    {#if show('volume')}
      <!-- Volume ratio — from TwelveData live quote -->
      {#if tdQuote?.volume && tdQuote?.avgVolume}
        {@const ratio = tdQuote.volumeRatio}
        {@const volColor = ratio >= 2 ? 'text-bull-strong' : ratio >= 1.5 ? 'text-warning' : ratio <= 0.4 ? 'text-text-muted' : 'text-text-primary'}
        {@const volCssColor = ratio >= 2 ? '#22c55e' : ratio >= 1.5 ? '#f59e0b' : '#9ca3af'}
        {@const volLabel = ratio >= 2 ? 'Surge' : ratio >= 1.5 ? 'Above avg' : ratio <= 0.5 ? 'Very low' : 'Normal'}
        <div class="flex flex-col sm:min-w-[90px] cursor-default" use:tipAction={() => ({ ...TIPS.volume, current: { value: ratio.toFixed(2) + '×', label: volLabel, color: volCssColor } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">Volume</span>
          <div class="flex items-baseline gap-1 mt-0.5">
            <span class="text-[13px] sm:text-sm font-mono font-semibold {volColor}">{fmtVol(tdQuote.volume)}</span>
          </div>
          <span class="text-[12px] {volColor}">
            {ratio !== null ? ratio.toFixed(2) + '× avg' : ''}
            {ratio >= 2 ? ' 🔥' : ratio <= 0.4 ? ' low' : ''}
          </span>
        </div>
      {:else}
        {@render emptyMetric('Volume', 'sm:min-w-[90px]', TIPS.volume)}
      {/if}
    {/if}

    {#if show('bb')}
      <!-- BB position — from TwelveData if available -->
      {#if data?.indicators?.bb != null && price}
        {@const bb = data.indicators.bb}
        {@const bbPct = ((price - bb.lower) / (bb.upper - bb.lower) * 100)}
        {@const bbColor = bbPct < 15 ? 'text-bull-strong' : bbPct > 85 ? 'text-danger' : 'text-text-primary'}
        {@const bbCssColor = bbPct < 15 ? '#22c55e' : bbPct > 85 ? '#ef4444' : '#9ca3af'}
        {@const bbLabel = bbPct < 15 ? 'Near lower' : bbPct > 85 ? 'Near upper' : 'Mid-band'}
        <div class="flex flex-col sm:min-w-[100px] cursor-default" use:tipAction={() => ({ ...TIPS.bb, current: { value: bbPct.toFixed(0) + '%', label: bbLabel, color: bbCssColor } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">BB Position</span>
          <div class="flex items-center gap-1.5 mt-1.5">
            <div class="flex-1 relative h-1 bg-surface-600 rounded-full min-w-[60px]">
              <div class="absolute h-2.5 w-0.5 rounded-full -top-[3px] {bbColor === 'text-bull-strong' ? 'bg-bull-strong' : bbColor === 'text-danger' ? 'bg-danger' : 'bg-text-secondary'}" style="left: {Math.max(0, Math.min(100, bbPct))}%"></div>
            </div>
            <span class="text-[13px] font-mono {bbColor}">{bbPct.toFixed(0)}%</span>
          </div>
          <span class="text-[12px] {bbColor}">{bbPct < 15 ? 'Near lower band' : bbPct > 85 ? 'Near upper band' : 'Mid-band'}</span>
        </div>
      {:else}
        <div class="flex flex-col sm:min-w-[100px] cursor-default" use:tipAction={TIPS.bb}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">BB Position</span>
          <div class="flex items-center gap-1.5 mt-1.5">
            <div class="flex-1 h-1 bg-surface-600 rounded-full min-w-[60px]"></div>
            <span class="text-[13px] font-mono text-text-muted">—</span>
          </div>
          <span class="text-[12px] text-text-muted">—</span>
        </div>
      {/if}
    {/if}

    {#if show('confluence')}
      <!-- Oversold confluence — RSI < 35 AND price at lower BB -->
      {#if data?.indicators?.oversoldConfluence}
        <div class="flex flex-col sm:min-w-[90px] cursor-default" use:tipAction={() => ({ ...TIPS.oversoldConfluence, current: { value: 'Active', label: 'High-conviction oversold', color: '#22c55e' } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">Confluence</span>
          <span class="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[12px] font-semibold bg-bull-strong/15 text-bull-strong w-fit">OVERSOLD</span>
          <span class="text-[12px] text-bull-strong">RSI + lower BB</span>
        </div>
      {/if}
    {/if}

    {#if show('range52w')}
      <!-- 52-week range bar -->
      {#if pos52w() !== null}
        {@const p52 = pos52w()}
        <div class="flex flex-col sm:min-w-[120px] cursor-default" use:tipAction={() => ({ ...TIPS.range52w, current: { value: p52.toFixed(0) + '%', label: p52 > 80 ? 'Near high' : p52 < 20 ? 'Near low' : 'Mid-range', color: p52 > 80 ? '#22c55e' : p52 < 20 ? '#ef4444' : '#9ca3af' } })}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">52W Range</span>
          <div class="flex items-center gap-1.5 mt-1.5">
            <span class="text-[13px] text-text-muted font-mono">${m['52WeekLow']?.toFixed(0)}</span>
            <div class="flex-1 relative h-1 bg-surface-600 rounded-full min-w-[60px]">
              <div class="absolute h-2.5 w-0.5 bg-text-primary rounded-full -top-[3px]" style="left: {pos52w()}%"></div>
            </div>
            <span class="text-[13px] text-text-muted font-mono">${m['52WeekHigh']?.toFixed(0)}</span>
          </div>
        </div>
      {:else}
        <div class="flex flex-col sm:min-w-[120px] cursor-default" use:tipAction={TIPS.range52w}>
          <span class="text-[12px] sm:text-[13px] text-text-muted uppercase tracking-wider">52W Range</span>
          <div class="flex items-center gap-1.5 mt-1.5">
            <span class="text-[13px] text-text-muted font-mono">—</span>
            <div class="flex-1 h-1 bg-surface-600 rounded-full min-w-[60px]"></div>
            <span class="text-[13px] text-text-muted font-mono">—</span>
          </div>
        </div>
      {/if}
    {/if}

  </div>
</div>

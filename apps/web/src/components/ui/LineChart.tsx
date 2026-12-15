'use client';

import { useState, useId, useMemo, useLayoutEffect, useRef } from 'react';
import { chartTokens, chartTooltipClass } from '@/lib/chart-theme';
import { ChartA11yFrame } from '@/components/ui/ChartA11yFrame';
import { useChartKeyboardNav } from '@/components/ui/useChartKeyboardNav';
import { formatCompactCurrency } from '@/lib/format';
import { clsx } from 'clsx';

function formatCurrencyLabel(n: number): string {
  return formatCompactCurrency(n);
}

/** Draw exactly through the measured points; a curve must not invent a peak or a dip. */
export function getLinePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(' ');
}

/** Round the top of a zero-based four-row axis up to readable, evenly spaced ticks. */
export function niceCeiling(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const roughStep = value / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const scaled = roughStep / magnitude;
  const steps =
    value < 100 && Number.isInteger(value) ? [1, 2, 3, 4, 5, 10] : [1, 1.25, 1.5, 2, 2.5, 4, 5, 10];
  const step = (steps.find((candidate) => scaled <= candidate) ?? 10) * magnitude;
  return step * 4;
}

/**
 * Where a y-axis tick's ink starts, in viewBox units. The gridline begins at the gutter
 * `axisGutter` returns, and the two are one pair: a label drawn further right than this
 * eats its own gap (Jay, 3 Dec 2026: "the 12 label overlaps the divider line").
 */
export const AXIS_LABEL_X = 6;

/**
 * Headroom reserved above the top gridline (L-93): at fontSize 11 the top
 * tick's glyphs rise ~9 units above their baseline, so a plot starting at
 * y=0 clips the label ink (and a max-value point's stroke) at the viewBox
 * top — seen on the Collection trend ₹50K label in both themes.
 */
export const CHART_TOP_PAD = 12;

/**
 * The measured width a y-axis needs: its widest label, the x it is drawn from, and the visual
 * gap to the plot, never below the floor an empty axis still needs. Summing all three is what
 * keeps the label and the gridline from drifting apart; 8 alone left 4.8px of ink under "12".
 */
export function axisGutter(
  labels: readonly string[],
  measure: (text: string) => number,
  gap = 8,
  min = 24,
): number {
  const widest = labels.reduce((m, l) => Math.max(m, measure(l)), 0);
  return Math.max(min, Math.ceil(AXIS_LABEL_X + widest + gap));
}

function measureSvgAxisGutter(labels: readonly string[]): number {
  const svgns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgns, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.style.visibility = 'hidden';
  svg.style.pointerEvents = 'none';
  svg.style.width = '0';
  svg.style.height = '0';
  const text = document.createElementNS(svgns, 'text');
  text.setAttribute('font-family', 'var(--font-mono, monospace)');
  text.setAttribute('font-size', '11');
  text.setAttribute('font-weight', '500');
  svg.appendChild(text);
  document.body.appendChild(svg);
  try {
    return axisGutter(labels, (label) => {
      text.textContent = label;
      return text.getComputedTextLength();
    });
  } finally {
    svg.remove();
  }
}

export interface LineChartSeries {
  key: string;
  color: string;
  label: string;
}

export interface LineChartProps {
  data: Array<Record<string, number>>;
  labels: string[];
  lines: LineChartSeries[];
  /** Accessible chart name announced to screen readers (WCAG 1.1.1). */
  title?: string;
  /** Optional concise summary linked via aria-describedby. */
  summary?: string;
  height?: number | 'fill';
  showGrid?: boolean;
  isCurrency?: boolean;
  /** Series legend under the plot (token-colored swatches). */
  showLegend?: boolean;
  /** Show subtle area gradient fill underneath curves */
  showAreaFill?: boolean;
}

/**
 * Measured theme-aware trend chart.
 * Features exact point-to-point lines, gradient glow area fills,
 * interactive cursor and keyboard-tracking crosshair, and rich dynamic tooltips.
 */
export function LineChart({
  data,
  labels,
  lines,
  title = 'Trend chart',
  summary,
  height = 220,
  showGrid = true,
  isCurrency = false,
  showLegend = true,
  showAreaFill = true,
}: LineChartProps) {
  const uid = useId().replace(/:/g, '');
  const {
    activeIndex,
    tooltipOpen,
    getItemProps,
    onPlotMouseLeave,
    onTooltipMouseEnter,
    onTooltipMouseLeave,
  } = useChartKeyboardNav(data.length);

  const baselineH = 26;
  const rightPad = 12;
  const fillHeight = height === 'fill';
  const fixedHeight = typeof height === 'number' ? height : 220;
  const plotRef = useRef<HTMLDivElement | null>(null);
  const [plotSize, setPlotSize] = useState({ width: 600, height: fixedHeight + baselineH });

  useLayoutEffect(() => {
    const element = plotRef.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      if (width <= 0) return;
      setPlotSize((current) => {
        const nextHeight = fillHeight && height > 0 ? height : current.height;
        if (current.width === width && current.height === nextHeight) return current;
        return { width, height: nextHeight };
      });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fillHeight]);

  const width = plotSize.width;
  const chartAreaH = Math.max(
    80,
    (fillHeight ? plotSize.height : fixedHeight + baselineH) - baselineH,
  );
  const [leftPad, setLeftPad] = useState(24);

  const allValues = useMemo(
    () => data.flatMap((d) => lines.map((l) => d[l.key] ?? 0)),
    [data, lines],
  );

  const maxVal = niceCeiling(Math.max(...allValues, 1));
  const minVal = 0;
  const range = maxVal - minVal || 1;

  const maxVisibleLabels = 7;
  const labelInterval =
    data.length <= maxVisibleLabels ? 1 : Math.ceil(data.length / maxVisibleLabels);

  const gridCount = 4;
  const plotSpan = Math.max(1, chartAreaH - CHART_TOP_PAD);
  const gridRows = Array.from({ length: gridCount + 1 }, (_, i) => {
    const y = CHART_TOP_PAD + plotSpan * (1 - i / gridCount);
    const rawVal = minVal + range * (i / gridCount);
    return { y, value: rawVal };
  });

  const formatVal = (v: number) =>
    isCurrency ? formatCurrencyLabel(v) : String(Math.round(v * 100) / 100);

  const tickSignature = gridRows.map((row) => formatVal(row.value)).join('|');

  useLayoutEffect(() => {
    let cancelled = false;
    const updateGutter = () => {
      if (cancelled) return;
      const next = measureSvgAxisGutter(tickSignature.split('|'));
      setLeftPad((current) => (current === next ? current : next));
    };
    queueMicrotask(updateGutter);
    if (typeof document.fonts?.ready?.then === 'function') {
      document.fonts.ready.then(updateGutter);
    }
    return () => {
      cancelled = true;
    };
  }, [tickSignature]);

  const innerW = Math.max(1, width - leftPad - rightPad);

  // Legend swatches
  const legend = showLegend && lines.length > 0 && (
    <div className="mt-3.5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
      {lines.map((line) => (
        <div key={line.key} className="text-12 flex items-center gap-2 font-semibold">
          <span
            className="h-2 w-2 shrink-0 rounded-full shadow-[var(--shadow-xs)]"
            style={{ backgroundColor: line.color || chartTokens.brand }}
            aria-hidden="true"
          />
          <span className="text-(--color-text-secondary)">{line.label}</span>
        </div>
      ))}
    </div>
  );

  // ── Measured Area/Line Mode ────────────────────────────
  const xForIndex = (index: number) =>
    data.length <= 1 ? leftPad + innerW / 2 : leftPad + (index / (data.length - 1)) * innerW;

  const pointsFor = (key: string) =>
    data.map((d, i) => {
      const x = xForIndex(i);
      const val = d[key] ?? 0;
      const y = CHART_TOP_PAD + plotSpan * (1 - (val - minVal) / range);
      return { x, y, val };
    });

  const seriesData = lines.map((line) => {
    const pts = pointsFor(line.key);
    const curveD = getLinePath(pts);
    const areaD =
      pts.length > 1
        ? `${curveD} L ${pts[pts.length - 1].x} ${chartAreaH} L ${pts[0].x} ${chartAreaH} Z`
        : '';
    return { ...line, pts, curveD, areaD };
  });

  const activeX = activeIndex !== null ? xForIndex(activeIndex) : null;

  const pointReadout = (index: number) => {
    const pointLabel = labels[index] ?? `Point ${index + 1}`;
    const row = data[index];
    if (!row) return pointLabel;
    const parts = lines.map((line) => `${line.label} ${formatVal(row[line.key] ?? 0)}`);
    return `${pointLabel}: ${parts.join(', ')}`;
  };

  const tableColumns = lines.map((line) => ({ key: line.key, label: line.label }));
  const tableRows = data.map((row, index) => {
    const values: Record<string, string> = {};
    for (const line of lines) {
      values[line.key] = formatVal(row[line.key] ?? 0);
    }
    return { label: labels[index] ?? String(index + 1), values };
  });

  const liveAnnouncement = activeIndex !== null ? pointReadout(activeIndex) : '';

  return (
    <ChartA11yFrame
      title={title}
      summary={summary}
      columns={tableColumns}
      rows={tableRows}
      announcement={liveAnnouncement}
      className={clsx('w-full', fillHeight && 'flex min-h-0 flex-1 flex-col')}
    >
      <div className={clsx(fillHeight && 'flex min-h-0 flex-1 flex-col')}>
        {/* Chart Surface: its left edge is the card's left edge; tick labels overlay inside it. */}
        <div
          ref={plotRef}
          className={clsx('relative w-full', fillHeight && 'min-h-0 flex-1')}
          style={fillHeight ? undefined : { height: chartAreaH + baselineH }}
          onMouseLeave={onPlotMouseLeave}
        >
          <svg
            viewBox={`0 0 ${width} ${chartAreaH + baselineH}`}
            width={width}
            height={chartAreaH + baselineH}
            className="block overflow-hidden"
            role="img"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              {lines.map((line) => (
                <linearGradient
                  key={line.key}
                  id={`area-grad-${line.key}-${uid}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={line.color || chartTokens.brand}
                    stopOpacity={0.28}
                  />
                  <stop
                    offset="60%"
                    stopColor={line.color || chartTokens.brand}
                    stopOpacity={0.08}
                  />
                  <stop
                    offset="100%"
                    stopColor={line.color || chartTokens.brand}
                    stopOpacity={0.0}
                  />
                </linearGradient>
              ))}
            </defs>

            {/* Grid Lines */}
            {showGrid &&
              gridRows.map((gr, i) => (
                <line
                  key={i}
                  x1={leftPad}
                  x2={width - rightPad}
                  y1={gr.y}
                  y2={gr.y}
                  stroke={i === gridCount ? 'var(--chart-grid-strong)' : 'var(--chart-grid)'}
                  strokeDasharray={i === gridCount ? undefined : '3 3'}
                  strokeOpacity={i === gridCount ? 0.9 : 0.45}
                  vectorEffect="non-scaling-stroke"
                />
              ))}

            {/* Y-axis labels overlay the plot instead of pushing it right. */}
            {showGrid &&
              gridRows.map((gr, i) => (
                <text
                  key={`y-label-${i}`}
                  x={AXIS_LABEL_X}
                  y={Math.min(chartAreaH - 6, Math.max(7, gr.y))}
                  fill="var(--color-text-secondary)"
                  fontFamily="var(--font-mono, monospace)"
                  fontSize={11}
                  fontWeight={500}
                >
                  {formatVal(gr.value)}
                </text>
              ))}

            {/* Area Fills */}
            {showAreaFill &&
              seriesData.map((s) => (
                <path
                  key={`area-${s.key}`}
                  d={s.areaD}
                  fill={`url(#area-grad-${s.key}-${uid})`}
                  className="transition-opacity duration-300 motion-reduce:transition-none"
                />
              ))}

            {/* Measured trend lines */}
            {seriesData.map((s) => (
              <path
                key={`curve-${s.key}`}
                d={s.curveD}
                fill="none"
                stroke={s.color || chartTokens.brand}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}

            {/* Vertical Tracking Crosshair Line */}
            {activeX !== null && (
              <line
                x1={activeX}
                x2={activeX}
                y1={0}
                y2={chartAreaH}
                stroke="var(--color-text-secondary)"
                strokeDasharray="3 3"
                strokeOpacity={0.6}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            )}

            {/* Active Data Point Halo Circles */}
            {activeIndex !== null &&
              seriesData.map((s) => {
                const pt = s.pts[activeIndex];
                if (!pt) return null;
                return (
                  <g key={`point-${s.key}`}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={7}
                      fill={s.color || chartTokens.brand}
                      fillOpacity={0.25}
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={4}
                      fill={s.color || chartTokens.brand}
                      stroke="var(--color-card-bg)"
                      strokeWidth={2}
                    />
                  </g>
                );
              })}

            {/* X-axis labels sit at the same measured x positions as the points. */}
            {labels.map((label, index) =>
              index % labelInterval === 0 ? (
                <text
                  key={`x-label-${index}`}
                  x={xForIndex(index)}
                  y={chartAreaH + 17}
                  textAnchor={
                    index === 0 ? 'start' : index === labels.length - 1 ? 'end' : 'middle'
                  }
                  fill={
                    activeIndex === index
                      ? 'var(--color-text-primary)'
                      : 'var(--color-text-secondary)'
                  }
                  fontSize={11}
                  fontWeight={activeIndex === index ? 700 : 500}
                >
                  {label}
                </text>
              ) : null,
            )}
          </svg>

          {/* Interactive Keyboard & Pointer Column Scrubbers */}
          <div className="absolute inset-0 flex" style={{ height: chartAreaH }}>
            {data.map((_, i) => (
              <button
                key={i}
                type="button"
                data-line-point="true"
                aria-label={pointReadout(i)}
                className="h-full flex-1 cursor-crosshair rounded-(--radius-sm) border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--focus-ring-color)"
                {...getItemProps(i)}
              />
            ))}
          </div>

          {/* Floating Context-Aware Tooltip (hoverable & Escape-dismissible) */}
          {tooltipOpen && activeIndex !== null && data[activeIndex] && (
            <div
              className="pointer-events-auto absolute z-20 transition-all duration-75 motion-reduce:transition-none"
              style={{
                left: activeX ?? 0,
                top: 8,
                transform: `translateX(${activeIndex === 0 ? '0%' : activeIndex === data.length - 1 ? '-100%' : '-50%'})`,
              }}
              onMouseEnter={onTooltipMouseEnter}
              onMouseLeave={onTooltipMouseLeave}
            >
              <div
                role="tooltip"
                className={clsx(
                  chartTooltipClass,
                  'pointer-events-auto min-w-[130px] shadow-[var(--shadow-md)]',
                )}
              >
                <p className="text-11 mb-1.5 border-b border-(--chart-tooltip-text)/20 pb-1 font-bold text-(--chart-tooltip-text)">
                  {labels[activeIndex]}
                </p>
                <div className="space-y-1">
                  {lines.map((line) => {
                    const val = data[activeIndex]![line.key] ?? 0;
                    return (
                      <div
                        key={line.key}
                        className="text-11 flex items-center justify-between gap-3"
                      >
                        <span className="flex items-center gap-1.5 text-(--chart-tooltip-text) opacity-80">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: line.color || chartTokens.brand }}
                            aria-hidden="true"
                          />
                          {line.label}
                        </span>
                        <span className="font-mono font-bold text-(--chart-tooltip-text) tabular-nums">
                          {formatVal(val)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-10 mt-1.5 border-t border-(--chart-tooltip-text)/20 pt-1 text-(--chart-tooltip-text) opacity-75">
                  Esc to close
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {legend}
    </ChartA11yFrame>
  );
}

export default LineChart;

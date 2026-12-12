'use client';

import { clsx } from 'clsx';
import { chartTooltipClass } from '@/lib/chart-theme';
import { niceCeiling } from '@/components/ui/LineChart';
import { Sparkline } from '@/components/ui/Sparkline';
import { ChartA11yFrame } from '@/components/ui/ChartA11yFrame';
import { useChartKeyboardNav } from '@/components/ui/useChartKeyboardNav';

// ── The shape of a history ──────────────────────────────────────────────
//
// A line drawn through two points is a ramp between them, not a trend: the
// office read it as noise (Jay's direction pass, 5 Dec 2026). Three months or
// more get one bar a month; below that the panel keeps the number and puts the
// shape behind it as a sparkline, so a single month is never made into a chart.

export interface MonthBarSeries {
  key: string;
  /** A design token, never a raw colour: `var(--color-brand-500)`. */
  color: string;
  label: string;
}

export interface MonthBarChartProps {
  data: Array<Record<string, number>>;
  labels: string[];
  series: MonthBarSeries[];
  /** Accessible chart name announced to screen readers (WCAG 1.1.1). */
  title?: string;
  /** Optional concise summary linked via aria-describedby. */
  summary?: string;
  height?: number;
  isCurrency?: boolean;
}

export type MonthChartShape = 'bars' | 'sparkline' | 'flat';

/**
 * Three months or more get bars. Below three the number keeps a sparkline behind it. A history with
 * no value at all in any month is `flat`: a bar chart of zeros needs an axis made of zeros, and a
 * fabricated axis is worse than saying the figure out loud (the 2026-12-05 money panel drew ₹1 and
 * ₹0 gridlines over six empty bars).
 */
export function monthChartShape(months: number, hasValue = true): MonthChartShape {
  if (months < 3) return 'sparkline';
  return hasValue ? 'bars' : 'flat';
}

/**
 * A zero is information, not a hole: the number stays on the screen, and only
 * its ink changes. A zero month is never drawn in the series accent, and its
 * number is never body ink.
 */
export const ZERO_INK = 'text-(--color-text-muted)';
export const VALUED_INK = 'text-(--color-text-primary)';

export function monthValueInk(value: number): string {
  return value === 0 ? ZERO_INK : VALUED_INK;
}

export function formatMonthValue(value: number, isCurrency: boolean): string {
  if (!isCurrency) return String(Math.round(value * 100) / 100);
  if (value >= 1_00_000) return `₹${(value / 1_00_000).toFixed(1)}L`;
  if (value >= 1_000) return `₹${Math.round(value / 1_000)}K`;
  return `₹${Math.round(value)}`;
}

/**
 * A tick row is anchored by its bottom edge while its line and its label are centred inside
 * it, so the row has to drop by half its own height for that centre — the value's own point —
 * to land on the tick. Without it every label and every gridline sat 7.5px above the value it
 * names: the 100% line outside the plot, and a full bar short of it. A percentage, never a
 * pixel, so any label size still centres.
 */
export function tickRowOffset(tick: number, max: number): { bottom: string; transform: string } {
  const fraction = max > 0 ? tick / max : 0;
  return { bottom: `${fraction * 100}%`, transform: 'translateY(50%)' };
}

/**
 * MonthBarChart: one bar per month per series, a zero-based axis, and a value
 * row beneath so every month keeps its number. In our own code with the design
 * tokens; the structure follows Plausible (one graph, the figures beneath) and
 * Sentry (the number is never far from its shape), the look is ours.
 *
 * Three shapes, chosen from the months and the values: `bars`, `sparkline` for
 * fewer than three months, and `flat` when nothing at all was recorded, which
 * says the figure out loud instead of inventing an axis to draw zeros on.
 */
export function MonthBarChart({
  data,
  labels,
  series,
  title = 'Month bar chart',
  summary,
  height = 220,
  isCurrency = false,
}: MonthBarChartProps) {
  const {
    activeIndex,
    tooltipOpen,
    getItemProps,
    onPlotMouseLeave,
    onTooltipMouseEnter,
    onTooltipMouseLeave,
  } = useChartKeyboardNav(data.length);

  if (data.length === 0) return null;

  const hasValue = data.some((row) => series.some((s) => (row[s.key] ?? 0) > 0));
  const shape = monthChartShape(data.length, hasValue);
  const primary = series[0];

  const tableColumns = series.map((s) => ({ key: s.key, label: s.label }));
  const tableRows = data.map((row, index) => {
    const values: Record<string, string> = {};
    for (const s of series) {
      values[s.key] = formatMonthValue(row[s.key] ?? 0, isCurrency);
    }
    return { label: labels[index] ?? String(index + 1), values };
  });

  const monthReadout = (index: number) => {
    const monthName = labels[index] ?? `Month ${index + 1}`;
    const row = data[index];
    if (!row) return monthName;
    const parts = series.map((s) => `${s.label} ${formatMonthValue(row[s.key] ?? 0, isCurrency)}`);
    return `${monthName}: ${parts.join(', ')}`;
  };

  if (shape === 'flat') {
    const flatSummary = summary ?? `Nothing was recorded in the ${data.length} months shown.`;
    return (
      <ChartA11yFrame
        title={title}
        summary={flatSummary}
        columns={tableColumns}
        rows={tableRows}
        rowHeaderLabel="Month"
        chartShape="flat"
        className="flex min-h-50 flex-col justify-center gap-2"
      >
        <span
          data-zero="true"
          className={clsx('font-display text-3xl font-bold tracking-tight tabular-nums', ZERO_INK)}
        >
          {formatMonthValue(0, isCurrency)}
        </span>
        <p className="text-2xs max-w-[36ch] leading-relaxed font-medium text-(--color-text-muted)">
          Nothing was recorded in the {data.length} months shown.
        </p>
      </ChartA11yFrame>
    );
  }

  if (shape === 'sparkline') {
    const values = primary ? data.map((row) => row[primary.key] ?? 0) : [];
    const latest = values[values.length - 1] ?? 0;
    const latestLabel = labels[labels.length - 1] ?? '';
    const sparkSummary =
      summary ??
      `${primary?.label ?? 'Value'} over ${data.length} month${data.length === 1 ? '' : 's'}.`;
    return (
      <ChartA11yFrame
        title={title}
        summary={sparkSummary}
        columns={tableColumns}
        rows={tableRows}
        rowHeaderLabel="Month"
        chartShape="sparkline"
        className="flex min-h-40 flex-col justify-center gap-3"
      >
        <div className="flex items-baseline gap-3">
          <span
            className={clsx(
              'font-display text-3xl font-bold tracking-tight tabular-nums',
              monthValueInk(latest),
            )}
          >
            {formatMonthValue(latest, isCurrency)}
          </span>
          <span className="text-11 font-semibold text-(--color-text-muted)">{latestLabel}</span>
        </div>
        {/* The series' own token, not a hardcoded brand: Sparkline keeps its
            trend tinting only for the brand colour and draws any other token
            literally, so a dues or danger series reads in its own ink. */}
        <Sparkline
          data={values}
          width="100%"
          height={44}
          color={primary?.color ?? 'var(--color-brand-500)'}
          label={title}
          formatValue={(v) => formatMonthValue(v, isCurrency)}
          className="w-full"
        />
        <p className="text-2xs font-medium text-(--color-text-muted)">
          {primary?.label ?? 'Value'} over {data.length} month{data.length === 1 ? '' : 's'}.
        </p>
      </ChartA11yFrame>
    );
  }

  const max = niceCeiling(
    Math.max(1, ...data.flatMap((row) => series.map((s) => row[s.key] ?? 0))),
  );
  const ticks = [0, 1, 2, 3, 4].map((step) => (step / 4) * max);
  const liveAnnouncement = activeIndex !== null ? monthReadout(activeIndex) : '';

  return (
    <ChartA11yFrame
      title={title}
      summary={summary}
      columns={tableColumns}
      rows={tableRows}
      rowHeaderLabel="Month"
      announcement={liveAnnouncement}
      chartShape="bars"
      className="w-full pt-2"
    >
      <div className="relative" style={{ height }} onMouseLeave={onPlotMouseLeave}>
        {/* The zero-based axis: four rows and their ₹/count labels. */}
        {ticks.map((tick) => (
          <div
            key={tick}
            className="absolute inset-x-0 flex items-center gap-2"
            style={tickRowOffset(tick, max)}
            aria-hidden="true"
          >
            <span className="text-10 w-12 shrink-0 text-right font-mono font-medium text-(--color-text-muted) tabular-nums">
              {formatMonthValue(tick, isCurrency)}
            </span>
            <span className="h-px flex-1 bg-(--chart-grid)" />
          </div>
        ))}

        {/* The bars: a zero month keeps a neutral stub, never a line in the accent. */}
        <div className="absolute inset-y-0 right-0 left-14 flex items-end">
          {data.map((row, index) => (
            <button
              key={labels[index] ?? index}
              type="button"
              data-month-bar="true"
              aria-label={monthReadout(index)}
              className="flex h-full flex-1 cursor-pointer items-end justify-center gap-1 rounded-t-(--radius-sm) border-0 bg-transparent p-0 focus-visible:bg-(--color-field-bg-hover)/40 focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none"
              {...getItemProps(index)}
            >
              {series.map((s) => {
                const value = row[s.key] ?? 0;
                if (value === 0) {
                  return (
                    <span
                      key={s.key}
                      data-zero-bar="true"
                      aria-hidden="true"
                      className="w-3 shrink-0 rounded-t-(--chart-bar-radius) bg-(--chart-track)"
                      style={{ height: 3 }}
                    />
                  );
                }
                return (
                  <span
                    key={s.key}
                    aria-hidden="true"
                    className={clsx(
                      'w-3 shrink-0 rounded-t-(--chart-bar-radius) transition-[height] duration-(--transition-duration) motion-reduce:transition-none',
                      activeIndex === index && 'opacity-90',
                    )}
                    style={{
                      height: `${Math.max((value / max) * 100, 2)}%`,
                      backgroundColor: s.color,
                    }}
                  />
                );
              })}
            </button>
          ))}
        </div>

        {tooltipOpen && activeIndex !== null && data[activeIndex] && (
          <div
            className="pointer-events-auto absolute z-20 -translate-x-1/2"
            style={{
              left: `clamp(4.5rem, calc(3.5rem + (100% - 3.5rem) * ${(activeIndex + 0.5) / data.length}), calc(100% - 4.5rem))`,
              top: 4,
            }}
            onMouseEnter={onTooltipMouseEnter}
            onMouseLeave={onTooltipMouseLeave}
          >
            <div
              role="tooltip"
              className={clsx(
                chartTooltipClass,
                'pointer-events-auto min-w-36 shadow-(--shadow-md)',
              )}
            >
              <p className="text-11 mb-1.5 border-b border-(--chart-tooltip-text)/20 pb-1 font-bold text-(--chart-tooltip-text)">
                {labels[activeIndex]}
              </p>
              <div className="space-y-1">
                {series.map((s) => {
                  const value = data[activeIndex]![s.key] ?? 0;
                  return (
                    <div key={s.key} className="text-11 flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-(--chart-tooltip-text) opacity-80">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: s.color }}
                          aria-hidden="true"
                        />
                        {s.label}
                      </span>
                      <span
                        className={clsx(
                          'font-mono font-bold text-(--chart-tooltip-text) tabular-nums',
                          value === 0 && 'opacity-70',
                        )}
                      >
                        {formatMonthValue(value, isCurrency)}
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

      {/* Month ticks, aligned with the bar groups. */}
      <div className="mt-1 flex items-center gap-2">
        <span className="w-12 shrink-0" aria-hidden="true" />
        <div className="flex flex-1">
          {labels.map((label, index) => (
            <span
              key={`${label}-${index}`}
              className={clsx(
                'text-10 flex-1 text-center',
                activeIndex === index
                  ? 'font-bold text-(--color-text-primary)'
                  : 'font-medium text-(--color-text-secondary)',
              )}
            >
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* The figures beneath the graph: every month keeps its number, and a zero keeps it in grey. */}
      <div
        data-month-values="true"
        className="mt-3 space-y-1 border-t border-(--border-color)/60 pt-2"
      >
        <div className="text-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pb-1 font-semibold text-(--color-text-secondary)">
          {series.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: s.color }}
                aria-hidden="true"
              />
              {s.label}
            </span>
          ))}
        </div>
        {series.map((s) => (
          <div key={s.key} className="flex items-center gap-2">
            <span className="w-12 shrink-0" aria-hidden="true" />
            {data.map((row, index) => {
              const value = row[s.key] ?? 0;
              return (
                <span
                  key={`${s.key}-${labels[index] ?? index}`}
                  data-zero={value === 0 ? 'true' : undefined}
                  className={clsx(
                    'text-10 flex-1 text-center font-mono font-semibold tabular-nums',
                    monthValueInk(value),
                  )}
                >
                  {formatMonthValue(value, isCurrency)}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </ChartA11yFrame>
  );
}

export default MonthBarChart;

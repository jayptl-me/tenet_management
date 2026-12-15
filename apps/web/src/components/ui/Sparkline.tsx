'use client';

import { useId } from 'react';
import { clsx } from 'clsx';

export type SparklineDirection = 'up' | 'down' | 'flat';

/** Resolve the semantic trend direction from data points and optional override. */
export function resolveSparklineDirection(
  data: readonly number[],
  trend: 'up' | 'down' | 'auto' = 'auto',
): SparklineDirection {
  if (trend === 'up') return 'up';
  if (trend === 'down') return 'down';
  if (data.length < 2) return 'flat';
  const first = data[0];
  const last = data[data.length - 1];
  if (last > first) return 'up';
  if (last < first) return 'down';
  return 'flat';
}

function defaultFormatSparklineValue(value: number): string {
  return Number.isInteger(value)
    ? value.toLocaleString('en-IN')
    : String(Math.round(value * 100) / 100);
}

/**
 * Hand-drawn directional arrow glyph (24x24 viewBox, stroke-width 1.5, round caps, currentColor)
 * so sparkline trend direction never relies on color alone (WCAG 1.4.1).
 */
function TrendArrowIcon({ direction, color }: { direction: SparklineDirection; color: string }) {
  const path =
    direction === 'up'
      ? 'M12 19V5M6 11l6-6 6 6'
      : direction === 'down'
        ? 'M12 5v14M6 13l6 6 6-6'
        : 'M5 12h14M13 6l6 6-6 6';

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="h-3.5 w-3.5 shrink-0"
      style={{ color }}
    >
      <path d={path} />
    </svg>
  );
}

const DIRECTION_LABEL: Record<SparklineDirection, string> = {
  up: 'Up',
  down: 'Down',
  flat: 'Flat',
};

/**
 * Sparkline — lightweight SVG mini line chart with no axes.
 * Designed to be embedded inside StatCards, table cells, or badges.
 */
export function Sparkline({
  data,
  width = 80,
  height = 24,
  color = 'var(--color-brand-500)',
  strokeWidth = 1.5,
  showFill = true,
  fillOpacity = 0.15,
  className,
  trend = 'auto',
  label,
  formatValue = defaultFormatSparklineValue,
  showTrendBadge = true,
}: {
  data: number[];
  width?: number | string;
  height?: number;
  color?: string;
  strokeWidth?: number;
  showFill?: boolean;
  fillOpacity?: number;
  className?: string;
  /** Explicit trend override. Defaults to auto (downtrend renders danger). */
  trend?: 'up' | 'down' | 'auto';
  /** Optional subject name prefixed to the computed accessible label. */
  label?: string;
  /** Optional value formatter for the accessible start-to-end summary. */
  formatValue?: (value: number) => string;
  /** Show the non-color directional arrow cue beside the line (default true). */
  showTrendBadge?: boolean;
}) {
  const reactId = useId();
  const gradientId = `sparkline-grad-${reactId.replace(/:/g, '-')}`;
  const baseW = typeof width === 'number' ? width : 120;

  if (data.length < 2) {
    return (
      <svg width={width} height={height} className={className} aria-hidden="true" focusable="false">
        <line
          x1={0}
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="var(--chart-grid)"
          strokeWidth={1}
          strokeDasharray="2,2"
        />
      </svg>
    );
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const padX = 1;
  const usableW = baseW - padX * 2;
  const usableH = height - 4;
  const stepX = usableW / (data.length - 1);

  const getX = (i: number) => padX + i * stepX;
  const getY = (val: number) => 2 + usableH - ((val - min) / range) * usableH;

  const linePoints = data.map((val, i) => `${getX(i)},${getY(val)}`).join(' ');

  const lastPoint = data[data.length - 1];
  const firstPoint = data[0];
  const direction = resolveSparklineDirection(data, trend);
  const isDown = lastPoint < firstPoint;
  const autoTrendColor = isDown ? 'var(--color-danger-500)' : color;
  const resolvedTrendColor =
    trend === 'down' ? 'var(--color-danger-500)' : trend === 'up' ? color : autoTrendColor;
  const lineColor = color === 'var(--color-brand-500)' ? resolvedTrendColor : color;
  const fillColor = color === 'var(--color-brand-500)' ? resolvedTrendColor : color;

  const startText = formatValue(firstPoint);
  const endText = formatValue(lastPoint);
  const ariaLabel = label
    ? `${label}: trend ${direction} from ${startText} to ${endText}`
    : `Trend ${direction} from ${startText} to ${endText}`;

  // Fill area: line from leftmost point through all data points → bottom-right → bottom-left → close
  const fillPathD = [
    `M ${getX(0)},${getY(data[0])}`,
    ...data.slice(1).map((val, i) => `L ${getX(i + 1)},${getY(val)}`),
    `L ${getX(data.length - 1)},${height}`,
    `L ${getX(0)},${height}`,
    'Z',
  ].join(' ');

  const isFullWidth = width === '100%';

  return (
    <span
      data-sparkline-trend={direction}
      className={clsx(
        isFullWidth ? 'flex w-full items-center gap-2' : 'inline-flex items-center gap-2',
        className,
      )}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${baseW} ${height}`}
        className={clsx(isFullWidth && 'min-w-0 flex-1')}
        preserveAspectRatio="none"
        role="img"
        aria-label={ariaLabel}
      >
        {showFill && (
          <>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={fillColor} stopOpacity={fillOpacity} />
                <stop offset="100%" stopColor={fillColor} stopOpacity={0} />
              </linearGradient>
            </defs>
            <path d={fillPathD} fill={`url(#${gradientId})`} />
          </>
        )}
        <polyline
          points={linePoints}
          fill="none"
          stroke={lineColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={getX(data.length - 1)} cy={getY(lastPoint)} r={2} fill={lineColor} />
      </svg>
      {showTrendBadge && (
        <span
          aria-hidden="true"
          className="text-11 inline-flex shrink-0 items-center gap-1 rounded-(--radius-sm) border border-(--border-color) bg-(--color-card-bg) px-2 py-0.5 font-medium text-(--color-text-primary)"
        >
          <TrendArrowIcon direction={direction} color={lineColor} />
          <span>{DIRECTION_LABEL[direction]}</span>
        </span>
      )}
    </span>
  );
}

export default Sparkline;

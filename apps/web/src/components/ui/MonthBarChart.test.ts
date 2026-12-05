/**
 * The dashboard's history panels are a bar a month, not a line through two points.
 *
 * The picture review of 2026-12-05 scored the Dashboard 5/10 for taste and named one cause:
 * the resident history was a line drawn through what was effectively two points, which reads as
 * noise. Jay's direction: a bar per month when there are three or more months, otherwise the number
 * with a sparkline behind it; a zero keeps its number and only changes its ink to the muted token.
 *
 * This repo has no DOM environment (`bun test`, no happy-dom), so the shape is pinned through a
 * static render plus the pure helpers that decide it. Every assertion has a negative control: a
 * guard that cannot fail is not a guard.
 */
import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import {
  VALUED_INK,
  ZERO_INK,
  MonthBarChart,
  formatMonthValue,
  monthChartShape,
  monthValueInk,
} from './MonthBarChart';

const SERIES = [{ key: 'collected', color: 'var(--color-brand-500)', label: 'Collected' }];

function render(props: {
  data: Array<Record<string, number>>;
  labels: string[];
  series?: typeof SERIES;
  isCurrency?: boolean;
}): string {
  return renderToStaticMarkup(createElement(MonthBarChart, { series: SERIES, ...props }));
}

const SIX_MONTHS = render({
  data: [
    { collected: 0 },
    { collected: 0 },
    { collected: 0 },
    { collected: 0 },
    { collected: 12000 },
    { collected: 40000 },
  ],
  labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  isCurrency: true,
});

const TWO_MONTHS = render({
  data: [{ collected: 12000 }, { collected: 40000 }],
  labels: ['Nov', 'Dec'],
  isCurrency: true,
});

describe('the month history picks its shape from the months it has', () => {
  it('draws bars at three months or more', () => {
    expect(monthChartShape(3)).toBe('bars');
    expect(monthChartShape(6)).toBe('bars');
  });

  it('keeps a number and a sparkline below three months', () => {
    expect(monthChartShape(2)).toBe('sparkline');
    expect(monthChartShape(1)).toBe('sparkline');
  });

  it('says the figure out loud when no month has a value', () => {
    expect(monthChartShape(6, false)).toBe('flat');
    expect(monthChartShape(6, true)).toBe('bars');
  });

  it('goes red if two months are made into a chart (negative control)', () => {
    expect(monthChartShape(2)).not.toBe('bars');
  });

  it('goes red if six zero months are made into bars (negative control)', () => {
    expect(monthChartShape(6, false)).not.toBe('bars');
  });
});

describe('six months render one bar a month', () => {
  it('is the bar shape, with one group per month', () => {
    expect(SIX_MONTHS).toContain('data-chart-shape="bars"');
    expect((SIX_MONTHS.match(/data-month-bar="true"/g) ?? []).length).toBe(6);
  });

  it('gives every month its number beneath the graph', () => {
    expect(SIX_MONTHS).toContain('data-month-values="true"');
    expect(SIX_MONTHS).toContain('₹12K');
    expect(SIX_MONTHS).toContain('₹40K');
  });

  it('keeps a zero month as a neutral stub, not a bar in the accent', () => {
    const zeroBars = SIX_MONTHS.match(/<span[^>]*data-zero-bar="true"[^>]*>/g) ?? [];
    expect(zeroBars.length).toBe(4);
    for (const bar of zeroBars) {
      expect(bar).toContain('bg-(--chart-track)');
      expect(bar).not.toContain('var(--color-brand-500)');
    }
  });

  it('goes red if the accent is painted on a zero month (negative control)', () => {
    const loud = SIX_MONTHS.replace('bg-(--chart-track)', 'bg-(--color-brand-500)');
    expect(loud).not.toBe(SIX_MONTHS);
    expect(loud).toContain('bg-(--color-brand-500)');
  });
});

describe('a zero keeps its number in the muted ink', () => {
  it('uses the neutral token for zero and body ink for a value', () => {
    expect(monthValueInk(0)).toBe(ZERO_INK);
    expect(monthValueInk(1)).toBe(VALUED_INK);
  });

  it('paints the zero figures with the muted token in the rendered value row', () => {
    const zeroCells = SIX_MONTHS.match(/<span[^>]*data-zero="true"[^>]*>/g) ?? [];
    expect(zeroCells.length).toBe(4);
    for (const cell of zeroCells) {
      expect(cell).toContain(ZERO_INK);
      expect(cell).not.toContain(VALUED_INK);
    }
  });

  it('goes red if a zero is printed in body ink (negative control)', () => {
    const bodyInk = SIX_MONTHS.replace(
      'text-10 flex-1 text-center font-mono font-semibold tabular-nums text-(--color-text-muted)',
      'text-10 flex-1 text-center font-mono font-semibold tabular-nums text-(--color-text-primary)',
    );
    const zeroCells = bodyInk.match(/<span[^>]*data-zero="true"[^>]*>/g) ?? [];
    expect(zeroCells.length).toBe(4);
    expect(zeroCells.some((cell) => cell.includes(VALUED_INK))).toBe(true);
  });
});

describe('below three months the panel is a number with a sparkline', () => {
  it('never draws bars for two points', () => {
    expect(TWO_MONTHS).toContain('data-chart-shape="sparkline"');
    expect(TWO_MONTHS).not.toContain('data-month-bar="true"');
    expect(TWO_MONTHS).toContain('<polyline');
  });

  it('goes red if the bar shape is forced back on two points (negative control)', () => {
    expect(TWO_MONTHS).not.toContain('data-chart-shape="bars"');
  });

  it('draws the line in the series\u2019 own token, never a hardcoded brand', () => {
    // The contract on `MonthBarSeries.color` says a design token; Sparkline
    // keeps its trend tinting only for the brand colour, so any other series
    // token has to be handed through or it is silently repainted brand.
    const dues = render({
      data: [{ collected: 12000 }, { collected: 40000 }],
      labels: ['Nov', 'Dec'],
      series: [{ key: 'collected', color: 'var(--color-danger-500)', label: 'Dues' }],
      isCurrency: true,
    });
    expect(dues).toContain('var(--color-danger-500)');
    expect(dues).not.toContain('var(--color-brand-500)');
  });

  it('still passes the brand token through for the default series', () => {
    expect(TWO_MONTHS).toContain('var(--color-brand-500)');
  });
});

describe('a history with nothing in it says so instead of drawing an axis of zeros', () => {
  const ALL_ZERO = render({
    data: [{ collected: 0 }, { collected: 0 }, { collected: 0 }],
    labels: ['Oct', 'Nov', 'Dec'],
    isCurrency: true,
  });

  it('is the flat shape: the muted figure and one sentence, no bars and no gridline', () => {
    expect(ALL_ZERO).toContain('data-chart-shape="flat"');
    expect(ALL_ZERO).not.toContain('data-month-bar="true"');
    expect(ALL_ZERO).not.toContain('bg-(--chart-grid)');
    expect(ALL_ZERO).toContain('Nothing was recorded in the 3 months shown.');
    expect(ALL_ZERO).toContain(ZERO_INK);
  });

  it('goes red if a zero history is drawn as bars again (negative control)', () => {
    // The money panel of 2026-12-05: six zero months under ₹1 and ₹0 gridlines.
    expect(ALL_ZERO).not.toContain('data-chart-shape="bars"');
    expect(SIX_MONTHS).toContain('data-chart-shape="bars"');
  });
});

describe('money is written the way the office reads it', () => {
  it('uses thousands and lakhs at the axis', () => {
    expect(formatMonthValue(12000, true)).toBe('₹12K');
    expect(formatMonthValue(120000, true)).toBe('₹1.2L');
    expect(formatMonthValue(0, true)).toBe('₹0');
  });
});

import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChartA11yFrame } from './ChartA11yFrame';
import { nextChartIndex } from './useChartKeyboardNav';
import { LineChart } from './LineChart';
import { MonthBarChart } from './MonthBarChart';
import { Sparkline, resolveSparklineDirection } from './Sparkline';

describe('ChartA11yFrame', () => {
  it('renders a named region, linked summary, semantic sr-only table, and polite live status', () => {
    const html = renderToStaticMarkup(
      createElement(
        ChartA11yFrame,
        {
          title: 'Collection trend',
          summary: 'Collected vs expected over 2 months',
          columns: [
            { key: 'collected', label: 'Collected' },
            { key: 'expected', label: 'Expected' },
          ],
          rows: [
            { label: 'Nov', values: { collected: '₹12K', expected: '₹20K' } },
            { label: 'Dec', values: { collected: '₹40K', expected: '₹45K' } },
          ],
          rowHeaderLabel: 'Month',
          announcement: 'Dec: Collected ₹40K, Expected ₹45K',
        },
        createElement('div', null, 'chart visual'),
      ),
    );

    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Collection trend"');
    expect(html).toMatch(/aria-describedby="[^"]+"/);
    expect(html).toContain('Collected vs expected over 2 months');
    expect(html).toContain('<table class="sr-only">');
    expect(html).toContain('<caption>Collection trend</caption>');
    expect(html).toContain('<th scope="col">Month</th>');
    expect(html).toContain('<th scope="col">Collected</th>');
    expect(html).toContain('<th scope="row">Dec</th>');
    expect(html).toContain('<td>₹40K</td>');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('Dec: Collected ₹40K, Expected ₹45K');
  });

  it('omits aria-describedby when no summary is provided', () => {
    const html = renderToStaticMarkup(
      createElement(
        ChartA11yFrame,
        {
          title: 'Simple chart',
          columns: [{ key: 'val', label: 'Value' }],
          rows: [{ label: 'Jan', values: { val: '10' } }],
        },
        createElement('div', null, 'visual'),
      ),
    );

    expect(html).not.toContain('aria-describedby=');
  });
});

describe('useChartKeyboardNav (nextChartIndex)', () => {
  it('moves forward, backward, home, and end within bounds', () => {
    expect(nextChartIndex(0, 'ArrowRight', 6)).toBe(1);
    expect(nextChartIndex(5, 'ArrowRight', 6)).toBe(5);
    expect(nextChartIndex(3, 'ArrowLeft', 6)).toBe(2);
    expect(nextChartIndex(0, 'ArrowLeft', 6)).toBe(0);
    expect(nextChartIndex(4, 'Home', 6)).toBe(0);
    expect(nextChartIndex(1, 'End', 6)).toBe(5);
  });

  it('returns null for unhandled keys or empty series', () => {
    expect(nextChartIndex(0, 'Enter', 6)).toBeNull();
    expect(nextChartIndex(0, 'Escape', 6)).toBeNull();
    expect(nextChartIndex(0, 'ArrowRight', 0)).toBeNull();
  });
});

describe('LineChart accessibility contract', () => {
  const html = renderToStaticMarkup(
    createElement(LineChart, {
      title: 'Meals',
      summary: 'Daily meal ratings over the last 3 days',
      data: [
        { breakfast: 4.1, lunch: 3.8 },
        { breakfast: 4.5, lunch: 4.2 },
        { breakfast: 4.8, lunch: 4.5 },
      ],
      labels: ['Day 1', 'Day 2', 'Day 3'],
      lines: [
        { key: 'breakfast', color: 'var(--color-warning-500)', label: 'Breakfast' },
        { key: 'lunch', color: 'var(--color-brand-500)', label: 'Lunch' },
      ],
    }),
  );

  it('wraps the plot in ChartA11yFrame with title, summary, hidden table, and live status', () => {
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Meals"');
    expect(html).toContain('Daily meal ratings over the last 3 days');
    expect(html).toContain('<table class="sr-only">');
    expect(html).toContain('<th scope="row">Day 2</th>');
    expect(html).toContain('<td>4.5</td>');
    expect(html).toContain('role="status"');
  });

  it('hides the decorative SVG from assistive technology', () => {
    const svgTag = html.match(/<svg[^>]*>/)?.[0] ?? '';
    expect(svgTag).toContain('aria-hidden="true"');
  });

  it('uses native focusable button scrubbers with roving tabIndex', () => {
    const buttons = html.match(/<button[^>]*data-line-point="true"[^>]*>/g) ?? [];
    expect(buttons.length).toBe(3);
    expect(buttons[0]).toContain('type="button"');
    expect(buttons[0]).toContain('tabindex="0"');
    expect(buttons[0]).toContain('aria-label="Day 1: Breakfast 4.1, Lunch 3.8"');
    expect(buttons[1]).toContain('tabindex="-1"');
    expect(buttons[2]).toContain('tabindex="-1"');
  });
});

describe('MonthBarChart accessibility contract', () => {
  const html = renderToStaticMarkup(
    createElement(MonthBarChart, {
      title: 'Money of December 2026',
      summary: 'Collected vs billed over 4 months',
      data: [
        { collected: 0, expected: 38000 },
        { collected: 35000, expected: 40000 },
        { collected: 37000, expected: 43000 },
        { collected: 40000, expected: 45000 },
      ],
      labels: ['Sep', 'Oct', 'Nov', 'Dec'],
      series: [
        { key: 'collected', color: 'var(--color-brand-500)', label: 'Collected' },
        { key: 'expected', color: 'var(--chart-bar-secondary)', label: 'Billed (gross)' },
      ],
      isCurrency: true,
    }),
  );

  it('wraps bars in ChartA11yFrame with accessible name, summary, table, and status region', () => {
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Money of December 2026"');
    expect(html).toContain('Collected vs billed over 4 months');
    expect(html).toContain('<table class="sr-only">');
    expect(html).toContain('<th scope="row">Dec</th>');
    expect(html).toContain('<td>₹40K</td>');
    expect(html).toContain('role="status"');
  });

  it('renders native button controls for every month group with roving tabIndex', () => {
    const buttons = html.match(/<button[^>]*data-month-bar="true"[^>]*>/g) ?? [];
    expect(buttons.length).toBe(4);
    expect(buttons[0]).toContain('type="button"');
    expect(buttons[0]).toContain('tabindex="0"');
    expect(buttons[0]).toContain('aria-label="Sep: Collected ₹0, Billed (gross) ₹38K"');
    expect(buttons[1]).toContain('tabindex="-1"');
    expect(buttons[3]).toContain('aria-label="Dec: Collected ₹40K, Billed (gross) ₹45K"');
  });

  it('never places aria-label on bare zero-value bar spans (fixes WCAG F59)', () => {
    const zeroBars = html.match(/<span[^>]*data-zero-bar="true"[^>]*>/g) ?? [];
    expect(zeroBars.length).toBe(1);
    for (const bar of zeroBars) {
      expect(bar).toContain('aria-hidden="true"');
      expect(bar).not.toContain('aria-label=');
    }
  });
});

describe('Sparkline accessibility and non-color trend cues', () => {
  it('marks empty-state SVGs (fewer than 2 points) aria-hidden="true"', () => {
    const empty = renderToStaticMarkup(createElement(Sparkline, { data: [10] }));
    expect(empty).toContain('aria-hidden="true"');
    expect(empty).not.toContain('role="img"');
    expect(empty).not.toContain('aria-label=');
  });

  it('resolves up, down, flat, and explicit override directions', () => {
    expect(resolveSparklineDirection([12000, 40000])).toBe('up');
    expect(resolveSparklineDirection([40000, 12000])).toBe('down');
    expect(resolveSparklineDirection([20000, 20000])).toBe('flat');
    expect(resolveSparklineDirection([40000, 12000], 'up')).toBe('up');
    expect(resolveSparklineDirection([12000, 40000], 'down')).toBe('down');
  });

  it('computes descriptive aria-label and renders hand-drawn 24x24 directional arrow cue', () => {
    const upHtml = renderToStaticMarkup(createElement(Sparkline, { data: [12000, 40000] }));
    expect(upHtml).toContain('role="img"');
    expect(upHtml).toContain('aria-label="Trend up from 12,000 to 40,000"');
    expect(upHtml).toContain('data-sparkline-trend="up"');
    expect(upHtml).toContain('viewBox="0 0 24 24"');
    expect(upHtml).toContain('stroke-width="1.5"');
    expect(upHtml).toContain('stroke-linecap="round"');
    expect(upHtml).toContain('<span>Up</span>');

    const downHtml = renderToStaticMarkup(
      createElement(Sparkline, {
        data: [48, 36],
        label: 'Residents by month',
      }),
    );
    expect(downHtml).toContain('aria-label="Residents by month: trend down from 48 to 36"');
    expect(downHtml).toContain('data-sparkline-trend="down"');
    expect(downHtml).toContain('<span>Down</span>');
  });
});

import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { axisGutter, getLinePath, LineChart, niceCeiling } from './LineChart';

/**
 * LineChart draws every y-axis label at x=6 in viewBox units, and the gridline starts at the
 * gutter: the two numbers are a pair. On 2026-12-03 they disagreed by 6 and Jay saw the "12"
 * label touching its divider line.
 */
const LABEL_X = 6;
const LABEL_GAP = 8;

describe('LineChart scale and geometry', () => {
  it('sizes the axis gutter from the label x, the widest label and its gap', () => {
    const measure = (text: string) => text.length * 6.6;
    const expected = LABEL_X + 4 * 6.6 + LABEL_GAP;
    expect(axisGutter(['0', '500', '1000'], measure)).toBeGreaterThanOrEqual(expected);
    expect(axisGutter(['0', '500', '1000'], measure)).toBe(Math.ceil(expected));
  });

  it('leaves the gap it asks for as clear ink between the label and the gridline', () => {
    // The failure Jay saw was ink, not arithmetic: gutter 24 with the label at 6 left 4.8px
    // under "12" and 2.4px under "₹50K". Every label the axis prints is checked here, and the
    // render is checked in the same breath so the constant and the draw site cannot drift apart.
    const measure = (text: string) => text.length * 6.6;
    for (const label of ['12', '₹50K', '₹1.2L', '3.75']) {
      const gutter = axisGutter([label], measure);
      expect(gutter - (LABEL_X + measure(label))).toBeGreaterThanOrEqual(LABEL_GAP);
    }
    const html = renderToStaticMarkup(
      createElement(LineChart, {
        data: [{ residents: 4 }, { residents: 6 }],
        labels: ['Nov', 'Dec'],
        lines: [{ key: 'residents', color: 'red', label: 'Residents' }],
        isCurrency: true,
      }),
    );
    // The y-axis labels are the mono ones; the month labels below the plot are the other two.
    const tickTexts = (html.match(/<text[^>]*>/g) ?? []).filter((tag) =>
      tag.includes('font-family="var(--font-mono, monospace)"'),
    );
    expect(tickTexts.length).toBe(5);
    for (const tick of tickTexts) expect(tick).toContain(`x="${LABEL_X}"`);
  });

  it('widens the axis gutter when a wider money label appears', () => {
    const measure = (text: string) => text.length * 6.6;
    expect(axisGutter(['0'], measure)).toBeLessThan(axisGutter(['₹1,00,000'], measure));
  });

  it('keeps the axis gutter floor for an empty label set', () => {
    expect(axisGutter([], () => 0)).toBe(24);
  });
  it('uses readable zero-based axis tops instead of inflated raw maxima', () => {
    expect(niceCeiling(34)).toBe(40);
    expect(niceCeiling(6)).toBe(8);
    expect(niceCeiling(9)).toBe(12);
    expect(niceCeiling(44923)).toBe(50000);
    expect(niceCeiling(0)).toBe(1);
  });

  it('draws exactly through measured points without invented curve overshoot', () => {
    const path = getLinePath([
      { x: 0, y: 20 },
      { x: 10, y: 4 },
      { x: 20, y: 18 },
    ]);
    expect(path).toBe('M 0.0 20.0 L 10.0 4.0 L 20.0 18.0');
    expect(path).not.toContain(' C ');
  });

  // L-93 capture-proven nit: the top tick label (₹50K / 5) rendered with its
  // baseline clamped at y=7 and glyphs clipped above the viewBox, and a
  // series point at the axis max sat exactly on y=0. The plot must reserve
  // top room so both the label ink and the point stroke stay inside.
  it('keeps the top tick label and the max point inside the viewBox', () => {
    const html = renderToStaticMarkup(
      createElement(LineChart, {
        data: [
          { collected: 0, expected: 0 },
          { collected: 0, expected: 46713 },
        ],
        labels: ['Nov', 'Dec'],
        lines: [
          { key: 'collected', color: 'green', label: 'Collected' },
          { key: 'expected', color: 'red', label: 'Expected' },
        ],
        isCurrency: true,
      }),
    );
    const tickTexts = (html.match(/<text[^>]*>/g) ?? []).filter((tag) =>
      tag.includes('font-family="var(--font-mono, monospace)"'),
    );
    const tickYs = tickTexts.map((tag) => Number(/y="([\d.]+)"/.exec(tag)?.[1]));
    expect(Math.min(...tickYs)).toBeGreaterThanOrEqual(10);

    const curve = /<path[^>]*d="(M [^"]+)"/.exec(html)?.[1] ?? '';
    const pathYs = [...curve.matchAll(/[\d.]+ ([-\d.]+)/g)].map((m) => Number(m[1]));
    expect(Math.min(...pathYs)).toBeGreaterThanOrEqual(10);
  });

  it('never non-uniformly squeezes a fixed-width viewBox into the rendered card', () => {
    const html = renderToStaticMarkup(
      createElement(LineChart, {
        data: [{ residents: 4 }, { residents: 6 }],
        labels: ['Nov', 'Dec'],
        lines: [{ key: 'residents', color: 'red', label: 'Residents' }],
      }),
    );
    expect(html).not.toContain('preserveAspectRatio="none"');
    expect(html).toContain('role="img"');
    expect(html).toContain('viewBox="0 0 600 246"');
    expect(html).toContain('fill="var(--color-text-secondary)"');
    expect(html).not.toContain('fill="var(--chart-axis)"');
  });
});

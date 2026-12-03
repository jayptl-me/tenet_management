import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { axisGutter, getLinePath, LineChart, niceCeiling } from './LineChart';

describe('LineChart scale and geometry', () => {
  it('sizes the axis gutter from the widest measured label plus its gap', () => {
    const measure = (text: string) => text.length * 6.6;
    const expected = 4 * 6.6 + 8;
    expect(axisGutter(['0', '500', '1000'], measure)).toBeGreaterThanOrEqual(expected);
    expect(axisGutter(['0', '500', '1000'], measure)).toBe(Math.ceil(expected));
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

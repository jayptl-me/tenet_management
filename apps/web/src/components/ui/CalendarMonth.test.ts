import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CalendarMonth } from './CalendarMonth';
import { MonthPickerGrid } from './DatePicker';

const noop = () => {};

function findButtonByAriaLabel(html: string, label: string): string {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = html.match(new RegExp(`<button\\b[^>]*aria-label="${escaped}"[^>]*>`));
  if (!match) throw new Error(`Expected button with aria-label="${label}" in:\n${html}`);
  return match[0];
}

describe('CalendarMonth day button semantics', () => {
  it('exposes full-date aria-label, aria-pressed, and aria-current="date" on day buttons', () => {
    const html = renderToStaticMarkup(
      createElement(CalendarMonth, {
        viewYear: 2026,
        viewMonth: 2, // March
        onViewChange: noop,
        selected: '2026-03-15',
        onSelect: noop,
        onToday: noop,
        today: '2026-03-10',
      }),
    );

    const selectedDay = findButtonByAriaLabel(html, '15 March 2026');
    const todayDay = findButtonByAriaLabel(html, '10 March 2026');
    const regularDay = findButtonByAriaLabel(html, '1 March 2026');

    expect(selectedDay).toContain('aria-pressed="true"');
    expect(selectedDay).not.toContain('aria-current=');

    expect(todayDay).toContain('aria-pressed="false"');
    expect(todayDay).toContain('aria-current="date"');

    expect(regularDay).toContain('aria-pressed="false"');
    expect(regularDay).not.toContain('aria-current=');

    // Plain <button> elements must use aria-pressed, never aria-selected.
    expect(html).not.toContain('aria-selected=');
  });
});

describe('DatePicker month-picker button semantics', () => {
  it('exposes full month-and-year aria-label, aria-pressed, and aria-current="date"', () => {
    const html = renderToStaticMarkup(
      createElement(MonthPickerGrid, {
        viewYear: 2026,
        current: '2026-03',
        thisMonth: '2026-05',
        onSelectMonth: noop,
      }),
    );

    const selectedMonth = findButtonByAriaLabel(html, 'March 2026');
    const currentMonth = findButtonByAriaLabel(html, 'May 2026');
    const regularMonth = findButtonByAriaLabel(html, 'January 2026');

    expect(selectedMonth).toContain('aria-pressed="true"');
    expect(selectedMonth).not.toContain('aria-current=');

    expect(currentMonth).toContain('aria-pressed="false"');
    expect(currentMonth).toContain('aria-current="date"');

    expect(regularMonth).toContain('aria-pressed="false"');
    expect(regularMonth).not.toContain('aria-current=');

    // Plain <button> elements must use aria-pressed, never aria-selected.
    expect(html).not.toContain('aria-selected=');
  });

  it('wires MonthPickerGrid into DatePicker month-picker mode', () => {
    const source = readFileSync(join(__dirname, 'DatePicker.tsx'), 'utf8');
    expect(source).toContain('<MonthPickerGrid');
  });
});

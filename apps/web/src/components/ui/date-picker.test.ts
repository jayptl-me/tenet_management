/**
 * `new Date('2026-03-01')` is parsed as UTC midnight and `.getMonth()` then reads
 * local time, so on any machine west of UTC the calendar opened on February with
 * nothing selected. The picker must read the value's own digits instead.
 *
 * The test runs only when the process timezone is west of UTC
 * (`TZ=America/New_York bun test ...`); the first case proves the timezone is
 * really in force by showing that the UTC read does slip back a month.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { calendarView, pickerView } from './DatePicker';

describe('a date on the 1st opens its own month west of UTC', () => {
  it('runs in a timezone where the old UTC read slips a month', () => {
    expect(process.env.TZ).toBe('America/New_York');
    // The defect this file guards: UTC parse, local read -> February.
    expect(new Date('2026-03-01').getMonth()).toBe(1);
  });

  it('reads 2026-03-01 as 1 March 2026', () => {
    expect(calendarView('2026-03-01')).toEqual({ year: 2026, month: 2, day: 1 });
  });

  it('reads a month value 2026-03 as March 2026', () => {
    expect(calendarView('2026-03')).toEqual({ year: 2026, month: 2, day: 1 });
  });

  it('reports null for a value that is not a date', () => {
    expect(calendarView('')).toBeNull();
    expect(calendarView('not-a-date')).toBeNull();
  });

  it('opens on the month the value names, not the one before', () => {
    const pinned = new Date(2026, 5, 15); // 15 June, always far from March
    expect(pickerView('2026-03-01', pinned)).toEqual({ year: 2026, month: 2, day: 1 });
    expect(pickerView('2026-03-01').month).toBe(2);
  });

  it('opens on today when the field is empty or unreadable', () => {
    const pinned = new Date(2026, 5, 15);
    expect(pickerView('', pinned)).toEqual({ year: 2026, month: 5, day: 15 });
    expect(pickerView('garbage', pinned)).toEqual({ year: 2026, month: 5, day: 15 });
  });

  it('is the only reader of the value in the component', () => {
    const source = readFileSync(new URL('./DatePicker.tsx', import.meta.url), 'utf8');
    const uses = source.match(/calendarView\(/g)?.length ?? 0;
    expect(uses).toBeGreaterThanOrEqual(2); // the open view + the value-change view
    expect(source).not.toMatch(/new Date\(current/);
  });
});

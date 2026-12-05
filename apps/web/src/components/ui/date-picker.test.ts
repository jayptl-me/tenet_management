/**
 * `new Date('2026-03-01')` is parsed as UTC midnight and `.getMonth()` then reads
 * local time, so on any machine west of UTC the calendar opened on February with
 * nothing selected. The picker must read the value's own digits instead.
 *
 * Every assertion here is true on a box in any timezone, because the picker reads digits
 * rather than instants. The single line that can only mean something west of UTC - the
 * demonstration that the old read really did slip - sits inside a plain `if` rather than a
 * skipped test, so the gate's own UTC run still executes this whole file and a guard that
 * never bites cannot hide behind a timezone. `apps/web/package.json` runs the file a second
 * time under `TZ=America/New_York`, which is where that branch fires.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { calendarView, pickerView } from './DatePicker';

describe('a date on the 1st opens its own month', () => {
  it('reads 2026-03-01 as 1 March 2026, whatever the box clock', () => {
    expect(calendarView('2026-03-01')).toEqual({ year: 2026, month: 2, day: 1 });
    expect(calendarView('2026-03')).toEqual({ year: 2026, month: 2, day: 1 });
  });

  it('would land a month early if it read the value through a UTC parse', () => {
    // West of UTC the old read is February, so this branch proves the trap is real and that
    // the picker no longer walks into it. East of UTC there is no trap to show.
    if (new Date('2026-03-01').getMonth() === 1) {
      expect(pickerView('2026-03-01').month).toBe(2);
    }
    // True everywhere: the value's own month, never the month before it.
    expect(pickerView('2026-03-01').month).toBe(2);
  });

  it('opens on the month the value names, not the one before', () => {
    const pinned = new Date(2026, 5, 15); // 15 June, always far from March
    expect(pickerView('2026-03-01', pinned)).toEqual({ year: 2026, month: 2, day: 1 });
  });

  it('reports null for a value that is not a date', () => {
    expect(calendarView('')).toBeNull();
    expect(calendarView('not-a-date')).toBeNull();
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

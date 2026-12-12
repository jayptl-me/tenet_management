'use client';

import { getActiveRegionalProfile } from '@/lib/regional';
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { clsx } from 'clsx';

export interface CalendarGridCell {
  ymd: string;
  day: number;
  inMonth: boolean;
}

export interface CalendarDayRenderProps {
  ymd: string;
  day: number;
  isToday: boolean;
  isSelected: boolean;
}

export interface MonthCalendarGridProps {
  year: number;
  month: number;
  ariaLabel: string;
  todayYmd: string;
  selectedDay?: string | null;
  onSelectDay?: (ymd: string) => void;
  getDayAriaLabel: (cell: CalendarDayRenderProps) => string;
  getDayButtonClassName: (cell: CalendarDayRenderProps) => string;
  renderDayContent: (cell: CalendarDayRenderProps) => ReactNode;
  className?: string;
}

export const WEEKDAY_COLUMNS = [
  { short: 'Mon', full: 'Monday' },
  { short: 'Tue', full: 'Tuesday' },
  { short: 'Wed', full: 'Wednesday' },
  { short: 'Thu', full: 'Thursday' },
  { short: 'Fri', full: 'Friday' },
  { short: 'Sat', full: 'Saturday' },
  { short: 'Sun', full: 'Sunday' },
] as const;

export function buildMonthWeeks(year: number, month: number): CalendarGridCell[][] {
  const first = new Date(year, month, 1);
  let startDow = first.getDay();
  startDow = startDow === 0 ? 6 : startDow - 1;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const flat: CalendarGridCell[] = [];
  for (let i = 0; i < startDow; i++) {
    flat.push({ ymd: '', day: -1, inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const ymd = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    flat.push({ ymd, day: d, inMonth: true });
  }
  while (flat.length % 7 !== 0) {
    flat.push({ ymd: '', day: -1, inMonth: false });
  }

  const weeks: CalendarGridCell[][] = [];
  for (let i = 0; i < flat.length; i += 7) {
    weeks.push(flat.slice(i, i + 7));
  }
  return weeks;
}

/**
 * Formats a `YYYY-MM-DD` string using local numeric date parts so timezones west
 * of UTC never shift the date backwards by one day.
 */
export function formatAccessibleDate(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return ymd;
  return date.toLocaleDateString(getActiveRegionalProfile().locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Computes the next focusable day in the month grid for keyboard navigation.
 * Returns `null` when the key is not a calendar navigation key (e.g. `Tab`).
 */
export function nextCalendarFocusDay(
  weeks: CalendarGridCell[][],
  currentYmd: string,
  key: string,
): string | null {
  const inMonthDays: string[] = [];
  let rowIndex = -1;
  for (let r = 0; r < weeks.length; r++) {
    for (const cell of weeks[r]) {
      if (cell.inMonth) {
        inMonthDays.push(cell.ymd);
        if (cell.ymd === currentYmd) rowIndex = r;
      }
    }
  }
  if (inMonthDays.length === 0) return null;
  const currentIndex = inMonthDays.indexOf(currentYmd);
  if (currentIndex === -1) return inMonthDays[0];

  switch (key) {
    case 'ArrowLeft':
      return inMonthDays[Math.max(0, currentIndex - 1)];
    case 'ArrowRight':
      return inMonthDays[Math.min(inMonthDays.length - 1, currentIndex + 1)];
    case 'ArrowUp':
      return inMonthDays[Math.max(0, currentIndex - 7)];
    case 'ArrowDown':
      return inMonthDays[Math.min(inMonthDays.length - 1, currentIndex + 7)];
    case 'Home': {
      if (rowIndex === -1) return inMonthDays[0];
      const firstInRow = weeks[rowIndex].find((c) => c.inMonth);
      return firstInRow ? firstInRow.ymd : inMonthDays[0];
    }
    case 'End': {
      if (rowIndex === -1) return inMonthDays[inMonthDays.length - 1];
      const rowInMonth = weeks[rowIndex].filter((c) => c.inMonth);
      return rowInMonth.length > 0
        ? rowInMonth[rowInMonth.length - 1].ymd
        : inMonthDays[inMonthDays.length - 1];
    }
    default:
      return null;
  }
}

export function MonthCalendarGrid({
  year,
  month,
  ariaLabel,
  todayYmd,
  selectedDay = null,
  onSelectDay,
  getDayAriaLabel,
  getDayButtonClassName,
  renderDayContent,
  className,
}: MonthCalendarGridProps) {
  const weeks = useMemo(() => buildMonthWeeks(year, month), [year, month]);
  const inMonthSet = useMemo(() => {
    const set = new Set<string>();
    for (const week of weeks) {
      for (const cell of week) {
        if (cell.inMonth) set.add(cell.ymd);
      }
    }
    return set;
  }, [weeks]);

  const firstDayYmd = useMemo(() => {
    for (const week of weeks) {
      for (const cell of week) {
        if (cell.inMonth) return cell.ymd;
      }
    }
    return '';
  }, [weeks]);

  const [focusedDay, setFocusedDay] = useState<string | null>(null);
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const activeFocusDay =
    focusedDay && inMonthSet.has(focusedDay)
      ? focusedDay
      : selectedDay && inMonthSet.has(selectedDay)
        ? selectedDay
        : inMonthSet.has(todayYmd)
          ? todayYmd
          : firstDayYmd;

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, ymd: string) => {
    const nextYmd = nextCalendarFocusDay(weeks, ymd, event.key);
    if (!nextYmd) return;
    event.preventDefault();
    setFocusedDay(nextYmd);
    buttonRefs.current.get(nextYmd)?.focus();
  };

  return (
    <table
      role="grid"
      aria-label={ariaLabel}
      className={clsx('w-full table-fixed border-separate border-spacing-1', className)}
    >
      <thead>
        <tr>
          {WEEKDAY_COLUMNS.map((col) => (
            <th
              key={col.short}
              scope="col"
              role="columnheader"
              abbr={col.full}
              aria-label={col.full}
              className="text-10 pb-1 text-center font-bold tracking-wider text-(--color-text-muted) uppercase"
            >
              {col.short}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week, weekIdx) => (
          <tr key={`week-${year}-${month}-${weekIdx}`}>
            {week.map((cell, dayIdx) => {
              if (!cell.inMonth) {
                return (
                  <td
                    key={`empty-${weekIdx}-${dayIdx}`}
                    role="gridcell"
                    aria-disabled="true"
                    className="p-0 align-top"
                  >
                    <div
                      aria-hidden="true"
                      className="h-full min-h-14 rounded-[var(--radius-md)] border border-transparent bg-(--color-field-bg)/40"
                    />
                  </td>
                );
              }

              const isToday = cell.ymd === todayYmd;
              const isSelected = selectedDay === cell.ymd;
              const isFocusable = cell.ymd === activeFocusDay;
              const renderProps: CalendarDayRenderProps = {
                ymd: cell.ymd,
                day: cell.day,
                isToday,
                isSelected,
              };

              return (
                <td
                  key={cell.ymd}
                  role="gridcell"
                  aria-selected={isSelected}
                  className="align-stretch h-px p-0"
                >
                  <button
                    ref={(node) => {
                      if (node) buttonRefs.current.set(cell.ymd, node);
                      else buttonRefs.current.delete(cell.ymd);
                    }}
                    type="button"
                    tabIndex={isFocusable ? 0 : -1}
                    aria-current={isToday ? 'date' : undefined}
                    aria-label={getDayAriaLabel(renderProps)}
                    onFocus={() => setFocusedDay(cell.ymd)}
                    onKeyDown={(e) => handleKeyDown(e, cell.ymd)}
                    onClick={() => {
                      setFocusedDay(cell.ymd);
                      onSelectDay?.(cell.ymd);
                    }}
                    className={clsx(
                      'h-full w-full focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:ring-offset-1 focus-visible:ring-offset-(--focus-ring-offset-bg) focus-visible:outline-none',
                      getDayButtonClassName(renderProps),
                    )}
                  >
                    {renderDayContent(renderProps)}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default MonthCalendarGrid;

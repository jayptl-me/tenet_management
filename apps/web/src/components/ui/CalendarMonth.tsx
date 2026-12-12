'use client';

import { clsx } from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';

// ── Constants ──────────────────────────────────────────
// Extracted from `DatePicker`, which owned this grid, so the month-and-day grid has one home and
// `DateTimePicker` can stack the same grid above a time field. The markup, classes and disabled
// rules are the ones the date picker already shipped; the only change is that the caller now owns
// what a pick means (close the popover, or keep it open while the time half is filled in).

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function padZero(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

// ── Types ──────────────────────────────────────────────

export interface CalendarMonthProps {
  /** The month on screen. `viewMonth` is 0-based, like `Date`. */
  viewYear: number;
  viewMonth: number;
  /** Called with the month the arrows move to; the caller keeps the view. */
  onViewChange: (year: number, month: number) => void;
  /** `"YYYY-MM-DD"`, or `''` when nothing is chosen. */
  selected: string;
  /** A picked day, as `"YYYY-MM-DD"`. The caller decides whether that closes anything. */
  onSelect: (day: string) => void;
  onToday: () => void;
  /** The Clear action. Omitted, the Clear button is not drawn - a caller that cannot clear says so. */
  onClear?: () => void;
  /** Today as `"YYYY-MM-DD"`, from the caller, so one clock reading serves the whole form. */
  today: string;
  /** Inclusive `"YYYY-MM-DD"` bounds. Days outside them cannot be picked. */
  min?: string;
  max?: string;
  className?: string;
}

// ── Component ──────────────────────────────────────────

export function CalendarMonth({
  viewYear,
  viewMonth,
  onViewChange,
  selected,
  onSelect,
  onToday,
  onClear,
  today,
  min,
  max,
  className,
}: CalendarMonthProps) {
  const handlePrev = () => {
    if (viewMonth === 0) onViewChange(viewYear - 1, 11);
    else onViewChange(viewYear, viewMonth - 1);
  };

  const handleNext = () => {
    if (viewMonth === 11) onViewChange(viewYear + 1, 0);
    else onViewChange(viewYear, viewMonth + 1);
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();

  return (
    <div className={className}>
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={handlePrev}
          className="rounded-[var(--radius-md)] p-1.5 text-(--color-text-secondary) transition-colors hover:bg-(--color-field-bg) hover:text-(--color-text-primary)"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="text-sm font-bold text-(--color-text-primary)">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </div>

        <button
          type="button"
          onClick={handleNext}
          className="rounded-[var(--radius-md)] p-1.5 text-(--color-text-secondary) transition-colors hover:bg-(--color-field-bg) hover:text-(--color-text-primary)"
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-(--color-text-muted)">
        {DAY_NAMES.map((d) => (
          <div key={d} className="flex h-7 items-center justify-center">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: firstDayOfWeek }).map((_, i) => (
          <div key={`empty-${i}`} className="h-8" />
        ))}

        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const dateStr = `${viewYear}-${padZero(viewMonth + 1)}-${padZero(day)}`;
          const isSelected = selected === dateStr;
          const isToday = today === dateStr;
          const isPastMin = min !== undefined && dateStr < min;
          const isFutureMax = max !== undefined && dateStr > max;
          const isDayDisabled = isPastMin || isFutureMax;

          return (
            <button
              key={day}
              type="button"
              disabled={Boolean(isDayDisabled)}
              onClick={() => onSelect(dateStr)}
              aria-label={`${day} ${MONTH_NAMES[viewMonth]} ${viewYear}`}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              className={clsx(
                'control-press h-8 w-full rounded-[var(--radius-md)] text-xs font-medium transition-colors',
                isSelected
                  ? 'bg-(--color-brand-solid) font-bold text-(--color-on-brand-solid) shadow-[var(--shadow-xs)]'
                  : isToday
                    ? 'border border-(--color-brand-500) font-bold text-(--color-brand-600) hover:bg-(--color-field-bg)'
                    : 'text-(--color-text-primary) hover:bg-(--color-field-bg)',
                isDayDisabled && 'pointer-events-none opacity-30',
              )}
            >
              {day}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-(--border-color) pt-2">
        <button
          type="button"
          onClick={onToday}
          className="text-xs font-semibold text-(--color-brand-600) hover:underline"
        >
          Today
        </button>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-medium text-(--color-text-muted) hover:text-(--color-text-primary)"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

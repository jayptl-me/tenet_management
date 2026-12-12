'use client';

import { getActiveRegionalProfile } from '@/lib/regional';
import { useState } from 'react';
import { clsx } from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { IAttendanceDayCounts } from '@pg/types';
import { MonthCalendarGrid, formatAccessibleDate } from './MonthCalendarGrid';
import {
  ATTENDANCE_STATUS_META,
  AttendanceStatusGlyph,
  type AttendanceStatusKey,
} from './StatusGlyphs';

export type AttendanceDayMap = Record<string, IAttendanceDayCounts>;

interface AttendanceMonthCalendarProps {
  days?: AttendanceDayMap;
  initialYear?: number;
  initialMonth?: number;
  selectedDay?: string | null;
  onSelectDay?: (ymd: string | null) => void;
  onMonthChange?: (year: number, month: number) => void;
  today?: string;
  isLoading?: boolean;
  className?: string;
}

const ATTENDANCE_STATUS_ORDER: AttendanceStatusKey[] = [
  'present',
  'absent',
  'on_leave',
  'not_returned',
  'pending_review',
];

function toLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function monthRange(year: number, month: number): { fromDate: string; toDate: string } {
  const fromDate = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const last = new Date(year, month + 1, 0).getDate();
  const toDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
  return { fromDate, toDate };
}

function dominantStatus(counts: IAttendanceDayCounts): AttendanceStatusKey | 'unmarked' {
  if (counts.absent > 0) return 'absent';
  if (counts.not_returned > 0) return 'not_returned';
  if (counts.on_leave > 0) return 'on_leave';
  if (counts.pending_review && counts.pending_review > 0) return 'pending_review';
  if (counts.present > 0) return 'present';
  return 'unmarked';
}

function activeStatuses(counts?: IAttendanceDayCounts): AttendanceStatusKey[] {
  if (!counts) return [];
  const list: AttendanceStatusKey[] = [];
  if (counts.present > 0) list.push('present');
  if (counts.absent > 0) list.push('absent');
  if (counts.on_leave > 0) list.push('on_leave');
  if (counts.not_returned > 0) list.push('not_returned');
  if ((counts.pending_review ?? 0) > 0) list.push('pending_review');
  return list;
}

export function buildAttendanceDayLabel(
  ymd: string,
  isToday: boolean,
  counts?: IAttendanceDayCounts,
): string {
  const parts: string[] = [formatAccessibleDate(ymd)];
  if (isToday) parts.push('Today');

  if (!counts || counts.total === 0) {
    parts.push('no attendance records');
    return parts.join(', ');
  }

  const breakdowns: string[] = [];
  if (counts.present > 0) breakdowns.push(`${counts.present} present`);
  if (counts.absent > 0) breakdowns.push(`${counts.absent} absent`);
  if (counts.on_leave > 0) breakdowns.push(`${counts.on_leave} on leave`);
  if (counts.not_returned > 0) breakdowns.push(`${counts.not_returned} not returned`);
  if ((counts.pending_review ?? 0) > 0) {
    breakdowns.push(`${counts.pending_review} pending review`);
  }

  if (breakdowns.length > 0) {
    parts.push(...breakdowns);
  } else {
    parts.push(`${counts.total} records`);
  }
  return parts.join(', ');
}

function dayCellClass(
  status: AttendanceStatusKey | 'unmarked',
  isSelected: boolean,
  isToday: boolean,
): string {
  const base =
    'flex min-h-12 flex-col items-center justify-between rounded-[var(--radius-md)] border px-1 py-1.5 transition-colors';
  const selected = isSelected ? 'ring-2 ring-(--color-brand-500) ring-offset-1' : '';
  if (isToday) {
    return clsx(
      base,
      'border-(--color-brand-500) bg-(--color-card-bg) hover:bg-(--color-field-bg)',
      selected,
    );
  }
  switch (status) {
    case 'absent':
      return clsx(
        base,
        'border-(--color-danger-300) bg-(--color-card-bg) hover:bg-(--color-danger-50)',
        selected,
      );
    case 'not_returned':
      return clsx(
        base,
        'border-(--color-warning-300) bg-(--color-card-bg) hover:bg-(--color-warning-50)',
        selected,
      );
    case 'on_leave':
    case 'pending_review':
      return clsx(
        base,
        'border-(--color-brand-300) bg-(--color-card-bg) hover:bg-(--color-brand-50)',
        selected,
      );
    case 'present':
      return clsx(
        base,
        'border-(--color-success-300) bg-(--color-card-bg) hover:bg-(--color-success-50)',
        selected,
      );
    default:
      return clsx(
        base,
        'border-(--border-color) bg-(--color-card-bg) hover:bg-(--color-field-bg)',
        selected,
      );
  }
}

export function AttendanceMonthCalendar({
  days = {},
  initialYear,
  initialMonth,
  selectedDay = null,
  onSelectDay,
  onMonthChange,
  today,
  isLoading = false,
  className,
}: AttendanceMonthCalendarProps) {
  // Mount-stable clock reads (react/purity): useMemo factories run during render,
  // so impure calls move to state initializers, which the rule blesses.
  const [now] = useState(() => new Date());
  const [year, setYear] = useState(initialYear ?? now.getFullYear());
  const [month, setMonth] = useState(initialMonth ?? now.getMonth());
  const [localTodayYmd] = useState(() => toLocalYmd(new Date()));
  const todayYmd = today ?? localTodayYmd;

  const monthLabel = new Date(year, month, 1).toLocaleDateString(
    getActiveRegionalProfile().locale,
    {
      month: 'long',
      year: 'numeric',
    },
  );

  const changeMonth = (nextYear: number, nextMonth: number) => {
    setYear(nextYear);
    setMonth(nextMonth);
    onSelectDay?.(null);
    onMonthChange?.(nextYear, nextMonth);
  };

  const goPrev = () => {
    if (month === 0) changeMonth(year - 1, 11);
    else changeMonth(year, month - 1);
  };

  const goNext = () => {
    if (month === 11) changeMonth(year + 1, 0);
    else changeMonth(year, month + 1);
  };

  const goToday = () => {
    const [ty, tm] = todayYmd.split('-').map(Number);
    changeMonth(ty ?? year, (tm ?? month + 1) - 1);
    onSelectDay?.(todayYmd);
  };

  return (
    <div
      className={clsx(className)}
      role="region"
      aria-label={`Attendance calendar for ${monthLabel}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="font-display text-sm font-bold text-(--color-text-primary)">
          {monthLabel}
          {isLoading && (
            <span className="ml-2 text-xs font-semibold text-(--color-text-muted)">Loading...</span>
          )}
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous month"
            className="rounded-[var(--radius-md)] border border-(--border-color) bg-(--color-card-bg) p-1.5 text-(--color-text-secondary) transition-colors hover:bg-(--color-field-bg) hover:text-(--color-text-primary)"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="rounded-[var(--radius-md)] border border-(--border-color) bg-(--color-card-bg) px-2.5 py-1.5 text-xs font-semibold text-(--color-text-secondary) transition-colors hover:bg-(--color-field-bg) hover:text-(--color-text-primary)"
          >
            Today
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next month"
            className="rounded-[var(--radius-md)] border border-(--border-color) bg-(--color-card-bg) p-1.5 text-(--color-text-secondary) transition-colors hover:bg-(--color-field-bg) hover:text-(--color-text-primary)"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <MonthCalendarGrid
        year={year}
        month={month}
        ariaLabel={`Attendance days for ${monthLabel}`}
        todayYmd={todayYmd}
        selectedDay={selectedDay}
        onSelectDay={(ymd) => onSelectDay?.(selectedDay === ymd ? null : ymd)}
        getDayAriaLabel={({ ymd, isToday }) => buildAttendanceDayLabel(ymd, isToday, days[ymd])}
        getDayButtonClassName={({ ymd, isSelected, isToday }) => {
          const counts = days[ymd];
          const status = counts ? dominantStatus(counts) : 'unmarked';
          return dayCellClass(status, isSelected, isToday);
        }}
        renderDayContent={({ ymd, day, isToday }) => {
          const counts = days[ymd];
          const statuses = activeStatuses(counts);
          return (
            <>
              <span
                className={clsx(
                  'text-11 flex h-5 w-5 items-center justify-center rounded-full font-mono font-bold tabular-nums',
                  isToday
                    ? 'bg-(--color-brand-solid) text-(--color-on-brand-solid)'
                    : 'text-(--color-text-primary)',
                )}
              >
                {day}
              </span>
              {statuses.length > 0 && (
                <span
                  className="mt-1 flex flex-wrap items-center justify-center gap-0.5"
                  aria-hidden="true"
                >
                  {statuses.slice(0, 2).map((s) => (
                    <AttendanceStatusGlyph key={s} status={s} className="h-3 w-3" />
                  ))}
                  {counts && counts.total > 0 && (
                    <span className="text-10 font-mono font-semibold text-(--color-text-muted) tabular-nums">
                      {counts.total}
                    </span>
                  )}
                </span>
              )}
            </>
          );
        }}
      />

      <div className="text-10 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-(--border-color) pt-2.5 font-semibold text-(--color-text-muted)">
        {ATTENDANCE_STATUS_ORDER.map((status) => (
          <span key={status} className="inline-flex items-center gap-1">
            <AttendanceStatusGlyph status={status} className="h-3.5 w-3.5" />
            {ATTENDANCE_STATUS_META[status].label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-full bg-(--color-brand-solid)"
          />
          Today
        </span>
      </div>
    </div>
  );
}

export function attendanceMonthRange(
  year: number,
  month: number,
): { fromDate: string; toDate: string } {
  return monthRange(year, month);
}

export default AttendanceMonthCalendar;

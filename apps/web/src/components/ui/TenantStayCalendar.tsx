'use client';

import { getActiveRegionalProfile } from '@/lib/regional';
import { useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MonthCalendarGrid, formatAccessibleDate } from './MonthCalendarGrid';
import {
  STAY_EVENT_META,
  StayEventGlyph,
  normalizeStayEventCategory,
  type StayEventCategory,
} from './StatusGlyphs';

export interface StayCalendarEvent {
  id: string;
  date: string;
  type: string;
  title: string;
  subtitle?: string;
}

interface TenantStayCalendarProps {
  moveInDate?: string | null;
  moveOutDate?: string | null;
  isActive?: boolean;
  events?: StayCalendarEvent[];
  className?: string;
}

const LEGEND_CATEGORIES: StayEventCategory[] = ['payment', 'complaint', 'leave', 'notice'];

function toLocalYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseToLocalYmd(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return toLocalYmd(d);
}

export function buildStayDayLabel(
  ymd: string,
  options: {
    isToday: boolean;
    inStay: boolean;
    isMoveIn: boolean;
    isMoveOut: boolean;
    events: StayCalendarEvent[];
  },
): string {
  const parts: string[] = [formatAccessibleDate(ymd)];
  if (options.isToday) parts.push('Today');
  if (options.inStay) parts.push('in stay');
  if (options.isMoveIn) parts.push('move-in');
  if (options.isMoveOut) parts.push('move-out');

  if (options.events.length === 0) {
    parts.push('no events');
    return parts.join(', ');
  }

  const categoryCounts = new Map<StayEventCategory, number>();
  for (const event of options.events) {
    const category = normalizeStayEventCategory(event.type);
    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
  }
  for (const [category, count] of categoryCounts) {
    const meta = STAY_EVENT_META[category];
    const word = count === 1 ? meta.label.toLowerCase() : meta.plural;
    parts.push(`${count} ${word}`);
  }
  return parts.join(', ');
}

export function TenantStayCalendar({
  moveInDate,
  moveOutDate,
  isActive = true,
  events = [],
  className,
}: TenantStayCalendarProps) {
  // Mount-stable clock reads (react/purity): useMemo factories run during render,
  // so impure calls move to a state initializer, which the rule blesses.
  const [fallbackNow] = useState(() => new Date());
  const todayYmd = useMemo(() => toLocalYmd(fallbackNow), [fallbackNow]);
  const initial = useMemo(() => {
    const base = moveInDate ? new Date(parseToLocalYmd(moveInDate) + 'T00:00:00') : fallbackNow;
    const safe = Number.isNaN(base.getTime()) ? fallbackNow : base;
    return { year: safe.getFullYear(), month: safe.getMonth() };
  }, [moveInDate, fallbackNow]);

  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [selected, setSelected] = useState<string | null>(null);

  const moveInYmd = moveInDate ? parseToLocalYmd(moveInDate) : '';
  const moveOutYmd = moveOutDate ? parseToLocalYmd(moveOutDate) : '';
  const stayEndYmd = moveOutYmd || (isActive ? todayYmd : '');

  const eventsByDay = useMemo(() => {
    const map = new Map<string, StayCalendarEvent[]>();
    for (const e of events) {
      const ymd = parseToLocalYmd(e.date);
      if (!ymd) continue;
      const list = map.get(ymd) ?? [];
      list.push(e);
      map.set(ymd, list);
    }
    return map;
  }, [events]);

  const monthLabel = new Date(year, month, 1).toLocaleDateString(
    getActiveRegionalProfile().locale,
    {
      month: 'long',
      year: 'numeric',
    },
  );

  const goPrev = () => {
    if (month === 0) {
      setYear(year - 1);
      setMonth(11);
    } else {
      setMonth(month - 1);
    }
    setSelected(null);
  };

  const goNext = () => {
    if (month === 11) {
      setYear(year + 1);
      setMonth(0);
    } else {
      setMonth(month + 1);
    }
    setSelected(null);
  };

  const goToday = () => {
    const now = new Date();
    setYear(now.getFullYear());
    setMonth(now.getMonth());
    setSelected(todayYmd);
  };

  const isInStay = (ymd: string): boolean => {
    if (!moveInYmd || !ymd) return false;
    if (ymd < moveInYmd) return false;
    if (stayEndYmd && ymd > stayEndYmd) return false;
    return true;
  };

  const selectedEvents = selected ? (eventsByDay.get(selected) ?? []) : [];

  return (
    <div
      className={clsx(className)}
      role="region"
      aria-label={`Tenancy calendar for ${monthLabel}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="font-display text-sm font-bold text-(--color-text-primary)">{monthLabel}</p>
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
        ariaLabel={`Tenancy stay days for ${monthLabel}`}
        todayYmd={todayYmd}
        selectedDay={selected}
        onSelectDay={(ymd) => setSelected(ymd === selected ? null : ymd)}
        getDayAriaLabel={({ ymd, isToday }) =>
          buildStayDayLabel(ymd, {
            isToday,
            inStay: isInStay(ymd),
            isMoveIn: ymd === moveInYmd,
            isMoveOut: moveOutYmd !== '' && ymd === moveOutYmd,
            events: eventsByDay.get(ymd) ?? [],
          })
        }
        getDayButtonClassName={({ ymd, isSelected }) => {
          const inStay = isInStay(ymd);
          return clsx(
            'relative flex min-h-12 flex-col items-center justify-start overflow-hidden rounded-[var(--radius-md)] border px-1 pt-1.5 pb-1.5 transition-colors',
            inStay
              ? 'border-(--color-brand-200) bg-(--color-brand-50)'
              : 'border-(--border-color) bg-(--color-card-bg) hover:bg-(--color-field-bg)',
            isSelected && 'ring-2 ring-(--color-brand-500) ring-offset-1',
          );
        }}
        renderDayContent={({ ymd, day, isToday }) => {
          const dayEvents = eventsByDay.get(ymd) ?? [];
          const inStay = isInStay(ymd);
          const isMoveIn = ymd === moveInYmd;
          const isMoveOut = moveOutYmd !== '' && ymd === moveOutYmd;
          const boundaryTag =
            isMoveIn && isMoveOut ? 'In/Out' : isMoveIn ? 'In' : isMoveOut ? 'Out' : null;

          return (
            <>
              {inStay && (
                <span
                  aria-hidden="true"
                  data-stay-rail="true"
                  className="absolute inset-x-1.5 top-0 h-0.5 rounded-full bg-(--color-brand-500)"
                />
              )}
              <span
                className={clsx(
                  'text-11 flex h-5 w-5 items-center justify-center rounded-full font-mono font-bold tabular-nums',
                  isToday
                    ? 'bg-(--color-brand-solid) text-(--color-on-brand-solid)'
                    : isMoveIn || isMoveOut
                      ? 'bg-(--color-text-primary) text-(--color-card-bg)'
                      : 'text-(--color-text-primary)',
                )}
              >
                {day}
              </span>
              {boundaryTag && (
                <span
                  aria-hidden="true"
                  data-stay-boundary={boundaryTag}
                  className="text-10 mt-0.5 font-mono leading-none font-bold text-(--color-brand-600)"
                >
                  {boundaryTag}
                </span>
              )}
              {dayEvents.length > 0 && (
                <span
                  className="mt-0.5 flex flex-wrap items-center justify-center gap-0.5"
                  aria-hidden="true"
                >
                  {dayEvents.slice(0, 2).map((e) => (
                    <StayEventGlyph key={e.id} type={e.type} className="h-3 w-3" />
                  ))}
                  {dayEvents.length > 2 && (
                    <span className="text-10 font-mono font-bold text-(--color-text-muted) tabular-nums">
                      +{dayEvents.length - 2}
                    </span>
                  )}
                </span>
              )}
            </>
          );
        }}
      />

      <div className="text-10 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-(--border-color) pt-2.5 font-semibold text-(--color-text-muted)">
        <span className="inline-flex items-center gap-1">
          <span
            aria-hidden="true"
            className="relative inline-block h-3 w-3 overflow-hidden rounded-sm border border-(--color-brand-200) bg-(--color-brand-50)"
          >
            <span className="absolute inset-x-0 top-0 h-0.5 bg-(--color-brand-500)" />
          </span>
          In stay
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-full bg-(--color-brand-solid)"
          />
          Today
        </span>
        {LEGEND_CATEGORIES.map((category) => (
          <span key={category} className="inline-flex items-center gap-1">
            <StayEventGlyph
              type={category === 'complaint' ? 'complaint_filed' : category}
              className="h-3.5 w-3.5"
            />
            {STAY_EVENT_META[category].label}
          </span>
        ))}
      </div>

      {selected && (
        <div className="mt-3 rounded-[var(--radius-md)] border border-(--border-color) bg-(--color-field-bg) p-3">
          <p className="text-xs font-bold text-(--color-text-primary)">
            {new Date(selected + 'T00:00:00').toLocaleDateString(
              getActiveRegionalProfile().locale,
              {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              },
            )}
          </p>
          {selectedEvents.length === 0 ? (
            <p className="mt-1 text-xs text-(--color-text-muted)">No events on this day.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {selectedEvents.map((e) => (
                <li key={e.id} className="flex items-start gap-2 text-xs">
                  <StayEventGlyph type={e.type} className="mt-0.5 h-3.5 w-3.5" />
                  <span>
                    <span className="font-semibold text-(--color-text-primary)">{e.title}</span>
                    {e.subtitle && (
                      <span className="block text-(--color-text-muted)">{e.subtitle}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default TenantStayCalendar;

'use client';

import { useId, useState, type MouseEvent } from 'react';
import { clsx } from 'clsx';
import * as Popover from '@radix-ui/react-popover';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { formatDateLabel } from '@/lib/format';
import { clampTime, currentTimeHHmm } from '@/lib/time-field';
import { CalendarMonth } from './CalendarMonth';
import { TimeField } from './TimeField';
import { TimeChips } from './TimePicker';
import {
  fieldControlBase,
  fieldControlBorderError,
  fieldControlBorderOk,
  fieldErrorClass,
  fieldHelperClass,
  fieldHintClass,
  fieldLabelClass,
} from '@/lib/field-styles';

// ── Types ──────────────────────────────────────────────

export interface DateTimePickerProps {
  /** `"YYYY-MM-DDTHH:mm"`, or `''` when the field holds nothing. */
  value: string;
  /** Always a string in the same form - never `undefined`. */
  onChange: (value: string) => void;
  label?: string;
  error?: string;
  helperText?: string;
  hint?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  name?: string;
  /** Inclusive `"YYYY-MM-DD"` bounds for the day grid. */
  min?: string;
  max?: string;
  clearable?: boolean;
  className?: string;
  'aria-label'?: string;
}

// ── Helpers ────────────────────────────────────────────

const DATE_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/;

function padZero(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function splitDateTime(value: string): { day: string; time: string } {
  const match = DATE_TIME.exec(value ?? '');
  if (!match) return { day: '', time: '' };
  return { day: match[1], time: match[2] };
}

function todayString(now: Date = new Date()): string {
  return `${now.getFullYear()}-${padZero(now.getMonth() + 1)}-${padZero(now.getDate())}`;
}

function displayLabel(value: string): string {
  const { day, time } = splitDateTime(value);
  if (day === '') return '';
  return time === '' ? formatDateLabel(day) : `${formatDateLabel(day)} · ${time}`;
}

// ── Component ──────────────────────────────────────────

/**
 * A day and a time in one popover: the month grid on top, a hairline, the segmented time field
 * under it, and `Now` / `Done` in the footer.
 *
 * The half-filled problem this solves: two native fields lose the popover between the halves, and
 * a grid that closed on a day pick would strand the time. So picking a day writes only to the
 * draft and the popover stays open; `Done` commits the pair. Escape or a click outside discards
 * the draft, which is the rule a draft-then-commit control has to pay for having a Done button.
 *
 * The stored value is `"YYYY-MM-DDTHH:mm"`, the shape every call site already posts.
 */
export function DateTimePicker({
  value,
  onChange,
  label,
  error,
  helperText,
  hint,
  placeholder,
  disabled = false,
  required,
  id,
  name,
  min,
  max,
  clearable = true,
  className,
  'aria-label': ariaLabel,
}: DateTimePickerProps) {
  const autoId = useId();
  // Unique per instance (`useId`), readable per field (the label slug).
  const inputId =
    id ?? `${label ? label.toLowerCase().replace(/\s+/g, '-') : 'date-time'}-${autoId}`;
  const seeded = splitDateTime(value);
  const anchor = seeded.day === '' ? todayString() : seeded.day;

  const [open, setOpen] = useState(false);
  const [draftDay, setDraftDay] = useState(seeded.day);
  const [draftTime, setDraftTime] = useState(seeded.time);
  const [viewYear, setViewYear] = useState(Number(anchor.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(Number(anchor.slice(5, 7)) - 1);

  const today = todayString();

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) return;
    const seed = splitDateTime(value);
    const day = seed.day === '' ? today : seed.day;
    setDraftDay(seed.day);
    setDraftTime(seed.time);
    setViewYear(Number(day.slice(0, 4)));
    setViewMonth(Number(day.slice(5, 7)) - 1);
  };

  /**
   * `Done` writes only a complete pair. A half pair would post `2026-12-14T`, which every caller's
   * schema rejects, so the popover closes and leaves the field as it was.
   */
  const commit = () => {
    if (draftDay !== '' && draftTime !== '') {
      // `min`/`max` bound the day, so the day is what is held inside them. The grid already
      // disables days outside the bounds; this catches a value that arrived already out of range.
      const day = clampTime(draftDay, min, max);
      const next = `${day}T${draftTime}`;
      if (next !== value) onChange(next);
    }
    setOpen(false);
  };

  const chooseNow = () => {
    onChange(`${today}T${currentTimeHHmm()}`);
    setOpen(false);
  };

  const clearValue = (event?: MouseEvent) => {
    event?.stopPropagation();
    onChange('');
  };

  const displayValue = displayLabel(value);
  const defaultPlaceholder = 'Select date and time...';
  const describedBy = error ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined;

  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      {label && (
        <div className="flex items-center justify-between gap-2">
          {/* The label names the control a person can reach: the trigger. Pointed at the hidden
              input it labelled nothing (the same defect `DocumentUpload` documents). */}
          <label htmlFor={`${inputId}-trigger`} className={fieldLabelClass}>
            {label}
            {required ? <span className="ml-0.5 text-(--color-danger-600)">*</span> : null}
          </label>
          {hint && <span className={fieldHintClass}>{hint}</span>}
        </div>
      )}

      {/* The form value lives on this hidden input, so `name` reaches a native form and a
          FormData read. This control is controlled-only and its `onChange` takes a string, so a
          react-hook-form caller drives it with `value` + `setValue` (see payments/new), not with
          `register()`: register's event-shaped onChange never reaches this node. */}
      <input id={inputId} name={name} type="hidden" value={value} disabled={disabled} />

      <div className="relative">
        <Popover.Root open={open} onOpenChange={handleOpenChange}>
          <Popover.Trigger asChild>
            <button
              type="button"
              id={`${inputId}-trigger`}
              disabled={disabled}
              className={clsx(
                fieldControlBase,
                'flex items-center justify-between gap-2 text-left',
                // Room for the clear button, drawn as a sibling over this field's right edge.
                clearable && value !== '' && !disabled && 'pr-9',
                !displayValue && 'text-(--color-text-muted)',
                error ? fieldControlBorderError : fieldControlBorderOk,
              )}
              aria-label={ariaLabel || label || defaultPlaceholder}
              aria-invalid={error ? true : undefined}
              aria-required={required || undefined}
              aria-expanded={open}
              aria-describedby={describedBy}
            >
              <span className="flex items-center gap-2 truncate">
                <CalendarIcon className="h-4 w-4 shrink-0 text-(--color-text-muted)" />
                <span className="truncate">
                  {displayValue || placeholder || defaultPlaceholder}
                </span>
              </span>
            </button>
          </Popover.Trigger>

          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={4}
              className="motion-picker z-50 w-72 rounded-[var(--radius-lg)] border border-(--border-color) bg-(--color-card-bg) p-3 shadow-[var(--shadow-dropdown)] outline-none"
            >
              <CalendarMonth
                viewYear={viewYear}
                viewMonth={viewMonth}
                onViewChange={(year, month) => {
                  setViewYear(year);
                  setViewMonth(month);
                }}
                selected={draftDay}
                onSelect={setDraftDay}
                onToday={() => setDraftDay(today)}
                today={today}
                min={min}
                max={max}
              />

              <div className="mt-3 border-t border-(--border-color) pt-3">
                <TimeField
                  label="Time"
                  ariaLabel={label ? `${label} time` : 'Time'}
                  value={draftTime}
                  onChange={setDraftTime}
                  disabled={disabled}
                />

                {/* The same common-times row the time-only field carries, so the two panels teach
                  one habit: a chip is one click, and a day pick never closes the panel. */}
                <div className="mt-2">
                  <TimeChips value={draftTime} onPick={setDraftTime} />
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-(--border-color) pt-2">
                <button
                  type="button"
                  onClick={chooseNow}
                  className="text-xs font-semibold text-(--color-brand-600) hover:underline"
                >
                  Now
                </button>
                <button
                  type="button"
                  onClick={commit}
                  className="text-xs font-semibold text-(--color-brand-600) hover:underline"
                >
                  Done
                </button>
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        {/* The clear control is a sibling of the trigger, never a child of it: nested interactive
          content inside a `<button>` is reachable by Enter only and reads as part of the field to
          assistive technology. A real button takes Space and Enter alike. */}
        {clearable && value !== '' && !disabled && (
          <button
            type="button"
            onClick={() => clearValue()}
            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-(--color-text-muted) transition-[background-color,color] duration-(--duration-hover) ease-(--ease-out-soft) hover:bg-(--color-surface-200) hover:text-(--color-text-primary)"
            aria-label="Clear date and time"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {error && (
        <p id={`${inputId}-error`} className={fieldErrorClass} role="alert">
          {error}
        </p>
      )}
      {helperText && !error && (
        <p id={`${inputId}-helper`} className={fieldHelperClass}>
          {helperText}
        </p>
      )}
    </div>
  );
}

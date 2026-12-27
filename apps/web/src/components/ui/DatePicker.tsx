'use client';

import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { clsx } from 'clsx';
import * as Popover from '@radix-ui/react-popover';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { CalendarMonth, MONTH_NAMES } from '@/components/ui/CalendarMonth';
import { composeDescribedBy } from '@/lib/field-a11y';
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

export interface DatePickerProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'onChange' | 'value' | 'defaultValue' | 'min' | 'max'
> {
  value?: string;
  defaultValue?: string;
  /**
   * Called with the picked value, always as a string.
   *
   * It used to deliver a change event on the hidden input when one existed, so a
   * caller typed for a string silently received an object - a filter would write
   * an event into the address bar and never apply. Every caller in the app wants
   * the value, so that is the contract.
   */
  onChange?: (value: string) => void;
  label?: string;
  error?: string;
  helperText?: string;
  hint?: string;
  placeholder?: string;
  type?: 'date' | 'month';
  min?: string | number;
  max?: string | number;
  clearable?: boolean;
  leftIcon?: React.ReactNode;
  className?: string;
}

// ── Constants & Helpers ────────────────────────────────

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function padZero(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export interface CalendarView {
  year: number;
  /** 0-based, like `Date.getMonth()`. */
  month: number;
  day: number;
}

/**
 * The value's own digits as a calendar date. Never `new Date('2026-03-01')`,
 * which parses as UTC midnight and then reads `getMonth()` in local time: west
 * of UTC that lands on February, so the calendar opened a month early with
 * nothing selected.
 */
export function calendarView(value: string): CalendarView | null {
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = match[3] ? Number(match[3]) : 1;
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/**
 * The month the calendar opens on: the value's own month, or today's when the
 * field is empty or holds something unreadable. `now` is a parameter so a test
 * can pin the clock.
 */
export function pickerView(value: string, now: Date = new Date()): CalendarView {
  return (
    calendarView(value) ?? {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    }
  );
}

/**
 * The id a date field's parts are built from: the label's slug plus the per-instance `useId`, so
 * two fields labelled "Date" on one page never share an id. A caller-supplied `id` wins outright.
 *
 * It is exported because the id rule has to be checkable without rendering: another test file
 * replaces this module for a whole process, so a rendered copy here would sometimes be that stub.
 */
export function dateFieldId(label: string | undefined, autoId: string, id?: string): string {
  const slug = label ? label.toLowerCase().replace(/\s+/g, '-') : 'date';
  return id ?? `${slug}-${autoId}`;
}

function getTodayString(type: 'date' | 'month'): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = padZero(d.getMonth() + 1);
  if (type === 'month') return `${y}-${m}`;
  return `${y}-${m}-${padZero(d.getDate())}`;
}

function formatDisplay(value: string, type: 'date' | 'month'): string {
  if (!value) return '';
  if (type === 'month') {
    const parts = value.split('-');
    if (parts.length >= 2) {
      const year = parts[0];
      const monthIdx = parseInt(parts[1], 10) - 1;
      if (monthIdx >= 0 && monthIdx < 12) {
        return `${MONTH_SHORT[monthIdx]} ${year}`;
      }
    }
    return value;
  }
  const parts = value.split('-');
  if (parts.length >= 3) {
    const year = parts[0];
    const monthIdx = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    if (monthIdx >= 0 && monthIdx < 12 && !isNaN(day)) {
      return `${day} ${MONTH_SHORT[monthIdx]} ${year}`;
    }
  }
  return value;
}

interface MonthPickerGridProps {
  viewYear: number;
  current: string;
  thisMonth: string;
  minStr?: string;
  maxStr?: string;
  onSelectMonth: (monthIdx: number) => void;
}

export function MonthPickerGrid({
  viewYear,
  current,
  thisMonth,
  minStr,
  maxStr,
  onSelectMonth,
}: MonthPickerGridProps) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {MONTH_SHORT.map((m, idx) => {
        const monthStr = `${viewYear}-${padZero(idx + 1)}`;
        const isSelected = current === monthStr;
        const isThisMonth = thisMonth === monthStr;
        const isPastMin = minStr && monthStr < minStr.slice(0, 7);
        const isFutureMax = maxStr && monthStr > maxStr.slice(0, 7);
        const isMonthDisabled = isPastMin || isFutureMax;

        return (
          <button
            key={m}
            type="button"
            disabled={Boolean(isMonthDisabled)}
            onClick={() => onSelectMonth(idx)}
            aria-label={`${MONTH_NAMES[idx]} ${viewYear}`}
            aria-pressed={isSelected}
            aria-current={isThisMonth ? 'date' : undefined}
            className={clsx(
              'h-9 rounded-[var(--radius-md)] text-xs font-medium transition-colors duration-(--duration-hover) ease-(--ease-out-soft)',
              isSelected
                ? 'bg-(--color-brand-solid) font-bold text-(--color-on-brand-solid) shadow-[var(--shadow-xs)]'
                : isThisMonth
                  ? 'border border-(--color-brand-500) font-bold text-(--color-brand-600) hover:bg-(--color-field-bg)'
                  : 'text-(--color-text-primary) hover:bg-(--color-field-bg)',
              isMonthDisabled && 'pointer-events-none opacity-30',
            )}
          >
            {m}
          </button>
        );
      })}
    </div>
  );
}

// ── Component ──────────────────────────────────────────

export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(
  (
    {
      value: valueProp,
      defaultValue,
      onChange,
      label,
      error,
      helperText,
      hint,
      placeholder,
      type = 'date',
      min,
      max,
      clearable = true,
      leftIcon,
      className,
      id,
      name,
      disabled = false,
      required,
      'aria-label': ariaLabel,
      'aria-describedby': ariaDescribedBy,
      ...rest
    },
    ref,
  ) => {
    const autoId = useId();
    // The slug keeps the id readable; `useId` keeps it unique. Two fields labelled "Date" on one
    // page used to share an id, so the second label drove the first field.
    const inputId = dateFieldId(label, autoId, id);
    const describedBy = composeDescribedBy(
      error && `${inputId}-error`,
      !error && helperText && `${inputId}-helper`,
      ariaDescribedBy,
    );
    const minStr = min !== undefined && min !== null ? String(min) : undefined;
    const maxStr = max !== undefined && max !== null ? String(max) : undefined;
    const nativeRef = useRef<HTMLInputElement>(null);
    useImperativeHandle(ref, () => nativeRef.current as HTMLInputElement);

    const isControlled = valueProp !== undefined;
    const [uncontrolled, setUncontrolled] = useState(String(defaultValue ?? ''));
    const [open, setOpen] = useState(false);

    // Sync from RHF reset() which sets native input value via ref
    useEffect(() => {
      const el = nativeRef.current;
      if (!el || isControlled) return;
      const sync = () => setUncontrolled(el.value);
      const t = window.setTimeout(sync, 0);
      el.addEventListener('change', sync);
      return () => {
        window.clearTimeout(t);
        el.removeEventListener('change', sync);
      };
    }, [isControlled]);

    const current = isControlled ? String(valueProp ?? '') : uncontrolled;

    // View state for popover calendar (year, month). Read from the value's own
    // digits: `new Date('2026-03-01')` is UTC midnight and its local
    // `.getMonth()` opened February west of UTC. `pickerView` is that one reader;
    // an empty or unreadable value opens on today.
    const initialView = pickerView(current);
    const [viewYear, setViewYear] = useState<number>(initialView.year);
    const [viewMonth, setViewMonth] = useState<number>(initialView.month);
    const [prevCurrent, setPrevCurrent] = useState(current);
    const [prevOpen, setPrevOpen] = useState(open);

    // Update view when value changes and popover is closed
    // (guarded render-time adjustment instead of an effect).
    if (prevCurrent !== current || prevOpen !== open) {
      setPrevCurrent(current);
      setPrevOpen(open);
      if (!open && current) {
        const view = calendarView(current);
        if (view) {
          setViewYear(view.year);
          setViewMonth(view.month);
        }
      }
    }

    const emitChange = useCallback(
      (next: string) => {
        const el = nativeRef.current;
        if (el) {
          el.value = next;
        }
        if (!isControlled) setUncontrolled(next);
        if (onChange) {
          onChange(next);
        }
      },
      [isControlled, onChange],
    );

    const handleSelectMonth = (monthIdx: number) => {
      const formatted = `${viewYear}-${padZero(monthIdx + 1)}`;
      emitChange(formatted);
      setOpen(false);
    };

    const handleClear = (e?: React.MouseEvent) => {
      e?.stopPropagation();
      emitChange('');
    };

    const handlePrev = () => {
      if (type === 'month') {
        setViewYear((y) => y - 1);
      } else {
        if (viewMonth === 0) {
          setViewMonth(11);
          setViewYear((y) => y - 1);
        } else {
          setViewMonth((m) => m - 1);
        }
      }
    };

    const handleNext = () => {
      if (type === 'month') {
        setViewYear((y) => y + 1);
      } else {
        if (viewMonth === 11) {
          setViewMonth(0);
          setViewYear((y) => y + 1);
        } else {
          setViewMonth((m) => m + 1);
        }
      }
    };

    const today = getTodayString('date');
    const thisMonth = getTodayString('month');

    const defaultPlaceholder = type === 'month' ? 'Select month...' : 'Select date...';
    const displayValue = formatDisplay(current, type);

    return (
      <div className={clsx('flex flex-col gap-1.5', className)}>
        {label && (
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${inputId}-trigger`} className={fieldLabelClass}>
              {label}
              {required ? <span className="ml-0.5 text-(--color-danger-600)">*</span> : null}
            </label>
            {hint && <span className={fieldHintClass}>{hint}</span>}
          </div>
        )}

        {/* Hidden native input for RHF register/ref/reset. `value` alone controls it: passing
            `defaultValue` beside a `value` makes React treat one input as both controlled and
            uncontrolled, and after the first emit the two disagree about what the form holds. */}
        <input
          ref={nativeRef}
          id={inputId}
          name={name}
          type="hidden"
          value={current}
          disabled={disabled}
          {...rest}
        />

        <div className="relative">
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger asChild>
              <button
                type="button"
                id={`${inputId}-trigger`}
                disabled={disabled}
                className={clsx(
                  fieldControlBase,
                  'flex items-center justify-between gap-2 text-left',
                  // Room for the clear button, drawn as a sibling over this field's right edge.
                  clearable && current && !disabled && 'pr-9',
                  !current && 'text-(--color-text-muted)',
                  error ? fieldControlBorderError : fieldControlBorderOk,
                )}
                aria-label={ariaLabel || label || defaultPlaceholder}
                aria-invalid={error ? true : undefined}
                aria-required={required || undefined}
                aria-describedby={describedBy}
              >
                <span className="flex items-center gap-2 truncate">
                  {leftIcon ? (
                    <span className="text-(--color-text-muted) [&_svg]:h-4 [&_svg]:w-4">
                      {leftIcon}
                    </span>
                  ) : (
                    <CalendarIcon className="h-4 w-4 shrink-0 text-(--color-text-muted)" />
                  )}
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
                className="motion-pop z-50 w-72 rounded-[var(--radius-lg)] border border-(--border-color) bg-(--color-card-bg) p-3 shadow-[var(--shadow-dropdown)] outline-none"
              >
                {/* Header. The day view draws its own inside `CalendarMonth`, so this one must not
                  repeat it: two titles and two pairs of arrows is what the extraction left behind. */}
                {type === 'month' && (
                  <div className="mb-3 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={handlePrev}
                      className="rounded-[var(--radius-md)] p-1.5 text-(--color-text-secondary) transition-colors duration-(--duration-hover) ease-(--ease-out-soft) hover:bg-(--color-field-bg) hover:text-(--color-text-primary)"
                      aria-label="Previous"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    <div className="text-sm font-bold text-(--color-text-primary)">{viewYear}</div>

                    <button
                      type="button"
                      onClick={handleNext}
                      className="rounded-[var(--radius-md)] p-1.5 text-(--color-text-secondary) transition-colors duration-(--duration-hover) ease-(--ease-out-soft) hover:bg-(--color-field-bg) hover:text-(--color-text-primary)"
                      aria-label="Next"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Day Grid View */}
                {type === 'date' && (
                  <CalendarMonth
                    viewYear={viewYear}
                    viewMonth={viewMonth}
                    onViewChange={(year, month) => {
                      setViewYear(year);
                      setViewMonth(month);
                    }}
                    selected={current}
                    onSelect={(day) => {
                      emitChange(day);
                      setOpen(false);
                    }}
                    onToday={() => {
                      emitChange(today);
                      setOpen(false);
                    }}
                    onClear={
                      current
                        ? () => {
                            emitChange('');
                            setOpen(false);
                          }
                        : undefined
                    }
                    today={today}
                    min={minStr}
                    max={maxStr}
                  />
                )}

                {/* Month Grid View */}
                {type === 'month' && (
                  <div>
                    <MonthPickerGrid
                      viewYear={viewYear}
                      current={current}
                      thisMonth={thisMonth}
                      minStr={minStr}
                      maxStr={maxStr}
                      onSelectMonth={handleSelectMonth}
                    />

                    {/* Shortcuts */}
                    <div className="mt-3 flex items-center justify-between border-t border-(--border-color) pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          emitChange(thisMonth);
                          setOpen(false);
                        }}
                        className="text-xs font-semibold text-(--color-brand-600) hover:underline"
                      >
                        This Month
                      </button>
                      {current && (
                        <button
                          type="button"
                          onClick={() => {
                            emitChange('');
                            setOpen(false);
                          }}
                          className="text-xs font-medium text-(--color-text-muted) hover:text-(--color-text-primary)"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>

          {/* The clear control is a sibling of the trigger, never a child of it: a `role="button"`
            span inside a `<button>` is nested interactive content, reachable by Enter only and
            invisible to assistive technology as a separate control. A real button takes Space and
            Enter alike, and its press cannot reach the trigger's open handler. */}
          {clearable && current && !disabled && (
            <button
              type="button"
              onClick={() => handleClear()}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-(--color-text-muted) transition-[background-color,color] duration-(--duration-hover) ease-(--ease-out-soft) hover:bg-(--color-surface-200) hover:text-(--color-text-primary)"
              aria-label="Clear date"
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
  },
);

DatePicker.displayName = 'DatePicker';

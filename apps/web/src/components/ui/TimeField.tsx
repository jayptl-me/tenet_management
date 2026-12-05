'use client';

import {
  useId,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { clsx } from 'clsx';
import {
  clampTime,
  digitsOf,
  joinTime,
  nextSegmentText,
  normalizeTime,
  settleValue,
  shiftTime,
  splitTime,
  type TimeParts,
} from '@/lib/time-field';
import {
  fieldControlBase,
  fieldControlBorderError,
  fieldControlBorderOk,
  fieldErrorClass,
  fieldHelperClass,
  fieldHintClass,
  fieldLabelClass,
} from '@/lib/field-styles';

// ── The segment machine ────────────────────────────────
// Kept as pure functions outside the component so the typing rules can be
// tested without a DOM. The component only moves focus and draws.

export type TimeSegment = 'hour' | 'minute';

export interface SegmentResult {
  draft: TimeParts;
  /** The segment the caret belongs in after this keystroke, or null to stay. */
  focus: TimeSegment | null;
}

function withSegment(draft: TimeParts, segment: TimeSegment, text: string): TimeParts {
  return segment === 'hour' ? { ...draft, hour: text } : { ...draft, minute: text };
}

/**
 * One keystroke, as the field sees it.
 *
 * An empty input means the segment was cleared. Text with no digit in it (a letter, a stray
 * symbol) is not a keystroke the field understands, so the draft is returned untouched rather
 * than wiping what the operator already typed.
 */
export function typeSegment(
  draft: TimeParts,
  segment: TimeSegment,
  raw: string,
  hour12 = false,
): SegmentResult {
  if (raw === '') return { draft: withSegment(draft, segment, ''), focus: null };
  const digits = digitsOf(raw);
  if (digits === '') return { draft, focus: null };
  const text = nextSegmentText(segment, digits, hour12);
  if (text === null) {
    // The keystroke cannot be part of a real time, so it is refused: the draft stays exactly as
    // it was and nothing is committed. A fresh object is returned on purpose - a controlled input
    // that is handed the same state does not re-render, and the rejected digits the browser put in
    // the box would stay on screen. This way the box is redrawn from the draft.
    return { draft: { ...draft }, focus: null };
  }
  return {
    draft: withSegment(draft, segment, text),
    // Two digits is a finished segment: the caret belongs in the other one.
    focus: text.length === 2 && segment === 'hour' ? 'minute' : null,
  };
}

/** Backspace on a segment: it goes back to `--`, and the draft never carries a guess. */
export function clearSegment(draft: TimeParts, segment: TimeSegment): TimeParts {
  return withSegment(draft, segment, '');
}

// ── Types ──────────────────────────────────────────────

export interface TimeFieldProps {
  /** `"HH:mm"`, or `''` when the field holds nothing. This component never owns the value. */
  value: string;
  /** Always a string: `"HH:mm"`, or `''` when cleared - never `undefined`. */
  onChange: (value: string) => void;
  label?: string;
  error?: string;
  helperText?: string;
  hint?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  /** Carried by the hidden form input, the same seam `DatePicker` and `DateTimePicker` keep. */
  name?: string;
  /** `"HH:mm"` bounds. A complete time outside them is clamped when the field is left. */
  min?: string;
  max?: string;
  className?: string;
  ariaLabel?: string;
  /** The root element, so a popover hung off this field can measure it instead of guessing. */
  containerRef?: Ref<HTMLDivElement>;
  /** Rendered inside the control after the segments. `TimePicker` puts its clock button here. */
  trailing?: ReactNode;
}

// ── Constants ──────────────────────────────────────────

/**
 * This app writes times the way a rota does: 24-hour, no AM/PM segment. A display format the
 * office did not ask for is worse than one it did, so the field is pinned here rather than read
 * from the browser locale.
 */
const HOUR12 = false;

// ── Component ──────────────────────────────────────────

export function TimeField({
  value,
  onChange,
  label,
  error,
  helperText,
  hint,
  disabled = false,
  required,
  id,
  name,
  className,
  ariaLabel,
  min,
  max,
  trailing,
  containerRef,
}: TimeFieldProps) {
  const autoId = useId();
  // Unique per instance (`useId`), readable per field (the label slug).
  const fieldId =
    id ?? `${label ? label.toLowerCase().replace(/\s+/g, '-') : 'time-field'}-${autoId}`;
  const hourRef = useRef<HTMLInputElement>(null);
  const minuteRef = useRef<HTMLInputElement>(null);

  const start = splitTime(value);
  const [draft, setDraft] = useState<TimeParts>({ hour: start.hour, minute: start.minute });
  // The value the draft was built from. A new one from the form (a reset, a prefilled record)
  // replaces the draft; a keystroke the parent has not received yet does not.
  const [prevValue, setPrevValue] = useState(value);
  // The last value this field sent out. A half-cleared field stores `''` while the other segment
  // still shows digits, so adopting that echo back would wipe what the operator kept. The echo is
  // good for that one round trip only; `settleValue` spends it as soon as the parent's answer arrives.
  const [emitted, setEmitted] = useState<string | null>(null);
  if (prevValue !== value) {
    setPrevValue(value);
    const settled = settleValue(value, emitted);
    setEmitted(settled.echo);
    if (!settled.keepDraft) {
      const next = splitTime(value);
      setDraft({ hour: next.hour, minute: next.minute });
    }
  }

  const emit = (nextDraft: TimeParts) => {
    const complete = joinTime(nextDraft);
    if (complete === '') return;
    // Bounds apply wherever a complete time is committed, not only when the field is left: a
    // segment typed or stepped past the limit must not sit in the form unbounded until blur.
    const next = clampTime(complete, min, max);
    if (next !== value) {
      setEmitted(next);
      onChange(next);
    }
  };

  const handleSegmentChange = (segment: TimeSegment, raw: string) => {
    const result = typeSegment(draft, segment, raw, HOUR12);
    setDraft(result.draft);
    emit(result.draft);
    if (result.focus === 'minute') minuteRef.current?.focus();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>, segment: TimeSegment) => {
    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      if (draft[segment] === '') {
        // Already empty: step back a segment the way the native control does.
        if (segment === 'minute') hourRef.current?.focus();
        return;
      }
      const next = clearSegment(draft, segment);
      setDraft(next);
      emit(next);
      return;
    }

    if (event.key === 'ArrowLeft' && segment === 'minute') {
      event.preventDefault();
      hourRef.current?.focus();
      return;
    }
    if (event.key === 'ArrowRight' && segment === 'hour') {
      event.preventDefault();
      minuteRef.current?.focus();
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const step = (event.key === 'ArrowUp' ? 1 : -1) * (segment === 'hour' ? 60 : 1);
      const base = joinTime(draft) || '00:00';
      const next = splitTime(shiftTime(base, step));
      setDraft(next);
      emit(next);
    }
  };

  const handlePaste = (event: ReactClipboardEvent<HTMLInputElement>) => {
    const parsed = normalizeTime(event.clipboardData.getData('text'));
    // An unreadable paste is left to the browser, which can only keep its digits.
    if (parsed === '') return;
    event.preventDefault();
    const next = splitTime(parsed);
    setDraft(next);
    if (parsed !== value) onChange(clampTime(parsed, min, max));
    minuteRef.current?.focus();
  };

  const handleBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    const complete = joinTime(draft);
    if (complete === '') return;
    const clamped = clampTime(complete, min, max);
    if (clamped !== complete) {
      setDraft(splitTime(clamped));
      if (clamped !== value) onChange(clamped);
      return;
    }
    if (complete !== value) onChange(complete);
  };

  const selectAll = (event: ReactFocusEvent<HTMLInputElement>) => event.currentTarget.select();
  const describedBy = error ? `${fieldId}-error` : helperText ? `${fieldId}-helper` : undefined;

  const segmentClass =
    'w-6 rounded-[var(--radius-sm)] bg-transparent py-0.5 text-center text-sm font-medium tabular-nums outline-none';

  return (
    <div ref={containerRef} data-time-field="" className={clsx('flex flex-col gap-1.5', className)}>
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`${fieldId}-hour`} className={fieldLabelClass}>
            {label}
            {required ? <span className="ml-0.5 text-(--color-danger-600)">*</span> : null}
          </label>
          {hint && <span className={fieldHintClass}>{hint}</span>}
        </div>
      )}

      {/* Hidden form value, the same seam `DatePicker` and `DateTimePicker` keep. */}
      {name && <input type="hidden" name={name} value={value} />}

      <div
        className={clsx(
          fieldControlBase,
          'flex items-center gap-0.5',
          error ? fieldControlBorderError : fieldControlBorderOk,
          disabled && 'cursor-not-allowed',
        )}
        onBlur={handleBlur}
      >
        <input
          ref={hourRef}
          id={`${fieldId}-hour`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={2}
          value={draft.hour}
          placeholder="09"
          disabled={disabled}
          aria-label={`${ariaLabel ?? label ?? 'Time'}, hours`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => handleSegmentChange('hour', event.target.value)}
          onKeyDown={(event) => handleKeyDown(event, 'hour')}
          onPaste={handlePaste}
          onFocus={selectAll}
          className={segmentClass}
        />
        <span aria-hidden="true" className="text-(--color-text-muted)">
          :
        </span>
        <input
          ref={minuteRef}
          id={`${fieldId}-minute`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={2}
          value={draft.minute}
          placeholder="00"
          disabled={disabled}
          aria-label={`${ariaLabel ?? label ?? 'Time'}, minutes`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => handleSegmentChange('minute', event.target.value)}
          onKeyDown={(event) => handleKeyDown(event, 'minute')}
          onPaste={handlePaste}
          onFocus={selectAll}
          className={segmentClass}
        />
        <span className="flex-1" />
        {trailing}
      </div>

      {error && (
        <p id={`${fieldId}-error`} className={fieldErrorClass} role="alert">
          {error}
        </p>
      )}
      {helperText && !error && (
        <p id={`${fieldId}-helper`} className={fieldHelperClass}>
          {helperText}
        </p>
      )}
    </div>
  );
}

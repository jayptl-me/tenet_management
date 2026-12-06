'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import * as Popover from '@radix-ui/react-popover';
import { Clock } from 'lucide-react';
import { clampTime, currentTimeHHmm } from '@/lib/time-field';
import { TimeField } from './TimeField';

/**
 * The four times the office actually books. A shift handover, midday, the evening round and the
 * night round. The live clock reads first in the row, labelled with the time it writes, and it is
 * read when the popover opens - never at module load.
 */
const QUICK_TIMES = ['09:00', '12:00', '18:00', '22:00'];

interface TimeChipsProps {
  value: string;
  onPick: (time: string) => void;
}

/**
 * One click instead of two scroll gestures, and a fixed row that cannot scroll - which is the
 * practical reason this is a chip row and not a column list.
 */
export function TimeChips({ value, onPick }: TimeChipsProps) {
  /* The first chip is the current time, and it is labelled with the time it will write.
     It used to say "Now", which made two chips with the same word on any form holding two time
     fields (check-in and check-out on /attendance/new): picking the wrong one wrote the wrong
     moment, and nothing on the chip said which it was. The date-time picker's own footer button
     is the one place "Now" belongs, because there it sets the date as well. */
  const now = currentTimeHHmm();
  const chips = [{ label: now, time: now }, ...QUICK_TIMES.map((time) => ({ label: time, time }))];

  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map((chip) => {
        const active = value === chip.time;
        return (
          <button
            key={chip.label}
            type="button"
            onClick={() => onPick(chip.time)}
            aria-pressed={active}
            className={clsx(
              // The hover runs at the ladder's hover step and names the properties it changes: a bare
              // `transition-all` animated every inherited property on every chip at Tailwind's 150 ms.
              'rounded-full border px-2.5 py-1 text-xs font-bold transition-[border-color,background-color,color,box-shadow] duration-(--duration-hover) ease-(--ease-out-soft)',
              active
                ? 'border-(--color-brand-600) bg-(--color-brand-50) text-(--color-brand-900) shadow-(--shadow-sm)'
                : 'border-(--border-color) bg-(--color-card-bg) text-(--color-text-secondary) hover:border-(--color-brand-300)',
            )}
          >
            {chip.label}
          </button>
        );
      })}
    </div>
  );
}

export interface TimePickerProps {
  /** `"HH:mm"`, or `''` when the field holds nothing. Never a `Date`, never `undefined`. */
  value: string;
  /** Always a string in that same form. */
  onChange: (value: string) => void;
  label?: string;
  error?: string;
  helperText?: string;
  hint?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  name?: string;
  /** `"HH:mm"` bounds, applied when the field is left. */
  min?: string;
  max?: string;
  className?: string;
  'aria-label'?: string;
}

/**
 * The segmented time field, plus one popover of common times hanging off its clock button. The
 * field itself is `TimeField`, so the two controls that write a time in this app cannot drift.
 */
export function TimePicker({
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
  min,
  max,
  className,
  'aria-label': ariaLabel,
}: TimePickerProps) {
  const [open, setOpen] = useState(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [geometry, setGeometry] = useState<{ width: number; offset: number } | null>(null);

  /* The chip row is a surface of this field, not a floating card: it opens under the field, at the
     field's own width, with both edges lined up. Measured on 2026-12-05, the panel was ~360 px
     against a 410 px field and its right edge was pinned to the clock button, so it read as a
     detached box sitting on the helper text.

     Radix positions a popover against its *trigger*, and this trigger is the clock button in the
     field's trailing slot - so `align="start"` would line the panel up with the button's left edge,
     a button's width in from the field's right edge, and `alignOffset` is what brings it back to
     the field's left edge. Both numbers are measured on open (and on resize while open); a guess
     would be wrong on the first screen with a wider or narrower field. */
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const field = fieldRef.current?.getBoundingClientRect();
      const trigger = triggerRef.current?.getBoundingClientRect();
      if (!field?.width) return;
      setGeometry({
        width: Math.round(field.width),
        offset: trigger ? Math.round(field.left - trigger.left) : 0,
      });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open]);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <TimeField
        containerRef={fieldRef}
        value={value}
        onChange={onChange}
        label={label}
        error={error}
        helperText={helperText}
        hint={hint}
        disabled={disabled}
        required={required}
        id={id}
        name={name}
        min={min}
        max={max}
        className={className}
        ariaLabel={ariaLabel}
        trailing={
          <Popover.Trigger asChild>
            <button
              ref={triggerRef}
              type="button"
              disabled={disabled}
              aria-label="Common times"
              className="control-press rounded-[var(--radius-sm)] p-1 text-(--color-text-muted) transition-colors hover:bg-(--color-field-bg) hover:text-(--color-text-primary)"
            >
              <Clock className="h-4 w-4" />
            </button>
          </Popover.Trigger>
        }
      />

      <Popover.Portal>
        {/* Anchored to the field, not to the clock button: `align="start"` lines the panel's left
            edge up with the field's left edge, and `fieldWidth` makes it the same width, so the chip
            row reads as the field's own surface. The max width still wins on a narrow window, where
            the five chips wrap inside the panel instead of pushing it past the viewport. */}
        <Popover.Content
          align="start"
          alignOffset={geometry?.offset ?? 0}
          sideOffset={4}
          collisionPadding={10}
          style={geometry ? { width: `${geometry.width}px` } : undefined}
          className="motion-picker z-50 max-w-[min(20rem,calc(100vw-1.25rem))] rounded-[var(--radius-md)] border border-(--border-color) bg-(--color-card-bg) p-2 shadow-(--shadow-dropdown) outline-none"
        >
          <TimeChips
            value={value}
            onPick={(time) => {
              onChange(clampTime(time, min, max));
              setOpen(false);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

TimePicker.displayName = 'TimePicker';

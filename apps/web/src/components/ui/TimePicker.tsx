'use client';

import { useState } from 'react';
import { clsx } from 'clsx';
import * as Popover from '@radix-ui/react-popover';
import { Clock } from 'lucide-react';
import { currentTimeHHmm } from '@/lib/time-field';
import { TimeField } from './TimeField';

/**
 * The four times the office actually books. A shift handover, midday, the evening round and the
 * night round. `Now` leads the row and is read when the popover opens, never at module load.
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
  const chips = [
    { label: 'Now', time: currentTimeHHmm() },
    ...QUICK_TIMES.map((time) => ({ label: time, time })),
  ];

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

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <TimeField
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
        {/* The trigger is the clock button at the field's right edge, so the row is aligned to that
            right edge: the popover grows leftwards and can never run off the window. Anchored to the
            button's left edge it opened to the right, Radix shifted it back to fit, and it landed
            flush against the window with the last chip clipped and the helper text covered.
            `collisionPadding` keeps that margin if a shift is ever needed anyway, and the max width
            makes the chips wrap inside a narrow panel instead of pushing the popover wider. */}
        <Popover.Content
          align="end"
          sideOffset={4}
          collisionPadding={10}
          className="motion-picker z-50 max-w-[min(20rem,calc(100vw-1.25rem))] rounded-[var(--radius-md)] border border-(--border-color) bg-(--color-card-bg) p-2 shadow-(--shadow-dropdown) outline-none"
        >
          <TimeChips
            value={value}
            onPick={(time) => {
              onChange(time);
              setOpen(false);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

TimePicker.displayName = 'TimePicker';

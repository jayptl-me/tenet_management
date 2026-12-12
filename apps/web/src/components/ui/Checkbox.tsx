'use client';

import { forwardRef, useCallback, useEffect, useRef, type InputHTMLAttributes } from 'react';
import { clsx } from 'clsx';
import { composeDescribedBy, useFieldA11y } from '@/lib/field-a11y';

export interface CheckboxBoxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /**
   * Half-selected, as a table's "select all" header is while only some rows are
   * chosen. `indeterminate` is a DOM property and not an attribute, so it is
   * passed as a prop and set on the node (see below).
   */
  indeterminate?: boolean;
}

/**
 * The checkbox, drawn in our own hand.
 *
 * The real `<input type="checkbox">` stays in the tree because forms and
 * react-hook-form read it, but it is `sr-only`: the browser paints nothing and
 * the span below is what the user sees - our border, our brand fill, our tick.
 *
 * Motion is the shared ladder, never a local number: the fill changes colour on
 * `--duration-hover`, the tick fades and settles from 0.5 scale on the same
 * rung, and the box presses with `.control-press` like every other control.
 * The four states are hover (border warms), checked (fill + tick), unchecked
 * (empty box) and focus (the product's ring). There is no close state: a tick
 * is either there or not, so it leaves as quickly as it arrives. Reduced motion
 * needs no rule here - the closing `prefers-reduced-motion` block in
 * `globals.css` zeroes every transition in the product, this one included.
 */
export const CheckboxBox = forwardRef<HTMLInputElement, CheckboxBoxProps>(
  ({ indeterminate = false, className, ...props }, ref) => {
    const inputRef = useRef<HTMLInputElement | null>(null);

    const setRefs = useCallback(
      (node: HTMLInputElement | null) => {
        inputRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    // A screen reader reads the mixed state off the DOM property, which React
    // cannot set from an attribute. The visible dash is drawn from the prop.
    useEffect(() => {
      if (inputRef.current) inputRef.current.indeterminate = indeterminate;
    }, [indeterminate]);

    // The box is "drawn on" (brand fill) whenever it is half-selected or checked.
    // `indeterminate` is known at render; a controlled `checked` is too, and an
    // uncontrolled one is caught by `peer-checked` below. One fill is chosen here,
    // never appended as a second `bg-*` that would tie with the empty-fill utility
    // and lose on source order - that tie is why the half-selected header kept the
    // pale field colour on 06d3d1e5.
    const drawnOn = indeterminate || props.checked === true;

    return (
      <span className={clsx('relative inline-grid h-4 w-4 shrink-0 place-items-center', className)}>
        <input ref={setRefs} type="checkbox" className="peer sr-only" {...props} />
        <span
          aria-hidden="true"
          className={clsx(
            'control-press absolute inset-0 rounded-[var(--radius-xs)] border',
            drawnOn
              ? 'border-(--color-brand-600) bg-(--color-brand-500)'
              : 'border-(--color-field-border) bg-(--color-field-bg)',
            'transition-colors duration-[var(--duration-hover)] ease-[var(--ease-out-soft)]',
            'hover:border-(--color-brand-500)',
            'peer-checked:border-(--color-brand-600) peer-checked:bg-(--color-brand-500)',
            'peer-focus-visible:ring-2 peer-focus-visible:ring-(--focus-ring-color) peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-(--focus-ring-offset-bg)',
            'peer-disabled:cursor-not-allowed peer-disabled:opacity-[var(--disabled-opacity)]',
          )}
        />
        {/* One mark at a time. Half-selected is drawn, never inferred from
            `:checked`, so the header can never show a tick and a dash together. */}
        {!indeterminate && (
          <svg
            aria-hidden="true"
            data-mark="check"
            viewBox="0 0 8 8"
            className={clsx(
              'pointer-events-none relative h-2.5 w-2.5 text-(--color-on-brand)',
              'scale-50 opacity-0 peer-checked:scale-100 peer-checked:opacity-100',
              'transition-[transform,opacity] duration-[var(--duration-hover)] ease-[var(--ease-out-soft)]',
            )}
          >
            <path
              d="M1.4 4.2 3.1 5.9 6.6 2.1"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
        {indeterminate && (
          <span
            aria-hidden="true"
            data-mark="dash"
            className="pointer-events-none absolute inset-0 m-auto h-[2px] w-2 rounded-[var(--radius-full)] bg-(--color-on-brand)"
          />
        )}
      </span>
    );
  },
);

CheckboxBox.displayName = 'CheckboxBox';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
  error?: string;
}

/**
 * Token-driven checkbox with label — replaces ad-hoc native checkboxes on edit
 * forms. The box itself is `CheckboxBox`; this only supplies the field chrome.
 */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  (
    { label, description, error, className, id, 'aria-describedby': ariaDescribedBy, ...props },
    ref,
  ) => {
    const {
      fieldId: checkboxId,
      errorId,
      descriptionId,
    } = useFieldA11y({ id, label, fallback: 'checkbox' });
    const describedBy = composeDescribedBy(
      error && errorId,
      description && descriptionId,
      ariaDescribedBy,
    );

    return (
      <div className={clsx('flex flex-col gap-1', className)}>
        <label
          htmlFor={checkboxId}
          className="group -m-1 flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] p-2 transition-colors duration-[var(--duration-hover)] hover:bg-(--color-field-bg)"
        >
          <CheckboxBox
            ref={ref}
            id={checkboxId}
            className="mt-0.5"
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            {...props}
          />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-(--color-text-primary)">{label}</span>
            {description && (
              <span
                id={descriptionId}
                className="mt-0.5 block text-xs text-(--color-text-secondary)"
              >
                {description}
              </span>
            )}
          </span>
        </label>
        {error && (
          <p id={errorId} className="text-12 font-medium text-(--color-danger-600)" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);

Checkbox.displayName = 'Checkbox';

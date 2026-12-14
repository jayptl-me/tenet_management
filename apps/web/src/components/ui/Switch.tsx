'use client';

import { forwardRef, type InputHTMLAttributes } from 'react';
import { clsx } from 'clsx';
import { composeDescribedBy, useFieldA11y } from '@/lib/field-a11y';

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  description?: string;
}

/**
 * Theme-aware toggle switch.
 * Uses CSS variable surfaces for consistent light/dark rendering.
 */
export const Switch = forwardRef<HTMLInputElement, SwitchProps>(
  ({ label, description, className, id, 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const { fieldId: switchId, descriptionId } = useFieldA11y({
      id,
      label,
      prefix: 'switch',
    });
    const describedBy = composeDescribedBy(description && descriptionId, ariaDescribedBy);

    return (
      <label
        htmlFor={switchId}
        className={clsx(
          'group -m-2 inline-flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] p-2',
          'transition-colors hover:bg-(--color-field-bg)',
          className,
        )}
      >
        <div className="relative mt-0.5 inline-flex h-6 w-11 shrink-0">
          <input
            ref={ref}
            id={switchId}
            type="checkbox"
            className="peer sr-only"
            aria-describedby={describedBy}
            {...props}
          />
          <span
            className={clsx(
              'absolute inset-0 rounded-full border border-(--border-color) transition-all duration-200 ease-out',
              'bg-(--color-surface-200)',
              'peer-checked:border-(--color-brand-600) peer-checked:bg-(--color-brand-500)',
              'peer-disabled:cursor-not-allowed peer-disabled:opacity-[var(--disabled-opacity)]',
              'peer-focus-visible:ring-2 peer-focus-visible:ring-(--focus-ring-color) peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-(--focus-ring-offset-bg)',
            )}
          />
          <span
            className={clsx(
              'absolute top-px left-px h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.2)] transition-all duration-200 ease-out',
              'peer-checked:translate-x-5 peer-checked:bg-white',
            )}
          />
        </div>
        {(label || description) && (
          <span className="min-w-0 flex-1">
            {label && (
              <span className="block text-sm font-semibold text-(--color-text-primary)">
                {label}
              </span>
            )}
            {description && (
              <span
                id={descriptionId}
                className="mt-0.5 block text-xs text-(--color-text-secondary)"
              >
                {description}
              </span>
            )}
          </span>
        )}
      </label>
    );
  },
);

Switch.displayName = 'Switch';

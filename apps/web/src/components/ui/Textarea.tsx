'use client';

import { forwardRef } from 'react';
import { clsx } from 'clsx';
import { composeDescribedBy, useFieldA11y } from '@/lib/field-a11y';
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

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
  hint?: string;
  leftIcon?: React.ReactNode;
}

// ── Component ──────────────────────────────────────────

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      label,
      error,
      helperText,
      hint,
      leftIcon,
      className,
      id,
      rows = 3,
      'aria-describedby': ariaDescribedBy,
      'aria-invalid': ariaInvalid,
      ...props
    },
    ref,
  ) => {
    const {
      fieldId: textareaId,
      errorId,
      helperId,
    } = useFieldA11y({ id, label, fallback: 'textarea' });
    const describedBy = composeDescribedBy(
      error && errorId,
      !error && helperText && helperId,
      ariaDescribedBy,
    );
    const isInvalid = Boolean(error) || ariaInvalid === true || ariaInvalid === 'true';

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={textareaId} className={fieldLabelClass}>
              {label}
              {props.required ? (
                <span aria-hidden="true" className="ml-0.5 text-(--color-danger-600)">
                  *
                </span>
              ) : null}
            </label>
            {hint && <span className={fieldHintClass}>{hint}</span>}
          </div>
        )}

        <div className="relative">
          {leftIcon && (
            <span className="pointer-events-none absolute top-5 left-3 text-(--color-text-muted) [&_svg]:h-4 [&_svg]:w-4">
              {leftIcon}
            </span>
          )}
          <textarea
            ref={ref}
            id={textareaId}
            rows={rows}
            className={clsx(
              fieldControlBase,
              'min-h-22 resize-y py-2.5',
              leftIcon && 'pl-9',
              isInvalid ? fieldControlBorderError : fieldControlBorderOk,
              className,
            )}
            aria-invalid={isInvalid ? true : undefined}
            aria-describedby={describedBy}
            {...props}
          />
        </div>

        {error && (
          <p id={errorId} className={fieldErrorClass} role="alert">
            {error}
          </p>
        )}
        {helperText && !error && (
          <p id={helperId} className={fieldHelperClass}>
            {helperText}
          </p>
        )}
      </div>
    );
  },
);

Textarea.displayName = 'Textarea';

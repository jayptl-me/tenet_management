'use client';

import { forwardRef, useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { Eye, EyeOff, X } from 'lucide-react';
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

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  hint?: string;
  /** Show an X button that clears the field (non-password fields only). */
  clearable?: boolean;
}

// ── Component ──────────────────────────────────────────

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      leftIcon,
      rightIcon,
      hint,
      className,
      id,
      type,
      clearable = false,
      value,
      onChange,
      'aria-describedby': ariaDescribedBy,
      'aria-invalid': ariaInvalid,
      ...props
    },
    ref,
  ) => {
    const { fieldId: inputId, errorId, helperId } = useFieldA11y({ id, label, fallback: 'input' });
    const describedBy = composeDescribedBy(
      error && errorId,
      !error && helperText && helperId,
      ariaDescribedBy,
    );
    const isInvalid = Boolean(error) || ariaInvalid === true || ariaInvalid === 'true';
    const [showPassword, setShowPassword] = useState(false);
    const isPassword = type === 'password';
    const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : type;
    const hasValue = typeof value === 'string' ? value.length > 0 : value != null;
    const showClear = clearable && !isPassword && hasValue && !props.disabled;

    const handleClear = () => {
      const el = (ref as { current?: HTMLInputElement | null })?.current ?? null;
      if (el) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(el, '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (onChange) {
        onChange({ target: { value: '' } } as unknown as React.ChangeEvent<HTMLInputElement>);
      }
    };

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={inputId} className={fieldLabelClass}>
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
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-(--color-text-muted) [&_svg]:h-4 [&_svg]:w-4">
              {leftIcon}
            </span>
          )}

          <input
            ref={ref}
            id={inputId}
            type={resolvedType}
            className={clsx(
              fieldControlBase,
              isInvalid ? fieldControlBorderError : fieldControlBorderOk,
              leftIcon && 'pl-9',
              (rightIcon || isPassword || showClear) && 'pr-9',
              className,
            )}
            aria-invalid={isInvalid ? true : undefined}
            aria-describedby={describedBy}
            value={value}
            onChange={onChange}
            {...props}
          />

          {isPassword && (
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-(--color-text-muted) transition-colors hover:text-(--color-text-secondary)"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}

          {showClear && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-0.5 text-(--color-text-muted) transition-colors hover:bg-(--color-surface-100) hover:text-(--color-text-primary)"
              aria-label="Clear field"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {rightIcon && !isPassword && !showClear && (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-(--color-text-muted) [&_svg]:h-4 [&_svg]:w-4">
              {rightIcon}
            </span>
          )}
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

Input.displayName = 'Input';

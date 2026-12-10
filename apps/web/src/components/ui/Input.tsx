'use client';

import { forwardRef, useCallback, useId, useRef, useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { Eye, EyeOff, X } from 'lucide-react';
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
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId =
      id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : `input-${generatedId}`);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const setRefs = useCallback(
      (node: HTMLInputElement | null) => {
        inputRef.current = node;
        if (typeof ref === 'function') {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      },
      [ref],
    );

    const [showPassword, setShowPassword] = useState(false);
    const isPassword = type === 'password';
    const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : type;
    const hasValue = typeof value === 'string' ? value.length > 0 : value != null;
    const showClear = clearable && !isPassword && hasValue && !props.disabled;

    const handleClear = () => {
      const el = inputRef.current;
      if (el) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(el, '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (onChange) {
        onChange({ target: { value: '' } } as unknown as React.ChangeEvent<HTMLInputElement>);
      }
      el?.focus();
    };

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={inputId} className={fieldLabelClass}>
              {label}
            </label>
            {hint && <span className={fieldHintClass}>{hint}</span>}
          </div>
        )}

        <div className="relative">
          {leftIcon && (
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[color:var(--color-text-muted)] [&_svg]:h-4 [&_svg]:w-4">
              {leftIcon}
            </span>
          )}

          <input
            ref={setRefs}
            id={inputId}
            type={resolvedType}
            value={value}
            onChange={onChange}
            className={clsx(
              fieldControlBase,
              error ? fieldControlBorderError : fieldControlBorderOk,
              leftIcon && 'pl-9',
              (rightIcon || isPassword || showClear) && 'pr-9',
              className,
            )}
            aria-invalid={error ? true : undefined}
            aria-describedby={
              error ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined
            }
            aria-label={props['aria-label'] || (label ? undefined : props.placeholder)}
            {...props}
          />

          {isPassword && (
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-0.5 text-[color:var(--color-text-muted)] transition-colors hover:text-[color:var(--color-text-secondary)] focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring-color)] focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--focus-ring-offset-bg)] focus-visible:outline-none"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}

          {showClear && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-0.5 text-[color:var(--color-text-muted)] transition-colors hover:bg-[color:var(--color-surface-100)] hover:text-[color:var(--color-text-primary)] focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring-color)] focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--focus-ring-offset-bg)] focus-visible:outline-none"
              aria-label="Clear field"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {rightIcon && !isPassword && !showClear && (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[color:var(--color-text-muted)] [&_svg]:h-4 [&_svg]:w-4">
              {rightIcon}
            </span>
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

Input.displayName = 'Input';

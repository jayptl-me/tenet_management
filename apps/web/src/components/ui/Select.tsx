'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Check, ChevronDown } from 'lucide-react';
import * as RadixSelect from '@radix-ui/react-select';
import { composeDescribedBy, useFieldA11y } from '@/lib/field-a11y';
import {
  fieldControlBase,
  fieldControlCompact,
  fieldControlBorderError,
  fieldControlBorderOk,
  fieldErrorClass,
  fieldHelperClass,
  fieldHintClass,
  fieldLabelClass,
} from '@/lib/field-styles';

// ── Types ──────────────────────────────────────────────

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<
  React.SelectHTMLAttributes<HTMLSelectElement>,
  'children' | 'size'
> {
  label?: string;
  error?: string;
  helperText?: string;
  hint?: string;
  options: SelectOption[];
  placeholder?: string;
  leftIcon?: React.ReactNode;
  /** Direct value callback for controlled form libraries. */
  onValueChange?: (value: string) => void;
  /** Compact metrics for dense filter bars (default 'md'). */
  size?: 'md' | 'compact';
}

// ── Component ──────────────────────────────────────────
// Themed Radix Select with a hidden native <select> so react-hook-form
// register() / reset() continue to work without Controller.

export const Select = forwardRef<HTMLSelectElement, SelectProps>((props, ref) => {
  const {
    label,
    error,
    helperText,
    hint,
    options,
    placeholder = 'Select...',
    leftIcon,
    size = 'md',
    className,
    id,
    name,
    value: valueProp,
    defaultValue,
    disabled,
    required,
    onChange,
    onValueChange,
    onBlur,
    'aria-describedby': ariaDescribedBy,
    ...rest
  } = props;
  // `useId` makes the id unique per instance; the label only makes it readable. Sharing one
  // label between two selects on a page used to give them the same id, so the second label
  // drove the first control.
  const {
    fieldId: selectId,
    labelId,
    errorId,
    helperId,
  } = useFieldA11y({ id, label, fallback: 'select' });
  const describedBy = composeDescribedBy(
    error && errorId,
    !error && helperText && helperId,
    ariaDescribedBy,
  );
  const nativeRef = useRef<HTMLSelectElement>(null);
  useImperativeHandle(ref, () => nativeRef.current as HTMLSelectElement);

  const isControlled = Object.prototype.hasOwnProperty.call(props, 'value');
  const [uncontrolled, setUncontrolled] = useState(String(defaultValue ?? ''));

  // Sync from RHF reset() which sets native select value via ref
  useEffect(() => {
    const el = nativeRef.current;
    if (!el) return;

    if (isControlled) {
      const next = String(valueProp ?? '');
      if (el.value !== next) el.value = next;
      return;
    }

    const sync = (val?: string) => {
      const next = val !== undefined ? val : el.value;
      setUncontrolled(next);
    };

    // Intercept programmatic assignment to el.value (e.g. from RHF reset())
    const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (desc?.set) {
      Object.defineProperty(el, 'value', {
        get() {
          return desc.get?.call(this);
        },
        set(v) {
          desc.set?.call(this, v);
          sync(String(v ?? ''));
        },
        configurable: true,
      });
    }

    sync();
    const changeHandler = () => sync();
    el.addEventListener('change', changeHandler);
    return () => {
      el.removeEventListener('change', changeHandler);
      if (desc) {
        try {
          Object.defineProperty(el, 'value', desc);
        } catch {
          // Ignore reset error on unmount
        }
      }
    };
  }, [isControlled, options, valueProp]);

  const current = isControlled ? String(valueProp ?? '') : uncontrolled;
  // Radix Select permits an empty root value; only empty item values use the sentinel.
  const EMPTY = '__empty__';
  // A `''` option is a real choice with its own label (e.g. the "Select relation" row), so it has
  // to open Radix's item as selected instead of leaving the root empty and the trigger placeholdered.
  const hasEmptyOption = options.some((opt) => opt.value === '');
  const radixValue = current === '' && hasEmptyOption ? EMPTY : current;

  const emitNativeChange = useCallback(
    (rawNext: string) => {
      const next = rawNext === EMPTY ? '' : rawNext;
      const el = nativeRef.current;
      if (el) {
        el.value = next;
      }
      if (!isControlled) setUncontrolled(next);
      if (onValueChange) onValueChange(next);
      if (onChange) {
        onChange({
          target: { name, value: next, type: 'select-one' },
          currentTarget: { name, value: next, type: 'select-one' },
        } as unknown as React.ChangeEvent<HTMLSelectElement>);
      }
    },
    [EMPTY, isControlled, name, onChange, onValueChange],
  );

  const selectedLabel = options.find((o) => o.value === current)?.label;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label id={labelId} htmlFor={selectId} className={fieldLabelClass}>
            {label}
            {required ? <span className="ml-0.5 text-(--color-danger-600)">*</span> : null}
          </label>
          {hint && <span className={fieldHintClass}>{hint}</span>}
        </div>
      )}

      {/* Hidden native select for RHF register/ref/reset */}
      <select
        ref={nativeRef}
        id={`${selectId}-native`}
        name={name}
        defaultValue={defaultValue}
        disabled={disabled}
        onChange={(e) => {
          if (!isControlled) setUncontrolled(e.target.value);
          onChange?.(e);
        }}
        onBlur={onBlur}
        className="pointer-events-none sr-only select-none"
        style={{ userSelect: 'none' }}
        tabIndex={-1}
        aria-hidden="true"
        {...rest}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>

      <RadixSelect.Root value={radixValue} onValueChange={emitNativeChange} disabled={disabled}>
        <RadixSelect.Trigger
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          aria-labelledby={label ? labelId : (rest['aria-labelledby'] as string | undefined)}
          aria-describedby={describedBy}
          aria-label={rest['aria-label'] || (!label ? placeholder || 'Select option' : undefined)}
          className={clsx(
            size === 'compact' ? fieldControlCompact : fieldControlBase,
            'group control-press flex cursor-pointer items-center justify-between gap-2 text-left',
            error ? fieldControlBorderError : fieldControlBorderOk,
            'data-[placeholder]:text-(--color-text-muted)',
            className,
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {leftIcon && (
              <span className="shrink-0 text-(--color-text-muted) [&_svg]:h-4 [&_svg]:w-4">
                {leftIcon}
              </span>
            )}
            <span
              title={selectedLabel ?? placeholder}
              className={clsx('truncate', !current && 'text-(--color-text-muted)')}
            >
              {selectedLabel ?? placeholder}
            </span>
          </span>
          <RadixSelect.Icon className="shrink-0 text-(--color-text-muted)">
            <ChevronDown className="h-4 w-4 transition-transform duration-(--duration-surface) ease-(--ease-out-soft) group-data-[state=open]:rotate-180" />
          </RadixSelect.Icon>
        </RadixSelect.Trigger>

        <RadixSelect.Portal>
          <RadixSelect.Content
            position="popper"
            sideOffset={4}
            className={clsx(
              'motion-pop z-50 max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden',
              'rounded-[var(--radius-md)] border border-(--border-color)',
              'bg-(--color-card-bg) shadow-[var(--shadow-lg)]',
            )}
          >
            <RadixSelect.Viewport className="p-1">
              {options.map((opt) => (
                <RadixSelect.Item
                  key={opt.value || EMPTY}
                  value={opt.value === '' ? EMPTY : opt.value}
                  disabled={opt.disabled}
                  className={clsx(
                    'relative flex cursor-pointer items-center rounded-[var(--radius-sm)] select-none',
                    'py-2 pr-3 pl-8 text-sm font-medium',
                    'text-(--color-text-primary) outline-none',
                    'data-[highlighted]:bg-(--color-field-bg-hover)',
                    'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
                  )}
                >
                  <span className="absolute left-2 flex h-4 w-4 items-center justify-center">
                    <RadixSelect.ItemIndicator>
                      <Check className="h-3.5 w-3.5 text-(--color-brand-600)" />
                    </RadixSelect.ItemIndicator>
                  </span>
                  <RadixSelect.ItemText>{opt.label}</RadixSelect.ItemText>
                </RadixSelect.Item>
              ))}
            </RadixSelect.Viewport>
          </RadixSelect.Content>
        </RadixSelect.Portal>
      </RadixSelect.Root>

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
});

Select.displayName = 'Select';

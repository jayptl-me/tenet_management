'use client';

import { clsx } from 'clsx';
import { SearchableSelect, type SearchableOption } from '@/components/ui/SearchableSelect';

interface ResourceSelectProps<T extends Record<string, unknown> = Record<string, unknown>> {
  label?: string;
  endpoint?: string;
  options?: SearchableOption[];
  value?: string;
  onChange?: (value: string) => void;
  error?: string;
  helperText?: string;
  placeholder?: string;
  className?: string;
  /** Param name to use as the value from fetched data */
  valueKey?: (keyof T & string) | string;
  /** Param name or function to derive the label */
  labelKey?: (keyof T & string) | string | ((item: T) => string);
  /** Optional function to derive a sublabel */
  sublabelFn?: (item: T) => string;
  /** Data path in the response (e.g., 'data' for { success, data }) */
  dataPath?: string;
  disabled?: boolean;
  name?: string;
  id?: string;
}

/**
 * API-backed select. Delegates to SearchableSelect for themed, searchable UI
 * (no native OS dropdown chrome).
 */
export function ResourceSelect<T extends Record<string, unknown> = Record<string, unknown>>({
  label,
  endpoint,
  options,
  value,
  onChange,
  error,
  helperText,
  placeholder = 'Select...',
  className,
  valueKey = '_id',
  labelKey = 'label',
  sublabelFn,
  dataPath = 'data',
  disabled = false,
}: ResourceSelectProps<T>) {
  return (
    <div className={clsx(className)}>
      <SearchableSelect<T>
        label={label}
        endpoint={endpoint}
        options={options}
        value={value ?? ''}
        onChange={(v) => onChange?.(v)}
        error={error}
        helperText={helperText}
        placeholder={placeholder}
        valueKey={valueKey}
        labelKey={labelKey}
        sublabelFn={sublabelFn}
        dataPath={dataPath}
        disabled={disabled}
        clearable
      />
    </div>
  );
}

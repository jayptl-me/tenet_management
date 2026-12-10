'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { clsx } from 'clsx';
import { Search, ChevronDown, Loader2, X } from 'lucide-react';
import { api } from '@/lib/api';
import {
  fieldControlBase,
  fieldControlBorderError,
  fieldControlBorderOk,
  fieldErrorClass,
  fieldHelperClass,
  fieldLabelClass,
} from '@/lib/field-styles';

interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SearchableSelectProps<T extends Record<string, unknown> = Record<string, unknown>> {
  label?: string;
  endpoint?: string;
  options?: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
  helperText?: string;
  placeholder?: string;
  className?: string;
  valueKey?: string;
  labelKey?: ((item: T) => string) | string;
  sublabelFn?: (item: T) => string;
  dataPath?: string;
  disabled?: boolean;
  searchPlaceholder?: string;
  /** When true, allows clearing the selection */
  clearable?: boolean;
}

function getByPath(obj: unknown, path: string): unknown {
  if (!path) return obj;
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function isAbortError(err: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'AbortError'
  );
}

export function SearchableSelect<T extends Record<string, unknown> = Record<string, unknown>>({
  label,
  endpoint,
  options: staticOptions,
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
  searchPlaceholder = 'Search...',
  clearable = false,
}: SearchableSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [rawItems, setRawItems] = useState<unknown[]>([]);
  const [isLoading, setIsLoading] = useState(() => !staticOptions && !!endpoint);
  const [fetchError, setFetchError] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const labelKeyRef = useRef(labelKey);
  const sublabelFnRef = useRef(sublabelFn);

  useEffect(() => {
    labelKeyRef.current = labelKey;
    sublabelFnRef.current = sublabelFn;
  }, [labelKey, sublabelFn]);

  const hasStaticOptions = Boolean(staticOptions);
  const fetchInputs: ReadonlyArray<unknown> = [endpoint, dataPath, hasStaticOptions];
  const [prevFetchInputs, setPrevFetchInputs] = useState<ReadonlyArray<unknown>>(fetchInputs);

  // Prime the endpoint fetch while rendering when fetch-defining inputs change
  // (guarded render-time adjustments instead of synchronous resets inside the effect).
  if (fetchInputs.some((input, index) => input !== prevFetchInputs[index])) {
    setPrevFetchInputs(fetchInputs);
    if (endpoint && !hasStaticOptions) {
      setIsLoading(true);
      setFetchError('');
      setRawItems([]);
    } else {
      setIsLoading(false);
      setFetchError('');
      setRawItems([]);
    }
  }

  // Fetch from endpoint if provided, otherwise static options are used as-is
  useEffect(() => {
    if (hasStaticOptions || !endpoint) return;

    let cancelled = false;
    const controller = new AbortController();

    api
      .get(endpoint, { signal: controller.signal })
      .json<unknown>()
      .then((res) => {
        if (cancelled || controller.signal.aborted) return;
        const raw = getByPath(res, dataPath);
        const items = Array.isArray(raw) ? raw : [];
        setRawItems(items);
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled || isAbortError(err, controller.signal)) return;
        setFetchError('Failed to load options');
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [endpoint, dataPath, hasStaticOptions]);

  // Derive formatted options in memory so formatter identity changes never refetch
  const options = useMemo<SearchableOption[]>(() => {
    if (staticOptions) return staticOptions;

    return rawItems
      .map((item) => {
        const record = item as T;
        const rawVal = record[valueKey];
        let val = '';
        if (typeof rawVal === 'string' || typeof rawVal === 'number') {
          val = String(rawVal);
        } else if (rawVal && typeof rawVal === 'object') {
          const obj = rawVal as Record<string, unknown>;
          if (obj._id != null) val = String(obj._id);
          else if (obj.id != null) val = String(obj.id);
        }
        const lbl =
          typeof labelKey === 'function'
            ? labelKey(record)
            : String(record[labelKey] ?? record.name ?? record.roomNumber ?? val);
        const sub = sublabelFn ? sublabelFn(record) : undefined;
        return { value: val, label: lbl, sublabel: sub };
      })
      .filter((opt) => opt.value !== '');
  }, [staticOptions, rawItems, valueKey, labelKey, sublabelFn]);

  // Filter options based on search
  const filtered = options.filter(
    (opt) =>
      opt.label.toLowerCase().includes(search.toLowerCase()) ||
      opt.sublabel?.toLowerCase().includes(search.toLowerCase()),
  );

  // Find selected label
  const selectedOption = options.find((opt) => opt.value === value);
  const selectedLabel = selectedOption?.label ?? '';

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = useCallback(
    (val: string) => {
      onChange(val);
      setIsOpen(false);
      setSearch('');
    },
    [onChange],
  );

  const handleClear = useCallback(() => {
    onChange('');
    setSearch('');
  }, [onChange]);

  const selectId = `searchable-${label?.toLowerCase().replace(/\s+/g, '-')}`;

  return (
    <div className={clsx('flex flex-col gap-1.5', className)} ref={containerRef}>
      {label && (
        <label id={`${selectId}-label`} htmlFor={selectId} className={fieldLabelClass}>
          {label}
        </label>
      )}

      <div className="relative">
        {/* Trigger button */}
        <button
          type="button"
          id={selectId}
          disabled={disabled}
          onClick={() => {
            if (!disabled) setIsOpen(!isOpen);
            if (!isOpen) setTimeout(() => inputRef.current?.focus(), 50);
          }}
          className={clsx(
            fieldControlBase,
            'flex items-center gap-2 text-left',
            !value && 'text-[color:var(--color-text-muted)]',
            error ? fieldControlBorderError : fieldControlBorderOk,
          )}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-labelledby={label ? `${selectId}-label` : undefined}
          aria-describedby={error ? `${selectId}-error` : undefined}
        >
          {isLoading ? (
            <span className="flex items-center gap-2 text-[color:var(--color-text-muted)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading...
            </span>
          ) : (
            <span className="flex-1 truncate">{value ? selectedLabel : placeholder}</span>
          )}
          <div className="flex shrink-0 items-center gap-1">
            {clearable && value && (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  handleClear();
                }}
                className="rounded p-0.5 transition-colors hover:bg-[color:var(--color-surface-200)]"
                aria-label="Clear selection"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <ChevronDown className={clsx('h-4 w-4 transition-transform', isOpen && 'rotate-180')} />
          </div>
        </button>

        {/* Dropdown */}
        {isOpen && (
          <div className="absolute top-full right-0 left-0 z-50 mt-1 overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] shadow-[var(--shadow-dropdown)]">
            {/* Search */}
            <div className="relative border-b border-[color:var(--border-color)]">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[color:var(--color-text-muted)]" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full border-0 bg-transparent py-2.5 pr-3 pl-9 text-sm text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-muted)] focus:outline-none"
                aria-label="Search options"
              />
            </div>

            {/* Options */}
            <div
              className="max-h-60 overflow-y-auto"
              role="listbox"
              aria-label={label ?? 'Options'}
            >
              {fetchError ? (
                <div className="px-3 py-6 text-center text-xs font-medium text-[color:var(--color-warning-600)]">
                  {fetchError}
                </div>
              ) : filtered.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs font-medium text-[color:var(--color-text-muted)]">
                  {search ? 'No matching options' : 'No options available'}
                </div>
              ) : (
                filtered.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={opt.value === value}
                    onClick={() => handleSelect(opt.value)}
                    className={clsx(
                      'flex w-full flex-col gap-0.5 px-3 py-2.5 text-left text-sm transition-colors',
                      opt.value === value
                        ? 'bg-[color:var(--color-brand-50)] text-[color:var(--color-brand-700)]'
                        : 'text-[color:var(--color-text-primary)] hover:bg-[color:var(--color-field-bg)]',
                    )}
                  >
                    <span className="font-medium">{opt.label}</span>
                    {opt.sublabel && (
                      <span className="text-xs text-[color:var(--color-text-muted)]">
                        {opt.sublabel}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {error && (
        <p id={`${selectId}-error`} className={fieldErrorClass} role="alert">
          {error}
        </p>
      )}
      {helperText && !error && (
        <p id={`${selectId}-helper`} className={fieldHelperClass}>
          {helperText}
        </p>
      )}
    </div>
  );
}

'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { keepPreviousData } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Search, ChevronDown, Loader2, X } from 'lucide-react';
import { useApiBodyQuery } from '@/hooks/useApiQuery';
import {
  fieldControlBase,
  fieldControlBorderError,
  fieldControlBorderOk,
  fieldErrorClass,
  fieldHelperClass,
  fieldLabelClass,
} from '@/lib/field-styles';

export interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
}

const RESOURCE_SELECT_STALE_TIME = 60_000;
const SEARCH_DEBOUNCE_MS = 250;

export function buildSearchEndpoint(endpoint: string, search: string): string {
  if (!endpoint) return '';
  const trimmed = search.trim();
  if (!trimmed) return endpoint;

  const queryIndex = endpoint.indexOf('?');
  const basePath = queryIndex >= 0 ? endpoint.slice(0, queryIndex) : endpoint;
  const params = new URLSearchParams(queryIndex >= 0 ? endpoint.slice(queryIndex + 1) : '');
  params.set('search', trimmed);
  return `${basePath}?${params.toString()}`;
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
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [lastSelectedOption, setLastSelectedOption] = useState<SearchableOption | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const effectiveSearch = search.trim() ? debouncedSearch : '';

  const requestEndpoint = useMemo(
    () => (endpoint ? buildSearchEndpoint(endpoint, effectiveSearch) : ''),
    [endpoint, effectiveSearch],
  );

  const shouldFetch = !staticOptions && Boolean(requestEndpoint);

  const query = useApiBodyQuery<unknown>(['resource-select', requestEndpoint], requestEndpoint, {
    enabled: shouldFetch,
    staleTime: RESOURCE_SELECT_STALE_TIME,
    placeholderData: keepPreviousData,
  });

  const options = useMemo<SearchableOption[]>(() => {
    if (staticOptions) return staticOptions;
    if (!query.data) return [];

    const raw = getByPath(query.data, dataPath);
    const items = Array.isArray(raw) ? raw : [];

    return items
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
  }, [staticOptions, query.data, dataPath, valueKey, labelKey, sublabelFn]);

  const isLoading = shouldFetch && query.isLoading;
  const fetchError = shouldFetch && query.isError ? 'Failed to load options' : '';

  // Filter options based on search (fallback for unpaginated endpoints and static options)
  const normalizedSearch = search.trim().toLowerCase();
  const filtered = normalizedSearch
    ? options.filter(
        (opt) =>
          opt.label.toLowerCase().includes(normalizedSearch) ||
          opt.sublabel?.toLowerCase().includes(normalizedSearch),
      )
    : options;

  // Find selected label, preserving the last matched option when a server
  // search returns results that exclude the currently selected value.
  const matchedOption = options.find((opt) => opt.value === value);

  if (
    matchedOption &&
    (lastSelectedOption?.value !== matchedOption.value ||
      lastSelectedOption?.label !== matchedOption.label ||
      lastSelectedOption?.sublabel !== matchedOption.sublabel)
  ) {
    setLastSelectedOption(matchedOption);
  }

  const selectedOption =
    matchedOption ?? (lastSelectedOption?.value === value ? lastSelectedOption : undefined);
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
    (opt: SearchableOption) => {
      setLastSelectedOption(opt);
      onChange(opt.value);
      setIsOpen(false);
      setSearch('');
      setDebouncedSearch('');
    },
    [onChange],
  );

  const handleClear = useCallback(() => {
    setLastSelectedOption(null);
    onChange('');
    setSearch('');
    setDebouncedSearch('');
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
                onChange={(e) => {
                  const next = e.target.value;
                  setSearch(next);
                  if (!next.trim()) setDebouncedSearch('');
                }}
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
                    onClick={() => handleSelect(opt)}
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

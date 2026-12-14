'use client';

import { useState, useEffect, useRef, useCallback, type KeyboardEvent } from 'react';
import { clsx } from 'clsx';
import { Search, ChevronDown, Loader2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { composeDescribedBy, useFieldA11y } from '@/lib/field-a11y';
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

/**
 * Strip query parameters and any leading slash from an endpoint path so
 * fallback ID lookups never corrupt query strings into path segments.
 */
export function stripEndpointQuery(endpoint: string): string {
  const trimmed = endpoint.trim();
  if (!trimmed) return '';
  const url = new URL(trimmed, 'http://localhost/');
  return url.pathname.replace(/^\/+/, '');
}

/**
 * Safely append a `search` query parameter to an API endpoint while preserving
 * any existing query parameters (such as `isActive=true`). Requests to `rooms`
 * also opt into `compact=true` unless already specified.
 */
export function buildSearchEndpoint(endpoint: string, search: string): string {
  const trimmed = endpoint.trim();
  if (!trimmed) return '';
  const url = new URL(trimmed, 'http://localhost/');
  const basePath = url.pathname.replace(/^\/+/, '');
  const params = new URLSearchParams(url.search);
  const cleanSearch = search.trim();
  if (cleanSearch) {
    params.set('search', cleanSearch);
  } else {
    params.delete('search');
  }
  if (basePath === 'rooms' && !params.has('compact')) {
    params.set('compact', 'true');
  }
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/**
 * Build a safe single-record fallback lookup URL for pre-selected values that
 * sit outside the first loaded page. Strips query parameters before appending
 * `/${value}`, and queries `?userIds=...` when `valueKey` is `"userId"`.
 */
export function buildFallbackEndpoint(endpoint: string, value: string, valueKey: string): string {
  const basePath = stripEndpointQuery(endpoint);
  if (!basePath || !value) return '';
  if (valueKey === 'userId') {
    const params = new URLSearchParams({ userIds: value, limit: '1' });
    return `${basePath}?${params.toString()}`;
  }
  return `${basePath}/${encodeURIComponent(value)}`;
}

function mapRecordToOption<T extends Record<string, unknown>>(
  record: T,
  valueKey: string,
  labelKey: ((item: T) => string) | string,
  sublabelFn?: (item: T) => string,
): SearchableOption | null {
  const rawVal = record[valueKey];
  let val = '';
  if (typeof rawVal === 'string' || typeof rawVal === 'number') {
    val = String(rawVal);
  } else if (rawVal && typeof rawVal === 'object') {
    const obj = rawVal as Record<string, unknown>;
    if (obj._id != null) val = String(obj._id);
    else if (obj.id != null) val = String(obj.id);
  }
  if (!val) return null;
  const lbl =
    typeof labelKey === 'function'
      ? labelKey(record)
      : String(record[labelKey] ?? record.name ?? record.roomNumber ?? val);
  const sub = sublabelFn ? sublabelFn(record) : undefined;
  return { value: val, label: lbl, sublabel: sub };
}

/**
 * The combobox keyboard model, as data: one key plus where the active option
 * sits, and what the control should do. Kept pure so the model can be tested
 * without a DOM, and so the component cannot quietly drift from it.
 */
export type ComboboxKeyAction =
  | { type: 'close' }
  | { type: 'move'; index: number }
  | { type: 'select'; index: number }
  | { type: 'none' };

export function comboboxKeyAction(
  key: string,
  activeIndex: number,
  optionCount: number,
): ComboboxKeyAction {
  if (key === 'Escape') return { type: 'close' };
  if (optionCount === 0) return { type: 'none' };

  switch (key) {
    case 'ArrowDown':
      // Nothing active yet: the first option. Otherwise one step, stopping at the end.
      return {
        type: 'move',
        index: activeIndex < 0 ? 0 : Math.min(activeIndex + 1, optionCount - 1),
      };
    case 'ArrowUp':
      // From below the list, ArrowUp lands on the last option - the combobox convention.
      return {
        type: 'move',
        index: activeIndex < 0 ? optionCount - 1 : Math.max(activeIndex - 1, 0),
      };
    case 'Home':
      return { type: 'move', index: 0 };
    case 'End':
      return { type: 'move', index: optionCount - 1 };
    case 'Enter':
      // Enter only selects a highlighted option; otherwise it leaves the search box alone.
      return activeIndex >= 0 ? { type: 'select', index: activeIndex } : { type: 'none' };
    default:
      return { type: 'none' };
  }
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
  const [isClosing, setIsClosing] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState<SearchableOption[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(() => !staticOptions && !!endpoint);
  const [isSearching, setIsSearching] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [selectedCache, setSelectedCache] = useState<SearchableOption | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hasLoadedOnceRef = useRef(false);
  // A readable prefix plus `useId`: two same-labelled selects on one page must not share the ids
  // the panel's ARIA points at.
  const {
    fieldId: selectId,
    labelId,
    errorId,
    helperId,
  } = useFieldA11y({ label, prefix: 'searchable' });
  const describedBy = composeDescribedBy(error && errorId, !error && helperText && helperId);
  const [prevStaticOptions, setPrevStaticOptions] = useState<SearchableOption[] | undefined>(
    undefined,
  );
  const fetchInputs: ReadonlyArray<unknown> = [
    endpoint,
    valueKey,
    dataPath,
    staticOptions,
    labelKey,
    sublabelFn,
  ];
  const [prevFetchInputs, setPrevFetchInputs] = useState<ReadonlyArray<unknown>>(fetchInputs);
  const attemptedSelectedFetch = useRef<string>('');

  // Push static options into state and prime the endpoint fetch while
  // rendering (guarded render-time adjustments instead of synchronous
  // resets inside the effect).
  if (prevStaticOptions !== staticOptions) {
    setPrevStaticOptions(staticOptions);
    if (staticOptions) {
      setOptions(staticOptions);
      setTotalCount(null);
    }
  }
  if (fetchInputs.some((input, index) => input !== prevFetchInputs[index])) {
    setPrevFetchInputs(fetchInputs);
    if (endpoint && !staticOptions) {
      setIsLoading(true);
      setIsSearching(false);
      setFetchError('');
      setTotalCount(null);
    }
  }

  // Fetch from endpoint with 250ms debounced server-side search and AbortController
  useEffect(() => {
    if (staticOptions) return;
    if (!endpoint) return;

    let cancelled = false;
    const controller = new AbortController();
    const delayMs = hasLoadedOnceRef.current ? 250 : 0;

    const runFetch = () => {
      const requestUrl = buildSearchEndpoint(endpoint, search);
      api
        .get(requestUrl, { signal: controller.signal })
        .json<unknown>()
        .then((res) => {
          if (cancelled || controller.signal.aborted) return;
          const raw = getByPath(res, dataPath);
          const items = Array.isArray(raw) ? raw : [];

          const mapped = items
            .map((item) => mapRecordToOption(item as T, valueKey, labelKey, sublabelFn))
            .filter((opt): opt is SearchableOption => opt !== null);

          const meta = getByPath(res, 'meta') as { total?: unknown } | undefined;
          const nextTotal = typeof meta?.total === 'number' ? meta.total : null;

          hasLoadedOnceRef.current = true;
          setOptions(mapped);
          setTotalCount(nextTotal);
          setFetchError('');
          setIsLoading(false);
          setIsSearching(false);
        })
        .catch((err: unknown) => {
          if (cancelled || controller.signal.aborted) return;
          if (err instanceof Error && err.name === 'AbortError') return;
          hasLoadedOnceRef.current = true;
          setFetchError('Failed to load options');
          setIsLoading(false);
          setIsSearching(false);
        });
    };

    const timer = delayMs > 0 ? setTimeout(runFetch, delayMs) : null;
    if (delayMs === 0) runFetch();

    return () => {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
      controller.abort();
    };
  }, [endpoint, search, valueKey, dataPath, staticOptions, labelKey, sublabelFn]);

  // A record can predate the current list page or sit outside the options the
  // endpoint returns. Fetch the selected row itself once using a query-stripped
  // path so the stored value renders as its real label instead of an empty control.
  useEffect(() => {
    if (staticOptions || !endpoint || !value || isLoading) return;
    if (options.some((opt) => opt.value === value)) return;
    if (selectedCache?.value === value) return;
    const fallbackUrl = buildFallbackEndpoint(endpoint, value, valueKey);
    if (!fallbackUrl) return;
    const attemptKey = `${fallbackUrl}::${valueKey}`;
    if (attemptedSelectedFetch.current === attemptKey) return;
    attemptedSelectedFetch.current = attemptKey;
    let cancelled = false;
    const controller = new AbortController();
    api
      .get(fallbackUrl, { signal: controller.signal })
      .json<unknown>()
      .then((res) => {
        if (cancelled || controller.signal.aborted) return;
        const payload = getByPath(res, dataPath);
        const record = (Array.isArray(payload) ? payload[0] : payload) as T | undefined;
        if (!record || typeof record !== 'object') return;
        const mapped = mapRecordToOption(record, valueKey, labelKey, sublabelFn);
        if (!mapped) return;
        setSelectedCache(mapped);
        setOptions((current) =>
          current.some((opt) => opt.value === mapped.value) ? current : [...current, mapped],
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    staticOptions,
    endpoint,
    value,
    isLoading,
    options,
    selectedCache,
    dataPath,
    valueKey,
    labelKey,
    sublabelFn,
  ]);

  // Filter options client-side for static lists and unpaginated endpoints;
  // paginated endpoints are filtered on the server via `?search=`.
  const filtered =
    staticOptions || totalCount === null
      ? options.filter(
          (opt) =>
            opt.label.toLowerCase().includes(search.toLowerCase()) ||
            opt.sublabel?.toLowerCase().includes(search.toLowerCase()),
        )
      : options;

  // Find selected label (checking current options first, then cached selection)
  const selectedOption =
    options.find((opt) => opt.value === value) ??
    (selectedCache?.value === value ? selectedCache : undefined);
  const selectedLabel = selectedOption?.label ?? '';

  const listboxId = `${selectId}-listbox`;
  const optionId = (index: number) => `${listboxId}-option-${index}`;

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsClosing(true);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  /**
   * `motion-pop` only animates an element that carries `data-state`, and this
   * panel is a plain conditional div, not a Radix part, so nothing published
   * that attribute for it. The closing flag keeps the panel mounted for the
   * length of the exit animation (`--duration-exit`, in-soft) and unmounts it
   * when that animation ends, so open and close both read as the same ladder
   * every other dropdown in the product uses.
   */
  const handleToggle = useCallback(() => {
    if (disabled) return;
    if (isOpen && !isClosing) {
      setIsClosing(true);
      return;
    }
    setIsClosing(false);
    setActiveIndex(-1);
    if (!isOpen) {
      setIsOpen(true);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [disabled, isOpen, isClosing]);

  /**
   * The keyboard's Escape path. It runs the same closing flag every pointer
   * close runs, so the panel leaves on the shared ladder rather than vanishing,
   * and the caller returns focus to the trigger.
   */
  const closePanel = useCallback(() => {
    if (!isOpen && !isClosing) return;
    setIsClosing(true);
    setActiveIndex(-1);
  }, [isOpen, isClosing]);

  const handleSelect = useCallback(
    (val: string) => {
      const chosen = options.find((opt) => opt.value === val);
      if (chosen) setSelectedCache(chosen);
      onChange(val);
      setIsClosing(true);
      setSearch('');
      setActiveIndex(-1);
    },
    [onChange, options],
  );

  const handleClear = useCallback(() => {
    setSelectedCache(null);
    onChange('');
    setSearch('');
    setActiveIndex(-1);
  }, [onChange]);

  const handleSearchChange = useCallback(
    (next: string) => {
      setSearch(next);
      if (endpoint && !staticOptions) {
        setIsSearching(true);
      }
      // A shorter list makes the old index meaningless; the next arrow key starts
      // from the top of the new results.
      setActiveIndex(-1);
    },
    [endpoint, staticOptions],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (!isOpen && !isClosing) return;
      const action = comboboxKeyAction(event.key, activeIndex, filtered.length);
      if (action.type === 'none') return;

      event.preventDefault();
      if (action.type === 'close') {
        setSearch('');
        closePanel();
        triggerRef.current?.focus();
        return;
      }
      if (action.type === 'move') {
        setActiveIndex(action.index);
        return;
      }
      const option = filtered[action.index];
      if (option) handleSelect(option.value);
    },
    [activeIndex, closePanel, filtered, handleSelect, isClosing, isOpen],
  );

  // Keep the highlighted option in view while the arrow keys walk the list.
  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    document
      .getElementById(`${listboxId}-option-${activeIndex}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen, listboxId]);

  return (
    <div
      className={clsx('flex flex-col gap-1.5', className)}
      ref={containerRef}
      onKeyDown={handleKeyDown}
    >
      {label && (
        <label id={labelId} htmlFor={selectId} className={fieldLabelClass}>
          {label}
        </label>
      )}

      <div className="relative">
        {/* Trigger button */}
        <button
          type="button"
          id={selectId}
          ref={triggerRef}
          disabled={disabled}
          onClick={handleToggle}
          className={clsx(
            fieldControlBase,
            'flex items-center gap-2 text-left',
            // Room for the clear button, which is a sibling drawn over this field's right edge;
            // without the padding a long label would run underneath it.
            clearable && value && !disabled && 'pr-12',
            !value && 'text-(--color-text-muted)',
            error ? fieldControlBorderError : fieldControlBorderOk,
          )}
          aria-haspopup="listbox"
          aria-expanded={isOpen && !isClosing}
          aria-invalid={error ? true : undefined}
          aria-labelledby={label ? labelId : undefined}
          aria-describedby={describedBy}
        >
          {isLoading ? (
            <span className="flex items-center gap-2 text-(--color-text-muted)">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading...
            </span>
          ) : (
            <span className="flex-1 truncate" title={value ? selectedLabel : placeholder}>
              {value ? selectedLabel : placeholder}
            </span>
          )}
          <div className="flex shrink-0 items-center gap-1">
            <ChevronDown
              className={clsx(
                'h-4 w-4 transition-transform duration-(--duration-hover) ease-(--ease-out-soft)',
                isOpen && !isClosing && 'rotate-180',
              )}
            />
          </div>
        </button>

        {/* The clear control is a sibling of the trigger, never a child of it. A `role="button"`
            span inside a `<button>` is nested interactive content: Space never reached it, and
            assistive technology saw one control where there are two. As a real button it takes
            Space and Enter alike, and its press cannot bubble into the trigger's open handler
            because it is not inside it. */}
        {clearable && value && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute top-1/2 right-8 -translate-y-1/2 rounded p-0.5 text-(--color-text-muted) transition-[background-color,color] duration-(--duration-hover) ease-(--ease-out-soft) hover:bg-(--color-surface-200) hover:text-(--color-text-primary)"
            aria-label="Clear selection"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {/* Dropdown */}
        {isOpen && (
          <div
            data-state={isClosing ? 'closed' : 'open'}
            onAnimationEnd={(event) => {
              if (isClosing && event.target === event.currentTarget) {
                setIsOpen(false);
                setIsClosing(false);
              }
            }}
            className="motion-pop absolute top-full right-0 left-0 z-50 mt-1 overflow-hidden rounded-[var(--radius-lg)] border border-(--border-color) bg-(--color-card-bg) shadow-[var(--shadow-dropdown)]"
          >
            {/* Search */}
            <div className="relative border-b border-(--border-color)">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-(--color-text-muted)" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                role="combobox"
                aria-expanded={isOpen}
                aria-controls={listboxId}
                aria-autocomplete="list"
                aria-activedescendant={filtered[activeIndex] ? optionId(activeIndex) : undefined}
                aria-labelledby={label ? labelId : undefined}
                aria-label={label ? undefined : placeholder}
                className="w-full border-0 bg-transparent py-2.5 pr-9 pl-9 text-sm text-(--color-text-primary) placeholder:text-(--color-text-muted) focus:outline-none"
              />
              {isSearching && (
                <Loader2
                  aria-label="Searching"
                  className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-(--color-brand-600) motion-safe:animate-spin"
                />
              )}
            </div>

            {/* Options */}
            <div
              id={listboxId}
              className="max-h-60 divide-y divide-(--border-color) overflow-y-auto"
              role="listbox"
              aria-label={label ?? 'Options'}
            >
              {fetchError ? (
                <div className="px-3 py-6 text-center text-xs font-medium text-(--color-warning-600)">
                  {fetchError}
                </div>
              ) : filtered.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs font-medium text-(--color-text-muted)">
                  {isSearching
                    ? 'Searching...'
                    : search
                      ? 'No matching options'
                      : 'No options available'}
                </div>
              ) : (
                filtered.map((opt, index) => (
                  <button
                    key={opt.value}
                    type="button"
                    id={optionId(index)}
                    role="option"
                    tabIndex={-1}
                    aria-selected={opt.value === value}
                    onClick={() => handleSelect(opt.value)}
                    className={clsx(
                      'flex w-full flex-col gap-0.5 px-3 py-2.5 text-left text-sm transition-colors duration-(--duration-hover) ease-(--ease-out-soft)',
                      opt.value === value
                        ? 'bg-(--color-brand-50) text-(--color-brand-700)'
                        : 'text-(--color-text-primary) hover:bg-(--color-field-bg)',
                      index === activeIndex && opt.value !== value && 'bg-(--color-field-bg)',
                    )}
                  >
                    <span className="font-medium">{opt.label}</span>
                    {opt.sublabel && (
                      <span className="font-mono text-xs text-(--color-text-muted) tabular-nums">
                        {opt.sublabel}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>

            {totalCount !== null && totalCount > filtered.length && (
              <div className="border-t border-(--border-color) bg-(--color-field-bg) px-3 py-2 text-xs text-(--color-text-muted)">
                Showing{' '}
                <span className="font-mono font-medium text-(--color-text-primary) tabular-nums">
                  {filtered.length}
                </span>{' '}
                of{' '}
                <span className="font-mono font-medium text-(--color-text-primary) tabular-nums">
                  {totalCount}
                </span>
                . {search.trim() ? 'Type to narrow results.' : 'Type to search.'}
              </div>
            )}
          </div>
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
}

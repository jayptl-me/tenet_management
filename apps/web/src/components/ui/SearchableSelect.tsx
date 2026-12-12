'use client';

import { useState, useEffect, useId, useRef, useCallback, type KeyboardEvent } from 'react';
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
  onChange: (value: string, label?: string) => void;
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
  const [isLoading, setIsLoading] = useState(() => !staticOptions && !!endpoint);
  const [fetchError, setFetchError] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // A stable base id, used when the control has no label to slug. Two unlabelled
  // selects on one page must not share the ids the panel's ARIA points at.
  const autoId = useId();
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
    if (staticOptions) setOptions(staticOptions);
  }
  if (fetchInputs.some((input, index) => input !== prevFetchInputs[index])) {
    setPrevFetchInputs(fetchInputs);
    if (endpoint && !staticOptions) {
      setIsLoading(true);
      setFetchError('');
    }
  }

  // Fetch from endpoint if provided, otherwise static options are used as-is
  useEffect(() => {
    if (staticOptions) return;
    if (!endpoint) return;

    let cancelled = false;

    api
      .get(endpoint)
      .json<unknown>()
      .then((res) => {
        if (cancelled) return;
        const raw = getByPath(res, dataPath);
        const items = Array.isArray(raw) ? raw : [];

        const mapped: SearchableOption[] = items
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

        setOptions(mapped);
        setIsLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setFetchError('Failed to load options');
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [endpoint, valueKey, dataPath, staticOptions, labelKey, sublabelFn]);

  // A record can predate the current list page or sit outside the options the
  // endpoint returns. Fetch the selected row itself once so the stored value
  // renders as its real label instead of an empty control.
  useEffect(() => {
    if (staticOptions || !endpoint || !value || isLoading) return;
    if (options.some((opt) => opt.value === value)) return;
    const attemptKey = `${endpoint}/${value}`;
    if (attemptedSelectedFetch.current === attemptKey) return;
    attemptedSelectedFetch.current = attemptKey;
    let cancelled = false;
    api
      .get(attemptKey)
      .json<unknown>()
      .then((res) => {
        if (cancelled) return;
        const record = getByPath(res, dataPath) as T | undefined;
        if (!record || typeof record !== 'object') return;
        const rawVal = (record as Record<string, unknown>)[valueKey];
        const val = typeof rawVal === 'string' || typeof rawVal === 'number' ? String(rawVal) : '';
        if (!val) return;
        const lbl =
          typeof labelKey === 'function'
            ? labelKey(record)
            : String(
                (record as Record<string, unknown>)[labelKey] ??
                  (record as Record<string, unknown>).name ??
                  val,
              );
        setOptions((current) =>
          current.some((opt) => opt.value === val)
            ? current
            : [...current, { value: val, label: lbl }],
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [staticOptions, endpoint, value, isLoading, options, dataPath, valueKey, labelKey]);

  // Filter options based on search
  const filtered = options.filter(
    (opt) =>
      opt.label.toLowerCase().includes(search.toLowerCase()) ||
      opt.sublabel?.toLowerCase().includes(search.toLowerCase()),
  );

  // Find selected label
  const selectedOption = options.find((opt) => opt.value === value);
  const selectedLabel = selectedOption?.label ?? '';

  // A readable prefix plus `useId`: two same-labelled selects on one page must not share the ids
  // the panel's ARIA points at.
  const selectId = `searchable-${label ? `${label.toLowerCase().replace(/\s+/g, '-')}-` : ''}${autoId}`;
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
    (val: string, lbl?: string) => {
      onChange(val, lbl);
      setIsClosing(true);
      setSearch('');
      setActiveIndex(-1);
    },
    [onChange],
  );

  const handleClear = useCallback(() => {
    onChange('', '');
    setSearch('');
    setActiveIndex(-1);
  }, [onChange]);

  const handleSearchChange = useCallback((next: string) => {
    setSearch(next);
    // A shorter list makes the old index meaningless; the next arrow key starts
    // from the top of the new results.
    setActiveIndex(-1);
  }, []);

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
      if (option) handleSelect(option.value, option.label);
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
        <label id={`${selectId}-label`} htmlFor={selectId} className={fieldLabelClass}>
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
          aria-labelledby={label ? `${selectId}-label` : undefined}
          aria-describedby={error ? `${selectId}-error` : undefined}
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
                aria-labelledby={label ? `${selectId}-label` : undefined}
                aria-label={label ? undefined : placeholder}
                className="w-full border-0 bg-transparent py-2.5 pr-3 pl-9 text-sm text-(--color-text-primary) placeholder:text-(--color-text-muted) focus:outline-none"
              />
            </div>

            {/* Options */}
            <div
              id={listboxId}
              className="max-h-60 overflow-y-auto"
              role="listbox"
              aria-label={label ?? 'Options'}
            >
              {fetchError ? (
                <div className="px-3 py-6 text-center text-xs font-medium text-(--color-warning-600)">
                  {fetchError}
                </div>
              ) : filtered.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs font-medium text-(--color-text-muted)">
                  {search ? 'No matching options' : 'No options available'}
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
                    onClick={() => handleSelect(opt.value, opt.label)}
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
                      <span className="text-xs text-(--color-text-muted)">{opt.sublabel}</span>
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

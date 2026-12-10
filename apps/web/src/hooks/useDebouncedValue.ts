'use client';

import { useEffect, useRef, useState } from 'react';

export interface UseDebouncedValueOptions<T> {
  /** Delay in milliseconds before the debounced value updates (default: 300). */
  delay?: number;
  /** When true (default), string values are trimmed before debouncing. */
  trim?: boolean;
  /**
   * Optional callback invoked inside the same timeout tick whenever the
   * debounced value actually changes. Useful for resetting pagination to page 1
   * in the same React render batch so only a single query fires.
   */
  onDebounce?: (value: T) => void;
}

export const DEFAULT_DEBOUNCE_DELAY_MS = 300;

export function normalizeDebouncedValue<T>(value: T, trim: boolean): T {
  if (trim && typeof value === 'string') {
    return value.trim() as T;
  }
  return value;
}

export function createDebouncedController<T>(
  initialValue: T,
  onCommit: (value: T) => void,
  options?: { delay?: number; trim?: boolean },
) {
  const delay = options?.delay ?? DEFAULT_DEBOUNCE_DELAY_MS;
  const trim = options?.trim ?? true;
  let committed = normalizeDebouncedValue(initialValue, trim);
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const update = (nextRaw: T) => {
    cancel();
    const next = normalizeDebouncedValue(nextRaw, trim);
    if (Object.is(next, committed)) {
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      committed = next;
      onCommit(next);
    }, delay);
  };

  return {
    get value() {
      return committed;
    },
    update,
    cancel,
  };
}

/**
 * Returns a debounced copy of `value` that only updates after `delay` ms
 * (default 300ms) have elapsed since the last change. String values are trimmed
 * by default so leading/trailing whitespace does not trigger extra requests.
 */
export function useDebouncedValue<T>(value: T, options?: number | UseDebouncedValueOptions<T>): T {
  const delay =
    typeof options === 'number' ? options : (options?.delay ?? DEFAULT_DEBOUNCE_DELAY_MS);
  const trim = typeof options === 'number' ? true : (options?.trim ?? true);
  const onDebounce = typeof options === 'number' ? undefined : options?.onDebounce;

  const normalized = normalizeDebouncedValue(value, trim);
  const [debounced, setDebounced] = useState<T>(normalized);
  const debouncedRef = useRef<T>(normalized);
  const onDebounceRef = useRef(onDebounce);
  useEffect(() => {
    onDebounceRef.current = onDebounce;
  }, [onDebounce]);

  useEffect(() => {
    if (Object.is(normalized, debouncedRef.current)) {
      return;
    }

    const timer = setTimeout(() => {
      debouncedRef.current = normalized;
      setDebounced(normalized);
      onDebounceRef.current?.(normalized);
    }, delay);

    return () => clearTimeout(timer);
  }, [normalized, delay]);

  return debounced;
}

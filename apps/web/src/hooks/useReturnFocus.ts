'use client';

import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * Captures the active element when a controlled Radix Dialog/AlertDialog opens
 * (without a Dialog.Trigger) and restores focus to it when `onCloseAutoFocus` runs.
 */
export function useReturnFocus(open: boolean) {
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) {
      previousFocusRef.current = document.activeElement;
    }
  }, [open]);

  return useCallback((event: Event) => {
    const target = previousFocusRef.current;
    previousFocusRef.current = null;
    if (target?.isConnected) {
      event.preventDefault();
      target.focus();
    }
  }, []);
}

'use client';

import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function visibleFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true',
  );
}

let lastInvoker: HTMLElement | null = null;
let lastInvokerAt = 0;
const activeTrapStack: symbol[] = [];

if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (event) => {
      if (!(event.target instanceof Element)) return;
      const invoker = event.target.closest(FOCUSABLE_SELECTOR);
      if (invoker instanceof HTMLElement) {
        lastInvoker = invoker;
        lastInvokerAt = Date.now();
      }
    },
    true,
  );
}

/**
 * Keeps keyboard focus inside an open modal and restores it to the invoking
 * control when the modal closes. Attach the returned ref to the dialog panel.
 */
export function useModalFocusTrap<T extends HTMLElement>(active: boolean) {
  const panelRef = useRef<T | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!active) return;

    const trapId = Symbol('modal-focus-trap');
    activeTrapStack.push(trapId);

    const panelAtOpen = panelRef.current;
    const activeAtOpen =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const activeOutsidePanel =
      activeAtOpen &&
      activeAtOpen !== document.body &&
      (!panelAtOpen || !panelAtOpen.contains(activeAtOpen))
        ? activeAtOpen
        : null;
    const clickedInvoker =
      lastInvoker?.isConnected && Date.now() - lastInvokerAt < 1000 ? lastInvoker : null;

    restoreFocusRef.current = activeOutsidePanel ?? clickedInvoker;

    const focusInitial = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel || panel.contains(document.activeElement)) return;
      const first = visibleFocusableElements(panel)[0];
      if (first) {
        first.focus();
      } else {
        panel.setAttribute('tabindex', '-1');
        panel.focus();
      }
    }, 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      if (activeTrapStack[activeTrapStack.length - 1] !== trapId) return;
      const panel = panelRef.current;
      if (!panel) return;

      const focusable = visibleFocusableElements(panel);
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

      if (!current || !panel.contains(current)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }

      if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      const idx = activeTrapStack.lastIndexOf(trapId);
      if (idx !== -1) activeTrapStack.splice(idx, 1);
      window.clearTimeout(focusInitial);
      document.removeEventListener('keydown', onKeyDown, true);
      const restoreTarget = restoreFocusRef.current;
      if (restoreTarget?.isConnected) restoreTarget.focus();
      restoreFocusRef.current = null;
    };
  }, [active]);

  return panelRef;
}

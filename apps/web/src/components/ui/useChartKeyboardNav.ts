'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';

/**
 * Pure roving-index navigation transition for horizontal chart plots.
 * Returns the next datum index for ArrowLeft, ArrowRight, Home, and End,
 * or null for unhandled keys.
 */
export function nextChartIndex(currentIndex: number, key: string, count: number): number | null {
  if (count <= 0) return null;
  const clamped = Math.max(0, Math.min(count - 1, currentIndex));
  switch (key) {
    case 'ArrowRight':
      return Math.min(count - 1, clamped + 1);
    case 'ArrowLeft':
      return Math.max(0, clamped - 1);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

export interface ChartKeyboardItemProps {
  ref: (element: HTMLButtonElement | null) => void;
  tabIndex: 0 | -1;
  onFocus: () => void;
  onBlur: (event: FocusEvent<HTMLButtonElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onMouseEnter: () => void;
}

export interface UseChartKeyboardNavResult {
  /** Currently active datum index (via keyboard focus or pointer hover), or null. */
  activeIndex: number | null;
  /** Whether the floating tooltip should be displayed (false after Escape dismissal). */
  tooltipOpen: boolean;
  /** Index currently assigned tabIndex={0} in the roving tabindex group. */
  focusedIndex: number;
  /** Props to spread onto each interactive datum <button type="button">. */
  getItemProps: (index: number) => ChartKeyboardItemProps;
  /** Attach to the plot container onMouseLeave so pointer hover clears cleanly. */
  onPlotMouseLeave: () => void;
  /** Attach to the tooltip container onMouseEnter so hovering the tooltip keeps it open (WCAG 1.4.13). */
  onTooltipMouseEnter: () => void;
  /** Attach to the tooltip container onMouseLeave to close hover-opened tooltips. */
  onTooltipMouseLeave: () => void;
  /** Programmatically dismiss the tooltip without moving keyboard focus. */
  dismissTooltip: () => void;
}

/**
 * Roving-tabindex keyboard navigation and WCAG 1.4.13 tooltip controller for chart plots.
 *
 * - Tab enters the chart at the active datum (`tabIndex={0}`); siblings carry `tabIndex={-1}`.
 * - ArrowLeft / ArrowRight / Home / End move focus across plotted points and open the tooltip.
 * - Escape dismisses the tooltip without moving focus (works for both focused and hovered states).
 * - Moving the pointer onto the tooltip keeps it open so content on hover/focus is hoverable.
 */
export function useChartKeyboardNav(count: number): UseChartKeyboardNavResult {
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [tooltipOpen, setTooltipOpen] = useState(false);

  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasFocusRef = useRef(false);
  const tooltipHoveredRef = useRef(false);

  const safeFocusedIndex = count > 0 ? Math.min(focusedIndex, count - 1) : 0;

  // Global Escape listener handles dismissing hover-only tooltips when focus is elsewhere (WCAG 1.4.13).
  useEffect(() => {
    if (!tooltipOpen) return;
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTooltipOpen(false);
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [tooltipOpen]);

  const dismissTooltip = useCallback(() => {
    setTooltipOpen(false);
  }, []);

  const onPlotMouseLeave = useCallback(() => {
    if (tooltipHoveredRef.current) return;
    if (!hasFocusRef.current) {
      setActiveIndex(null);
      setTooltipOpen(false);
    }
  }, []);

  const onTooltipMouseEnter = useCallback(() => {
    tooltipHoveredRef.current = true;
  }, []);

  const onTooltipMouseLeave = useCallback(() => {
    tooltipHoveredRef.current = false;
    if (!hasFocusRef.current) {
      setActiveIndex(null);
      setTooltipOpen(false);
    }
  }, []);

  const getItemProps = useCallback(
    (index: number): ChartKeyboardItemProps => ({
      ref: (element: HTMLButtonElement | null) => {
        buttonRefs.current[index] = element;
      },
      tabIndex: index === safeFocusedIndex ? 0 : -1,
      onFocus: () => {
        hasFocusRef.current = true;
        setFocusedIndex(index);
        setActiveIndex(index);
        setTooltipOpen(true);
      },
      onBlur: (event: FocusEvent<HTMLButtonElement>) => {
        const nextTarget = event.relatedTarget as Node | null;
        const stayingInChart =
          nextTarget !== null &&
          buttonRefs.current.some((btn) => btn !== null && btn === nextTarget);
        if (!stayingInChart) {
          hasFocusRef.current = false;
          if (!tooltipHoveredRef.current) {
            setActiveIndex(null);
            setTooltipOpen(false);
          }
        }
      },
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key === 'Escape') {
          if (tooltipOpen) {
            event.preventDefault();
            setTooltipOpen(false);
          }
          return;
        }
        const next = nextChartIndex(index, event.key, count);
        if (next === null) return;
        event.preventDefault();
        setFocusedIndex(next);
        setActiveIndex(next);
        setTooltipOpen(true);
        buttonRefs.current[next]?.focus();
      },
      onMouseEnter: () => {
        setActiveIndex(index);
        setTooltipOpen(true);
      },
    }),
    [count, safeFocusedIndex, tooltipOpen],
  );

  return {
    activeIndex,
    tooltipOpen,
    focusedIndex: safeFocusedIndex,
    getItemProps,
    onPlotMouseLeave,
    onTooltipMouseEnter,
    onTooltipMouseLeave,
    dismissTooltip,
  };
}

export default useChartKeyboardNav;

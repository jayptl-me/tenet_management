import { createRequire } from 'node:module';
import { Window } from 'happy-dom';

type MediaListener = (event: MediaQueryListEvent) => void;

let activeWindow: Window | null = null;
let reducedMotionEnabled = false;
const reducedMotionListeners = new Set<MediaListener>();

class StubResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function createMatchMedia() {
  return (query: string): MediaQueryList => {
    const isReducedMotionQuery = query.includes('prefers-reduced-motion');
    const getMatches = () => (isReducedMotionQuery ? reducedMotionEnabled : false);

    const mql = {
      media: query,
      get matches() {
        return getMatches();
      },
      onchange: null,
      addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
        if (isReducedMotionQuery && typeof listener === 'function') {
          reducedMotionListeners.add(listener as MediaListener);
        }
      },
      removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
        if (isReducedMotionQuery && typeof listener === 'function') {
          reducedMotionListeners.delete(listener as MediaListener);
        }
      },
      addListener: (listener: MediaListener) => {
        if (isReducedMotionQuery) reducedMotionListeners.add(listener);
      },
      removeListener: (listener: MediaListener) => {
        if (isReducedMotionQuery) reducedMotionListeners.delete(listener);
      },
      dispatchEvent: (_event: Event) => true,
    };

    return mql as unknown as MediaQueryList;
  };
}

/**
 * Toggles the mocked `prefers-reduced-motion: reduce` media query and notifies
 * subscribed listeners (such as motion/react's `useReducedMotion`).
 */
export function setReducedMotion(enabled: boolean): void {
  reducedMotionEnabled = enabled;
  const event = {
    matches: enabled,
    media: '(prefers-reduced-motion: reduce)',
  } as MediaQueryListEvent;
  for (const listener of reducedMotionListeners) {
    listener(event);
  }
}

/**
 * Opt-in happy-dom environment setup for interactive React component and hook tests.
 * Call at the top of a DOM test file (before rendering components).
 * Does not affect SSR or source-text test files that do not call it.
 */
export function setupDom(options: { url?: string } = {}): Window {
  if (!activeWindow) {
    const win = new Window({ url: options.url ?? 'http://localhost:3000/' });
    activeWindow = win;

    const matchMedia = createMatchMedia();
    Object.defineProperty(win, 'matchMedia', {
      configurable: true,
      writable: true,
      value: matchMedia,
    });

    if (typeof win.HTMLElement.prototype.scrollIntoView !== 'function') {
      win.HTMLElement.prototype.scrollIntoView = function scrollIntoView() {};
    }

    if (typeof win.Element.prototype.hasPointerCapture !== 'function') {
      win.Element.prototype.hasPointerCapture = () => false;
    }
    if (typeof win.Element.prototype.setPointerCapture !== 'function') {
      win.Element.prototype.setPointerCapture = () => {};
    }
    if (typeof win.Element.prototype.releasePointerCapture !== 'function') {
      win.Element.prototype.releasePointerCapture = () => {};
    }

    const globals: Record<string, unknown> = {
      window: win,
      self: win,
      document: win.document,
      navigator: win.navigator,
      location: win.location,
      history: win.history,
      localStorage: win.localStorage,
      sessionStorage: win.sessionStorage,
      HTMLElement: win.HTMLElement,
      HTMLInputElement: win.HTMLInputElement,
      HTMLButtonElement: win.HTMLButtonElement,
      HTMLAnchorElement: win.HTMLAnchorElement,
      SVGElement: win.SVGElement,
      Element: win.Element,
      Node: win.Node,
      Text: win.Text,
      DocumentFragment: win.DocumentFragment,
      Event: win.Event,
      CustomEvent: win.CustomEvent,
      MouseEvent: win.MouseEvent,
      KeyboardEvent: win.KeyboardEvent,
      FocusEvent: win.FocusEvent,
      PointerEvent: win.PointerEvent ?? win.MouseEvent,
      InputEvent: win.InputEvent ?? win.Event,
      EventTarget: win.EventTarget,
      MutationObserver: win.MutationObserver,
      NodeFilter: win.NodeFilter,
      DOMParser: win.DOMParser,
      Range: win.Range,
      ResizeObserver: StubResizeObserver,
      matchMedia,
      getComputedStyle: win.getComputedStyle.bind(win),
      requestAnimationFrame: (cb: FrameRequestCallback) =>
        win.setTimeout(() => cb(Date.now()), 0) as unknown as number,
      cancelAnimationFrame: (id: number) => win.clearTimeout(id),
      IS_REACT_ACT_ENVIRONMENT: true,
    };

    for (const [key, value] of Object.entries(globals)) {
      Object.defineProperty(globalThis, key, {
        configurable: true,
        writable: true,
        value,
      });
    }
  }

  return activeWindow;
}

setupDom();

const require = createRequire(import.meta.url);
const rtl = require('@testing-library/react') as typeof import('@testing-library/react');
export const { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } = rtl;

export function resetDom(): void {
  rtl.cleanup();
  reducedMotionEnabled = false;
  reducedMotionListeners.clear();
  if (activeWindow) {
    activeWindow.document.body.innerHTML = '';
    activeWindow.document.documentElement.removeAttribute('data-theme');
    activeWindow.document.documentElement.removeAttribute('data-mode');
    activeWindow.document.documentElement.removeAttribute('style');
    activeWindow.localStorage.clear();
    activeWindow.sessionStorage.clear();
  }
}

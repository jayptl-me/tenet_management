import { createRequire } from 'node:module';
import { Window } from 'happy-dom';

type MediaListener = (event: MediaQueryListEvent) => void;
type FetchHandler = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> | Response;

let activeWindow: Window | null = null;
let domInstalled = false;
let reducedMotionEnabled = false;
const reducedMotionListeners = new Set<MediaListener>();
const savedDescriptors = new Map<string, PropertyDescriptor | undefined>();
let savedFetch: typeof globalThis.fetch | null = null;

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

export function getReducedMotion(): boolean {
  return reducedMotionEnabled;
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
 * Stubs `globalThis.fetch` (used by `ky` / `@/lib/api`) for the duration of a test.
 * Automatically restored by `resetDom()` or by calling the returned restore function.
 */
export function stubFetch(handler: FetchHandler): () => void {
  if (savedFetch === null) {
    savedFetch = globalThis.fetch;
  }
  const wrapped = ((input: RequestInfo | URL, init?: RequestInit) =>
    Promise.resolve(handler(input, init))) as typeof globalThis.fetch;
  Object.defineProperty(globalThis, 'fetch', {
    configurable: true,
    writable: true,
    value: wrapped,
  });
  return () => {
    if (savedFetch !== null) {
      Object.defineProperty(globalThis, 'fetch', {
        configurable: true,
        writable: true,
        value: savedFetch,
      });
      savedFetch = null;
    }
  };
}

/**
 * Opt-in happy-dom environment setup for interactive React component and hook tests.
 * Pair with `afterEach(resetDom)` and `afterAll(teardownDom)` so non-DOM test files
 * see an untouched global environment.
 */
export function setupDom(options: { url?: string } = {}): Window {
  if (!activeWindow) {
    const win = new Window({ url: options.url ?? 'http://tenet.test/' });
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
  }

  if (!domInstalled) {
    const win = activeWindow;
    const matchMedia = win.matchMedia;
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
      if (!savedDescriptors.has(key)) {
        savedDescriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
      }
      Object.defineProperty(globalThis, key, {
        configurable: true,
        writable: true,
        value,
      });
    }
    domInstalled = true;
  }

  return activeWindow;
}

setupDom();

const require = createRequire(import.meta.url);
const rtl = require('@testing-library/react') as typeof import('@testing-library/react');
export const { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } = rtl;

export function resetDom(): void {
  if (domInstalled) {
    rtl.cleanup();
  }
  reducedMotionEnabled = false;
  reducedMotionListeners.clear();
  if (savedFetch !== null) {
    Object.defineProperty(globalThis, 'fetch', {
      configurable: true,
      writable: true,
      value: savedFetch,
    });
    savedFetch = null;
  }
  if (activeWindow) {
    activeWindow.document.body.innerHTML = '';
    activeWindow.document.documentElement.removeAttribute('data-theme');
    activeWindow.document.documentElement.removeAttribute('data-mode');
    activeWindow.document.documentElement.removeAttribute('style');
    activeWindow.localStorage.clear();
    activeWindow.sessionStorage.clear();
  }
}

export function teardownDom(): void {
  resetDom();
  if (!domInstalled) return;
  for (const [key, descriptor] of savedDescriptors.entries()) {
    if (descriptor) {
      Object.defineProperty(globalThis, key, descriptor);
    } else {
      delete (globalThis as Record<string, unknown>)[key];
    }
  }
  savedDescriptors.clear();
  domInstalled = false;
}

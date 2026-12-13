import { mock } from 'bun:test';
import { createElement, type ReactNode } from 'react';
import { getReducedMotion } from './dom';

let mockPathname = '/';
let mockSearchParams = new URLSearchParams();

export const routerPushMock = mock((_url: string) => {});
export const routerReplaceMock = mock((url: string, _opts?: { scroll?: boolean }) => {
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';
  mockSearchParams = new URLSearchParams(query);
});
export const routerBackMock = mock(() => {});
export const routerPrefetchMock = mock(() => {});

export function setMockPathname(pathname: string): void {
  mockPathname = pathname;
}

export function setMockSearchParams(params: string | URLSearchParams): void {
  mockSearchParams = typeof params === 'string' ? new URLSearchParams(params) : params;
}

export function resetNavigationMocks(): void {
  mockPathname = '/';
  mockSearchParams = new URLSearchParams();
  routerPushMock.mockClear();
  routerReplaceMock.mockClear();
  routerBackMock.mockClear();
  routerPrefetchMock.mockClear();
}

const motionCache = new Map<
  string,
  (props: Record<string, unknown> & { children?: ReactNode }) => ReactNode
>();

const motionProxy = new Proxy(
  {},
  {
    get(_target, tag: string) {
      let comp = motionCache.get(tag);
      if (!comp) {
        comp = ({
          children,
          variants: _v,
          initial: _i,
          animate: _a,
          exit: _e,
          transition: _t,
          whileHover: _wh,
          whileTap: _wt,
          layout: _l,
          layoutId: _lid,
          ...rest
        }: Record<string, unknown> & { children?: ReactNode }) =>
          createElement(tag, rest, children);
        motionCache.set(tag, comp);
      }
      return comp;
    },
  },
);

let installed = false;

/**
 * Installs shared, non-conflicting mocks for Next.js navigation/link/image and motion/react.
 * Never mocks internal `@/` modules (use `spyOn` or store state instead).
 */
export function installNextAndMotionMocks(): void {
  if (installed) return;
  installed = true;

  mock.module('next/navigation', () => ({
    useRouter: () => ({
      push: routerPushMock,
      replace: routerReplaceMock,
      back: routerBackMock,
      prefetch: routerPrefetchMock,
    }),
    usePathname: () => mockPathname,
    useSearchParams: () => mockSearchParams,
  }));

  mock.module('next/link', () => ({
    default: ({
      href,
      children,
      ...rest
    }: {
      href: string;
      children?: ReactNode;
      [key: string]: unknown;
    }) => createElement('a', { href, ...rest }, children),
  }));

  mock.module('next/image', () => ({
    default: ({
      src,
      alt,
      unoptimized: _u,
      ...rest
    }: {
      src: string;
      alt: string;
      unoptimized?: boolean;
      [key: string]: unknown;
    }) => createElement('img', { src, alt, ...rest }),
  }));

  mock.module('motion/react', () => ({
    AnimatePresence: ({ children }: { children: ReactNode }) => children,
    motion: motionProxy,
    useReducedMotion: () => getReducedMotion(),
  }));
}

installNextAndMotionMocks();

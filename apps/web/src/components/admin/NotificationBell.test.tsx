import { fireEvent, render, resetDom, screen, waitFor } from '@/test-utils/dom';
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { createElement, type ReactNode } from 'react';

const pushMock = mock(() => {});
let reducedMotionMock = false;

mock.module('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    replace: mock(() => {}),
    back: mock(() => {}),
    prefetch: mock(() => {}),
  }),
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
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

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
          ...rest
        }: Record<string, unknown> & { children?: ReactNode }) =>
          createElement(tag, rest, children);
        motionCache.set(tag, comp);
      }
      return comp;
    },
  },
);

mock.module('motion/react', () => ({
  motion: motionProxy,
  useReducedMotion: () => reducedMotionMock,
}));

mock.module('@/lib/api', () => ({
  api: {
    get: () => ({
      json: async () => ({ success: true, data: [] }),
    }),
  },
}));

mock.module('@/store/auth', () => ({
  useAuthStore: (selector: (s: { isAuthenticated: boolean }) => unknown) =>
    selector({ isAuthenticated: true }),
}));

mock.module('@/hooks/useSidebarBadges', () => ({
  useSidebarBadges: () => ({
    unreadNotifications: 3,
    openComplaints: 0,
    pendingEnquiries: 0,
  }),
}));

mock.module('./EmergencyAlertDialog', () => ({
  EmergencyAlertDialog: () => null,
}));

const { NotificationBell } = await import('./NotificationBell');

describe('NotificationBell', () => {
  afterEach(resetDom);

  beforeEach(() => {
    pushMock.mockClear();
    reducedMotionMock = false;
  });

  it('closes immediately when toggled under prefers-reduced-motion: reduce without waiting for onAnimationEnd', async () => {
    reducedMotionMock = true;
    render(<NotificationBell />);

    const trigger = screen.getByLabelText('Notifications');
    fireEvent.click(trigger);

    expect(Boolean(await screen.findByText('Notifications & Broadcasts'))).toBe(true);

    // Toggle closed — must unmount immediately under reduced motion
    fireEvent.click(trigger);
    expect(Boolean(screen.queryByText('Notifications & Broadcasts'))).toBe(false);
  });

  it('dismisses on Escape under prefers-reduced-motion: reduce', async () => {
    reducedMotionMock = true;
    render(<NotificationBell />);

    fireEvent.click(screen.getByLabelText('Notifications'));
    expect(Boolean(await screen.findByText('Notifications & Broadcasts'))).toBe(true);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(Boolean(screen.queryByText('Notifications & Broadcasts'))).toBe(false);
  });

  it('dismisses on Escape via fallback timer when onAnimationEnd does not fire', async () => {
    reducedMotionMock = false;
    render(<NotificationBell />);

    fireEvent.click(screen.getByLabelText('Notifications'));
    expect(Boolean(await screen.findByText('Notifications & Broadcasts'))).toBe(true);

    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(
      () => {
        expect(Boolean(screen.queryByText('Notifications & Broadcasts'))).toBe(false);
      },
      { timeout: 1000 },
    );
  });
});

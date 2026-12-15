import {
  fireEvent,
  render,
  resetDom,
  screen,
  setReducedMotion,
  setupDom,
  stubFetch,
  teardownDom,
  waitFor,
} from '@/test-utils/dom';
import { resetNavigationMocks } from '@/test-utils/mocks';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '@/store/auth';

const { NotificationBell } = await import('./NotificationBell');

class StubEventSource {
  addEventListener() {}
  close() {}
}

describe('NotificationBell', () => {
  const originalEventSource = globalThis.EventSource;
  let queryClient: QueryClient;

  beforeAll(() => setupDom());
  afterAll(teardownDom);

  beforeEach(() => {
    resetNavigationMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    Object.defineProperty(globalThis, 'EventSource', {
      configurable: true,
      writable: true,
      value: StubEventSource,
    });
    useAuthStore.setState({ isAuthenticated: true, accessToken: 'tok-bell' });
    stubFetch((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('dashboard/badges')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { unreadNotifications: 3, openComplaints: 0, pendingEnquiries: 0 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
  });

  afterEach(() => {
    queryClient.clear();
    useAuthStore.setState({ isAuthenticated: false, accessToken: null });
    Object.defineProperty(globalThis, 'EventSource', {
      configurable: true,
      writable: true,
      value: originalEventSource,
    });
    resetDom();
  });

  it('closes immediately when toggled under prefers-reduced-motion: reduce without waiting for onAnimationEnd', async () => {
    setReducedMotion(true);
    render(
      <QueryClientProvider client={queryClient}>
        <NotificationBell />
      </QueryClientProvider>,
    );

    const trigger = screen.getByLabelText('Notifications');
    fireEvent.click(trigger);

    expect(Boolean(await screen.findByText('Notifications & Broadcasts'))).toBe(true);

    // Toggle closed — must unmount immediately under reduced motion
    fireEvent.click(trigger);
    expect(Boolean(screen.queryByText('Notifications & Broadcasts'))).toBe(false);
  });

  it('dismisses on Escape under prefers-reduced-motion: reduce', async () => {
    setReducedMotion(true);
    render(
      <QueryClientProvider client={queryClient}>
        <NotificationBell />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByLabelText('Notifications'));
    expect(Boolean(await screen.findByText('Notifications & Broadcasts'))).toBe(true);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(Boolean(screen.queryByText('Notifications & Broadcasts'))).toBe(false);
  });

  it('dismisses on Escape via fallback timer when onAnimationEnd does not fire', async () => {
    setReducedMotion(false);
    render(
      <QueryClientProvider client={queryClient}>
        <NotificationBell />
      </QueryClientProvider>,
    );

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

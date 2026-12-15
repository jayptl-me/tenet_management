import {
  act,
  renderHook,
  resetDom,
  setupDom,
  stubFetch,
  teardownDom,
  waitFor,
} from '@/test-utils/dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { useAuthStore } from '@/store/auth';
import { useSidebarBadges } from './useSidebarBadges';

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  closed = false;
  onerror: (() => void) | null = null;
  listeners = new Map<string, Array<(e: MessageEvent) => void>>();

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(name: string, cb: (e: MessageEvent) => void) {
    const list = this.listeners.get(name) ?? [];
    list.push(cb);
    this.listeners.set(name, list);
  }

  emit(name: string, data: string) {
    for (const cb of this.listeners.get(name) ?? []) {
      cb({ data } as MessageEvent);
    }
  }

  close() {
    this.closed = true;
  }
}

describe('useSidebarBadges', () => {
  const originalEventSource = globalThis.EventSource;

  beforeAll(() => setupDom());
  afterAll(teardownDom);

  beforeEach(() => {
    MockEventSource.instances = [];
    useAuthStore.setState({ isAuthenticated: true, accessToken: 'token-abc' });
    stubFetch(
      () =>
        new Response(
          JSON.stringify({
            success: true,
            data: { unreadNotifications: 2, openComplaints: 4, pendingEnquiries: 1 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    );
    Object.defineProperty(globalThis, 'EventSource', {
      configurable: true,
      writable: true,
      value: MockEventSource,
    });
  });

  afterEach(() => {
    useAuthStore.setState({ isAuthenticated: false, accessToken: null });
    resetDom();
    Object.defineProperty(globalThis, 'EventSource', {
      configurable: true,
      writable: true,
      value: originalEventSource,
    });
  });

  it('fetches initial badges, updates on badges-update SSE, ignores malformed JSON, and closes on unmount', async () => {
    const { result, unmount } = renderHook(() => useSidebarBadges());

    await waitFor(() => {
      expect(result.current).toEqual({
        unreadNotifications: 2,
        openComplaints: 4,
        pendingEnquiries: 1,
      });
    });

    const es = MockEventSource.instances[0];
    expect(es).toBeDefined();

    act(() => {
      es.emit(
        'badges-update',
        JSON.stringify({ unreadNotifications: 7, openComplaints: 3, pendingEnquiries: 0 }),
      );
    });
    expect(result.current).toEqual({
      unreadNotifications: 7,
      openComplaints: 3,
      pendingEnquiries: 0,
    });

    // Malformed JSON should be safely ignored
    act(() => {
      es.emit('badges-update', '{not-json');
    });
    expect(result.current.unreadNotifications).toBe(7);

    unmount();
    expect(es.closed).toBe(true);
  });

  it('returns empty counts when unauthenticated', () => {
    useAuthStore.setState({ isAuthenticated: false, accessToken: null });
    const { result } = renderHook(() => useSidebarBadges());
    expect(result.current).toEqual({
      unreadNotifications: 0,
      openComplaints: 0,
      pendingEnquiries: 0,
    });
    expect(MockEventSource.instances.length).toBe(0);
  });
});

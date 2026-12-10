import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useSidebarBadges } from '../useSidebarBadges';
import { useAuthStore } from '@/store/auth';
import type { IUser } from '@pg/types';

type Listener = (event: MessageEvent) => void;

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  onerror: (() => void) | null = null;
  closed = false;
  listeners = new Map<string, Listener[]>();

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: Listener) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  emit(type: string, data: string) {
    const event = { type, data } as MessageEvent;
    for (const fn of this.listeners.get(type) ?? []) {
      fn(event);
    }
  }

  close() {
    this.closed = true;
  }
}

const mockAdmin: IUser = {
  id: 'admin-1',
  name: 'Admin User',
  email: 'admin@pg.com',
  role: 'admin',
  isActive: true,
} as IUser;

describe('useSidebarBadges', () => {
  const OriginalEventSource = globalThis.EventSource;
  const OriginalFetch = globalThis.fetch;

  beforeEach(() => {
    MockEventSource.instances = [];
    // @ts-expect-error test mock
    globalThis.EventSource = MockEventSource;
    useAuthStore.getState().logout();
  });

  afterEach(() => {
    globalThis.EventSource = OriginalEventSource;
    globalThis.fetch = OriginalFetch;
    useAuthStore.getState().logout();
  });

  it('fetches initial badges and updates them on badges-update SSE events', async () => {
    globalThis.fetch = mock(
      async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: { unreadNotifications: 2, openComplaints: 1, pendingEnquiries: 3 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    ) as unknown as typeof fetch;

    useAuthStore.getState().login(mockAdmin, 'token-123', 'refresh-123');

    const { result, unmount } = renderHook(() => useSidebarBadges());

    await waitFor(() => {
      expect(result.current).toEqual({
        unreadNotifications: 2,
        openComplaints: 1,
        pendingEnquiries: 3,
      });
    });

    expect(MockEventSource.instances).toHaveLength(1);
    const es = MockEventSource.instances[0]!;
    expect(es.url).toContain('/api/v1/sse/admin?token=token-123');

    act(() => {
      es.emit(
        'badges-update',
        JSON.stringify({ unreadNotifications: 9, openComplaints: 4, pendingEnquiries: 2 }),
      );
    });

    expect(result.current).toEqual({
      unreadNotifications: 9,
      openComplaints: 4,
      pendingEnquiries: 2,
    });

    // Malformed payload is ignored safely
    act(() => {
      es.emit('badges-update', '{invalid-json');
    });
    expect(result.current.unreadNotifications).toBe(9);

    unmount();
    expect(es.closed).toBe(true);
  });
});

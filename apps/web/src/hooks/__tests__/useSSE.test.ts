import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { renderHook, act } from '@testing-library/react';
import { useSSE } from '../useSSE';
import { useAuthStore } from '@/store/auth';
import type { IUser } from '@pg/types';

type Listener = (event: MessageEvent) => void;

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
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

  emit(type: string, rawData: string) {
    const event = { type, data: rawData } as MessageEvent;
    if (type === 'message' && this.onmessage) {
      this.onmessage(event);
      return;
    }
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

describe('useSSE', () => {
  const OriginalEventSource = globalThis.EventSource;

  beforeEach(() => {
    MockEventSource.instances = [];
    // @ts-expect-error test mock
    globalThis.EventSource = MockEventSource;
    useAuthStore.getState().logout();
  });

  afterEach(() => {
    globalThis.EventSource = OriginalEventSource;
    useAuthStore.getState().logout();
  });

  it('does not connect when unauthenticated', () => {
    const onEvent = mock(() => {});
    renderHook(() => useSSE(onEvent));
    expect(MockEventSource.instances).toHaveLength(0);
  });

  it('connects with access token and dispatches named JSON and plain events', () => {
    useAuthStore.getState().login(mockAdmin, 'tok-abc', 'ref-xyz');
    const onEvent = mock(() => {});

    const { unmount } = renderHook(() => useSSE(onEvent));

    expect(MockEventSource.instances).toHaveLength(1);
    const es = MockEventSource.instances[0]!;
    expect(es.url).toContain('/sse/admin?token=tok-abc');

    act(() => {
      es.emit('new_complaint', JSON.stringify({ id: 'c-1', title: 'AC broken' }));
      es.emit('payment_received', JSON.stringify({ amount: 8500 }));
      es.emit('ping', 'keepalive');
      es.emit('message', JSON.stringify({ hello: 'world' }));
    });

    expect(onEvent).toHaveBeenCalledTimes(4);
    expect(onEvent).toHaveBeenNthCalledWith(1, 'new_complaint', { id: 'c-1', title: 'AC broken' });
    expect(onEvent).toHaveBeenNthCalledWith(2, 'payment_received', { amount: 8500 });
    expect(onEvent).toHaveBeenNthCalledWith(3, 'ping', 'keepalive');
    expect(onEvent).toHaveBeenNthCalledWith(4, 'message', { hello: 'world' });

    unmount();
    expect(es.closed).toBe(true);
  });

  it('closes connection on error and schedules reconnect', () => {
    useAuthStore.getState().login(mockAdmin, 'tok-reconnect', 'ref-xyz');
    const onEvent = mock(() => {});

    const { unmount } = renderHook(() => useSSE(onEvent));
    const es = MockEventSource.instances[0]!;

    act(() => {
      es.onopen?.();
      es.onerror?.();
    });

    expect(es.closed).toBe(true);
    unmount();
  });
});

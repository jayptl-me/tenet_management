import { renderHook, resetDom, setupDom, teardownDom } from '@/test-utils/dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, mock } from 'bun:test';
import { useAuthStore } from '@/store/auth';
import { useSSE } from './useSSE';

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  listeners = new Map<string, Array<(event: MessageEvent) => void>>();

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(name: string, cb: (event: MessageEvent) => void) {
    const list = this.listeners.get(name) ?? [];
    list.push(cb);
    this.listeners.set(name, list);
  }

  emit(name: string, data: string) {
    for (const cb of this.listeners.get(name) ?? []) {
      cb({ type: name, data } as MessageEvent);
    }
  }

  close() {
    this.closed = true;
  }
}

describe('useSSE', () => {
  const originalEventSource = globalThis.EventSource;

  beforeAll(() => setupDom());
  afterAll(teardownDom);

  beforeEach(() => {
    MockEventSource.instances = [];
    useAuthStore.setState({ isAuthenticated: true, accessToken: 'tok-123' });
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

  it('connects when authenticated, parses JSON/plain events, and closes on unmount', () => {
    const onEvent = mock((_event: string, _data: unknown) => {});
    const { unmount } = renderHook(() => useSSE(onEvent));

    expect(MockEventSource.instances.length).toBe(1);
    const es = MockEventSource.instances[0];
    expect(es.url).toContain('/sse/admin?token=tok-123');

    es.emit('payment_received', JSON.stringify({ amount: 5000 }));
    expect(onEvent).toHaveBeenCalledWith('payment_received', { amount: 5000 });

    es.emit('ping', 'raw-pong');
    expect(onEvent).toHaveBeenCalledWith('ping', 'raw-pong');

    es.onmessage?.({ type: 'message', data: JSON.stringify({ ok: true }) } as MessageEvent);
    expect(onEvent).toHaveBeenCalledWith('message', { ok: true });

    unmount();
    expect(es.closed).toBe(true);
  });

  it('does not connect when unauthenticated', () => {
    useAuthStore.setState({ isAuthenticated: false, accessToken: null });
    const onEvent = mock(() => {});
    renderHook(() => useSSE(onEvent));
    expect(MockEventSource.instances.length).toBe(0);
  });
});

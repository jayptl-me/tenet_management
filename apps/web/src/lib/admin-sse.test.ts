import { describe, expect, it, mock } from 'bun:test';
import { AdminSSEManager } from './admin-sse';

class FakeEventSource {
  readonly url: string;
  closed = false;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;

  private readonly listeners = new Map<string, Set<(ev: Event) => void>>();

  constructor(url: string) {
    this.url = url;
  }

  addEventListener(type: string, listener: (ev: Event) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  emit(type: string, data: unknown): void {
    const serialized = typeof data === 'string' ? data : JSON.stringify(data);
    const event = { type, data: serialized } as MessageEvent;
    if (type === 'message' && this.onmessage) {
      this.onmessage(event);
      return;
    }
    const set = this.listeners.get(type);
    if (set) {
      for (const listener of set) {
        listener(event);
      }
    }
  }

  triggerOpen(): void {
    this.onopen?.({} as Event);
  }

  triggerError(): void {
    this.onerror?.({} as Event);
  }

  close(): void {
    this.closed = true;
  }
}

describe('AdminSSEManager (shared admin EventSource)', () => {
  it('opens only one EventSource for multiple subscribers and fans out events', () => {
    const created: FakeEventSource[] = [];
    const manager = new AdminSSEManager({
      apiBaseUrl: 'http://localhost:8000/api/v1',
      createEventSource: (url) => {
        const es = new FakeEventSource(url);
        created.push(es);
        return es as unknown as EventSource;
      },
    });

    const sidebarEvents: Array<[string, unknown]> = [];
    const bellEvents: Array<[string, unknown]> = [];
    const dashboardEvents: Array<[string, unknown]> = [];
    const complaintsEvents: Array<[string, unknown]> = [];

    const unsub1 = manager.subscribe((e, d) => sidebarEvents.push([e, d]));
    const unsub2 = manager.subscribe((e, d) => bellEvents.push([e, d]));
    const unsub3 = manager.subscribe((e, d) => dashboardEvents.push([e, d]));
    const unsub4 = manager.subscribe((e, d) => complaintsEvents.push([e, d]));

    manager.setToken('token-1');

    expect(created).toHaveLength(1);
    expect(created[0]?.url).toBe('http://localhost:8000/api/v1/sse/admin?token=token-1');

    created[0]?.emit('badges-update', {
      unreadNotifications: 3,
      openComplaints: 2,
      pendingEnquiries: 1,
    });
    created[0]?.emit('new_complaint', { id: 'c-42' });

    expect(sidebarEvents).toHaveLength(2);
    expect(bellEvents).toHaveLength(2);
    expect(dashboardEvents).toHaveLength(2);
    expect(complaintsEvents).toHaveLength(2);
    expect(sidebarEvents[0]).toEqual([
      'badges-update',
      { unreadNotifications: 3, openComplaints: 2, pendingEnquiries: 1 },
    ]);
    expect(complaintsEvents[1]).toEqual(['new_complaint', { id: 'c-42' }]);

    unsub1();
    unsub2();
    unsub3();
    unsub4();
    manager.destroy();
    expect(created[0]?.closed).toBe(true);
  });

  it('closes the previous EventSource and opens one new connection when accessToken rotates', () => {
    const created: FakeEventSource[] = [];
    const manager = new AdminSSEManager({
      apiBaseUrl: 'http://localhost:8000/api/v1',
      createEventSource: (url) => {
        const es = new FakeEventSource(url);
        created.push(es);
        return es as unknown as EventSource;
      },
    });

    const received: Array<[string, unknown]> = [];
    manager.subscribe((e, d) => received.push([e, d]));

    manager.setToken('token-a');
    expect(created).toHaveLength(1);
    expect(created[0]?.closed).toBe(false);

    // Setting the same token is a no-op
    manager.setToken('token-a');
    expect(created).toHaveLength(1);

    // Rotating the token closes the old stream and opens one new stream
    manager.setToken('token-b');
    expect(created).toHaveLength(2);
    expect(created[0]?.closed).toBe(true);
    expect(created[1]?.closed).toBe(false);
    expect(created[1]?.url).toBe('http://localhost:8000/api/v1/sse/admin?token=token-b');

    created[1]?.emit('payment_received', { amount: 5000 });
    expect(received).toEqual([['payment_received', { amount: 5000 }]]);

    // Clearing token closes the active stream without opening a new one
    manager.setToken(null);
    expect(created[1]?.closed).toBe(true);
    expect(created).toHaveLength(2);

    manager.destroy();
  });

  it('reconnects with backoff on error and cancels pending reconnect on destroy', async () => {
    const created: FakeEventSource[] = [];
    const onEvent = mock(() => {});

    const manager = new AdminSSEManager({
      apiBaseUrl: 'http://localhost:8000/api/v1',
      maxRetryDelayMs: 50,
      random: () => 0,
      createEventSource: (url) => {
        const es = new FakeEventSource(url);
        created.push(es);
        return es as unknown as EventSource;
      },
    });

    manager.subscribe(onEvent);
    manager.setToken('token-retry');
    expect(created).toHaveLength(1);

    // Trigger error -> closes first EventSource and schedules reconnect
    created[0]?.triggerError();
    expect(created[0]?.closed).toBe(true);

    await new Promise((r) => setTimeout(r, 60));
    expect(created).toHaveLength(2);
    expect(created[1]?.url).toBe('http://localhost:8000/api/v1/sse/admin?token=token-retry');

    created[1]?.triggerOpen();
    manager.destroy();
    expect(created[1]?.closed).toBe(true);
  });
});

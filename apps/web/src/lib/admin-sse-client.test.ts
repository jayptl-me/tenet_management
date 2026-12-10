import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SSEEventType } from '@pg/types';
import {
  ADMIN_SSE_NAMED_EVENTS,
  buildAdminSSEUrl,
  calculateReconnectDelay,
  createAdminSSEConnection,
  isSidebarBadges,
  type EventSourceLike,
  type SidebarBadges,
  type SSEEventHandler,
} from './admin-sse-client.js';

class MockEventSource implements EventSourceLike {
  url: string;
  closed = false;
  onopen: ((event: Event) => unknown) | null = null;
  onmessage: ((event: MessageEvent) => unknown) | null = null;
  onerror: ((event: Event) => unknown) | null = null;
  listeners = new Map<string, Array<(event: MessageEvent) => void>>();

  constructor(url: string) {
    this.url = url;
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void): void {
    const existing = this.listeners.get(type) ?? [];
    existing.push(listener);
    this.listeners.set(type, existing);
  }

  emitOpen(): void {
    this.onopen?.(new Event('open'));
  }

  emitMessage(data: string, type = 'message'): void {
    this.onmessage?.({ data, type } as MessageEvent);
  }

  emitNamed(type: string, data: string): void {
    const handlers = this.listeners.get(type) ?? [];
    for (const handler of handlers) {
      handler({ data, type } as MessageEvent);
    }
  }

  emitError(): void {
    this.onerror?.(new Event('error'));
  }

  close(): void {
    this.closed = true;
  }
}

interface ScheduledTimer {
  id: number;
  fn: () => void;
  delayMs: number;
  cleared: boolean;
}

function createFakeTimers() {
  let nextId = 1;
  const timers: ScheduledTimer[] = [];

  const setTimeoutFn = (fn: () => void, delayMs: number): ReturnType<typeof setTimeout> => {
    const entry: ScheduledTimer = { id: nextId++, fn, delayMs, cleared: false };
    timers.push(entry);
    return entry.id as unknown as ReturnType<typeof setTimeout>;
  };

  const clearTimeoutFn = (timerId: ReturnType<typeof setTimeout>): void => {
    const id = timerId as unknown as number;
    const entry = timers.find((t) => t.id === id);
    if (entry) entry.cleared = true;
  };

  const runNext = (): ScheduledTimer | undefined => {
    const pending = timers.find((t) => !t.cleared);
    if (!pending) return undefined;
    pending.cleared = true;
    pending.fn();
    return pending;
  };

  return { timers, setTimeoutFn, clearTimeoutFn, runNext };
}

describe('buildAdminSSEUrl', () => {
  it('normalizes API_BASE_URL and encodes accessToken with encodeURIComponent', () => {
    expect(buildAdminSSEUrl('http://localhost:8000/api/v1', 'a+b/c=d&e')).toBe(
      'http://localhost:8000/api/v1/sse/admin?token=a%2Bb%2Fc%3Dd%26e',
    );
    expect(buildAdminSSEUrl('http://localhost:8000/api/v1/', 'tok123')).toBe(
      'http://localhost:8000/api/v1/sse/admin?token=tok123',
    );
    expect(buildAdminSSEUrl('https://api.example.com/', 'tok123')).toBe(
      'https://api.example.com/api/v1/sse/admin?token=tok123',
    );
  });
});

describe('calculateReconnectDelay', () => {
  it('doubles from 1s up to 30s cap and applies 50%-100% jitter', () => {
    expect(calculateReconnectDelay(0, () => 0)).toBe(500);
    expect(calculateReconnectDelay(0, () => 1)).toBe(1000);
    expect(calculateReconnectDelay(1, () => 1)).toBe(2000);
    expect(calculateReconnectDelay(2, () => 1)).toBe(4000);
    expect(calculateReconnectDelay(3, () => 1)).toBe(8000);
    expect(calculateReconnectDelay(4, () => 1)).toBe(16000);
    expect(calculateReconnectDelay(5, () => 1)).toBe(30000);
    expect(calculateReconnectDelay(5, () => 0)).toBe(15000);
    expect(calculateReconnectDelay(10, () => 0.5)).toBe(22500);
  });
});

describe('isSidebarBadges', () => {
  it('validates well-formed badge payloads and rejects invalid payloads', () => {
    expect(
      isSidebarBadges({ unreadNotifications: 2, openComplaints: 1, pendingEnquiries: 0 }),
    ).toBe(true);
    expect(isSidebarBadges(null)).toBe(false);
    expect(isSidebarBadges([])).toBe(false);
    expect(
      isSidebarBadges({ unreadNotifications: '2', openComplaints: 1, pendingEnquiries: 0 }),
    ).toBe(false);
  });
});

describe('createAdminSSEConnection', () => {
  it('opens exactly 1 EventSource, fetches badges once, and fans out all events to subscribers', async () => {
    const sources: MockEventSource[] = [];
    const badgeUpdates: SidebarBadges[] = [];
    let fetchCount = 0;

    const receivedA: Array<{ event: string; data: unknown }> = [];
    const receivedB: Array<{ event: string; data: unknown }> = [];
    const listeners = new Set<SSEEventHandler>([
      (event, data) => receivedA.push({ event, data }),
      (event, data) => receivedB.push({ event, data }),
    ]);

    const connection = createAdminSSEConnection({
      apiBaseUrl: 'http://localhost:8000/api/v1',
      accessToken: 'jwt+token/1',
      fetchBadges: async () => {
        fetchCount++;
        return { unreadNotifications: 5, openComplaints: 2, pendingEnquiries: 1 };
      },
      onBadgesUpdate: (badges) => badgeUpdates.push(badges),
      getListeners: () => listeners,
      createEventSource: (url) => {
        const src = new MockEventSource(url);
        sources.push(src);
        return src;
      },
    });

    connection.start();
    // Flush microtask for initial fetchBadges
    await Promise.resolve();

    expect(sources.length).toBe(1);
    expect(sources[0].url).toBe('http://localhost:8000/api/v1/sse/admin?token=jwt%2Btoken%2F1');
    expect(fetchCount).toBe(1);
    expect(badgeUpdates).toEqual([
      { unreadNotifications: 5, openComplaints: 2, pendingEnquiries: 1 },
    ]);

    // Initial onopen must not trigger a second badge fetch
    sources[0].emitOpen();
    await Promise.resolve();
    expect(fetchCount).toBe(1);

    // Every SSEEventType + connected + ping must be registered
    const expectedDomainEvents: SSEEventType[] = [
      'new_complaint',
      'complaint_updated',
      'payment_received',
      'payment_verified',
      'new_enquiry',
      'notification_created',
      'badges-update',
      'tenant_checkin',
      'tenant_checkout',
      'meal_feedback_submitted',
      'emergency_alert',
      'service_update',
    ];
    for (const evt of ['connected', 'ping', ...expectedDomainEvents]) {
      expect(ADMIN_SSE_NAMED_EVENTS.includes(evt)).toBe(true);
      expect(sources[0].listeners.has(evt)).toBe(true);
    }

    // Fan-out for domain event
    sources[0].emitNamed('new_complaint', JSON.stringify({ id: 'c-1' }));
    expect(receivedA).toEqual([{ event: 'new_complaint', data: { id: 'c-1' } }]);
    expect(receivedB).toEqual([{ event: 'new_complaint', data: { id: 'c-1' } }]);

    // Fan-out for badges-update updates badge state AND notifies listeners
    sources[0].emitNamed(
      'badges-update',
      JSON.stringify({ unreadNotifications: 7, openComplaints: 3, pendingEnquiries: 4 }),
    );
    expect(badgeUpdates[badgeUpdates.length - 1]).toEqual({
      unreadNotifications: 7,
      openComplaints: 3,
      pendingEnquiries: 4,
    });
    expect(receivedA[receivedA.length - 1]).toEqual({
      event: 'badges-update',
      data: { unreadNotifications: 7, openComplaints: 3, pendingEnquiries: 4 },
    });

    // Fan-out for unnamed onmessage
    sources[0].emitMessage(JSON.stringify({ ok: true }));
    expect(receivedA[receivedA.length - 1]).toEqual({
      event: 'message',
      data: { ok: true },
    });

    connection.stop();
    expect(sources[0].closed).toBe(true);
  });

  it('ignores malformed JSON for badges-update and falls back to raw data for SSE listeners', () => {
    const sources: MockEventSource[] = [];
    const badgeUpdates: SidebarBadges[] = [];
    const received: Array<{ event: string; data: unknown }> = [];
    const listeners = new Set<SSEEventHandler>([(event, data) => received.push({ event, data })]);

    const connection = createAdminSSEConnection({
      apiBaseUrl: 'http://localhost:8000/api/v1',
      accessToken: 'tok',
      fetchBadges: async () => ({
        unreadNotifications: 1,
        openComplaints: 1,
        pendingEnquiries: 1,
      }),
      onBadgesUpdate: (badges) => badgeUpdates.push(badges),
      getListeners: () => listeners,
      createEventSource: (url) => {
        const src = new MockEventSource(url);
        sources.push(src);
        return src;
      },
    });

    connection.start();
    const initialUpdateCount = badgeUpdates.length;

    sources[0].emitNamed('badges-update', '{not-valid-json');
    expect(badgeUpdates.length).toBe(initialUpdateCount);
    expect(received[0]).toEqual({ event: 'badges-update', data: '{not-valid-json' });

    sources[0].emitNamed('new_complaint', 'raw-complaint-text');
    expect(received[1]).toEqual({ event: 'new_complaint', data: 'raw-complaint-text' });

    sources[0].emitMessage('raw-message');
    expect(received[2]).toEqual({ event: 'message', data: 'raw-message' });

    connection.stop();
  });

  it('reconnects with exponential backoff up to 30s, resets retryCount on open, and refreshes badges', async () => {
    const sources: MockEventSource[] = [];
    const fakeTimers = createFakeTimers();
    let fetchCount = 0;

    const connection = createAdminSSEConnection({
      apiBaseUrl: 'http://localhost:8000/api/v1',
      accessToken: 'tok',
      fetchBadges: async () => {
        fetchCount++;
        return { unreadNotifications: fetchCount, openComplaints: 0, pendingEnquiries: 0 };
      },
      onBadgesUpdate: () => {},
      getListeners: () => [],
      createEventSource: (url) => {
        const src = new MockEventSource(url);
        sources.push(src);
        return src;
      },
      randomFn: () => 1, // deterministic upper bound of jitter (100% of base)
      setTimeoutFn: fakeTimers.setTimeoutFn,
      clearTimeoutFn: fakeTimers.clearTimeoutFn,
    });

    connection.start();
    await Promise.resolve();
    expect(fetchCount).toBe(1);
    expect(sources.length).toBe(1);

    // Trigger 6 consecutive failures: 1s, 2s, 4s, 8s, 16s, 30s
    const expectedDelays = [1000, 2000, 4000, 8000, 16000, 30000];
    for (let i = 0; i < expectedDelays.length; i++) {
      const current = sources[sources.length - 1];
      current.emitError();
      expect(current.closed).toBe(true);
      expect(fakeTimers.timers[i].delayMs).toBe(expectedDelays[i]);
      fakeTimers.runNext();
    }

    expect(sources.length).toBe(7);

    // Reconnect succeeds -> resets retryCount to 0 AND refreshes badges
    sources[sources.length - 1].emitOpen();
    await Promise.resolve();
    expect(fetchCount).toBe(2);

    // Next failure starts back at 1s
    sources[sources.length - 1].emitError();
    expect(fakeTimers.timers[fakeTimers.timers.length - 1].delayMs).toBe(1000);

    // Stopping clears the pending reconnect timer
    connection.stop();
    expect(fakeTimers.timers[fakeTimers.timers.length - 1].cleared).toBe(true);
  });

  it('cleans up cleanly under React Strict Mode double-mount/unmount and ignores stale badge responses', async () => {
    const sources: MockEventSource[] = [];
    const badgeUpdates: SidebarBadges[] = [];
    let resolveFirstFetch!: (badges: SidebarBadges) => void;

    const firstConn = createAdminSSEConnection({
      apiBaseUrl: 'http://localhost:8000/api/v1',
      accessToken: 'tok',
      fetchBadges: () =>
        new Promise<SidebarBadges>((resolve) => {
          resolveFirstFetch = resolve;
        }),
      onBadgesUpdate: (badges) => badgeUpdates.push(badges),
      getListeners: () => [],
      createEventSource: (url) => {
        const src = new MockEventSource(url);
        sources.push(src);
        return src;
      },
    });

    firstConn.start();
    firstConn.stop(); // Strict Mode teardown

    // Stale fetch resolving after stop must be ignored
    resolveFirstFetch({ unreadNotifications: 99, openComplaints: 99, pendingEnquiries: 99 });
    await Promise.resolve();
    expect(badgeUpdates).toEqual([]);
    expect(sources[0].closed).toBe(true);

    const secondConn = createAdminSSEConnection({
      apiBaseUrl: 'http://localhost:8000/api/v1',
      accessToken: 'tok',
      fetchBadges: async () => ({
        unreadNotifications: 3,
        openComplaints: 1,
        pendingEnquiries: 2,
      }),
      onBadgesUpdate: (badges) => badgeUpdates.push(badges),
      getListeners: () => [],
      createEventSource: (url) => {
        const src = new MockEventSource(url);
        sources.push(src);
        return src;
      },
    });

    secondConn.start();
    await Promise.resolve();

    const activeSources = sources.filter((s) => !s.closed);
    expect(activeSources.length).toBe(1);
    expect(badgeUpdates).toEqual([
      { unreadNotifications: 3, openComplaints: 1, pendingEnquiries: 2 },
    ]);

    secondConn.stop();
  });
});

describe('hook deduplication guardrails', () => {
  it('ensures useSidebarBadges and useSSE do not open EventSource or fetch dashboard/badges', () => {
    const hooksDir = resolve(import.meta.dir, '../hooks');
    const sidebarBadgesSource = readFileSync(resolve(hooksDir, 'useSidebarBadges.ts'), 'utf8');
    const useSSESource = readFileSync(resolve(hooksDir, 'useSSE.ts'), 'utf8');

    expect(sidebarBadgesSource).not.toContain('EventSource');
    expect(sidebarBadgesSource).not.toContain('dashboard/badges');
    expect(useSSESource).not.toContain('EventSource');
    expect(useSSESource).not.toContain('dashboard/badges');
  });
});

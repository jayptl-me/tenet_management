import { afterEach, describe, expect, it } from 'bun:test';

const originalFetch = globalThis.fetch;
const originalSetTimeout = globalThis.setTimeout;
const originalClearTimeout = globalThis.clearTimeout;
const originalSetInterval = globalThis.setInterval;
const originalClearInterval = globalThis.clearInterval;

async function loadFreshStore(tag: string) {
  const mod = await import(`./apiLoading.ts?case=${tag}`);
  return mod.useApiLoadingStore;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.setTimeout = originalSetTimeout;
  globalThis.clearTimeout = originalClearTimeout;
  globalThis.setInterval = originalSetInterval;
  globalThis.clearInterval = originalClearInterval;
});

describe('useApiLoadingStore request counters', () => {
  it('increments activeRequests, sets isSlowLoading, and resets when activeRequests hits 0', async () => {
    const useApiLoadingStore = await loadFreshStore('counters');

    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(false);

    useApiLoadingStore.getState().incrementRequests();
    expect(useApiLoadingStore.getState().activeRequests).toBe(1);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(true);

    useApiLoadingStore.getState().incrementRequests();
    expect(useApiLoadingStore.getState().activeRequests).toBe(2);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(true);

    useApiLoadingStore.getState().decrementRequests();
    expect(useApiLoadingStore.getState().activeRequests).toBe(1);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(true);

    useApiLoadingStore.getState().decrementRequests();
    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(false);
  });

  it('floors activeRequests at 0 when decrementRequests is called extra times', async () => {
    const useApiLoadingStore = await loadFreshStore('floor-zero');

    useApiLoadingStore.getState().decrementRequests();
    useApiLoadingStore.getState().decrementRequests();

    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(false);
  });

  it('clears the 3s slow-loading timer when activeRequests returns to 0', async () => {
    let scheduledMs: number | undefined;
    let cleared = false;
    const fakeTimerId = 12345 as unknown as ReturnType<typeof setTimeout>;

    globalThis.setTimeout = ((_fn: () => void, ms?: number) => {
      scheduledMs = ms;
      return fakeTimerId;
    }) as typeof setTimeout;
    globalThis.clearTimeout = ((id: ReturnType<typeof setTimeout>) => {
      if (id === fakeTimerId) cleared = true;
    }) as typeof clearTimeout;

    const useApiLoadingStore = await loadFreshStore('slow-timer-clear');

    useApiLoadingStore.getState().incrementRequests();
    expect(scheduledMs).toBe(3000);
    expect(cleared).toBe(false);

    useApiLoadingStore.getState().decrementRequests();
    expect(cleared).toBe(true);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(false);
  });

  it('marks server waking when the 3s slow-loading timer fires and /health is unhealthy', async () => {
    let slowCallback: (() => void) | null = null;
    const fakeTimeoutId = 2001 as unknown as ReturnType<typeof setTimeout>;
    const fakeIntervalId = 3001 as unknown as ReturnType<typeof setInterval>;

    globalThis.setTimeout = ((fn: () => void, ms?: number) => {
      if (ms === 3000) slowCallback = fn;
      return fakeTimeoutId;
    }) as typeof setTimeout;
    globalThis.clearTimeout = (() => {}) as typeof clearTimeout;
    globalThis.setInterval = (() => fakeIntervalId) as unknown as typeof setInterval;
    globalThis.clearInterval = (() => {}) as typeof clearInterval;

    globalThis.fetch = (async () =>
      jsonResponse({ status: 'degraded', mongodb: 'disconnected' }, 503)) as typeof fetch;

    const useApiLoadingStore = await loadFreshStore('slow-timer-unhealthy');

    useApiLoadingStore.getState().incrementRequests();
    expect(slowCallback).not.toBeNull();
    slowCallback!();

    // Wait for async checkServerHealth promise to settle
    await new Promise((resolve) => originalSetTimeout(resolve, 10));

    expect(useApiLoadingStore.getState().isServerWaking).toBe(true);
    useApiLoadingStore.getState().setServerWaking(false);
    useApiLoadingStore.getState().decrementRequests();
  });

  it('does not mark server waking when /health reports ok and mongodb connected', async () => {
    globalThis.fetch = (async () =>
      jsonResponse({ status: 'ok', mongodb: 'connected' }, 200)) as typeof fetch;

    const useApiLoadingStore = await loadFreshStore('slow-timer-healthy');
    await useApiLoadingStore.getState().checkAndHandleSlowRequests();

    expect(useApiLoadingStore.getState().isServerWaking).toBe(false);
  });
});

describe('useApiLoadingStore setServerWaking polling lifecycle', () => {
  it('starts health polling on setServerWaking(true), clears interval when healthy, and only triggers once per session', async () => {
    let pollCallback: (() => Promise<void>) | null = null;
    let pollMs: number | undefined;
    let intervalCount = 0;
    let clearedIntervalCount = 0;
    const fakeIntervalId = 4001 as unknown as ReturnType<typeof setInterval>;

    globalThis.setInterval = ((fn: () => Promise<void>, ms?: number) => {
      intervalCount += 1;
      pollCallback = fn;
      pollMs = ms;
      return fakeIntervalId;
    }) as unknown as typeof setInterval;
    globalThis.clearInterval = ((id: ReturnType<typeof setInterval>) => {
      if (id === fakeIntervalId) clearedIntervalCount += 1;
    }) as typeof clearInterval;

    let healthChecks = 0;
    globalThis.fetch = (async () => {
      healthChecks += 1;
      if (healthChecks === 1) {
        return jsonResponse({ status: 'starting', mongodb: 'disconnected' }, 503);
      }
      return jsonResponse({ status: 'ok', mongodb: 'connected' }, 200);
    }) as typeof fetch;

    const useApiLoadingStore = await loadFreshStore('polling-lifecycle');

    useApiLoadingStore.getState().setServerWaking(true);
    expect(useApiLoadingStore.getState().isServerWaking).toBe(true);
    expect(intervalCount).toBe(1);
    expect(pollMs).toBe(5000);

    // First poll: still unhealthy
    await pollCallback!();
    expect(useApiLoadingStore.getState().isServerWaking).toBe(true);
    expect(clearedIntervalCount).toBe(0);

    // Second poll: healthy -> clears interval and resets isServerWaking
    await pollCallback!();
    expect(useApiLoadingStore.getState().isServerWaking).toBe(false);
    expect(clearedIntervalCount).toBe(1);

    // Second setServerWaking(true) in same session is ignored
    useApiLoadingStore.getState().setServerWaking(true);
    expect(useApiLoadingStore.getState().isServerWaking).toBe(false);
    expect(intervalCount).toBe(1);
  });

  it('stops polling immediately when setServerWaking(false) is called', async () => {
    let cleared = false;
    const fakeIntervalId = 5001 as unknown as ReturnType<typeof setInterval>;

    globalThis.setInterval = (() => fakeIntervalId) as unknown as typeof setInterval;
    globalThis.clearInterval = ((id: ReturnType<typeof setInterval>) => {
      if (id === fakeIntervalId) cleared = true;
    }) as typeof clearInterval;

    const useApiLoadingStore = await loadFreshStore('polling-stop');

    useApiLoadingStore.getState().setServerWaking(true);
    expect(useApiLoadingStore.getState().isServerWaking).toBe(true);

    useApiLoadingStore.getState().setServerWaking(false);
    expect(useApiLoadingStore.getState().isServerWaking).toBe(false);
    expect(cleared).toBe(true);
  });
});

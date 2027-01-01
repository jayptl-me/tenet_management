import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { useApiLoadingStore } from '@/store/apiLoading';
import { useAuthStore } from '@/store/auth';

type StorageRecord = Map<string, string>;

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const store: StorageRecord = new Map(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function setAuthStorage(
  storage: Storage,
  state: { accessToken?: string | null; refreshToken?: string | null },
) {
  storage.setItem(
    'pg-auth-storage',
    JSON.stringify({
      state: {
        user: null,
        accessToken: state.accessToken ?? null,
        refreshToken: state.refreshToken ?? null,
        isAuthenticated: Boolean(state.accessToken),
      },
      version: 0,
    }),
  );
}

async function loadFreshApi(tag: string) {
  return import(`./api.ts?case=${tag}`);
}

const originalFetch = globalThis.fetch;
const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

let mockWindow: { location: { href: string } };
let mockStorage: Storage;

beforeEach(() => {
  mockWindow = { location: { href: 'http://localhost:3000/dashboard' } };
  mockStorage = createMemoryStorage();

  Object.defineProperty(globalThis, 'window', {
    value: mockWindow,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });

  // Reset store state cleanly
  while (useApiLoadingStore.getState().activeRequests > 0) {
    useApiLoadingStore.getState().decrementRequests();
  }
  useApiLoadingStore.getState().setServerWaking(false);
  useAuthStore.getState().logout();
});

afterEach(() => {
  // Drain any leaked activeRequests so slowTimer is cleared
  while (useApiLoadingStore.getState().activeRequests > 0) {
    useApiLoadingStore.getState().decrementRequests();
  }
  useApiLoadingStore.getState().setServerWaking(false);
  useAuthStore.getState().logout();

  globalThis.fetch = originalFetch;

  if (originalWindowDescriptor) {
    Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, 'window');
  }

  if (originalLocalStorageDescriptor) {
    Object.defineProperty(globalThis, 'localStorage', originalLocalStorageDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

describe('api wrapResponsePromise loading counter', () => {
  it('decrements activeRequests when caller attaches .then(undefined, onRejected) on a fulfilled request', async () => {
    globalThis.fetch = (async () =>
      jsonResponse({ success: true, data: { ok: true } })) as typeof fetch;

    const { api } = await loadFreshApi('then-undefined-onfulfilled');
    const onRejected = () => {
      throw new Error('should not reject');
    };

    const res = await api.get('tenants').then(undefined, onRejected);
    expect(res.ok).toBe(true);
    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(false);
  });

  it('decrements activeRequests when caller attaches .catch(onRejected) on a fulfilled request', async () => {
    globalThis.fetch = (async () => jsonResponse({ success: true, data: [] })) as typeof fetch;

    const { api } = await loadFreshApi('catch-on-fulfilled');
    const res = await api.get('rooms').catch(() => null);

    expect(res).not.toBeNull();
    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(false);
  });

  it('decrements activeRequests when caller omits .then entirely (fire-and-forget)', async () => {
    let resolveFetch!: (res: Response) => void;
    const fetchStarted = new Promise<void>((resolve) => {
      globalThis.fetch = (() => {
        resolve();
        return new Promise<Response>((res) => {
          resolveFetch = res;
        });
      }) as typeof fetch;
    });

    const { api } = await loadFreshApi('omit-then');
    api.get('ping');

    expect(useApiLoadingStore.getState().activeRequests).toBe(1);
    await fetchStarted;
    resolveFetch(jsonResponse({ success: true }));

    // Flush microtasks for promise settlement
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(false);
  });

  it('does not double-decrement when chaining .json() or .finally()', async () => {
    globalThis.fetch = (async () =>
      jsonResponse({ success: true, data: { count: 2 } })) as typeof fetch;

    const { api } = await loadFreshApi('no-double-decrement');
    // Seed an unrelated in-flight request to verify only 1 decrement happens for our call
    useApiLoadingStore.getState().incrementRequests();

    const payload = await api
      .get('dashboard')
      .json<{ success: boolean; data: { count: number } }>();
    expect(payload.data.count).toBe(2);
    expect(useApiLoadingStore.getState().activeRequests).toBe(1);
  });
});

describe('api afterResponse 401 handling', () => {
  it('clears pg-auth-storage and redirects to /login on 401 when refreshToken is missing', async () => {
    setAuthStorage(mockStorage, { accessToken: 'expired-access', refreshToken: null });
    globalThis.fetch = (async () =>
      jsonResponse(
        { success: false, error: { code: 'INVALID_TOKEN', message: 'Expired' } },
        401,
      )) as typeof fetch;

    const { api } = await loadFreshApi('401-no-refresh');
    await expect(api.get('tenants', { retry: 0 }).json()).rejects.toThrow();

    expect(mockStorage.getItem('pg-auth-storage')).toBeNull();
    expect(mockWindow.location.href).toBe('/login');
  });

  it('returns 401 on /auth/ endpoints without redirecting or clearing storage', async () => {
    setAuthStorage(mockStorage, { accessToken: null, refreshToken: null });
    globalThis.fetch = (async () =>
      jsonResponse(
        { success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Bad password' } },
        401,
      )) as typeof fetch;

    const { api } = await loadFreshApi('401-auth-route');
    await expect(
      api
        .post('auth/login', { json: { email: 'a@example.com', password: 'wrong' }, retry: 0 })
        .json(),
    ).rejects.toThrow();

    expect(mockStorage.getItem('pg-auth-storage')).not.toBeNull();
    expect(mockWindow.location.href).toBe('http://localhost:3000/dashboard');
  });

  it('refreshes tokens and retries original request with new Authorization header on 401', async () => {
    setAuthStorage(mockStorage, { accessToken: 'old-access', refreshToken: 'valid-refresh' });

    const seenAuthHeaders: (string | null)[] = [];
    let tenantCalls = 0;

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const req = input instanceof Request ? input : new Request(input);
      if (req.url.includes('/auth/refresh')) {
        return jsonResponse({
          success: true,
          data: { accessToken: 'fresh-access', refreshToken: 'fresh-refresh' },
        });
      }
      tenantCalls += 1;
      seenAuthHeaders.push(req.headers.get('Authorization'));
      if (tenantCalls === 1) {
        return jsonResponse({ success: false, error: { code: 'INVALID_TOKEN' } }, 401);
      }
      return jsonResponse({ success: true, data: [{ id: 't1' }] });
    }) as typeof fetch;

    const { api } = await loadFreshApi('401-refresh-retry');
    const body = await api
      .get('tenants', { retry: 0 })
      .json<{ success: boolean; data: { id: string }[] }>();

    expect(body.data).toEqual([{ id: 't1' }]);
    expect(seenAuthHeaders).toEqual(['Bearer old-access', 'Bearer fresh-access']);
    expect(useAuthStore.getState().accessToken).toBe('fresh-access');
    expect(useAuthStore.getState().refreshToken).toBe('fresh-refresh');
    expect(mockWindow.location.href).toBe('http://localhost:3000/dashboard');
  });

  it('redirects to /login and clears storage when refreshAuthTokens fails on 401', async () => {
    setAuthStorage(mockStorage, { accessToken: 'old-access', refreshToken: 'revoked-refresh' });

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const req = input instanceof Request ? input : new Request(input);
      if (req.url.includes('/auth/refresh')) {
        return jsonResponse({ success: false, error: { code: 'TOKEN_REUSE_DETECTED' } }, 401);
      }
      return jsonResponse({ success: false, error: { code: 'INVALID_TOKEN' } }, 401);
    }) as typeof fetch;

    const { api } = await loadFreshApi('401-refresh-fails');
    await expect(api.get('tenants', { retry: 0 }).json()).rejects.toThrow();

    expect(mockStorage.getItem('pg-auth-storage')).toBeNull();
    expect(mockWindow.location.href).toBe('/login');
  });

  it('deduplicates concurrent redirects via authRedirecting', async () => {
    setAuthStorage(mockStorage, { accessToken: 'old-access', refreshToken: null });
    let hrefSets = 0;
    let currentHref = 'http://localhost:3000/dashboard';
    Object.defineProperty(mockWindow.location, 'href', {
      configurable: true,
      get: () => currentHref,
      set: (val: string) => {
        hrefSets += 1;
        currentHref = val;
      },
    });

    globalThis.fetch = (async () =>
      jsonResponse({ success: false, error: { code: 'INVALID_TOKEN' } }, 401)) as typeof fetch;

    const { api } = await loadFreshApi('401-dedup-redirect');
    await Promise.allSettled([
      api.get('tenants', { retry: 0 }).json(),
      api.get('rooms', { retry: 0 }).json(),
    ]);

    expect(currentHref).toBe('/login');
    expect(hrefSets).toBe(1);
  });
});

describe('refreshAuthTokens single-flight deduplication', () => {
  it('shares one in-flight /auth/refresh request across concurrent callers and resets after completion', async () => {
    let refreshCalls = 0;
    globalThis.fetch = (async () => {
      refreshCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return jsonResponse({
        success: true,
        data: { accessToken: `access-${refreshCalls}`, refreshToken: `refresh-${refreshCalls}` },
      });
    }) as typeof fetch;

    const { refreshAuthTokens } = await loadFreshApi('refresh-single-flight');

    const [first, second] = await Promise.all([
      refreshAuthTokens('rt-1'),
      refreshAuthTokens('rt-1'),
    ]);

    expect(refreshCalls).toBe(1);
    expect(first).toEqual({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    expect(second).toEqual(first);

    // Subsequent call after settlement starts a new refresh request
    const third = await refreshAuthTokens('rt-2');
    expect(refreshCalls).toBe(2);
    expect(third).toEqual({ accessToken: 'access-2', refreshToken: 'refresh-2' });
  });
});

import "../store/apiLoading.suite.ts";

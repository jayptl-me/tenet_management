import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { api, refreshAccessToken, resetApiAuthStateForTests } from './api';
import { bootstrapAdminSession } from './admin-auth';
import { useAuthStore } from '@/store/auth';
import type { IUser } from '@pg/types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('web api client: memory reads, single-flight refresh, and admin bootstrap', () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalLocalStorage = (globalThis as { localStorage?: unknown }).localStorage;

  let storageMap: Map<string, string>;
  let getItemSpy: ReturnType<typeof mock>;
  let locationMock: { href: string };

  beforeEach(() => {
    resetApiAuthStateForTests();
    storageMap = new Map<string, string>();
    getItemSpy = mock((key: string) => storageMap.get(key) ?? null);
    locationMock = { href: '' };

    const mockStorage = {
      getItem: getItemSpy,
      setItem: (key: string, value: string) => {
        storageMap.set(key, value);
      },
      removeItem: (key: string) => {
        storageMap.delete(key);
      },
      clear: () => {
        storageMap.clear();
      },
      key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
      get length() {
        return storageMap.size;
      },
    };

    (globalThis as { localStorage?: unknown }).localStorage = mockStorage;
    (globalThis as { window?: unknown }).window = {
      location: locationMock,
      localStorage: mockStorage,
    };

    useAuthStore.getState().logout();
    getItemSpy.mockClear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    (globalThis as { window?: unknown }).window = originalWindow;
    (globalThis as { localStorage?: unknown }).localStorage = originalLocalStorage;
    resetApiAuthStateForTests();
  });

  it('reads accessToken from Zustand memory without calling localStorage.getItem', async () => {
    useAuthStore.getState().setTokens('mem-access-token', 'mem-refresh-token');
    getItemSpy.mockClear();

    let capturedAuth: string | null = null;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const req = input instanceof Request ? input : new Request(input);
      capturedAuth = req.headers.get('Authorization');
      return jsonResponse({ success: true, data: 'ok' });
    }) as typeof fetch;

    const res = await api.get('dashboard/badges').json<{ success: boolean; data: string }>();

    expect(res.data).toBe('ok');
    expect(capturedAuth).toBe('Bearer mem-access-token');
    expect(getItemSpy).not.toHaveBeenCalled();
  });

  it('falls back once to localStorage when beforeRequest runs before hydration completes', async () => {
    storageMap.set(
      'pg-auth-storage',
      JSON.stringify({
        state: {
          accessToken: 'persisted-at',
          refreshToken: 'persisted-rt',
        },
      }),
    );

    const originalHasHydrated = useAuthStore.persist?.hasHydrated;
    if (useAuthStore.persist) {
      useAuthStore.persist.hasHydrated = () => false;
    }

    const seenHeaders: Array<string | null> = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const req = input instanceof Request ? input : new Request(input);
      seenHeaders.push(req.headers.get('Authorization'));
      return jsonResponse({ success: true, data: 'ok' });
    }) as typeof fetch;

    try {
      await api.get('dashboard/badges').json();
      await api.get('dashboard/badges').json();

      expect(seenHeaders).toEqual(['Bearer persisted-at', 'Bearer persisted-at']);
      expect(getItemSpy).toHaveBeenCalledTimes(1);
    } finally {
      if (useAuthStore.persist && originalHasHydrated) {
        useAuthStore.persist.hasHydrated = originalHasHydrated;
      }
    }
  });

  it('deduplicates concurrent 401 responses into a single /auth/refresh request', async () => {
    useAuthStore.getState().setTokens('expired-at', 'valid-rt');

    let refreshCalls = 0;
    let resolveRefresh!: (res: Response) => void;
    const refreshGate = new Promise<Response>((resolve) => {
      resolveRefresh = resolve;
    });

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const req = input instanceof Request ? input : new Request(input);
      if (req.url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return refreshGate;
      }

      const auth = req.headers.get('Authorization');
      if (auth === 'Bearer expired-at') {
        return jsonResponse({ success: false, error: { code: 'UNAUTHORIZED' } }, 401);
      }
      if (auth === 'Bearer fresh-at') {
        return jsonResponse({ success: true, data: { url: req.url } }, 200);
      }
      return jsonResponse({ success: false }, 401);
    }) as typeof fetch;

    const p1 = api.get('tenants').json<{ success: boolean; data: { url: string } }>();
    const p2 = api.get('rooms').json<{ success: boolean; data: { url: string } }>();
    const p3 = api.get('complaints').json<{ success: boolean; data: { url: string } }>();

    // Allow all three initial 401s to enter afterResponse
    await new Promise((r) => setTimeout(r, 20));
    expect(refreshCalls).toBe(1);

    resolveRefresh(
      jsonResponse({
        success: true,
        data: { accessToken: 'fresh-at', refreshToken: 'fresh-rt' },
      }),
    );

    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    expect(refreshCalls).toBe(1);
    expect(r1.data.url).toContain('/tenants');
    expect(r2.data.url).toContain('/rooms');
    expect(r3.data.url).toContain('/complaints');
    expect(useAuthStore.getState().accessToken).toBe('fresh-at');
    expect(useAuthStore.getState().refreshToken).toBe('fresh-rt');
  });

  it('logs out and redirects to /login on refresh failure and clears refreshPromise', async () => {
    useAuthStore.getState().setTokens('expired-at', 'bad-rt');

    let refreshCalls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const req = input instanceof Request ? input : new Request(input);
      if (req.url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return jsonResponse({ success: false, error: { code: 'INVALID_TOKEN' } }, 401);
      }
      return jsonResponse({ success: false, error: { code: 'UNAUTHORIZED' } }, 401);
    }) as typeof fetch;

    await expect(api.get('tenants').json()).rejects.toThrow();

    expect(refreshCalls).toBe(1);
    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(useAuthStore.getState().refreshToken).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(locationMock.href).toBe('/login');

    // Verify refreshPromise was cleared in finally so a subsequent refresh can execute
    await expect(refreshAccessToken('another-rt')).rejects.toThrow();
    expect(refreshCalls).toBe(2);
  });

  it('does not loop infinitely when a retried request still returns 401', async () => {
    useAuthStore.getState().setTokens('expired-at', 'valid-rt');

    let refreshCalls = 0;
    let resourceCalls = 0;

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const req = input instanceof Request ? input : new Request(input);
      if (req.url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return jsonResponse({
          success: true,
          data: { accessToken: 'still-rejected-at', refreshToken: 'next-rt' },
        });
      }
      resourceCalls += 1;
      return jsonResponse({ success: false, error: { code: 'UNAUTHORIZED' } }, 401);
    }) as typeof fetch;

    await expect(api.get('tenants').json()).rejects.toThrow();

    expect(refreshCalls).toBe(1);
    expect(resourceCalls).toBe(2);
  });

  it('persists refreshed tokens before retrying auth/me in bootstrapAdminSession', async () => {
    useAuthStore.getState().setTokens('expired-at', 'valid-rt');

    const adminUser = {
      id: 'admin-1',
      name: 'Admin User',
      email: 'admin@example.com',
      role: 'admin',
    } as unknown as IUser;

    const meAuthHeaders: Array<string | null> = [];
    let refreshCalls = 0;

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const req = input instanceof Request ? input : new Request(input);
      if (req.url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        return jsonResponse({
          success: true,
          data: { accessToken: 'refreshed-at', refreshToken: 'refreshed-rt' },
        });
      }
      if (req.url.endsWith('/auth/me')) {
        const auth = req.headers.get('Authorization');
        meAuthHeaders.push(auth);
        if (auth === 'Bearer expired-at') {
          return jsonResponse({ success: false, error: { code: 'UNAUTHORIZED' } }, 401);
        }
        if (auth === 'Bearer refreshed-at') {
          return jsonResponse({ success: true, data: adminUser }, 200);
        }
      }
      return jsonResponse({ success: false }, 401);
    }) as typeof fetch;

    const redirectSpy = mock(() => {});
    const state = useAuthStore.getState();

    await bootstrapAdminSession({
      accessToken: 'expired-at',
      refreshToken: 'valid-rt',
      login: state.login,
      logout: state.logout,
      onRedirectToLogin: redirectSpy,
    });

    expect(refreshCalls).toBe(1);
    expect(meAuthHeaders).toEqual(['Bearer expired-at', 'Bearer refreshed-at']);
    expect(useAuthStore.getState().user).toEqual(adminUser);
    expect(useAuthStore.getState().accessToken).toBe('refreshed-at');
    expect(useAuthStore.getState().refreshToken).toBe('refreshed-rt');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(redirectSpy).not.toHaveBeenCalled();
  });
});

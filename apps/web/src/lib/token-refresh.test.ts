import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import {
  getTokenExpiryMs,
  isTokenExpiringSoon,
  getMsUntilRefresh,
  refreshAccessToken,
  resetRefreshStateForTests,
} from './token-refresh';
import { useAuthStore } from '@/store/auth';

function createFakeJwt(expSeconds: number): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub: 'admin-1', role: 'admin', exp: expSeconds }),
  ).toString('base64url');
  return `${header}.${payload}.signature`;
}

describe('token-refresh helpers and single-flight lock', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetRefreshStateForTests();
    useAuthStore.setState({
      user: {
        id: 'admin-1',
        name: 'Admin',
        email: 'admin@test.com',
        phone: '+919876543210',
        role: 'admin',
        isActive: true,
        createdAt: new Date().toISOString(),
      },
      accessToken: 'old-access-token',
      refreshToken: 'valid-refresh-token-1',
      isAuthenticated: true,
      isHydrating: false,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetRefreshStateForTests();
  });

  it('decodes JWT exp claim and computes expiry windows accurately', () => {
    const nowMs = 1_700_000_000_000;
    const expSec = Math.floor((nowMs + 10 * 60_000) / 1000);
    const token = createFakeJwt(expSec);

    expect(getTokenExpiryMs(token)).toBe(expSec * 1000);
    expect(isTokenExpiringSoon(token, 60_000, nowMs)).toBe(false);
    expect(getMsUntilRefresh(token, 60_000, nowMs)).toBe(9 * 60_000);

    const soonExpSec = Math.floor((nowMs + 30_000) / 1000);
    const expiringToken = createFakeJwt(soonExpSec);
    expect(isTokenExpiringSoon(expiringToken, 60_000, nowMs)).toBe(true);
    expect(getMsUntilRefresh(expiringToken, 60_000, nowMs)).toBe(0);
  });

  it('handles non-JWT / opaque tokens without triggering false expiry', () => {
    expect(getTokenExpiryMs('mock_valid_admin_token')).toBeNull();
    expect(isTokenExpiringSoon('mock_valid_admin_token')).toBe(false);
    expect(getMsUntilRefresh('mock_valid_admin_token')).toBeNull();
  });

  it('deduplicates concurrent refreshAccessToken calls into one /auth/refresh request', async () => {
    let fetchCalls = 0;
    let receivedBody: unknown = null;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      fetchCalls += 1;
      if (input instanceof Request) {
        receivedBody = await input.clone().json();
      } else if (init?.body) {
        receivedBody = JSON.parse(String(init.body));
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            accessToken: 'fresh-access-token-2',
            refreshToken: 'fresh-refresh-token-2',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const [t1, t2, t3] = await Promise.all([
      refreshAccessToken(),
      refreshAccessToken(),
      refreshAccessToken(),
    ]);

    expect(fetchCalls).toBe(1);
    expect(receivedBody).toEqual({ refreshToken: 'valid-refresh-token-1' });
    expect(t1).toBe('fresh-access-token-2');
    expect(t2).toBe('fresh-access-token-2');
    expect(t3).toBe('fresh-access-token-2');
    expect(useAuthStore.getState().accessToken).toBe('fresh-access-token-2');
    expect(useAuthStore.getState().refreshToken).toBe('fresh-refresh-token-2');
  });

  it('logs out on 401 refresh rejection without leaving stale auth state', async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'INVALID_TOKEN', message: 'Expired' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const token = await refreshAccessToken();

    expect(token).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(useAuthStore.getState().refreshToken).toBeNull();
  });

  it('preserves session on transient 500 error so SSE can retry with backoff', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: false }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    const token = await refreshAccessToken();

    expect(token).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().accessToken).toBe('old-access-token');
  });
});

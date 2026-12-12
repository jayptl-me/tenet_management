import { beforeEach, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { IUser } from '@pg/types';

const memoryStorage = new Map<string, string>();
const storageShim = {
  getItem: (key: string) => memoryStorage.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memoryStorage.set(key, value);
  },
  removeItem: (key: string) => {
    memoryStorage.delete(key);
  },
  clear: () => {
    memoryStorage.clear();
  },
};

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: storageShim,
});

if (typeof globalThis.window === 'undefined') {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: globalThis,
  });
}

// Query suffix ensures a fresh module instance with localStorage already installed
// even when another test file imported @/store/auth earlier without a browser shim.
const { useAuthStore } =
  (await import('../../store/auth?layout-test')) as typeof import('@/store/auth');

const LAYOUT_SOURCE = readFileSync(join(__dirname, 'layout.tsx'), 'utf8');
const BADGES_SOURCE = readFileSync(join(__dirname, '../../hooks/useSidebarBadges.ts'), 'utf8');

function adminUser(id = 'admin-1'): IUser {
  return {
    id,
    name: 'Admin User',
    email: `${id}@example.com`,
    phone: '+919999999999',
    role: 'admin',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

/**
 * Extracts the dependency array of the auth guard `useEffect` in AdminLayout
 * (the effect that calls `confirmAdminIdentity`).
 */
function extractAuthEffectDeps(source: string): string[] {
  const callAt = source.indexOf('confirmAdminIdentity(');
  if (callAt === -1) return [];
  const effectStart = source.lastIndexOf('useEffect(', callAt);
  if (effectStart === -1) return [];
  const afterCall = source.slice(callAt);
  const depsMatch = /\},\s*\[([^\]]*)\]\s*\);/.exec(afterCall);
  if (!depsMatch) return [];
  return depsMatch[1]
    .split(',')
    .map((dep) => dep.trim())
    .filter(Boolean);
}

describe('useAuthStore in-memory session confirmation', () => {
  beforeEach(() => {
    memoryStorage.clear();
    useAuthStore.getState().logout();
  });

  it('starts unconfirmed, marks confirmed on login, preserves confirmation on setTokens, and resets on logout', () => {
    expect(useAuthStore.getState().isSessionConfirmed).toBe(false);

    useAuthStore.getState().login(adminUser(), 'access-1', 'refresh-1');
    expect(useAuthStore.getState().isSessionConfirmed).toBe(true);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);

    // 15-minute token rotation via setTokens must keep session confirmed
    useAuthStore.getState().setTokens('access-2', 'refresh-2');
    expect(useAuthStore.getState().accessToken).toBe('access-2');
    expect(useAuthStore.getState().refreshToken).toBe('refresh-2');
    expect(useAuthStore.getState().isSessionConfirmed).toBe(true);

    useAuthStore.getState().logout();
    expect(useAuthStore.getState().isSessionConfirmed).toBe(false);
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('does not persist isSessionConfirmed to localStorage and forces false on rehydration', async () => {
    useAuthStore.getState().login(adminUser(), 'access-1', 'refresh-1');
    const raw = memoryStorage.get('pg-auth-storage');
    expect(raw).toBeDefined();
    const parsed = JSON.parse(raw!) as { state: Record<string, unknown> };
    expect(parsed.state.accessToken).toBe('access-1');
    expect('isSessionConfirmed' in parsed.state).toBe(false);

    // Even if localStorage is tampered with isSessionConfirmed: true, cold rehydration must force false
    memoryStorage.set(
      'pg-auth-storage',
      JSON.stringify({
        state: {
          user: adminUser(),
          accessToken: 'tampered-token',
          refreshToken: 'tampered-refresh',
          isAuthenticated: true,
          isSessionConfirmed: true,
        },
        version: 0,
      }),
    );
    await useAuthStore.persist.rehydrate();
    expect(useAuthStore.getState().accessToken).toBe('tampered-token');
    expect(useAuthStore.getState().isSessionConfirmed).toBe(false);
  });
});

describe('AdminLayout auth guard decoupling regression tests', () => {
  it('depends on hydration, auth presence, and confirmation state rather than token strings', () => {
    const deps = extractAuthEffectDeps(LAYOUT_SOURCE);
    expect(deps).toContain('authHydrated');
    expect(deps).toContain('hasAccessToken');
    expect(deps).toContain('isSessionConfirmed');
    expect(deps).not.toContain('accessToken');
    expect(deps).not.toContain('refreshToken');
  });

  it('fails the dependency check if accessToken or refreshToken is re-added (negative control)', () => {
    const regressedSource = LAYOUT_SOURCE.replace(
      '[authHydrated, hasAccessToken, isSessionConfirmed, login, logout, router]',
      '[accessToken, authHydrated, hasAccessToken, isSessionConfirmed, login, logout, refreshToken, router]',
    );
    const deps = extractAuthEffectDeps(regressedSource);
    expect(deps).toContain('accessToken');
    expect(deps).toContain('refreshToken');
  });

  it('gates shell rendering on store isSessionConfirmed instead of local state reset on token rotation', () => {
    expect(LAYOUT_SOURCE).toContain(
      'const isSessionConfirmed = useAuthStore((s) => s.isSessionConfirmed);',
    );
    expect(LAYOUT_SOURCE).toContain('if (!authHydrated || !isSessionConfirmed)');
    expect(LAYOUT_SOURCE).not.toContain('setIdentityConfirmed');
  });
});

describe('useSidebarBadges decoupling regression tests', () => {
  it('fetches dashboard/badges on hasAccessToken instead of accessToken rotation', () => {
    const fetchAt = BADGES_SOURCE.indexOf("api\n      .get('dashboard/badges')");
    expect(fetchAt).toBeGreaterThan(-1);
    const afterFetch = BADGES_SOURCE.slice(fetchAt);
    const fetchDepsMatch = /\},\s*\[([^\]]*)\]\s*\);/.exec(afterFetch);
    const fetchDeps =
      fetchDepsMatch?.[1]
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean) ?? [];
    expect(fetchDeps).toEqual(['hasAccessToken']);

    const sseAt = BADGES_SOURCE.indexOf('new EventSource(url)');
    expect(sseAt).toBeGreaterThan(fetchAt);
    const afterSse = BADGES_SOURCE.slice(sseAt);
    const sseDepsMatch = /\},\s*\[([^\]]*)\]\s*\);/.exec(afterSse);
    const sseDeps =
      sseDepsMatch?.[1]
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean) ?? [];
    expect(sseDeps).toEqual(['accessToken']);
  });
});

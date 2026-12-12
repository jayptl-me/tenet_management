import { beforeEach, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { confirmAdminIdentity, shouldRenderAdminShell } from '@/lib/admin-auth';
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

function adminUser(id = 'admin-1', name = 'Admin User'): IUser {
  return {
    id,
    name,
    email: `${id}@example.com`,
    phone: '+919999999999',
    role: 'admin',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function tenantUser(id = 'tenant-1'): IUser {
  return {
    id,
    name: 'Tenant One',
    email: `${id}@example.com`,
    phone: '+919999999999',
    role: 'tenant',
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
    useAuthStore.setState({ isHydrating: false });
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
  beforeEach(() => {
    memoryStorage.clear();
    useAuthStore.getState().logout();
    useAuthStore.setState({ isHydrating: false });
  });

  it('depends on hydration, auth presence, and confirmation state rather than token strings', () => {
    const deps = extractAuthEffectDeps(LAYOUT_SOURCE);
    expect(deps).toContain('authHydrated');
    expect(deps).toContain('hasAccessToken');
    expect(deps).toContain('isSessionConfirmed');
    expect(deps).toContain('setUser');
    expect(deps).not.toContain('accessToken');
    expect(deps).not.toContain('refreshToken');
    expect(LAYOUT_SOURCE).not.toContain('const accessToken = useAuthStore((s) => s.accessToken);');
    expect(LAYOUT_SOURCE).not.toContain(
      'const refreshToken = useAuthStore((s) => s.refreshToken);',
    );
  });

  it('fails the dependency check if accessToken or refreshToken is re-added (negative control)', () => {
    const regressedSource = LAYOUT_SOURCE.replace(
      '[authHydrated, hasAccessToken, isSessionConfirmed, logout, router, setUser]',
      '[accessToken, authHydrated, hasAccessToken, isSessionConfirmed, logout, refreshToken, router, setUser]',
    );
    const deps = extractAuthEffectDeps(regressedSource);
    expect(deps).toContain('accessToken');
    expect(deps).toContain('refreshToken');
  });

  it('gates shell rendering on store isSessionConfirmed and shouldRenderAdminShell with setUser instead of local state reset', () => {
    expect(LAYOUT_SOURCE).toContain(
      'const isSessionConfirmed = useAuthStore((s) => s.isSessionConfirmed);',
    );
    expect(LAYOUT_SOURCE).toContain('shouldRenderAdminShell({');
    expect(LAYOUT_SOURCE).toContain('const setUser = useAuthStore((s) => s.setUser);');
    expect(LAYOUT_SOURCE).toContain('if (active) setUser(confirmedUser);');
    expect(LAYOUT_SOURCE).not.toContain('setIdentityConfirmed');
  });

  it('keeps the shell mounted when setTokens rotates tokens during an active session', () => {
    useAuthStore.getState().login(adminUser(), 'access-v1', 'refresh-v1');
    useAuthStore.getState().setHydrated();

    const before = useAuthStore.getState();
    const beforeHasToken = Boolean(before.accessToken);
    expect(
      shouldRenderAdminShell({
        authHydrated: !before.isHydrating,
        isAuthenticated: before.isAuthenticated,
        hasAccessToken: beforeHasToken,
        userRole: before.user?.role ?? null,
        identityConfirmed: before.isSessionConfirmed,
      }),
    ).toBe(true);

    // Simulate 15-minute background token rotation via refreshAuthTokens
    useAuthStore.getState().setTokens('access-v2', 'refresh-v2');

    const after = useAuthStore.getState();
    expect(Boolean(after.accessToken)).toBe(beforeHasToken);
    expect(after.accessToken).toBe('access-v2');
    expect(after.refreshToken).toBe('refresh-v2');
    expect(after.isSessionConfirmed).toBe(true);
    expect(
      shouldRenderAdminShell({
        authHydrated: !after.isHydrating,
        isAuthenticated: after.isAuthenticated,
        hasAccessToken: Boolean(after.accessToken),
        userRole: after.user?.role ?? null,
        identityConfirmed: after.isSessionConfirmed,
      }),
    ).toBe(true);
  });

  it('mounts the shell optimistically for a returning admin before auth/me resolves', () => {
    useAuthStore.setState({
      user: adminUser(),
      accessToken: 'access-v1',
      refreshToken: 'refresh-v1',
      isAuthenticated: true,
      isHydrating: false,
      isSessionConfirmed: false,
    });

    const state = useAuthStore.getState();
    expect(
      shouldRenderAdminShell({
        authHydrated: !state.isHydrating,
        isAuthenticated: state.isAuthenticated,
        hasAccessToken: Boolean(state.accessToken),
        userRole: state.user?.role ?? null,
        identityConfirmed: state.isSessionConfirmed,
      }),
    ).toBe(true);
  });

  it('holds the loading gate when a token exists without a persisted admin user until auth/me confirms', async () => {
    useAuthStore.setState({
      user: null,
      accessToken: 'access-v1',
      refreshToken: 'refresh-v1',
      isAuthenticated: false,
      isHydrating: false,
      isSessionConfirmed: false,
    });

    const before = useAuthStore.getState();
    expect(
      shouldRenderAdminShell({
        authHydrated: !before.isHydrating,
        isAuthenticated: before.isAuthenticated,
        hasAccessToken: Boolean(before.accessToken),
        userRole: before.user?.role ?? null,
        identityConfirmed: before.isSessionConfirmed,
      }),
    ).toBe(false);

    const confirmed = await confirmAdminIdentity({
      storedUser: before.user,
      accessToken: before.accessToken!,
      refreshToken: before.refreshToken,
      fetchMe: async () => adminUser('admin-1', 'Verified Admin'),
      refreshTokens: async () => ({ accessToken: 'unused', refreshToken: 'unused' }),
      setUser: useAuthStore.getState().setUser,
      logout: useAuthStore.getState().logout,
      goLogin: () => {},
    });

    expect(confirmed).toBe(true);
    const after = useAuthStore.getState();
    expect(after.user?.name).toBe('Verified Admin');
    expect(after.isAuthenticated).toBe(true);
    expect(after.isSessionConfirmed).toBe(true);
    expect(
      shouldRenderAdminShell({
        authHydrated: !after.isHydrating,
        isAuthenticated: after.isAuthenticated,
        hasAccessToken: Boolean(after.accessToken),
        userRole: after.user?.role ?? null,
        identityConfirmed: after.isSessionConfirmed,
      }),
    ).toBe(true);
  });

  it('evicts an optimistically mounted admin session when background auth/me detects a mismatch', async () => {
    useAuthStore.setState({
      user: adminUser('admin-1'),
      accessToken: 'tampered-token',
      refreshToken: 'refresh-v1',
      isAuthenticated: true,
      isHydrating: false,
      isSessionConfirmed: false,
    });

    let redirectedToLogin = false;
    const warnings: unknown[] = [];

    const confirmed = await confirmAdminIdentity({
      storedUser: useAuthStore.getState().user,
      accessToken: 'tampered-token',
      refreshToken: 'refresh-v1',
      fetchMe: async () => tenantUser('tenant-99'),
      refreshTokens: async () => ({ accessToken: 'unused', refreshToken: 'unused' }),
      setUser: useAuthStore.getState().setUser,
      logout: useAuthStore.getState().logout,
      goLogin: () => {
        redirectedToLogin = true;
      },
      log: (message, details) => {
        warnings.push({ message, details });
      },
    });

    expect(confirmed).toBe(false);
    expect(redirectedToLogin).toBe(true);
    expect(warnings.length).toBe(1);

    const after = useAuthStore.getState();
    expect(after.accessToken).toBeNull();
    expect(after.user).toBeNull();
    expect(after.isAuthenticated).toBe(false);
    expect(after.isSessionConfirmed).toBe(false);
    expect(
      shouldRenderAdminShell({
        authHydrated: !after.isHydrating,
        isAuthenticated: after.isAuthenticated,
        hasAccessToken: Boolean(after.accessToken),
        userRole: after.user?.role ?? null,
        identityConfirmed: after.isSessionConfirmed,
      }),
    ).toBe(false);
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

import { afterEach, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { confirmAdminIdentity, shouldRenderAdminShell } from '@/lib/admin-auth';
import { useAuthStore } from '@/store/auth';
import type { IUser } from '@pg/types';

const layoutSource = readFileSync(new URL('./layout.tsx', import.meta.url), 'utf8');

function adminUser(id = 'admin-1', name = 'Admin One'): IUser {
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

afterEach(() => {
  useAuthStore.getState().logout();
  useAuthStore.setState({ isHydrating: false });
});

describe('AdminLayout identity guard decoupling', () => {
  it('subscribes to token presence rather than raw token strings so setTokens does not re-trigger the auth effect', () => {
    expect(layoutSource).toContain(
      'const hasAccessToken = useAuthStore((s) => Boolean(s.accessToken));',
    );
    expect(layoutSource).not.toContain('const accessToken = useAuthStore((s) => s.accessToken);');
    expect(layoutSource).not.toContain('const refreshToken = useAuthStore((s) => s.refreshToken);');
    expect(layoutSource).toContain('}, [authHydrated, hasAccessToken, router, setUser, logout]);');
  });

  it('uses shouldRenderAdminShell and setUser for optimistic shell mounting without clobbering rotated tokens', () => {
    expect(layoutSource).toContain('shouldRenderAdminShell({');
    expect(layoutSource).toContain('const setUser = useAuthStore((s) => s.setUser);');
    expect(layoutSource).toContain('if (active) setUser(confirmedUser);');
  });

  it('keeps the shell mounted when setTokens rotates tokens during an active session', () => {
    useAuthStore.getState().login(adminUser(), 'access-v1', 'refresh-v1');
    useAuthStore.getState().setHydrated();

    const before = useAuthStore.getState();
    const beforeHasToken = Boolean(before.accessToken);
    const beforeRender = shouldRenderAdminShell({
      authHydrated: !before.isHydrating,
      isAuthenticated: before.isAuthenticated,
      hasAccessToken: beforeHasToken,
      userRole: before.user?.role ?? null,
      identityConfirmed: true,
    });
    expect(beforeRender).toBe(true);

    // Simulate 15-minute background token rotation via refreshAuthTokens
    useAuthStore.getState().setTokens('access-v2', 'refresh-v2');

    const after = useAuthStore.getState();
    expect(Boolean(after.accessToken)).toBe(beforeHasToken);
    expect(after.accessToken).toBe('access-v2');
    expect(after.refreshToken).toBe('refresh-v2');
    expect(
      shouldRenderAdminShell({
        authHydrated: !after.isHydrating,
        isAuthenticated: after.isAuthenticated,
        hasAccessToken: Boolean(after.accessToken),
        userRole: after.user?.role ?? null,
        identityConfirmed: true,
      }),
    ).toBe(true);
  });

  it('mounts the shell optimistically for a returning admin before auth/me resolves', () => {
    useAuthStore.getState().login(adminUser(), 'access-v1', 'refresh-v1');
    useAuthStore.getState().setHydrated();

    const state = useAuthStore.getState();
    expect(
      shouldRenderAdminShell({
        authHydrated: !state.isHydrating,
        isAuthenticated: state.isAuthenticated,
        hasAccessToken: Boolean(state.accessToken),
        userRole: state.user?.role ?? null,
        identityConfirmed: false,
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
    });

    const before = useAuthStore.getState();
    expect(
      shouldRenderAdminShell({
        authHydrated: !before.isHydrating,
        isAuthenticated: before.isAuthenticated,
        hasAccessToken: Boolean(before.accessToken),
        userRole: before.user?.role ?? null,
        identityConfirmed: false,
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
    expect(
      shouldRenderAdminShell({
        authHydrated: !after.isHydrating,
        isAuthenticated: after.isAuthenticated,
        hasAccessToken: Boolean(after.accessToken),
        userRole: after.user?.role ?? null,
        identityConfirmed: confirmed,
      }),
    ).toBe(true);
  });

  it('evicts an optimistically mounted admin session when background auth/me detects a mismatch', async () => {
    useAuthStore.getState().login(adminUser('admin-1'), 'tampered-token', 'refresh-v1');
    useAuthStore.getState().setHydrated();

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
    expect(
      shouldRenderAdminShell({
        authHydrated: !after.isHydrating,
        isAuthenticated: after.isAuthenticated,
        hasAccessToken: Boolean(after.accessToken),
        userRole: after.user?.role ?? null,
        identityConfirmed: false,
      }),
    ).toBe(false);
  });
});

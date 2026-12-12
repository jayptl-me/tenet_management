import { afterEach, describe, expect, it } from 'bun:test';
import {
  canMountAdminShellOptimistically,
  confirmAdminIdentity,
  shouldRenderAdminShell,
} from './admin-auth';
import { useAuthStore } from '@/store/auth';
import type { IUser } from '@pg/types';

function user(id: string, role: IUser['role']): IUser {
  return {
    id,
    name: id,
    email: `${id}@example.com`,
    phone: '+919999999999',
    role,
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function harness(serverUser: IUser, storedUser: IUser | null) {
  const calls = { login: 0, logout: 0, goLogin: 0, fetchMe: 0, warnings: [] as unknown[] };
  return {
    calls,
    run: () =>
      confirmAdminIdentity({
        storedUser,
        accessToken: 'token',
        refreshToken: 'refresh',
        fetchMe: () => {
          calls.fetchMe++;
          return Promise.resolve(serverUser);
        },
        refreshTokens: () => Promise.reject(new Error('not needed')),
        login: () => {
          calls.login++;
        },
        logout: () => {
          calls.logout++;
        },
        goLogin: () => {
          calls.goLogin++;
        },
        log: (message, details) => {
          calls.warnings.push({ message, details });
        },
      }),
  };
}

describe('confirmAdminIdentity', () => {
  it('renders no admin shell for a stored admin record with a tenant token', async () => {
    const h = harness(user('tenant-1', 'tenant'), user('admin-1', 'admin'));
    expect(await h.run()).toBe(false);
    expect(h.calls.fetchMe).toBe(1);
    expect(h.calls.login).toBe(0);
    expect(h.calls.logout).toBe(1);
    expect(h.calls.goLogin).toBe(1);
    expect(h.calls.warnings[0]).toMatchObject({
      details: expect.objectContaining({ fields: expect.arrayContaining(['id', 'role']) }),
    });
  });

  it('accepts a stored admin record only after auth/me confirms the same admin', async () => {
    const h = harness(user('admin-1', 'admin'), user('admin-1', 'admin'));
    expect(await h.run()).toBe(true);
    expect(h.calls.fetchMe).toBe(1);
    expect(h.calls.login).toBe(1);
    expect(h.calls.logout).toBe(0);
  });

  it('accepts an admin token with no stored record for the refresh and bookmark path', async () => {
    const h = harness(user('admin-1', 'admin'), null);
    expect(await h.run()).toBe(true);
    expect(h.calls.fetchMe).toBe(1);
    expect(h.calls.login).toBe(1);
    expect(h.calls.logout).toBe(0);
  });

  it('rejects a stored admin id that disagrees even when auth/me returns another admin', async () => {
    const h = harness(user('admin-2', 'admin'), user('admin-1', 'admin'));
    expect(await h.run()).toBe(false);
    expect(h.calls.logout).toBe(1);
    expect(h.calls.goLogin).toBe(1);
  });

  afterEach(() => {
    useAuthStore.getState().logout();
    useAuthStore.setState({ isHydrating: false });
  });

  it('updates user profile via setUser without overwriting tokens rotated concurrently', async () => {
    const stored = user('admin-1', 'admin');
    const refreshedProfile = { ...stored, name: 'Updated Admin Name' };
    useAuthStore.getState().login(stored, 'access-v1', 'refresh-v1');

    const confirmed = await confirmAdminIdentity({
      storedUser: stored,
      accessToken: 'access-v1',
      refreshToken: 'refresh-v1',
      fetchMe: async () => {
        // Simulate refreshAuthTokens rotating tokens while auth/me is in flight.
        useAuthStore.getState().setTokens('access-v2', 'refresh-v2');
        return refreshedProfile;
      },
      refreshTokens: () => Promise.reject(new Error('not needed')),
      setUser: useAuthStore.getState().setUser,
      logout: useAuthStore.getState().logout,
      goLogin: () => {},
    });

    expect(confirmed).toBe(true);
    const state = useAuthStore.getState();
    expect(state.user?.name).toBe('Updated Admin Name');
    expect(state.accessToken).toBe('access-v2');
    expect(state.refreshToken).toBe('refresh-v2');
    expect(state.isAuthenticated).toBe(true);
  });

  it('does not resurrect a logged-out session when setUser resolves after logout', () => {
    useAuthStore.getState().logout();
    useAuthStore.getState().setUser(user('admin-1', 'admin'));

    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.accessToken).toBeNull();
  });
});

describe('admin shell optimistic mount gate', () => {
  it('allows optimistic mounting only when hydrated, authenticated, token is present, and role is admin', () => {
    expect(
      canMountAdminShellOptimistically({
        authHydrated: true,
        isAuthenticated: true,
        hasAccessToken: true,
        userRole: 'admin',
      }),
    ).toBe(true);

    expect(
      canMountAdminShellOptimistically({
        authHydrated: false,
        isAuthenticated: true,
        hasAccessToken: true,
        userRole: 'admin',
      }),
    ).toBe(false);

    expect(
      canMountAdminShellOptimistically({
        authHydrated: true,
        isAuthenticated: true,
        hasAccessToken: true,
        userRole: null,
      }),
    ).toBe(false);

    expect(
      canMountAdminShellOptimistically({
        authHydrated: true,
        isAuthenticated: true,
        hasAccessToken: true,
        userRole: 'tenant',
      }),
    ).toBe(false);

    expect(
      canMountAdminShellOptimistically({
        authHydrated: true,
        isAuthenticated: false,
        hasAccessToken: true,
        userRole: 'admin',
      }),
    ).toBe(false);
  });

  it('renders the shell after identityConfirmed for token-only sessions, never without a token or before hydration', () => {
    expect(
      shouldRenderAdminShell({
        authHydrated: true,
        isAuthenticated: false,
        hasAccessToken: true,
        userRole: null,
        identityConfirmed: false,
      }),
    ).toBe(false);

    expect(
      shouldRenderAdminShell({
        authHydrated: true,
        isAuthenticated: false,
        hasAccessToken: true,
        userRole: null,
        identityConfirmed: true,
      }),
    ).toBe(true);

    expect(
      shouldRenderAdminShell({
        authHydrated: true,
        isAuthenticated: true,
        hasAccessToken: false,
        userRole: 'admin',
        identityConfirmed: true,
      }),
    ).toBe(false);

    expect(
      shouldRenderAdminShell({
        authHydrated: false,
        isAuthenticated: true,
        hasAccessToken: true,
        userRole: 'admin',
        identityConfirmed: true,
      }),
    ).toBe(false);
  });
});

import { afterEach, describe, expect, it } from 'bun:test';
import {
  canMountAdminShellOptimistically,
  confirmAdminIdentity,
  isAccessTokenExpired,
  shouldRenderAdminShell,
} from './admin-auth';
import { useAuthStore } from '@/store/auth';
import type { IUser } from '@pg/types';

function makeJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
}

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
    expect(state.isSessionConfirmed).toBe(true);
  });

  it('does not resurrect a logged-out session when setUser resolves after logout', () => {
    useAuthStore.getState().logout();
    useAuthStore.getState().setUser(user('admin-1', 'admin'));

    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.isSessionConfirmed).toBe(false);
    expect(state.accessToken).toBeNull();
  });

  it('refreshes directly with zero fetchMe calls on expired cold load when refresh returns user', async () => {
    const expiredJwt = makeJwt({ sub: 'admin-1', exp: Math.floor(Date.now() / 1000) - 60 });
    const admin = user('admin-1', 'admin');
    const calls = { fetchMe: 0, refresh: 0, login: 0, logout: 0, goLogin: 0 };
    let loggedInArgs: [IUser, string, string] | null = null;

    const ok = await confirmAdminIdentity({
      storedUser: admin,
      accessToken: expiredJwt,
      refreshToken: 'refresh-1',
      fetchMe: () => {
        calls.fetchMe++;
        return Promise.resolve(admin);
      },
      refreshTokens: () => {
        calls.refresh++;
        return Promise.resolve({
          accessToken: 'fresh-access',
          refreshToken: 'fresh-refresh',
          user: admin,
        });
      },
      login: (u, a, r) => {
        calls.login++;
        loggedInArgs = [u, a, r];
      },
      logout: () => {
        calls.logout++;
      },
      goLogin: () => {
        calls.goLogin++;
      },
    });

    expect(ok).toBe(true);
    expect(calls.refresh).toBe(1);
    expect(calls.fetchMe).toBe(0);
    expect(calls.login).toBe(1);
    expect(calls.logout).toBe(0);
    expect(loggedInArgs).toEqual([admin, 'fresh-access', 'fresh-refresh']);
  });

  it('falls back to fetchMe on expired cold load only when refresh response omits user', async () => {
    const expiredJwt = makeJwt({ sub: 'admin-1', exp: Math.floor(Date.now() / 1000) - 60 });
    const admin = user('admin-1', 'admin');
    const calls = { fetchMe: 0, refresh: 0, login: 0, logout: 0 };

    const ok = await confirmAdminIdentity({
      storedUser: admin,
      accessToken: expiredJwt,
      refreshToken: 'refresh-1',
      fetchMe: () => {
        calls.fetchMe++;
        return Promise.resolve(admin);
      },
      refreshTokens: () => {
        calls.refresh++;
        return Promise.resolve({
          accessToken: 'fresh-access',
          refreshToken: 'fresh-refresh',
        });
      },
      login: () => {
        calls.login++;
      },
      logout: () => {
        calls.logout++;
      },
      goLogin: () => {},
    });

    expect(ok).toBe(true);
    expect(calls.refresh).toBe(1);
    expect(calls.fetchMe).toBe(1);
    expect(calls.login).toBe(1);
    expect(calls.logout).toBe(0);
  });

  it('rejects tampered stored admin on expired cold load using user from refresh without calling fetchMe', async () => {
    const expiredJwt = makeJwt({ sub: 'tenant-1', exp: Math.floor(Date.now() / 1000) - 60 });
    const calls = {
      fetchMe: 0,
      refresh: 0,
      login: 0,
      logout: 0,
      goLogin: 0,
      warnings: [] as unknown[],
    };

    const ok = await confirmAdminIdentity({
      storedUser: user('admin-1', 'admin'),
      accessToken: expiredJwt,
      refreshToken: 'refresh-1',
      fetchMe: () => {
        calls.fetchMe++;
        return Promise.resolve(user('tenant-1', 'tenant'));
      },
      refreshTokens: () => {
        calls.refresh++;
        return Promise.resolve({
          accessToken: 'fresh-access',
          refreshToken: 'fresh-refresh',
          user: user('tenant-1', 'tenant'),
        });
      },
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
    });

    expect(ok).toBe(false);
    expect(calls.refresh).toBe(1);
    expect(calls.fetchMe).toBe(0);
    expect(calls.login).toBe(0);
    expect(calls.logout).toBe(1);
    expect(calls.goLogin).toBe(1);
    expect(calls.warnings[0]).toMatchObject({
      details: expect.objectContaining({ fields: expect.arrayContaining(['id', 'role']) }),
    });
  });

  it('logs out with zero fetchMe calls when access token is expired and refresh fails', async () => {
    const expiredJwt = makeJwt({ sub: 'admin-1', exp: Math.floor(Date.now() / 1000) - 60 });
    const calls = { fetchMe: 0, refresh: 0, logout: 0, goLogin: 0 };

    const ok = await confirmAdminIdentity({
      storedUser: user('admin-1', 'admin'),
      accessToken: expiredJwt,
      refreshToken: 'expired-refresh',
      fetchMe: () => {
        calls.fetchMe++;
        return Promise.resolve(user('admin-1', 'admin'));
      },
      refreshTokens: () => {
        calls.refresh++;
        return Promise.reject(new Error('401'));
      },
      login: () => {},
      logout: () => {
        calls.logout++;
      },
      goLogin: () => {
        calls.goLogin++;
      },
    });

    expect(ok).toBe(false);
    expect(calls.refresh).toBe(1);
    expect(calls.fetchMe).toBe(0);
    expect(calls.logout).toBe(1);
    expect(calls.goLogin).toBe(1);
  });

  it('uses user from refresh without a second fetchMe when an apparently valid token fails fetchMe', async () => {
    const validJwt = makeJwt({ sub: 'admin-1', exp: Math.floor(Date.now() / 1000) + 300 });
    const admin = user('admin-1', 'admin');
    const calls = { fetchMe: 0, refresh: 0, login: 0 };

    const ok = await confirmAdminIdentity({
      storedUser: admin,
      accessToken: validJwt,
      refreshToken: 'refresh-1',
      fetchMe: () => {
        calls.fetchMe++;
        return Promise.reject(new Error('401'));
      },
      refreshTokens: () => {
        calls.refresh++;
        return Promise.resolve({
          accessToken: 'fresh-access',
          refreshToken: 'fresh-refresh',
          user: admin,
        });
      },
      login: () => {
        calls.login++;
      },
      logout: () => {},
      goLogin: () => {},
    });

    expect(ok).toBe(true);
    expect(calls.fetchMe).toBe(1);
    expect(calls.refresh).toBe(1);
    expect(calls.login).toBe(1);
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

describe('isAccessTokenExpired', () => {
  it('returns true for an expired JWT and false for a valid or opaque token', () => {
    const nowMs = 1_700_000_000_000;
    const expired = makeJwt({ exp: Math.floor(nowMs / 1000) - 1 });
    const valid = makeJwt({ exp: Math.floor(nowMs / 1000) + 60 });
    const noExp = makeJwt({ sub: 'admin-1' });

    expect(isAccessTokenExpired(expired, nowMs)).toBe(true);
    expect(isAccessTokenExpired(valid, nowMs)).toBe(false);
    expect(isAccessTokenExpired(noExp, nowMs)).toBe(false);
    expect(isAccessTokenExpired('opaque-token', nowMs)).toBe(false);
  });
});

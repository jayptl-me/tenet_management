import { describe, expect, it } from 'bun:test';
import { confirmAdminIdentity } from './admin-auth';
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
});

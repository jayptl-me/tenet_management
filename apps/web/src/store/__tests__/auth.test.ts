import { describe, it, expect, beforeEach } from 'bun:test';
import { useAuthStore } from '../auth';
import type { IUser } from '@pg/types';

const sampleAdmin: IUser = {
  id: 'admin-42',
  name: 'PG Admin',
  email: 'admin@pg.com',
  role: 'admin',
  isActive: true,
} as IUser;

describe('useAuthStore', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
  });

  it('logs in, updates tokens, and logs out cleanly', () => {
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();

    useAuthStore.getState().login(sampleAdmin, 'access-1', 'refresh-1');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user?.email).toBe('admin@pg.com');
    expect(useAuthStore.getState().accessToken).toBe('access-1');
    expect(useAuthStore.getState().refreshToken).toBe('refresh-1');

    useAuthStore.getState().setTokens('access-2', 'refresh-2');
    expect(useAuthStore.getState().accessToken).toBe('access-2');
    expect(useAuthStore.getState().refreshToken).toBe('refresh-2');

    useAuthStore.getState().logout();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().accessToken).toBeNull();
    expect(useAuthStore.getState().refreshToken).toBeNull();
  });

  it('marks hydration complete via setHydrated', () => {
    useAuthStore.setState({ isHydrating: true });
    useAuthStore.getState().setHydrated();
    expect(useAuthStore.getState().isHydrating).toBe(false);
  });
});

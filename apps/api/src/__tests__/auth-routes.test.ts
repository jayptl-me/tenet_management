/**
 * Auth HTTP Route Tests (/api/v1/auth/*).
 * Covers login, invalid credentials, inactive user block, /me, refresh token
 * rotation, password change, and logout.
 */
import { describe, it, expect } from 'vitest';
import { User } from '../models/user.js';
import { apiRequest, uniquePhone, nextSeq } from './helpers.js';

async function seedUser(overrides: Partial<{ email: string; password: string; role: string; isActive: boolean }> = {}) {
  const n = nextSeq();
  const email = overrides.email ?? `auth-user-${n}-${Date.now()}@example.com`;
  const password = overrides.password ?? 'Secret1234!';
  const user = new User({
    name: `Auth User ${n}`,
    email,
    phone: uniquePhone(n),
    passwordHash: password,
    role: overrides.role ?? 'admin',
    isActive: overrides.isActive ?? true,
  });
  await user.save();
  return { user, email, password };
}

describe('Auth HTTP Routes (/api/v1/auth)', () => {
  it('POST /auth/login returns tokens and user profile for valid credentials', async () => {
    const { email, password } = await seedUser();

    const res = await apiRequest('POST', '/api/v1/auth/login', {
      body: { email, password },
    });
    expect(res.status).toBe(200);
    const data = res.json.data as {
      accessToken: string;
      refreshToken: string;
      user: { email: string; role: string };
    };
    expect(data.accessToken).toBeTruthy();
    expect(data.refreshToken).toBeTruthy();
    expect(data.user.email).toBe(email.toLowerCase());
    expect(data.user.role).toBe('admin');
  });

  it('POST /auth/login rejects wrong password (401) and inactive accounts (403)', async () => {
    const { email } = await seedUser({ password: 'CorrectPassword1!' });

    const wrongPwd = await apiRequest('POST', '/api/v1/auth/login', {
      body: { email, password: 'WrongPassword1!' },
    });
    expect(wrongPwd.status).toBe(401);

    const inactive = await seedUser({ isActive: false });
    const inactiveRes = await apiRequest('POST', '/api/v1/auth/login', {
      body: { email: inactive.email, password: inactive.password },
    });
    expect(inactiveRes.status).toBe(403);
  });

  it('GET /auth/me returns current user when authenticated and 401 when missing token', async () => {
    const unauth = await apiRequest('GET', '/api/v1/auth/me');
    expect(unauth.status).toBe(401);

    const { email, password } = await seedUser();
    const login = await apiRequest('POST', '/api/v1/auth/login', {
      body: { email, password },
    });
    const accessToken = String((login.json.data as { accessToken: string }).accessToken);

    const me = await apiRequest('GET', '/api/v1/auth/me', { token: accessToken });
    expect(me.status).toBe(200);
    expect((me.json.data as { email: string }).email).toBe(email.toLowerCase());
  });

  it('POST /auth/refresh issues fresh tokens and POST /auth/logout succeeds', async () => {
    const { email, password } = await seedUser();
    const login = await apiRequest('POST', '/api/v1/auth/login', {
      body: { email, password },
    });
    const { accessToken, refreshToken } = login.json.data as {
      accessToken: string;
      refreshToken: string;
    };

    const refreshed = await apiRequest('POST', '/api/v1/auth/refresh', {
      body: { refreshToken },
    });
    expect(refreshed.status).toBe(200);
    expect((refreshed.json.data as { accessToken: string }).accessToken).toBeTruthy();

    const logout = await apiRequest('POST', '/api/v1/auth/logout', {
      token: accessToken,
      body: { refreshToken },
    });
    expect(logout.status).toBe(200);
  });

  it('PUT /auth/password changes password and allows login with new password', async () => {
    const { email, password } = await seedUser({ password: 'OldPassword1!' });
    const login = await apiRequest('POST', '/api/v1/auth/login', {
      body: { email, password },
    });
    const accessToken = String((login.json.data as { accessToken: string }).accessToken);

    const change = await apiRequest('PUT', '/api/v1/auth/password', {
      token: accessToken,
      body: { currentPassword: 'OldPassword1!', newPassword: 'NewPassword2!' },
    });
    expect(change.status).toBe(200);

    const newLogin = await apiRequest('POST', '/api/v1/auth/login', {
      body: { email, password: 'NewPassword2!' },
    });
    expect(newLogin.status).toBe(200);
  });
});

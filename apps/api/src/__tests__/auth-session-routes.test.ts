import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Hono } from 'hono';
import { afterEach, describe, expect, it } from 'vitest';
import { signAccessToken, signRefreshToken } from '../lib/jwt.js';
import { createRefreshToken, getTokenStoreStats, revokeAllUserTokens } from '../lib/tokenStore.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { User } from '../models/user.js';
import authRoutes from '../routes/auth.js';

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/auth', authRoutes);
app.route('/', api);

const trackedUserIds = new Set<string>();
let phoneSeq = 100000000;

async function createTestUser(
  overrides: {
    password?: string;
    isActive?: boolean;
    role?: 'admin' | 'tenant' | 'guardian';
    loginAttempts?: number;
    lockedUntil?: Date | null;
    resetToken?: string;
    resetTokenExpires?: Date;
  } = {},
) {
  phoneSeq += 1;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const password = overrides.password ?? 'InitialPass123!';
  const passwordResetToken = overrides.resetToken
    ? crypto.createHash('sha256').update(overrides.resetToken).digest('hex')
    : undefined;

  const user = await User.create({
    name: 'Auth Session Test',
    email: `auth-${suffix}@example.com`,
    phone: `+9100${'10'}${String(String(phoneSeq).slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: password,
    role: overrides.role ?? 'tenant',
    isActive: overrides.isActive ?? true,
    loginAttempts: overrides.loginAttempts ?? 0,
    lockedUntil: overrides.lockedUntil ?? null,
    passwordResetToken,
    passwordResetExpires: overrides.resetTokenExpires,
  });

  const userId = String(user._id);
  trackedUserIds.add(userId);
  return { user, userId, password };
}

function postJson(path: string, body: Record<string, unknown>, accessToken?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return app.request(`/api/v1/auth${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

describe('Auth session routes', () => {
  afterEach(async () => {
    for (const userId of trackedUserIds) {
      await revokeAllUserTokens(userId);
    }
    trackedUserIds.clear();
  });

  describe('POST /auth/refresh', () => {
    it('rotates a valid refresh token and rejects reuse of the old token', async () => {
      const { user, userId } = await createTestUser();
      const jti = await createRefreshToken(userId);
      const refreshToken = await signRefreshToken({ sub: userId, jti });

      const res = await postJson('/refresh', { refreshToken });
      const body = (await res.json()) as {
        success: boolean;
        data?: {
          accessToken: string;
          refreshToken: string;
          user?: Record<string, unknown>;
        };
      };

      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data?.accessToken).toBeTruthy();
      expect(body.data?.refreshToken).toBeTruthy();
      expect(body.data?.refreshToken).not.toBe(refreshToken);
      expect(body.data?.user?.id).toBe(userId);
      expect(body.data?.user?.email).toBe(user.email);
      expect(body.data?.user?.role).toBe(user.role);
      expect(body.data?.user?.passwordHash).toBeUndefined();
      expect(body.data?.user?.loginAttempts).toBeUndefined();
      expect(body.data?.user?.lockedUntil).toBeUndefined();
      expect(body.data?.user?.ntfyTopic).toBeUndefined();
      expect(await getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });

      // Reusing the old refresh token revokes all user sessions
      const reuseRes = await postJson('/refresh', { refreshToken });
      const reuseBody = (await reuseRes.json()) as {
        success: boolean;
        error?: { code: string };
      };

      expect(reuseRes.status).toBe(401);
      expect(reuseBody.success).toBe(false);
      expect(reuseBody.error?.code).toBe('TOKEN_REUSE_DETECTED');
      expect(await getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });
    });

    it('rejects an invalid refresh JWT with 401 INVALID_TOKEN', async () => {
      const res = await postJson('/refresh', { refreshToken: 'not-a-valid-jwt' });
      const body = (await res.json()) as {
        success: boolean;
        error?: { code: string };
      };

      expect(res.status).toBe(401);
      expect(body.success).toBe(false);
      expect(body.error?.code).toBe('INVALID_TOKEN');
    });

    it('rejects a deactivated user with 401 USER_NOT_FOUND and leaves zero tokens stored', async () => {
      const { user, userId } = await createTestUser({ isActive: true });
      const jti = await createRefreshToken(userId);
      const refreshToken = await signRefreshToken({ sub: userId, jti });

      // Deactivate user after token was issued
      user.isActive = false;
      await user.save();

      const res = await postJson('/refresh', { refreshToken });
      const body = (await res.json()) as {
        success: boolean;
        error?: { code: string };
      };

      expect(res.status).toBe(401);
      expect(body.success).toBe(false);
      expect(body.error?.code).toBe('USER_NOT_FOUND');
      expect(await getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });
    });

    it('rejects a deleted user with 401 USER_NOT_FOUND and leaves zero tokens stored', async () => {
      const { userId } = await createTestUser({ isActive: true });
      const jti = await createRefreshToken(userId);
      const refreshToken = await signRefreshToken({ sub: userId, jti });

      await User.findByIdAndDelete(userId);

      const res = await postJson('/refresh', { refreshToken });
      const body = (await res.json()) as {
        success: boolean;
        error?: { code: string };
      };

      expect(res.status).toBe(401);
      expect(body.success).toBe(false);
      expect(body.error?.code).toBe('USER_NOT_FOUND');
      expect(await getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });
    });
  });

  describe('POST /auth/logout', () => {
    it('revokes all refresh tokens for the authenticated user', async () => {
      const { userId } = await createTestUser();
      const jti = await createRefreshToken(userId);
      const refreshToken = await signRefreshToken({ sub: userId, jti });
      const accessToken = await signAccessToken({ sub: userId, role: 'tenant' });

      expect(await getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });

      const res = await app.request('/api/v1/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const body = (await res.json()) as {
        success: boolean;
        data?: { message: string };
      };

      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data?.message).toBe('Logged out successfully.');
      expect(await getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });

      // Old refresh token can no longer be used
      const refreshRes = await postJson('/refresh', { refreshToken });
      expect(refreshRes.status).toBe(401);
    });

    it('rejects unauthenticated logout requests with 401 UNAUTHORIZED', async () => {
      const res = await app.request('/api/v1/auth/logout', { method: 'POST' });
      const body = (await res.json()) as {
        success: boolean;
        error?: { code: string };
      };

      expect(res.status).toBe(401);
      expect(body.success).toBe(false);
      expect(body.error?.code).toBe('UNAUTHORIZED');
    });
  });

  describe('GET /auth/me', () => {
    it('returns the authenticated user public profile without sensitive fields', async () => {
      const { user, userId } = await createTestUser({ role: 'admin' });
      const accessToken = await signAccessToken({ sub: userId, role: 'admin' });

      const res = await app.request('/api/v1/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const body = (await res.json()) as {
        success: boolean;
        data?: Record<string, unknown>;
      };

      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data?.id).toBe(userId);
      expect(body.data?.email).toBe(user.email);
      expect(body.data?.role).toBe('admin');
      expect(body.data?.passwordHash).toBeUndefined();
      expect(body.data?.loginAttempts).toBeUndefined();
      expect(body.data?.lockedUntil).toBeUndefined();
      expect(body.data?.ntfyTopic).toBeUndefined();
    });

    it('rejects unauthenticated requests with 401 UNAUTHORIZED', async () => {
      const res = await app.request('/api/v1/auth/me', { method: 'GET' });
      const body = (await res.json()) as {
        success: boolean;
        error?: { code: string };
      };

      expect(res.status).toBe(401);
      expect(body.success).toBe(false);
      expect(body.error?.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 UNAUTHORIZED when the token subject no longer exists (G9 guard)', async () => {
      const { userId } = await createTestUser();
      const accessToken = await signAccessToken({ sub: userId, role: 'tenant' });
      await User.findByIdAndDelete(userId);

      const res = await app.request('/api/v1/auth/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const body = (await res.json()) as {
        success: boolean;
        error?: { code: string };
      };

      expect(res.status).toBe(401);
      expect(body.success).toBe(false);
      expect(body.error?.code).toBe('UNAUTHORIZED');
    });
  });

  describe('POST /auth/reset-password', () => {
    it('rejects an invalid or expired reset token with 400 INVALID_RESET_TOKEN', async () => {
      const expiredToken = 'expired-reset-token-123';
      await createTestUser({
        resetToken: expiredToken,
        resetTokenExpires: new Date(Date.now() - 60_000),
      });

      const expiredRes = await postJson('/reset-password', {
        token: expiredToken,
        password: 'NewPassword123!',
      });
      const expiredBody = (await expiredRes.json()) as {
        success: boolean;
        error?: { code: string };
      };

      expect(expiredRes.status).toBe(400);
      expect(expiredBody.success).toBe(false);
      expect(expiredBody.error?.code).toBe('INVALID_RESET_TOKEN');

      const unknownRes = await postJson('/reset-password', {
        token: 'unknown-token',
        password: 'NewPassword123!',
      });
      expect(unknownRes.status).toBe(400);
    });

    it('rejects a deactivated user with a valid reset token and preserves the original password hash', async () => {
      const rawToken = 'valid-token-for-deactivated-user';
      const { userId, password } = await createTestUser({
        isActive: false,
        resetToken: rawToken,
        resetTokenExpires: new Date(Date.now() + 60 * 60 * 1000),
      });

      const res = await postJson('/reset-password', {
        token: rawToken,
        password: 'HijackedPassword123!',
      });
      const body = (await res.json()) as {
        success: boolean;
        error?: { code: string };
      };

      expect(res.status).toBe(400);
      expect(body.success).toBe(false);
      expect(body.error?.code).toBe('INVALID_RESET_TOKEN');

      const reread = await User.findById(userId).select('+passwordHash');
      expect(reread).not.toBeNull();
      expect(await bcrypt.compare(password, reread!.passwordHash)).toBe(true);
      expect(await bcrypt.compare('HijackedPassword123!', reread!.passwordHash)).toBe(false);
    });

    it('clears lockout state so a locked-out active user can log in immediately after password reset', async () => {
      const rawToken = 'valid-token-for-locked-user';
      const { user, userId } = await createTestUser({
        isActive: true,
        loginAttempts: 5,
        lockedUntil: new Date(Date.now() + 15 * 60 * 1000),
        resetToken: rawToken,
        resetTokenExpires: new Date(Date.now() + 60 * 60 * 1000),
      });
      await createRefreshToken(userId);

      // Confirm user is initially locked out
      const lockedLoginRes = await postJson('/login', {
        email: user.email,
        password: 'InitialPass123!',
      });
      expect(lockedLoginRes.status).toBe(423);

      // Reset password
      const resetRes = await postJson('/reset-password', {
        token: rawToken,
        password: 'RecoveredPassword123!',
      });
      const resetBody = (await resetRes.json()) as {
        success: boolean;
        data?: { message: string };
      };

      expect(resetRes.status).toBe(200);
      expect(resetBody.success).toBe(true);
      // Prior refresh tokens must be revoked
      expect(await getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });

      // User can now log in immediately with the new password without 423 ACCOUNT_LOCKED
      const loginRes = await postJson('/login', {
        email: user.email,
        password: 'RecoveredPassword123!',
      });
      const loginBody = (await loginRes.json()) as {
        success: boolean;
        data?: { accessToken: string; refreshToken: string };
      };

      expect(loginRes.status).toBe(200);
      expect(loginBody.success).toBe(true);
      expect(loginBody.data?.accessToken).toBeTruthy();
      expect(loginBody.data?.refreshToken).toBeTruthy();
    });
  });

  describe('PUT /auth/password', () => {
    it('revokes all stored refresh tokens for the user on password change', async () => {
      const { userId, password } = await createTestUser();
      const jti = await createRefreshToken(userId);
      const refreshToken = await signRefreshToken({ sub: userId, jti });
      const accessToken = await signAccessToken({ sub: userId, role: 'tenant' });

      expect(await getTokenStoreStats()).toEqual({ totalTokens: 1, totalUsers: 1 });

      const changeRes = await app.request('/api/v1/auth/password', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          currentPassword: password,
          newPassword: 'UpdatedPassword123!',
        }),
      });
      expect(changeRes.status).toBe(200);
      expect(await getTokenStoreStats()).toEqual({ totalTokens: 0, totalUsers: 0 });

      const refreshRes = await postJson('/refresh', { refreshToken });
      expect(refreshRes.status).toBe(401);
    });
  });
});

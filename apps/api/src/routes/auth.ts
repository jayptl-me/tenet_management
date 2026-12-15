import { Hono } from 'hono';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import crypto from 'node:crypto';
import { User } from '../models/user.js';
import { signAccessToken, signRefreshToken } from '../lib/jwt.js';
import { createRefreshToken, rotateRefreshToken, revokeAllUserTokens } from '../lib/tokenStore.js';
import { authGuard } from '../middleware/auth.js';
import { authLimiter, refreshLimiter, passwordResetLimiter } from '../middleware/rateLimiter.js';
import { logger } from '../lib/logger.js';
import { sendPasswordResetEmail } from '../services/email.service.js';
import { isServiceAvailable } from '../lib/serviceAvailability.js';
import { writeAuditLog } from '../lib/write-audit-log.js';

const auth = new Hono();

// ── Schemas ─────────────────────────────────────────────

const loginSchema = z.strictObject({
  email: z.email('Invalid email format').transform((v) => v.toLowerCase().trim()),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const refreshSchema = z.strictObject({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

const forgotPasswordSchema = z.strictObject({
  email: z.email('Invalid email format').transform((v) => v.toLowerCase().trim()),
});

const resetPasswordSchema = z.strictObject({
  token: z.string().min(1, 'Reset token is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

// ── POST /auth/login ────────────────────────────────────

auth.post('/login', authLimiter, zValidator('json', loginSchema), async (c) => {
  const { email, password } = c.req.valid('json');

  const user = await User.findByEmail(email);
  if (!user) {
    return c.json(
      {
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
      },
      401,
    );
  }

  if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
    const remainingMinutes = Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60000);
    return c.json(
      {
        success: false,
        error: {
          code: 'ACCOUNT_LOCKED',
          message: `Account locked due to too many failed attempts. Try again in ${remainingMinutes} minute${remainingMinutes !== 1 ? 's' : ''}.`,
        },
      },
      423,
    );
  }

  if (!user.isActive) {
    return c.json(
      {
        success: false,
        error: { code: 'ACCOUNT_DISABLED', message: 'This account has been deactivated.' },
      },
      403,
    );
  }

  const passwordValid = await user.comparePassword(password);
  if (!passwordValid) {
    await user.recordLoginFailed();
    return c.json(
      {
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
      },
      401,
    );
  }

  await user.recordLoginSuccess();

  const accessToken = await signAccessToken({ sub: user.id, role: user.role });
  const jti = await createRefreshToken(user.id);
  const refreshToken = await signRefreshToken({ sub: user.id, jti });

  logger.info({ userId: user.id, role: user.role }, 'User logged in');

  const ip =
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
    c.req.header('x-real-ip') ??
    undefined;
  const userAgent = c.req.header('user-agent') ?? undefined;

  void writeAuditLog({
    userId: user.id,
    action: 'login',
    resource: 'auth',
    resourceId: user.id,
    details: { role: user.role, email: user.email },
    ip,
    userAgent,
  });

  return c.json({
    success: true,
    data: {
      accessToken,
      refreshToken,
      user: user.toPublicJSON(),
    },
  });
});

// ── POST /auth/refresh ──────────────────────────────────

auth.post('/refresh', refreshLimiter, zValidator('json', refreshSchema), async (c) => {
  const { refreshToken } = c.req.valid('json');

  let payload;
  try {
    const { verifyRefreshToken } = await import('../lib/jwt.js');
    payload = await verifyRefreshToken(refreshToken);
  } catch {
    return c.json(
      {
        success: false,
        error: { code: 'INVALID_TOKEN', message: 'Invalid or expired refresh token.' },
      },
      401,
    );
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    await revokeAllUserTokens(payload.sub);
    return c.json(
      {
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found or deactivated.' },
      },
      401,
    );
  }

  const result = await rotateRefreshToken(payload.sub, payload.jti);
  if ('error' in result && result.error === 'REUSE_DETECTED') {
    await revokeAllUserTokens(payload.sub);
    logger.warn({ userId: payload.sub }, 'Refresh token reuse detected — all tokens revoked');
    return c.json(
      {
        success: false,
        error: {
          code: 'TOKEN_REUSE_DETECTED',
          message: 'Token reuse detected. All sessions revoked for security.',
        },
      },
      401,
    );
  }

  const newJti = 'newJti' in result ? result.newJti : await createRefreshToken(payload.sub);
  const accessToken = await signAccessToken({ sub: user.id, role: user.role });
  const newRefreshToken = await signRefreshToken({ sub: user.id, jti: newJti });

  return c.json({
    success: true,
    data: {
      accessToken,
      refreshToken: newRefreshToken,
      user: user.toPublicJSON(),
    },
  });
});

// ── POST /auth/logout ───────────────────────────────────

auth.post('/logout', authGuard, async (c) => {
  const user = c.get('user');
  const revoked = await revokeAllUserTokens(user.sub);
  logger.info({ userId: user.sub, tokensRevoked: revoked }, 'User logged out');

  const ip =
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
    c.req.header('x-real-ip') ??
    undefined;
  const userAgent = c.req.header('user-agent') ?? undefined;

  void writeAuditLog({
    userId: user.sub,
    action: 'logout',
    resource: 'auth',
    resourceId: user.sub,
    details: { role: user.role, tokensRevoked: revoked },
    ip,
    userAgent,
  });
  return c.json({ success: true, data: { message: 'Logged out successfully.' } });
});

// ── GET /auth/me ────────────────────────────────────────

auth.get('/me', authGuard, async (c) => {
  const authUser = c.get('user');
  const user = await User.findById(authUser.sub);

  if (!user) {
    return c.json(
      {
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found.' },
      },
      404,
    );
  }

  const publicData = user.toPublicJSON() as Record<string, unknown>;

  // Enrich with tenantId for tenant role (P0-F1)
  // Self-heal legacy users whose tenantId was never backfilled by seed.
  if (user.role === 'tenant' && !publicData.tenantId) {
    try {
      const { Tenant } = await import('../models/tenant.js');
      const tenantDoc = await (
        Tenant as unknown as {
          findOne: (filter: Record<string, unknown>) => {
            select: (fields: string) => { lean: () => Promise<Record<string, unknown> | null> };
          };
        }
      )
        .findOne({ userId: String(user._id), isActive: true })
        .select('_id')
        .lean();
      if (tenantDoc) {
        const tenantIdStr = String(tenantDoc._id);
        publicData.tenantId = tenantIdStr;
        // Self-heal: persist tenantId so future /auth/me calls skip the lookup
        user.tenantId = tenantIdStr;
        await user.save();
      }
    } catch {
      // Non-fatal — tenantId enrichment is best-effort
    }
  }

  // Enrich guardians with their ward link so the portal can resolve the ward
  // without an extra lookup round-trip (guardianId + ward tenantId).
  if (user.role === 'guardian') {
    try {
      const { Guardian } = await import('../models/guardian.js');
      const wardDoc = await (
        Guardian as unknown as {
          findOne: (filter: Record<string, unknown>) => {
            lean: () => Promise<Record<string, unknown> | null>;
          };
        }
      )
        .findOne({ userId: String(user._id), isActive: true })
        .lean();
      if (wardDoc) {
        publicData.guardianId = String(wardDoc._id ?? '');
        publicData.wardTenantId = String(wardDoc.tenantId ?? '');
      }
    } catch {
      // Non-fatal — ward enrichment is best-effort
    }
  }

  return c.json({ success: true, data: publicData });
});

// ── PATCH /auth/theme ───────────────────────────────────

auth.patch('/theme', authGuard, async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const allowed = new Set([
    'softClay',
    'calmTeal',
    'warmEditorial',
    'softNeumorph',
    'sageSand',
    'boldAmber',
  ]);
  const themePreference = typeof body.themePreference === 'string' ? body.themePreference : '';
  if (!allowed.has(themePreference)) {
    return c.json(
      { success: false, error: { code: 'INVALID_THEME', message: 'Unknown theme preference.' } },
      400,
    );
  }
  const authUser = c.get('user');
  await User.findByIdAndUpdate(authUser.sub, { themePreference });
  return c.json({ success: true, data: { themePreference } });
});

// ── POST /auth/forgot-password ───────────────────────────

auth.post(
  '/forgot-password',
  passwordResetLimiter,
  zValidator('json', forgotPasswordSchema),
  async (c) => {
    const { email } = c.req.valid('json');

    const user = await User.findOne({ email }).select('+passwordResetToken +passwordResetExpires');
    // Always return success to prevent email enumeration
    if (!user || !user.isActive) {
      logger.info({ reason: 'unknown_or_inactive_user' }, 'Password reset requested');
      return c.json({
        success: true,
        data: {
          message: isServiceAvailable('resend')
            ? 'If an account exists with this email, a password reset link has been sent.'
            : 'Password reset email is unavailable right now. Ask the office to reset your password.',
        },
      });
    }

    // Generate 32-byte random token (64 hex chars)
    const resetToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');

    user.passwordResetToken = tokenHash;
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await user.save();

    const { sent } = await sendPasswordResetEmail(email, resetToken, user.name);

    if (!sent) {
      logger.info(
        { userId: String(user._id), reason: 'email_unavailable' },
        'Password reset — email unavailable',
      );
    }

    return c.json({
      success: true,
      data: {
        message: sent
          ? 'If an account exists with this email, a password reset link has been sent.'
          : 'Password reset email is unavailable right now. Ask the office to reset your password.',
      },
    });
  },
);

// ── POST /auth/reset-password ────────────────────────────

auth.post('/reset-password', zValidator('json', resetPasswordSchema), async (c) => {
  const { token, password } = c.req.valid('json');

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    passwordResetToken: tokenHash,
    passwordResetExpires: { $gt: new Date() },
    isActive: true,
  }).select('+passwordResetToken +passwordResetExpires +loginAttempts +lockedUntil');

  if (!user) {
    return c.json(
      {
        success: false,
        error: {
          code: 'INVALID_RESET_TOKEN',
          message: 'Reset token is invalid or has expired.',
        },
      },
      400,
    );
  }

  user.passwordHash = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  user.loginAttempts = 0;
  user.lockedUntil = null;
  await user.save();

  // Revoke all existing sessions for security
  await revokeAllUserTokens(user.id);
  logger.info({ userId: user.id }, 'Password reset — all tokens revoked');

  const ip =
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
    c.req.header('x-real-ip') ??
    undefined;
  const userAgent = c.req.header('user-agent') ?? undefined;

  void writeAuditLog({
    userId: user.id,
    action: 'update',
    resource: 'auth',
    resourceId: user.id,
    details: { operation: 'password_reset', email: user.email },
    ip,
    userAgent,
  });

  return c.json({
    success: true,
    data: { message: 'Password reset successful. Please log in with your new password.' },
  });
});

// ── PUT /auth/password ──────────────────────────────────

auth.put('/password', authGuard, zValidator('json', changePasswordSchema), async (c) => {
  const authUser = c.get('user');
  const { currentPassword, newPassword } = c.req.valid('json');

  // passwordHash is `select: false` on the model; without the explicit select,
  // comparePassword is handed undefined and bcryptjs throws a 500 before this
  // route can answer the 400 below. Login avoids it only because findByEmail
  // selects the hash itself.
  const user = await User.findById(authUser.sub).select('+passwordHash');
  if (!user) {
    return c.json(
      {
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found.' },
      },
      404,
    );
  }

  const passwordValid = await user.comparePassword(currentPassword);
  if (!passwordValid) {
    return c.json(
      {
        success: false,
        error: { code: 'INVALID_PASSWORD', message: 'Current password is incorrect.' },
      },
      400,
    );
  }

  user.passwordHash = newPassword;
  await user.save();

  await revokeAllUserTokens(user.id);
  logger.info({ userId: user.id }, 'Password changed — all tokens revoked');

  const ip =
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
    c.req.header('x-real-ip') ??
    undefined;
  const userAgent = c.req.header('user-agent') ?? undefined;

  void writeAuditLog({
    userId: user.id,
    action: 'update',
    resource: 'auth',
    resourceId: user.id,
    details: { operation: 'password_change', email: user.email },
    ip,
    userAgent,
  });

  return c.json({
    success: true,
    data: { message: 'Password changed successfully. Please log in again.' },
  });
});

export default auth;

import {
  bearerSecurity,
  createOpenAPIHono,
  createRoute,
  defaultErrorResponses,
  jsonBody,
  jsonSuccess,
  publicSecurity,
  registerRoute,
  z,
} from '../lib/openapi.js';
import crypto from 'node:crypto';
import { User } from '../models/user.js';
import { signAccessToken, signRefreshToken } from '../lib/jwt.js';
import { createRefreshToken, rotateRefreshToken, revokeAllUserTokens } from '../lib/tokenStore.js';
import { authGuard } from '../middleware/auth.js';
import { authLimiter, refreshLimiter, passwordResetLimiter } from '../middleware/rateLimiter.js';
import { logger } from '../lib/logger.js';
import { sendPasswordResetEmail } from '../services/email.service.js';
import { writeAuditLog } from '../lib/write-audit-log.js';

const auth = createOpenAPIHono();

// ── Schemas ─────────────────────────────────────────────

const loginSchema = z.strictObject({
  email: z
    .string()
    .email('Invalid email format')
    .transform((v) => v.toLowerCase().trim()),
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
  email: z
    .string()
    .email('Invalid email format')
    .transform((v) => v.toLowerCase().trim()),
});

const resetPasswordSchema = z.strictObject({
  token: z.string().min(1, 'Reset token is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

// ── POST /auth/login ────────────────────────────────────

registerRoute(
  auth,
  createRoute({
  method: 'post',
  path: '/login',
  tags: ['Auth'],
  summary: 'POST Auth /login',
  security: publicSecurity,
  middleware: [authLimiter] as const,
  request: { ...jsonBody(loginSchema) },
  responses: { 200: jsonSuccess('POST Auth /login'), ...defaultErrorResponses },
  }),
  async (c) => {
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
  const jti = createRefreshToken(user.id);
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
},
);

// ── POST /auth/refresh ──────────────────────────────────

registerRoute(
  auth,
  createRoute({
  method: 'post',
  path: '/refresh',
  tags: ['Auth'],
  summary: 'POST Auth /refresh',
  security: publicSecurity,
  middleware: [refreshLimiter] as const,
  request: { ...jsonBody(refreshSchema) },
  responses: { 200: jsonSuccess('POST Auth /refresh'), ...defaultErrorResponses },
  }),
  async (c) => {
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

  const result = rotateRefreshToken(payload.sub, payload.jti);
  if ('error' in result && result.error === 'REUSE_DETECTED') {
    revokeAllUserTokens(payload.sub);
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

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    return c.json(
      {
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found or deactivated.' },
      },
      401,
    );
  }

  const newJti = 'newJti' in result ? result.newJti : createRefreshToken(payload.sub);
  const accessToken = await signAccessToken({ sub: user.id, role: user.role });
  const newRefreshToken = await signRefreshToken({ sub: user.id, jti: newJti });

  return c.json({
    success: true,
    data: {
      accessToken,
      refreshToken: newRefreshToken,
    },
  });
},
);

// ── POST /auth/logout ───────────────────────────────────

registerRoute(
  auth,
  createRoute({
  method: 'post',
  path: '/logout',
  tags: ['Auth'],
  summary: 'POST Auth /logout',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  responses: { 200: jsonSuccess('POST Auth /logout'), ...defaultErrorResponses },
  }),
  async (c) => {
  const user = c.get('user');
  const revoked = revokeAllUserTokens(user.sub);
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
},
);

// ── GET /auth/me ────────────────────────────────────────

registerRoute(
  auth,
  createRoute({
  method: 'get',
  path: '/me',
  tags: ['Auth'],
  summary: 'GET Auth /me',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  responses: { 200: jsonSuccess('GET Auth /me'), ...defaultErrorResponses },
  }),
  async (c) => {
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
},
);

// ── POST /auth/forgot-password ───────────────────────────

registerRoute(
  auth,
  createRoute({
  method: 'post',
  path: '/forgot-password',
  tags: ['Auth'],
  summary: 'POST Auth /forgot-password',
  security: publicSecurity,
  middleware: [passwordResetLimiter] as const,
  request: { ...jsonBody(forgotPasswordSchema) },
  responses: { 200: jsonSuccess('POST Auth /forgot-password'), ...defaultErrorResponses },
  }),
  async (c) => {
    const { email } = c.req.valid('json');

    const user = await User.findOne({ email }).select('+passwordResetToken +passwordResetExpires');
    // Always return success to prevent email enumeration
    if (!user || !user.isActive) {
      logger.info({ email }, 'Password reset requested for unknown/inactive user');
      return c.json({
        success: true,
        data: {
          message: 'If an account exists with this email, a password reset link has been sent.',
        },
      });
    }

    // Generate 32-byte random token (64 hex chars)
    const resetToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');

    user.passwordResetToken = tokenHash;
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await user.save();

    const { sent, resetUrl } = await sendPasswordResetEmail(email, resetToken, user.name);

    if (!sent) {
      logger.info({ email, resetUrl }, 'Password reset — email unavailable, URL logged');
    }

    return c.json({
      success: true,
      data: {
        message: 'If an account exists with this email, a password reset link has been sent.',
      },
    });
  },
);

// ── POST /auth/reset-password ────────────────────────────

registerRoute(
  auth,
  createRoute({
  method: 'post',
  path: '/reset-password',
  tags: ['Auth'],
  summary: 'POST Auth /reset-password',
  security: publicSecurity,
  request: { ...jsonBody(resetPasswordSchema) },
  responses: { 200: jsonSuccess('POST Auth /reset-password'), ...defaultErrorResponses },
  }),
  async (c) => {
  const { token, password } = c.req.valid('json');

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    passwordResetToken: tokenHash,
    passwordResetExpires: { $gt: new Date() },
  }).select('+passwordResetToken +passwordResetExpires');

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
  await user.save();

  // Revoke all existing sessions for security
  revokeAllUserTokens(user.id);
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
},
);

// ── PUT /auth/password ──────────────────────────────────

registerRoute(
  auth,
  createRoute({
  method: 'put',
  path: '/password',
  tags: ['Auth'],
  summary: 'PUT Auth /password',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { ...jsonBody(changePasswordSchema) },
  responses: { 200: jsonSuccess('PUT Auth /password'), ...defaultErrorResponses },
  }),
  async (c) => {
  const authUser = c.get('user');
  const { currentPassword, newPassword } = c.req.valid('json');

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

  revokeAllUserTokens(user.id);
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
},
);

export default auth;

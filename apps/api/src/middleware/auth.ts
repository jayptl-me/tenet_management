import type { MiddlewareHandler } from 'hono';
import { verifyAccessToken, type AccessTokenPayload } from '../lib/jwt.js';
import { User } from '../models/user.js';

declare module 'hono' {
  interface ContextVariableMap {
    user: AccessTokenPayload;
  }
}

export const authGuard: MiddlewareHandler = async (c, next) => {
  const authHeader = c.req.header('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json(
      {
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Missing or invalid authorization header. Expected: Bearer <token>',
        },
      },
      401,
    );
  }

  const token = authHeader.slice(7);

  try {
    const payload = await verifyAccessToken(token);
    // G9: a signed token alone is not enough — the account must still
    // exist and be active. Deactivation (checkout/archive/delete) flips
    // User.isActive, and refresh already re-checks it; until now an
    // already-issued access token stayed valid for its remaining life.
    const account = await User.findById(payload.sub).select('isActive').lean();
    const isActive = (account as unknown as { isActive?: unknown } | null)?.isActive === true;
    if (!account || !isActive) {
      return c.json(
        {
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Invalid or expired token: account is no longer active',
          },
        },
        401,
      );
    }
    c.set('user', payload);
    await next();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid token';
    return c.json(
      {
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: `Invalid or expired token: ${message}`,
        },
      },
      401,
    );
  }
};

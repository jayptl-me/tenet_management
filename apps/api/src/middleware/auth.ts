import type { MiddlewareHandler } from 'hono';
import { verifyAccessToken, type AccessTokenPayload } from '../lib/jwt.js';
import { User } from '../models/user.js';

declare module 'hono' {
  interface ContextVariableMap {
    user: AccessTokenPayload;
  }
}

export async function verifyActiveAccessToken(token: string): Promise<AccessTokenPayload | null> {
  try {
    const payload = await verifyAccessToken(token);
    const user = (await User.findById(payload.sub).select('isActive tokenVersion').lean()) as {
      isActive?: boolean;
      tokenVersion?: number;
    } | null;

    if (!user || !user.isActive || (payload.tv ?? 0) !== (user.tokenVersion ?? 0)) {
      return null;
    }

    return payload;
  } catch {
    return null;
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
  const payload = await verifyActiveAccessToken(token);

  if (!payload) {
    return c.json(
      {
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Invalid or expired token',
        },
      },
      401,
    );
  }

  c.set('user', payload);
  await next();
};

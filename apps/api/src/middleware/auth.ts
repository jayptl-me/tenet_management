import type { MiddlewareHandler } from 'hono';
import { verifyAccessToken, type AccessTokenPayload } from '../lib/jwt.js';
import { extractApiKey, verifyApiKey, type ApiKeyContext } from '../lib/apiKeyAuth.js';
import { checkApiKeyRateLimit } from './rateLimiter.js';
import { User } from '../models/user.js';

export type AuthenticatedUser =
  | AccessTokenPayload
  | {
      sub: string;
      role: 'api_key';
      apiKeyId: string;
    };

declare module 'hono' {
  interface ContextVariableMap {
    user: AuthenticatedUser;
    apiKey?: ApiKeyContext;
  }
}

export const authGuard: MiddlewareHandler = async (c, next) => {
  const rawApiKey = extractApiKey(c);

  if (rawApiKey) {
    const result = await verifyApiKey(rawApiKey);
    if (!result.ok) {
      return c.json(
        {
          success: false,
          error: {
            code: result.code,
            message: result.message,
          },
        },
        401,
      );
    }

    const rateResult = checkApiKeyRateLimit(result.apiKey.id, result.apiKey.rateLimitPerMinute);
    c.header('X-RateLimit-Limit', String(rateResult.limit));
    c.header('X-RateLimit-Remaining', String(rateResult.remaining));
    c.header('X-RateLimit-Reset', String(Math.ceil(rateResult.resetAt / 1000)));

    if (!rateResult.allowed) {
      c.header('Retry-After', String(rateResult.retryAfterSeconds));
      return c.json(
        {
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: `API key rate limit exceeded. Try again in ${rateResult.retryAfterSeconds} seconds.`,
          },
        },
        429,
      );
    }

    c.set('apiKey', result.apiKey);
    c.set('user', {
      sub: result.apiKey.createdBy,
      role: 'api_key',
      apiKeyId: result.apiKey.id,
    });
    await next();
    return;
  }

  const authHeader = c.req.header('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json(
      {
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message:
            'Missing or invalid authorization header. Expected: Bearer <token>, Authorization: ApiKey <key>, or X-API-Key header',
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

import type { MiddlewareHandler } from 'hono';
import { env } from '../lib/env.js';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

// Clean up expired entries every 5 minutes
setInterval(
  () => {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (entry.resetAt <= now) {
        store.delete(key);
      }
    }
  },
  5 * 60 * 1000,
).unref();

/**
 * Creates a rate limiter middleware.
 *
 * @param maxRequests - Maximum number of requests allowed in the window
 * @param windowMs - Time window in milliseconds
 */
function rateLimiter(maxRequests: number, windowMs: number): MiddlewareHandler {
  return async (c, next) => {
    // Skip rate limiting in development/test unless RATE_LIMIT_ENABLED_IN_DEV=true
    if (
      (env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') &&
      !env.RATE_LIMIT_ENABLED_IN_DEV
    ) {
      return next();
    }

    const ip =
      c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
      c.req.header('x-real-ip') ??
      'unknown';

    const key = `rate:${ip}:${c.req.path}`;
    const now = Date.now();

    let entry = store.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 1, resetAt: now + windowMs };
      store.set(key, entry);
      return next();
    }

    entry.count++;

    if (entry.count > maxRequests) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      c.header('Retry-After', String(retryAfter));
      return c.json(
        {
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: `Too many requests. Try again in ${retryAfter} seconds.`,
          },
        },
        429,
      );
    }

    return next();
  };
}

/**
 * Pre-configured rate limiters matching the spec:
 * - authLimiter: 5 requests per 15 minutes (brute force protection)
 * - generalMutationLimiter: 30 requests per minute for POST/PUT/DELETE
 * - publicLimiter: 3 requests per hour (enquiry form spam protection)
 */
export const authLimiter = rateLimiter(5, 15 * 60 * 1000);
export const refreshLimiter = rateLimiter(60, 60 * 1000);
export const passwordResetLimiter = rateLimiter(3, 60 * 60 * 1000);
export const publicLimiter = rateLimiter(3, 60 * 60 * 1000);
export const statementDownloadLimiter = rateLimiter(30, 15 * 60 * 1000);

const _mutationLimiter = rateLimiter(30, 60 * 1000);

export interface ApiKeyRateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

/**
 * Checks and increments the rate-limit bucket for a specific API key.
 * Uses `rate:apikey:<apiKeyId>` so programmatic traffic never shares IP
 * buckets with interactive login or general mutation limits.
 */
export function checkApiKeyRateLimit(
  apiKeyId: string,
  maxRequests = 120,
  windowMs = 60 * 1000,
  options: { enforceInDevOrTest?: boolean } = {},
): ApiKeyRateLimitResult {
  const now = Date.now();
  const skip =
    !options.enforceInDevOrTest &&
    (env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') &&
    !env.RATE_LIMIT_ENABLED_IN_DEV;

  if (skip) {
    return {
      allowed: true,
      limit: maxRequests,
      remaining: maxRequests,
      resetAt: now + windowMs,
      retryAfterSeconds: 0,
    };
  }

  const key = `rate:apikey:${apiKeyId}`;
  let entry = store.get(key);

  if (!entry || entry.resetAt <= now) {
    entry = { count: 1, resetAt: now + windowMs };
    store.set(key, entry);
    return {
      allowed: true,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - 1),
      resetAt: entry.resetAt,
      retryAfterSeconds: 0,
    };
  }

  entry.count++;

  if (entry.count > maxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    return {
      allowed: false,
      limit: maxRequests,
      remaining: 0,
      resetAt: entry.resetAt,
      retryAfterSeconds,
    };
  }

  return {
    allowed: true,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - entry.count),
    resetAt: entry.resetAt,
    retryAfterSeconds: 0,
  };
}

/**
 * Clears the in-memory rate-limit store (used in tests).
 */
export function resetRateLimitStore(): void {
  store.clear();
}

function hasApiKeyCredentials(c: Parameters<MiddlewareHandler>[0]): boolean {
  if (c.req.header('X-API-Key')?.trim()) return true;
  const auth = c.req.header('Authorization');
  return Boolean(auth && /^ApiKey\s+\S+/i.test(auth));
}

/**
 * Rate limiter that only applies to mutation methods (POST, PUT, DELETE, PATCH).
 * Allows 30 requests per minute per IP address for interactive/JWT traffic.
 * API key requests are bucketed separately per key in authGuard.
 */
export const generalMutationLimiter: MiddlewareHandler = async (c, next) => {
  if (hasApiKeyCredentials(c)) {
    return next();
  }
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(c.req.method)) {
    return _mutationLimiter(c, next);
  }
  return next();
};

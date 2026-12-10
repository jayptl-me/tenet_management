import type { MiddlewareHandler } from 'hono';
import { env } from '../lib/env.js';
import { getClientIp } from '../lib/client-ip.js';
import { RateLimit } from '../models/rateLimit.js';

/**
 * Creates a MongoDB-backed rate limiter middleware.
 *
 * @param maxRequests - Maximum number of requests allowed in the window
 * @param windowMs - Time window in milliseconds
 * @param scope - Logical bucket scope name (e.g. 'auth:login', 'api:mutation')
 */
export function rateLimiter(
  maxRequests: number,
  windowMs: number,
  scope: string,
): MiddlewareHandler {
  return async (c, next) => {
    // Skip rate limiting in development/test unless RATE_LIMIT_ENABLED_IN_DEV=true
    const enabledInDev =
      env.RATE_LIMIT_ENABLED_IN_DEV || process.env.RATE_LIMIT_ENABLED_IN_DEV === 'true';
    if ((env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') && !enabledInDev) {
      return next();
    }

    const ip = getClientIp(c);
    const key = `rate:${scope}:${ip}`;
    const now = new Date();
    const nextResetAt = new Date(now.getTime() + windowMs);

    const entry = await RateLimit.findOneAndUpdate(
      { _id: key },
      [
        {
          $set: {
            count: {
              $cond: [{ $gt: ['$resetAt', now] }, { $add: [{ $ifNull: ['$count', 0] }, 1] }, 1],
            },
            resetAt: {
              $cond: [{ $gt: ['$resetAt', now] }, '$resetAt', nextResetAt],
            },
          },
        },
      ],
      { upsert: true, returnDocument: 'after', updatePipeline: true },
    );

    if (entry && entry.count > maxRequests) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt.getTime() - now.getTime()) / 1000));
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
 * - refreshLimiter: 60 requests per minute (token refresh)
 * - passwordResetLimiter: 3 requests per hour (password reset)
 * - generalLimiter: 300 requests per minute (general API)
 * - generalMutationLimiter: 30 requests per minute for POST/PUT/DELETE/PATCH
 * - publicLimiter: 3 requests per hour (enquiry form spam protection)
 */
export const authLimiter = rateLimiter(5, 15 * 60 * 1000, 'auth:login');
export const refreshLimiter = rateLimiter(60, 60 * 1000, 'auth:refresh');
export const passwordResetLimiter = rateLimiter(3, 60 * 60 * 1000, 'auth:password-reset');
export const generalLimiter = rateLimiter(300, 60 * 1000, 'api:general');
export const publicLimiter = rateLimiter(3, 60 * 60 * 1000, 'public:enquiry');

const _mutationLimiter = rateLimiter(30, 60 * 1000, 'api:mutation');

/**
 * Rate limiter that only applies to mutation methods (POST, PUT, DELETE, PATCH).
 * Allows 30 requests per minute per IP address across all /api/v1/* endpoints.
 */
export const generalMutationLimiter: MiddlewareHandler = async (c, next) => {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(c.req.method)) {
    return _mutationLimiter(c, next);
  }
  return next();
};

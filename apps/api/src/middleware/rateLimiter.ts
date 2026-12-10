import type { Context, MiddlewareHandler } from 'hono';
import { isIP } from 'node:net';
import { env } from '../lib/env.js';

type GetConnInfoFn = (c: Context) => { remote: { address?: string } };

interface BunServerLike {
  requestIP?: (req: Request) => { address?: string } | null;
}

// Load hono/bun only under Bun so Node-based runners (Vitest) do not evaluate
// hono/bun's ssg.js top-level `Bun.write` access.
const bunGetConnInfo: GetConnInfoFn | null =
  typeof globalThis.Bun !== 'undefined' ? (await import('hono/bun')).getConnInfo : null;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimiterOptions {
  /** Unique limiter namespace to avoid counter collisions across stacked limiters. */
  name?: string;
  /** Override TRUST_PROXY_HOPS for this limiter instance (defaults to env.TRUST_PROXY_HOPS). */
  trustProxyHops?: number;
  /** Override maximum entries allowed in the in-memory store (defaults to module cap). */
  maxStoreSize?: number;
}

export const DEFAULT_MAX_STORE_SIZE = 10_000;

const store = new Map<string, RateLimitEntry>();
let maxStoreSize = DEFAULT_MAX_STORE_SIZE;
let lastEmptySweepAt = 0;
let nextLimiterId = 0;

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

function evictEntriesIfNeeded(now: number, cap: number): void {
  if (store.size < cap) {
    return;
  }

  // First pass: remove expired entries unless we already swept at this timestamp with no effect
  if (now > lastEmptySweepAt) {
    let removed = 0;
    for (const [key, entry] of store) {
      if (entry.resetAt <= now) {
        store.delete(key);
        removed++;
      }
    }
    if (removed === 0 || store.size >= cap) {
      lastEmptySweepAt = now;
    }
  }

  // Second pass: evict oldest entries (Map preserves insertion order) until below cap
  while (store.size >= cap) {
    const oldestKey = store.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    store.delete(oldestKey);
  }
}

function getPeerIp(c: Context): string {
  if (bunGetConnInfo) {
    try {
      const info = bunGetConnInfo(c);
      const address = info.remote.address?.trim();
      if (address) {
        return address;
      }
    } catch {
      // Fall through when c.env does not contain a Bun server object
    }
  }

  // Fallback for Node-based test harnesses (Vitest) passing a mock Bun server in c.env
  const envObj = c.env as (BunServerLike & { server?: BunServerLike }) | undefined;
  const server =
    envObj && typeof envObj === 'object' && 'server' in envObj ? envObj.server : envObj;
  if (server && typeof server.requestIP === 'function') {
    try {
      const info = server.requestIP(c.req.raw);
      const address = info?.address?.trim();
      if (address) {
        return address;
      }
    } catch {
      // Ignore requestIP errors
    }
  }

  return 'unknown';
}

function extractIpFromForwardedFor(
  headerValue: string | undefined,
  trustProxyHops: number,
): string | null {
  if (!headerValue || trustProxyHops <= 0) {
    return null;
  }

  const hops = headerValue.split(',').map((part) => part.trim());
  if (hops.length < trustProxyHops) {
    return null;
  }

  const targetIndex = hops.length - trustProxyHops;
  for (let i = targetIndex; i < hops.length; i++) {
    const hop = hops[i];
    if (!hop || isIP(hop) === 0) {
      return null;
    }
  }

  return hops[targetIndex] ?? null;
}

/**
 * Resolves the client IP address for rate limiting.
 *
 * When `trustProxyHops` is 0 (default), forwarding headers (`X-Forwarded-For`,
 * `X-Real-IP`) are ignored and the TCP socket peer address is used.
 * When `trustProxyHops` > 0, the client IP is extracted from the rightmost
 * untrusted hop in `X-Forwarded-For` (`hops[hops.length - trustProxyHops]`),
 * falling back to the socket peer IP if the header is missing, too short, or malformed.
 */
export function resolveClientIp(c: Context, trustProxyHops: number = env.TRUST_PROXY_HOPS): string {
  if (trustProxyHops > 0) {
    const forwardedIp = extractIpFromForwardedFor(c.req.header('x-forwarded-for'), trustProxyHops);
    if (forwardedIp) {
      return forwardedIp;
    }
  }
  return getPeerIp(c);
}

export function getRateLimitStoreSize(): number {
  return store.size;
}

export function clearRateLimitStore(): void {
  store.clear();
  lastEmptySweepAt = 0;
}

export function setRateLimitMaxStoreSize(limit: number): void {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('Rate limit max store size must be a positive integer');
  }
  maxStoreSize = limit;
  if (store.size > maxStoreSize) {
    evictEntriesIfNeeded(Date.now(), maxStoreSize + 1);
  }
}

/**
 * Creates a rate limiter middleware.
 *
 * @param maxRequests - Maximum number of requests allowed in the window
 * @param windowMs - Time window in milliseconds
 * @param options - Limiter name or configuration overrides
 */
export function rateLimiter(
  maxRequests: number,
  windowMs: number,
  options?: string | RateLimiterOptions,
): MiddlewareHandler {
  const opts: RateLimiterOptions =
    typeof options === 'string' ? { name: options } : (options ?? {});
  const limiterName = opts.name ?? `limiter-${++nextLimiterId}`;

  return async (c, next) => {
    // Skip rate limiting in development/test unless RATE_LIMIT_ENABLED_IN_DEV=true
    if (
      (env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') &&
      !env.RATE_LIMIT_ENABLED_IN_DEV
    ) {
      return next();
    }

    const ip = resolveClientIp(c, opts.trustProxyHops ?? env.TRUST_PROXY_HOPS);
    const key = `rate:${limiterName}:${ip}:${c.req.path}`;
    const now = Date.now();
    const entryCap = Math.max(1, Math.floor(opts.maxStoreSize ?? maxStoreSize));

    const existing = store.get(key);

    if (!existing || existing.resetAt <= now) {
      if (existing) {
        // Refresh insertion order for replaced expired entry
        store.delete(key);
      } else {
        evictEntriesIfNeeded(now, entryCap);
      }
      store.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    existing.count++;

    if (existing.count > maxRequests) {
      const retryAfter = Math.ceil((existing.resetAt - now) / 1000);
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
 * - generalLimiter: 300 requests per minute (general API)
 * - generalMutationLimiter: 30 requests per minute for POST/PUT/DELETE
 * - publicLimiter: 3 requests per hour (enquiry form spam protection)
 */
export const authLimiter = rateLimiter(5, 15 * 60 * 1000, 'auth');
export const refreshLimiter = rateLimiter(60, 60 * 1000, 'refresh');
export const passwordResetLimiter = rateLimiter(3, 60 * 60 * 1000, 'password-reset');
export const generalLimiter = rateLimiter(300, 60 * 1000, 'general');
export const publicLimiter = rateLimiter(3, 60 * 60 * 1000, 'public');

const _mutationLimiter = rateLimiter(30, 60 * 1000, 'mutation');

/**
 * Rate limiter that only applies to mutation methods (POST, PUT, DELETE, PATCH).
 * Allows 30 requests per minute per IP address.
 */
export const generalMutationLimiter: MiddlewareHandler = async (c, next) => {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(c.req.method)) {
    return _mutationLimiter(c, next);
  }
  return next();
};

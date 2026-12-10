import type { Context } from 'hono';
import { env } from './env.js';

interface BunServerLike {
  requestIP?: (req: Request) => { address: string } | null;
}

function getConfiguredTrustProxyHops(): number {
  const raw = process.env.TRUST_PROXY_HOPS;
  if (raw !== undefined && raw !== '') {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isInteger(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return env.TRUST_PROXY_HOPS;
}

function getSocketIp(c: Context): string | undefined {
  const srv = c.env as BunServerLike | undefined;
  if (srv && typeof srv.requestIP === 'function') {
    const info = srv.requestIP(c.req.raw);
    if (info?.address) {
      return info.address;
    }
  }
  return undefined;
}

/**
 * Resolves the client IP address using TRUST_PROXY_HOPS.
 *
 * When behind trusted proxies (hops > 0), selects the rightmost untrusted
 * entry from `x-forwarded-for` so prepended client-spoofed values cannot
 * bypass rate limits. When no trusted proxy is configured (hops === 0) or
 * `x-forwarded-for` is absent, falls back to the Bun socket IP.
 */
export function getClientIp(c: Context, trustProxyHops?: number): string {
  const hops = trustProxyHops ?? getConfiguredTrustProxyHops();

  if (hops > 0) {
    const forwardedFor = c.req.header('x-forwarded-for');
    if (forwardedFor) {
      const ips = forwardedFor
        .split(',')
        .map((ip) => ip.trim())
        .filter(Boolean);

      if (ips.length > 0) {
        const targetIndex = Math.max(0, ips.length - hops);
        const selected = ips[targetIndex];
        if (selected) {
          return selected;
        }
      }
    }
  }

  return getSocketIp(c) ?? 'unknown';
}

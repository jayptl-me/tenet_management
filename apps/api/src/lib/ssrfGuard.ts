import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { env } from './env.js';

export type DnsLookupFn = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

export interface ValidateWebhookUrlOptions {
  /** Enforce HTTPS and strict production rules. Defaults to NODE_ENV === 'production'. */
  isProduction?: boolean;
  /** Optional custom DNS resolver (primarily for deterministic testing). */
  dnsLookup?: DnsLookupFn;
}

export type WebhookUrlValidationResult =
  { ok: true; url: string; resolvedAddresses: string[] } | { ok: false; reason: string };

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
]);

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa'];

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
}

/**
 * Returns true if an IPv4 address belongs to loopback, RFC 1918 private,
 * link-local, CGNAT, unspecified, multicast, or reserved ranges.
 */
function isPrivateIpv4(ip: string): boolean {
  const octets = parseIpv4Octets(ip);
  if (!octets) return true;
  const [a, b, c] = octets;

  // 0.0.0.0/8 (unspecified / "this" network)
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC 1918)
  if (a === 10) return true;
  // 100.64.0.0/10 (RFC 6598 CGNAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC 1918)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24, 192.0.2.0/24 (IETF / TEST-NET-1)
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  // 192.168.0.0/16 (RFC 1918)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 224.0.0.0/4 (multicast) and 240.0.0.0/4 (reserved/broadcast)
  if (a >= 224) return true;

  return false;
}

/**
 * Returns true if an IPv6 address is loopback, unspecified, link-local,
 * unique local (fc00::/7), multicast, or an IPv4-mapped private address.
 */
function isPrivateIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().split('%')[0] ?? '';

  // Unspecified (::) or loopback (::1)
  if (ip === '::' || ip === '::1' || ip === '0:0:0:0:0:0:0:0' || ip === '0:0:0:0:0:0:0:1') {
    return true;
  }

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (ip.startsWith('::ffff:')) {
    const rest = ip.slice('::ffff:'.length);
    if (isIP(rest) === 4) {
      return isPrivateIpv4(rest);
    }
    const hexParts = rest.split(':');
    if (hexParts.length === 2) {
      const hi = Number.parseInt(hexParts[0] ?? '', 16);
      const lo = Number.parseInt(hexParts[1] ?? '', 16);
      if (Number.isInteger(hi) && Number.isInteger(lo) && hi >= 0 && lo >= 0) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateIpv4(ipv4);
      }
    }
    return true;
  }

  // First 16-bit hextet
  const firstSegment = ip.split(':')[0] ?? '';
  if (firstSegment.length > 0) {
    const firstWord = Number.parseInt(firstSegment, 16);
    if (!Number.isNaN(firstWord)) {
      // Unique Local Addresses fc00::/7 (fc00–fdff)
      if ((firstWord & 0xfe00) === 0xfc00) return true;
      // Link-local fe80::/10 (fe80–febf)
      if ((firstWord & 0xffc0) === 0xfe80) return true;
      // Site-local deprecated fec0::/10
      if ((firstWord & 0xffc0) === 0xfec0) return true;
      // Multicast ff00::/8
      if ((firstWord & 0xff00) === 0xff00) return true;
    }
  }

  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().replace(/^\[|\]$/g, '');
  const family = isIP(cleaned);
  if (family === 4) return isPrivateIpv4(cleaned);
  if (family === 6) return isPrivateIpv6(cleaned);
  return true;
}

async function defaultDnsLookup(
  hostname: string,
): Promise<Array<{ address: string; family: number }>> {
  return lookup(hostname, { all: true, verbatim: true });
}

/**
 * Validates a webhook destination URL against SSRF vectors:
 * - Enforces HTTPS in production (HTTP/HTTPS allowed in non-production)
 * - Rejects embedded URL credentials
 * - Rejects loopback, link-local, RFC 1918 private, and reserved hostnames/IPs
 * - Resolves DNS and verifies every returned IP address is public
 */
export async function validateWebhookUrl(
  rawUrl: string,
  options: ValidateWebhookUrlOptions = {},
): Promise<WebhookUrlValidationResult> {
  const isProduction =
    options.isProduction ??
    (process.env.NODE_ENV === 'production' || env.NODE_ENV === 'production');

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Webhook URL must be a valid URL.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Webhook URL must not include embedded credentials.' };
  }

  if (isProduction) {
    if (parsed.protocol !== 'https:') {
      return { ok: false, reason: 'Webhook URL must use HTTPS in production.' };
    }
  } else if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'Webhook URL must use HTTP or HTTPS.' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname) {
    return { ok: false, reason: 'Webhook URL must specify a hostname.' };
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    return {
      ok: false,
      reason: `Webhook hostname "${hostname}" is not allowed (loopback or internal host).`,
    };
  }

  const ipFamily = isIP(hostname);
  if (ipFamily !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      return {
        ok: false,
        reason: `Webhook target IP "${hostname}" is in a private, loopback, or reserved range.`,
      };
    }
    return { ok: true, url: parsed.toString(), resolvedAddresses: [hostname] };
  }

  const dnsLookup = options.dnsLookup ?? defaultDnsLookup;
  let records: Array<{ address: string; family: number }>;
  try {
    records = await dnsLookup(hostname);
  } catch {
    return {
      ok: false,
      reason: `Could not resolve DNS for webhook hostname "${hostname}".`,
    };
  }

  if (!records || records.length === 0) {
    return {
      ok: false,
      reason: `No DNS records found for webhook hostname "${hostname}".`,
    };
  }

  const resolvedAddresses: string[] = [];
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      return {
        ok: false,
        reason: `Webhook hostname "${hostname}" resolves to a private, loopback, or reserved IP address.`,
      };
    }
    resolvedAddresses.push(record.address);
  }

  return { ok: true, url: parsed.toString(), resolvedAddresses };
}

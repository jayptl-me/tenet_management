import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Hono } from 'hono';
import { envSchema } from '../lib/env.js';
import {
  DEFAULT_MAX_STORE_SIZE,
  clearRateLimitStore,
  generalMutationLimiter,
  getRateLimitStoreSize,
  rateLimiter,
  resolveClientIp,
  setRateLimitMaxStoreSize,
} from '../middleware/rateLimiter.js';
import enquiryRoutes from '../routes/enquiries.js';
import authRoutes from '../routes/auth.js';

interface MockBunServer {
  requestIP: (req: Request) => { address: string; family: 'IPv4' | 'IPv6'; port: number } | null;
}

function createMockServer(address: string, family: 'IPv4' | 'IPv6' = 'IPv4'): MockBunServer {
  return {
    requestIP: () => ({ address, family, port: 54321 }),
  };
}

describe('envSchema TRUST_PROXY_HOPS validation', () => {
  const baseEnv = {
    MONGODB_URI: 'mongodb://127.0.0.1:27017/pg-test',
    JWT_ACCESS_SECRET: 'test-access-secret-min-32-characters-long',
    JWT_REFRESH_SECRET: 'test-refresh-secret-min-32-characters-long',
  };

  it('defaults TRUST_PROXY_HOPS to 0 when omitted', () => {
    const parsed = envSchema.parse(baseEnv);
    expect(parsed.TRUST_PROXY_HOPS).toBe(0);
  });

  it('parses valid non-negative integers', () => {
    expect(envSchema.parse({ ...baseEnv, TRUST_PROXY_HOPS: '0' }).TRUST_PROXY_HOPS).toBe(0);
    expect(envSchema.parse({ ...baseEnv, TRUST_PROXY_HOPS: '1' }).TRUST_PROXY_HOPS).toBe(1);
    expect(envSchema.parse({ ...baseEnv, TRUST_PROXY_HOPS: '2' }).TRUST_PROXY_HOPS).toBe(2);
  });

  it('rejects negative, fractional, and non-numeric values', () => {
    expect(() => envSchema.parse({ ...baseEnv, TRUST_PROXY_HOPS: '-1' })).toThrow();
    expect(() => envSchema.parse({ ...baseEnv, TRUST_PROXY_HOPS: '1.5' })).toThrow();
    expect(() => envSchema.parse({ ...baseEnv, TRUST_PROXY_HOPS: 'abc' })).toThrow();
  });
});

describe('resolveClientIp', () => {
  function buildIpApp(trustProxyHops: number) {
    const app = new Hono();
    app.get('/ip', (c) => c.json({ ip: resolveClientIp(c, trustProxyHops) }));
    return app;
  }

  it('uses socket peer IP and ignores X-Forwarded-For and X-Real-IP when TRUST_PROXY_HOPS=0', async () => {
    const app = buildIpApp(0);
    const server = createMockServer('198.51.100.42');

    const res = await app.request(
      '/ip',
      {
        headers: {
          'X-Forwarded-For': '203.0.113.1, 203.0.113.2',
          'X-Real-IP': '203.0.113.99',
        },
      },
      server,
    );
    const body = (await res.json()) as { ip: string };
    expect(body.ip).toBe('198.51.100.42');
  });

  it('extracts rightmost hop when TRUST_PROXY_HOPS=1 and ignores X-Real-IP', async () => {
    const app = buildIpApp(1);
    const proxyServer = createMockServer('10.0.0.1');

    const res1 = await app.request(
      '/ip',
      {
        headers: {
          'X-Forwarded-For': '192.0.2.1, 203.0.113.50',
          'X-Real-IP': '192.0.2.99',
        },
      },
      proxyServer,
    );
    expect(((await res1.json()) as { ip: string }).ip).toBe('203.0.113.50');

    // Without X-Forwarded-For, X-Real-IP is ignored and peer IP is used
    const res2 = await app.request(
      '/ip',
      {
        headers: {
          'X-Real-IP': '203.0.113.99',
        },
      },
      proxyServer,
    );
    expect(((await res2.json()) as { ip: string }).ip).toBe('10.0.0.1');
  });

  it('extracts second-from-right hop when TRUST_PROXY_HOPS=2 (including IPv6)', async () => {
    const app = buildIpApp(2);
    const proxyServer = createMockServer('10.0.0.2');

    const res1 = await app.request(
      '/ip',
      {
        headers: {
          'X-Forwarded-For': '192.0.2.9, 203.0.113.77, 10.0.0.1',
        },
      },
      proxyServer,
    );
    expect(((await res1.json()) as { ip: string }).ip).toBe('203.0.113.77');

    const res2 = await app.request(
      '/ip',
      {
        headers: {
          'X-Forwarded-For': '2001:db8::1, 10.0.0.1',
        },
      },
      proxyServer,
    );
    expect(((await res2.json()) as { ip: string }).ip).toBe('2001:db8::1');
  });

  it('falls back to peer IP on short, empty, or malformed X-Forwarded-For chains', async () => {
    const app = buildIpApp(2);
    const proxyServer = createMockServer('10.0.0.5');

    const malformedHeaders = [
      '203.0.113.10', // too short for 2 hops
      '', // empty
      ' , , ', // whitespace and commas only
      'not-an-ip, 10.0.0.1', // non-IP at target hop
      '203.0.113.10, , 10.0.0.1', // empty slot at target hop
      '203.0.113.10, 10.0.0.1,', // trailing comma shifts hop to invalid slot
    ];

    for (const xff of malformedHeaders) {
      const res = await app.request('/ip', { headers: { 'X-Forwarded-For': xff } }, proxyServer);
      expect(((await res.json()) as { ip: string }).ip).toBe('10.0.0.5');
    }
  });

  it('falls back to unknown when Bun server info is unavailable', async () => {
    const app = buildIpApp(0);
    const res = await app.request('/ip');
    expect(((await res.json()) as { ip: string }).ip).toBe('unknown');
  });
});

describe('rateLimiter middleware behavior', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    clearRateLimitStore();
    setRateLimitMaxStoreSize(DEFAULT_MAX_STORE_SIZE);
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    vi.useRealTimers();
    clearRateLimitStore();
    setRateLimitMaxStoreSize(DEFAULT_MAX_STORE_SIZE);
  });

  it('triggers HTTP 429 for one peer rotating X-Forwarded-For and X-Real-IP when TRUST_PROXY_HOPS=0', async () => {
    const app = new Hono();
    app.post('/limited', rateLimiter(3, 60_000, { name: 'test-direct', trustProxyHops: 0 }), (c) =>
      c.json({ ok: true }),
    );

    const attackerPeer = createMockServer('198.51.100.7');
    const otherPeer = createMockServer('198.51.100.8');

    for (let i = 1; i <= 3; i++) {
      const res = await app.request(
        '/limited',
        {
          method: 'POST',
          headers: {
            'X-Forwarded-For': `203.0.113.${i}`,
            'X-Real-IP': `192.0.2.${i}`,
          },
        },
        attackerPeer,
      );
      expect(res.status).toBe(200);
    }

    const blocked = await app.request(
      '/limited',
      {
        method: 'POST',
        headers: {
          'X-Forwarded-For': '203.0.113.250',
          'X-Real-IP': '192.0.2.250',
        },
      },
      attackerPeer,
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('Retry-After')).toBeTruthy();

    // A different socket peer is not affected
    const separateClient = await app.request('/limited', { method: 'POST' }, otherPeer);
    expect(separateClient.status).toBe(200);
  });

  it('separates clients behind a reverse proxy when TRUST_PROXY_HOPS=1 and resists leftmost spoofing', async () => {
    const app = new Hono();
    app.post('/proxied', rateLimiter(2, 60_000, { name: 'test-proxy-1', trustProxyHops: 1 }), (c) =>
      c.json({ ok: true }),
    );

    const renderProxy = createMockServer('10.0.1.10');

    // Client A rotates spoofed leftmost IPs, but Render appends 203.0.113.10 every time
    for (let i = 1; i <= 2; i++) {
      const res = await app.request(
        '/proxied',
        {
          method: 'POST',
          headers: { 'X-Forwarded-For': `192.0.2.${i}, 203.0.113.10` },
        },
        renderProxy,
      );
      expect(res.status).toBe(200);
    }

    const blockedA = await app.request(
      '/proxied',
      {
        method: 'POST',
        headers: { 'X-Forwarded-For': '192.0.2.99, 203.0.113.10' },
      },
      renderProxy,
    );
    expect(blockedA.status).toBe(429);

    // Client B through the same proxy has its own bucket
    const allowedB = await app.request(
      '/proxied',
      {
        method: 'POST',
        headers: { 'X-Forwarded-For': '203.0.113.20' },
      },
      renderProxy,
    );
    expect(allowedB.status).toBe(200);
  });

  it('namespaces counters per limiter so stacked limiters on the same path do not collide', async () => {
    const app = new Hono();
    const outerLimiter = rateLimiter(30, 60_000, { name: 'outer-mutation', trustProxyHops: 0 });
    const innerLimiter = rateLimiter(3, 60 * 60 * 1000, { name: 'inner-route', trustProxyHops: 0 });

    app.use('*', outerLimiter);
    app.post('/stacked', innerLimiter, (c) => c.json({ ok: true }));

    const client = createMockServer('198.51.100.33');

    for (let i = 0; i < 3; i++) {
      const res = await app.request('/stacked', { method: 'POST' }, client);
      expect(res.status).toBe(200);
    }

    // 4th request hits innerLimiter (not double-counted as 2x by outerLimiter)
    const blocked = await app.request('/stacked', { method: 'POST' }, client);
    expect(blocked.status).toBe(429);
    const retryAfter = Number(blocked.headers.get('Retry-After'));
    // Inner limiter window is 1 hour (3600s), not clobbered by outer limiter's 60s window
    expect(retryAfter).toBeGreaterThan(3000);
  });

  it('never exceeds the configured maximum store size under high unique-key volume', async () => {
    const maxCap = 10;
    setRateLimitMaxStoreSize(maxCap);

    const app = new Hono();
    app.get('/bounded', rateLimiter(5, 60_000, { name: 'bounded-test', trustProxyHops: 0 }), (c) =>
      c.json({ ok: true }),
    );

    for (let i = 1; i <= 50; i++) {
      const peer = createMockServer(`198.51.100.${i}`);
      const res = await app.request('/bounded', {}, peer);
      expect(res.status).toBe(200);
      expect(getRateLimitStoreSize()).toBeLessThanOrEqual(maxCap);
    }

    expect(getRateLimitStoreSize()).toBe(maxCap);
  });

  it('evicts expired entries before live entries when the store cap is reached', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    const maxCap = 2;
    setRateLimitMaxStoreSize(maxCap);

    const app = new Hono();
    app.get('/short', rateLimiter(2, 1_000, { name: 'short-win', trustProxyHops: 0 }), (c) =>
      c.json({ ok: true }),
    );
    app.get('/long', rateLimiter(2, 60_000, { name: 'long-win', trustProxyHops: 0 }), (c) =>
      c.json({ ok: true }),
    );

    const peer1 = createMockServer('198.51.100.1');
    const peer2 = createMockServer('198.51.100.2');
    const peer3 = createMockServer('198.51.100.3');

    // Fill store to cap (2): 1 short-lived entry + 1 long-lived entry (count=2, at limit)
    expect((await app.request('/short', {}, peer1)).status).toBe(200);
    expect((await app.request('/long', {}, peer2)).status).toBe(200);
    expect((await app.request('/long', {}, peer2)).status).toBe(200);
    expect(getRateLimitStoreSize()).toBe(2);

    // Advance time so peer1's short entry expires, while peer2's long entry stays active
    vi.advanceTimersByTime(2_000);

    // Insert peer3: should evict expired peer1 rather than live peer2
    expect((await app.request('/long', {}, peer3)).status).toBe(200);
    expect(getRateLimitStoreSize()).toBe(2);

    // peer2's live counter must still be intact and trigger 429 on its 3rd request
    expect((await app.request('/long', {}, peer2)).status).toBe(429);
  });
});

describe('Production integration tests for /api/v1/enquiries and /api/v1/auth/login', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    clearRateLimitStore();
    setRateLimitMaxStoreSize(DEFAULT_MAX_STORE_SIZE);
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    clearRateLimitStore();
    setRateLimitMaxStoreSize(DEFAULT_MAX_STORE_SIZE);
  });

  function buildProductionApiApp() {
    const app = new Hono();
    const api = new Hono().basePath('/api/v1');
    api.use('*', generalMutationLimiter);
    api.route('/enquiries', enquiryRoutes);
    api.route('/auth', authRoutes);
    app.route('/', api);

    return app;
  }

  it('rate limits POST /api/v1/enquiries after 3 requests from one peer despite varying X-Forwarded-For', async () => {
    const app = buildProductionApiApp();
    const peer = createMockServer('198.51.100.101');

    for (let i = 1; i <= 3; i++) {
      const res = await app.request(
        '/api/v1/enquiries',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': `203.0.113.${i}`,
            'X-Real-IP': `192.0.2.${i}`,
          },
          body: JSON.stringify({
            name: `Prospect ${i}`,
            phone: `+91987654321${i}`,
            preferredSharing: '2',
            message: 'Looking for a room',
          }),
        },
        peer,
      );
      expect(res.status).toBe(201);
    }

    const blocked = await app.request(
      '/api/v1/enquiries',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '203.0.113.200',
          'X-Real-IP': '192.0.2.200',
        },
        body: JSON.stringify({
          name: 'Prospect 4',
          phone: '+919876543214',
          preferredSharing: '2',
          message: 'Should be rate limited',
        }),
      },
      peer,
    );
    expect(blocked.status).toBe(429);
  });

  it('rate limits POST /api/v1/auth/login after 5 requests from one peer despite varying X-Forwarded-For', async () => {
    const app = buildProductionApiApp();
    const peer = createMockServer('198.51.100.102');

    for (let i = 1; i <= 5; i++) {
      const res = await app.request(
        '/api/v1/auth/login',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': `203.0.113.${10 + i}`,
            'X-Real-IP': `192.0.2.${10 + i}`,
          },
          body: JSON.stringify({
            email: 'nonexistent@example.com',
            password: 'WrongPassword123!',
          }),
        },
        peer,
      );
      expect(res.status).toBe(401);
    }

    const blocked = await app.request(
      '/api/v1/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '203.0.113.250',
          'X-Real-IP': '192.0.2.250',
        },
        body: JSON.stringify({
          email: 'nonexistent@example.com',
          password: 'WrongPassword123!',
        }),
      },
      peer,
    );
    expect(blocked.status).toBe(429);
  });
});

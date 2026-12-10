import { describe, it, expect, afterEach } from 'vitest';
import { Hono } from 'hono';
import { ZodError } from 'zod';
import { User } from '../models/user.js';
import { RefreshToken } from '../models/refreshToken.js';
import { RateLimit } from '../models/rateLimit.js';
import {
  createRefreshToken,
  rotateRefreshToken,
  revokeAllUserTokens,
  verifyAndConsumeRefreshToken,
  getTokenStoreStats,
} from '../lib/tokenStore.js';
import { verifyRefreshToken } from '../lib/jwt.js';
import { DEV_CRON_SECRET_PLACEHOLDER, env, envSchema } from '../lib/env.js';
import { getClientIp } from '../lib/client-ip.js';
import { generalMutationLimiter } from '../middleware/rateLimiter.js';
import authRoutes from '../routes/auth.js';
import jobRoutes from '../routes/jobs.js';

function buildAuthApp(): Hono {
  const app = new Hono();
  app.route('/api/v1/auth', authRoutes);
  return app;
}

describe('Persistent Refresh Token Store (MongoDB)', () => {
  it('persists refresh tokens in MongoDB and rotates cleanly without in-memory state', async () => {
    const user = await User.create({
      name: 'Session User',
      email: `session-${Date.now()}@example.com`,
      phone: '+919900000001',
      passwordHash: 'Password123!',
      role: 'admin',
      isActive: true,
    });

    const app = buildAuthApp();

    const loginRes = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, password: 'Password123!' }),
    });
    expect(loginRes.status).toBe(200);
    const loginBody = (await loginRes.json()) as {
      success: boolean;
      data: { accessToken: string; refreshToken: string };
    };
    expect(loginBody.success).toBe(true);

    const firstRefreshToken = loginBody.data.refreshToken;
    const firstPayload = await verifyRefreshToken(firstRefreshToken);

    const storedToken = await RefreshToken.findOne({ jti: firstPayload.jti }).lean();
    expect(storedToken).not.toBeNull();
    expect(storedToken?.userId).toBe(user.id);
    expect(storedToken?.status).toBe('active');
    expect(storedToken?.jti).not.toBe(firstRefreshToken);
    expect(storedToken?.expiresAt.getTime()).toBeGreaterThan(Date.now());

    // Simulate process restart by building a fresh Hono app instance against the same MongoDB
    const restartedApp = buildAuthApp();
    const refreshRes = await restartedApp.request('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: firstRefreshToken }),
    });
    expect(refreshRes.status).toBe(200);
    const refreshBody = (await refreshRes.json()) as {
      success: boolean;
      data: { accessToken: string; refreshToken: string };
    };
    expect(refreshBody.success).toBe(true);
    expect(refreshBody.data.refreshToken).not.toBe(firstRefreshToken);

    const oldDoc = await RefreshToken.findOne({ jti: firstPayload.jti }).lean();
    expect(oldDoc?.status).toBe('rotated');

    const secondPayload = await verifyRefreshToken(refreshBody.data.refreshToken);
    const newDoc = await RefreshToken.findOne({ jti: secondPayload.jti }).lean();
    expect(newDoc?.status).toBe('active');
  });

  it('detects replay of a rotated refresh token and revokes all active tokens for that user', async () => {
    const user = await User.create({
      name: 'Replay User',
      email: `replay-${Date.now()}@example.com`,
      phone: '+919900000002',
      passwordHash: 'Password123!',
      role: 'admin',
      isActive: true,
    });

    const app = buildAuthApp();

    // Session 1
    const login1 = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, password: 'Password123!' }),
    });
    const login1Body = (await login1.json()) as { data: { refreshToken: string } };
    const stolenToken = login1Body.data.refreshToken;

    // Session 2 (another device)
    const login2 = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, password: 'Password123!' }),
    });
    const login2Body = (await login2.json()) as { data: { refreshToken: string } };
    const otherDevicePayload = await verifyRefreshToken(login2Body.data.refreshToken);

    // Legitimate client rotates Session 1 token
    const rotateRes = await app.request('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: stolenToken }),
    });
    expect(rotateRes.status).toBe(200);
    const rotateBody = (await rotateRes.json()) as { data: { refreshToken: string } };
    const currentSessionPayload = await verifyRefreshToken(rotateBody.data.refreshToken);

    // Attacker replays the already-rotated token
    const replayRes = await app.request('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: stolenToken }),
    });
    expect(replayRes.status).toBe(401);
    const replayBody = (await replayRes.json()) as {
      success: boolean;
      error: { code: string };
    };
    expect(replayBody.success).toBe(false);
    expect(replayBody.error.code).toBe('TOKEN_REUSE_DETECTED');

    // Both active tokens (rotated successor + other device) must now be revoked in MongoDB
    const [successorDoc, otherDeviceDoc] = await Promise.all([
      RefreshToken.findOne({ jti: currentSessionPayload.jti }).lean(),
      RefreshToken.findOne({ jti: otherDevicePayload.jti }).lean(),
    ]);
    expect(successorDoc?.status).toBe('revoked');
    expect(otherDeviceDoc?.status).toBe('revoked');
  });

  it('atomically allows only one concurrent rotation for the same JTI', async () => {
    const userId = 'user-concurrent-1';
    const jti = await createRefreshToken(userId);

    const [r1, r2] = await Promise.all([
      rotateRefreshToken(userId, jti),
      rotateRefreshToken(userId, jti),
    ]);

    const successes = [r1, r2].filter((r) => 'newJti' in r);
    const failures = [r1, r2].filter((r) => 'error' in r && r.error === 'REUSE_DETECTED');

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
  });

  it('rejects expired tokens even before MongoDB TTL cleanup runs', async () => {
    const userId = 'user-expired-1';
    const jti = await createRefreshToken(userId);

    await RefreshToken.updateOne({ jti }, { $set: { expiresAt: new Date(Date.now() - 1000) } });

    const stats = await getTokenStoreStats();
    expect(stats.totalTokens).toBe(0);

    const consumed = await verifyAndConsumeRefreshToken(userId, jti);
    expect(consumed).toBe(false);

    const rotated = await rotateRefreshToken(userId, jti);
    expect(rotated).toEqual({ error: 'REUSE_DETECTED' });
  });

  it('revokes all active user tokens on revokeAllUserTokens', async () => {
    const userId = 'user-revoke-1';
    await createRefreshToken(userId);
    await createRefreshToken(userId);

    const revokedCount = await revokeAllUserTokens(userId);
    expect(revokedCount).toBe(2);

    const activeCount = await RefreshToken.countDocuments({ userId, status: 'active' });
    const revokedInDb = await RefreshToken.countDocuments({ userId, status: 'revoked' });
    expect(activeCount).toBe(0);
    expect(revokedInDb).toBe(2);
  });
});

describe('MongoDB Rate Limiter and Trusted Proxy IP Resolution', () => {
  const originalRateLimitFlag = process.env.RATE_LIMIT_ENABLED_IN_DEV;
  const originalTrustProxyHops = process.env.TRUST_PROXY_HOPS;

  afterEach(() => {
    if (originalRateLimitFlag === undefined) {
      delete process.env.RATE_LIMIT_ENABLED_IN_DEV;
    } else {
      process.env.RATE_LIMIT_ENABLED_IN_DEV = originalRateLimitFlag;
    }

    if (originalTrustProxyHops === undefined) {
      delete process.env.TRUST_PROXY_HOPS;
    } else {
      process.env.TRUST_PROXY_HOPS = originalTrustProxyHops;
    }
  });

  it('triggers 429 on 31st mutation across 31 different resource IDs and ignores prepended spoofed x-forwarded-for IPs', async () => {
    process.env.RATE_LIMIT_ENABLED_IN_DEV = 'true';
    process.env.TRUST_PROXY_HOPS = '1';

    const app = new Hono();
    const api = new Hono().basePath('/api/v1');
    api.use('*', generalMutationLimiter);
    api.post('/items/:id', (c) => c.json({ success: true, id: c.req.param('id') }));
    app.route('/', api);

    const realClientIp = '203.0.113.42';

    for (let i = 1; i <= 30; i++) {
      const res = await app.request(`/api/v1/items/${i}`, {
        method: 'POST',
        headers: {
          'x-forwarded-for': `10.0.0.${i}, ${realClientIp}`,
        },
      });
      expect(res.status).toBe(200);
    }

    // 31st request to a 31st distinct resource ID with a new prepended spoofed IP
    const blockedRes = await app.request('/api/v1/items/31', {
      method: 'POST',
      headers: {
        'x-forwarded-for': `198.51.100.99, 192.0.2.77, ${realClientIp}`,
      },
    });
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get('Retry-After')).toBeTruthy();

    const blockedBody = (await blockedRes.json()) as {
      success: boolean;
      error: { code: string };
    };
    expect(blockedBody.success).toBe(false);
    expect(blockedBody.error.code).toBe('RATE_LIMITED');

    // Verify bucket is stored in MongoDB under logical scope rather than raw path
    const doc = await RateLimit.findById(`rate:api:mutation:${realClientIp}`).lean();
    expect(doc).not.toBeNull();
    expect(doc?.count).toBe(31);

    // Expire resetAt before MongoDB TTL monitor runs and confirm next request resets window
    await RateLimit.updateOne(
      { _id: `rate:api:mutation:${realClientIp}` },
      { $set: { resetAt: new Date(Date.now() - 1000) } },
    );

    const afterResetRes = await app.request('/api/v1/items/32', {
      method: 'POST',
      headers: { 'x-forwarded-for': realClientIp },
    });
    expect(afterResetRes.status).toBe(200);

    const resetDoc = await RateLimit.findById(`rate:api:mutation:${realClientIp}`).lean();
    expect(resetDoc?.count).toBe(1);
    expect(resetDoc?.resetAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('resolves client IP correctly for 0, 1, and 2 trusted proxy hops with socket IP fallback', async () => {
    const app = new Hono();
    app.get('/ip', (c) => {
      const hopsParam = c.req.query('hops');
      const hops = hopsParam !== undefined ? Number(hopsParam) : undefined;
      return c.json({ ip: getClientIp(c, hops) });
    });

    const mockBunServer = {
      requestIP: () => ({ address: '127.0.0.5' }),
    };

    // hops = 0: ignore spoofed x-forwarded-for and use Bun socket IP
    const directRes = await app.fetch(
      new Request('http://localhost/ip?hops=0', {
        headers: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' },
      }),
      mockBunServer,
    );
    expect(await directRes.json()).toEqual({ ip: '127.0.0.5' });

    // hops = 1: select rightmost untrusted address
    const oneHopRes = await app.fetch(
      new Request('http://localhost/ip?hops=1', {
        headers: { 'x-forwarded-for': '1.1.1.1, 2.2.2.2, 203.0.113.9' },
      }),
      mockBunServer,
    );
    expect(await oneHopRes.json()).toEqual({ ip: '203.0.113.9' });

    // hops = 2: select 2nd from right
    const twoHopsRes = await app.fetch(
      new Request('http://localhost/ip?hops=2', {
        headers: { 'x-forwarded-for': '1.1.1.1, 203.0.113.9, 198.51.100.1' },
      }),
      mockBunServer,
    );
    expect(await twoHopsRes.json()).toEqual({ ip: '203.0.113.9' });

    // hops = 1 without x-forwarded-for: fall back to socket IP
    const fallbackRes = await app.fetch(new Request('http://localhost/ip?hops=1'), mockBunServer);
    expect(await fallbackRes.json()).toEqual({ ip: '127.0.0.5' });
  });
});

describe('Fail-Closed CRON_SECRET Validation and Constant-Time Job Auth', () => {
  const baseProdEnv = {
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb://localhost:27017/pg_prod',
    JWT_ACCESS_SECRET: 'prod-access-secret-minimum-32-characters-long',
    JWT_REFRESH_SECRET: 'prod-refresh-secret-minimum-32-characters-long',
  };

  it('rejects missing CRON_SECRET in production with a ZodError', () => {
    expect(() => envSchema.parse(baseProdEnv)).toThrow(ZodError);
  });

  it('rejects development placeholder CRON_SECRET in production with a ZodError', () => {
    expect(() =>
      envSchema.parse({
        ...baseProdEnv,
        CRON_SECRET: DEV_CRON_SECRET_PLACEHOLDER,
      }),
    ).toThrow(ZodError);
  });

  it('accepts a strong CRON_SECRET in production and defaults in development', () => {
    const prodParsed = envSchema.parse({
      ...baseProdEnv,
      CRON_SECRET: 'strong-random-production-cron-secret-value',
    });
    expect(prodParsed.CRON_SECRET).toBe('strong-random-production-cron-secret-value');

    const devParsed = envSchema.parse({
      ...baseProdEnv,
      NODE_ENV: 'development',
    });
    expect(devParsed.CRON_SECRET).toBe(DEV_CRON_SECRET_PLACEHOLDER);
  });

  it('validates x-cron-secret in constant time and rejects missing, wrong, and differently sized secrets with 401', async () => {
    const app = new Hono();
    app.route('/api/v1/jobs', jobRoutes);

    // Missing header
    const missingRes = await app.request('/api/v1/jobs/overdue-check', { method: 'POST' });
    expect(missingRes.status).toBe(401);
    expect(await missingRes.json()).toEqual({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Invalid or missing cron secret' },
    });

    // Shorter secret
    const shortRes = await app.request('/api/v1/jobs/overdue-check', {
      method: 'POST',
      headers: { 'x-cron-secret': 'short' },
    });
    expect(shortRes.status).toBe(401);

    // Longer secret
    const longRes = await app.request('/api/v1/jobs/overdue-check', {
      method: 'POST',
      headers: { 'x-cron-secret': `${env.CRON_SECRET}-extra-trailing-bytes` },
    });
    expect(longRes.status).toBe(401);

    // Same-length wrong secret
    const wrongSameLength = `x${env.CRON_SECRET.slice(1)}`;
    const wrongRes = await app.request('/api/v1/jobs/overdue-check', {
      method: 'POST',
      headers: { 'x-cron-secret': wrongSameLength },
    });
    expect(wrongRes.status).toBe(401);

    // Valid secret
    const validRes = await app.request('/api/v1/jobs/overdue-check', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });
    expect(validRes.status).toBe(200);
    const validBody = (await validRes.json()) as { success: boolean };
    expect(validBody.success).toBe(true);
  });
});

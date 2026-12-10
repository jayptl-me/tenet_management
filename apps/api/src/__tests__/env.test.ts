import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import {
  DEFAULT_ADMIN_EMAIL,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_CRON_SECRET,
  envSchema,
} from '../lib/env.js';

const baseRequired = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/pg_test',
  JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-characters-long',
  JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-characters-long',
};

const validProdEnv = {
  ...baseRequired,
  NODE_ENV: 'production',
  ADMIN_EMAIL: 'owner@sunrisepg.in',
  ADMIN_PASSWORD: 'SuperSecureProdPassword!99',
  CRON_SECRET: 'prod-cron-secret-value-at-least-16-chars',
  FRONTEND_URL: 'https://pg-web.onrender.com',
  PORTAL_URL: 'https://pg-portal.onrender.com',
};

describe('envSchema production credential validation', () => {
  it('accepts default credentials in development', () => {
    const parsed = envSchema.parse({
      ...baseRequired,
      NODE_ENV: 'development',
    });

    expect(parsed.NODE_ENV).toBe('development');
    expect(parsed.ADMIN_EMAIL).toBe(DEFAULT_ADMIN_EMAIL);
    expect(parsed.ADMIN_PASSWORD).toBe(DEFAULT_ADMIN_PASSWORD);
    expect(parsed.CRON_SECRET).toBe(DEFAULT_CRON_SECRET);
  });

  it('accepts default credentials in test', () => {
    const parsed = envSchema.parse({
      ...baseRequired,
      NODE_ENV: 'test',
    });

    expect(parsed.NODE_ENV).toBe('test');
    expect(parsed.ADMIN_EMAIL).toBe(DEFAULT_ADMIN_EMAIL);
    expect(parsed.ADMIN_PASSWORD).toBe(DEFAULT_ADMIN_PASSWORD);
    expect(parsed.CRON_SECRET).toBe(DEFAULT_CRON_SECRET);
  });

  it('accepts non-default credentials in production', () => {
    const parsed = envSchema.parse(validProdEnv);

    expect(parsed.NODE_ENV).toBe('production');
    expect(parsed.ADMIN_EMAIL).toBe('owner@sunrisepg.in');
    expect(parsed.ADMIN_PASSWORD).toBe('SuperSecureProdPassword!99');
    expect(parsed.CRON_SECRET).toBe('prod-cron-secret-value-at-least-16-chars');
  });

  it('normalizes bare Render hostnames for FRONTEND_URL and PORTAL_URL to https URLs', () => {
    const parsed = envSchema.parse({
      ...validProdEnv,
      FRONTEND_URL: 'pg-web.onrender.com',
      PORTAL_URL: 'pg-portal.onrender.com',
    });

    expect(parsed.FRONTEND_URL).toBe('https://pg-web.onrender.com');
    expect(parsed.PORTAL_URL).toBe('https://pg-portal.onrender.com');
  });

  it('rejects default ADMIN_EMAIL in production and names ADMIN_EMAIL', () => {
    expect(() =>
      envSchema.parse({
        ...validProdEnv,
        ADMIN_EMAIL: DEFAULT_ADMIN_EMAIL,
      }),
    ).toThrowError(ZodError);

    const result = envSchema.safeParse({
      ...validProdEnv,
      ADMIN_EMAIL: DEFAULT_ADMIN_EMAIL,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.includes('ADMIN_EMAIL'))).toBe(true);
      expect(result.error.issues.some((i) => i.message.includes('ADMIN_EMAIL'))).toBe(true);
    }
  });

  it('rejects default ADMIN_PASSWORD in production and names ADMIN_PASSWORD', () => {
    const result = envSchema.safeParse({
      ...validProdEnv,
      ADMIN_PASSWORD: DEFAULT_ADMIN_PASSWORD,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.includes('ADMIN_PASSWORD'))).toBe(true);
      expect(result.error.issues.some((i) => i.message.includes('ADMIN_PASSWORD'))).toBe(true);
    }
  });

  it('rejects default CRON_SECRET in production and names CRON_SECRET', () => {
    const result = envSchema.safeParse({
      ...validProdEnv,
      CRON_SECRET: DEFAULT_CRON_SECRET,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.includes('CRON_SECRET'))).toBe(true);
      expect(result.error.issues.some((i) => i.message.includes('CRON_SECRET'))).toBe(true);
    }
  });

  it('rejects omitted default credentials in production', () => {
    const result = envSchema.safeParse({
      ...baseRequired,
      NODE_ENV: 'production',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.flatMap((i) => i.path);
      expect(paths).toContain('ADMIN_EMAIL');
      expect(paths).toContain('ADMIN_PASSWORD');
      expect(paths).toContain('CRON_SECRET');
    }
  });
});

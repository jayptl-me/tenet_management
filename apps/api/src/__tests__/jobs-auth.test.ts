/**
 * Regression tests for CRON_SECRET startup validation and constant-time job auth.
 */
import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { DEV_CRON_SECRET_PLACEHOLDER, env, envSchema } from '../lib/env.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import jobRoutes from '../routes/jobs.js';

type Json = Record<string, unknown>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/jobs', jobRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

const baseEnv = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/pg_test',
  JWT_ACCESS_SECRET: 'prod-access-secret-at-least-32-characters-long',
  JWT_REFRESH_SECRET: 'prod-refresh-secret-at-least-32-characters-long',
};

describe('CRON_SECRET environment validation', () => {
  it('rejects missing CRON_SECRET in production', () => {
    const result = envSchema.safeParse({
      ...baseEnv,
      NODE_ENV: 'production',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.includes('CRON_SECRET'))).toBe(true);
    }
  });

  it('rejects the development placeholder CRON_SECRET in production', () => {
    const result = envSchema.safeParse({
      ...baseEnv,
      NODE_ENV: 'production',
      CRON_SECRET: DEV_CRON_SECRET_PLACEHOLDER,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.includes('CRON_SECRET'))).toBe(true);
    }
  });

  it('rejects whitespace-padded placeholder or whitespace-only CRON_SECRET in production', () => {
    const paddedPlaceholder = envSchema.safeParse({
      ...baseEnv,
      NODE_ENV: 'production',
      CRON_SECRET: `  ${DEV_CRON_SECRET_PLACEHOLDER}  `,
    });
    expect(paddedPlaceholder.success).toBe(false);

    const whitespaceOnly = envSchema.safeParse({
      ...baseEnv,
      NODE_ENV: 'production',
      CRON_SECRET: '                ',
    });
    expect(whitespaceOnly.success).toBe(false);
  });

  it('rejects short CRON_SECRET values in production', () => {
    const result = envSchema.safeParse({
      ...baseEnv,
      NODE_ENV: 'production',
      CRON_SECRET: 'too-short',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.includes('CRON_SECRET'))).toBe(true);
    }
  });

  it('accepts an explicit strong CRON_SECRET in production', () => {
    const strongSecret = 'prod-cron-secret-strong-random-value-2026';
    const result = envSchema.safeParse({
      ...baseEnv,
      NODE_ENV: 'production',
      CRON_SECRET: strongSecret,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.CRON_SECRET).toBe(strongSecret);
    }
  });

  it('allows omitted CRON_SECRET in development and test with placeholder fallback', () => {
    for (const nodeEnv of ['development', 'test'] as const) {
      const result = envSchema.safeParse({
        ...baseEnv,
        NODE_ENV: nodeEnv,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.CRON_SECRET).toBe(DEV_CRON_SECRET_PLACEHOLDER);
      }
    }
  });
});

describe('POST /api/v1/jobs/release-washing-machines cron secret auth', () => {
  it('rejects missing x-cron-secret header with HTTP 401', async () => {
    const res = await app.request('/api/v1/jobs/release-washing-machines', {
      method: 'POST',
    });

    expect(res.status).toBe(401);
    const body = (await res.json()) as Json;
    expect(body.success).toBe(false);
    expect((body.error as Json)?.code).toBe('UNAUTHORIZED');
  });

  it('rejects invalid secrets of varying lengths with HTTP 401', async () => {
    const invalidSecrets = [
      '',
      'short',
      DEV_CRON_SECRET_PLACEHOLDER,
      'x'.repeat(env.CRON_SECRET.length),
      `${env.CRON_SECRET}-extra-suffix`,
      'invalid-utf8-secret-\u00e9\u00e9\u00e9',
    ];

    for (const secret of invalidSecrets) {
      const res = await app.request('/api/v1/jobs/release-washing-machines', {
        method: 'POST',
        headers: { 'x-cron-secret': secret },
      });

      expect(res.status).toBe(401);
      const body = (await res.json()) as Json;
      expect(body.success).toBe(false);
      expect((body.error as Json)?.code).toBe('UNAUTHORIZED');
    }
  });

  it('accepts the configured CRON_SECRET with HTTP 200', async () => {
    const res = await app.request('/api/v1/jobs/release-washing-machines', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as Json;
    expect(body.success).toBe(true);
    expect((body.data as Json)?.releasedCount).toBe(0);
  });
});

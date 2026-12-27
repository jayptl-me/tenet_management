import { describe, expect, it } from 'vitest';
import { parseEnv } from '../lib/env.js';

const baseEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/pg_test',
  JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-characters',
  JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-characters',
  ADMIN_PASSWORD: 'local-test-admin-not-a-default',
  PUBLIC_API_URL: 'http://localhost:8000',
  CRON_SECRET: 'test-cron-secret-min-16-chars',
};

describe('admin bootstrap password', () => {
  it('refuses missing and withdrawn public passwords outside test mode', () => {
    for (const nodeEnv of ['development', 'production']) {
      for (const password of [undefined, 'Admin@123456']) {
        expect(() => parseEnv({ ...baseEnv, NODE_ENV: nodeEnv, ADMIN_PASSWORD: password })).toThrow(
          'ADMIN_PASSWORD must be a private value of at least 12 characters; the withdrawn public example is not allowed',
        );
      }
    }
  });

  it('accepts a private password that is not the withdrawn example', () => {
    expect(parseEnv(baseEnv).ADMIN_PASSWORD).toBe(baseEnv.ADMIN_PASSWORD ?? '');
  });
});

import { describe, expect, it } from 'vitest';
import { env } from '../lib/env.js';
import { checkServiceAvailability } from '../lib/serviceAvailability.js';

describe('email test-mode safety guard', () => {
  it('never treats Resend as configured when NODE_ENV is test, even with a non-sentinel key', () => {
    const prevEnv = env.NODE_ENV;
    const prevKey = env.RESEND_API_KEY;
    try {
      env.NODE_ENV = 'test';
      env.RESEND_API_KEY = 're_real_looking_key_123456789';
      const status = checkServiceAvailability().find((s) => s.name === 'resend');
      expect(status?.available).toBe(false);
    } finally {
      env.NODE_ENV = prevEnv;
      env.RESEND_API_KEY = prevKey;
    }
  });
});

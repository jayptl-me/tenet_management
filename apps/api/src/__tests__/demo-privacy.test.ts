import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { isValidPhoneNumber } from '@pg/types';
import { env } from '../lib/env.js';
import { buildWhatsAppUrl } from '../lib/whatsapp.js';
import { publishToNtfy } from '../lib/ntfy.js';
import { sendPasswordResetEmail } from '../services/email.service.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import enquiryRoutes from '../routes/enquiries.js';

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  app.route('/enquiries', enquiryRoutes);
  return app;
}

const app = buildApp();
const realFetch = globalThis.fetch;
const savedEnv = {
  NODE_ENV: env.NODE_ENV,
  RESEND_API_KEY: env.RESEND_API_KEY,
  DEMO_MODE: env.DEMO_MODE,
};

afterEach(() => {
  globalThis.fetch = realFetch;
  env.NODE_ENV = savedEnv.NODE_ENV;
  env.RESEND_API_KEY = savedEnv.RESEND_API_KEY;
  env.DEMO_MODE = savedEnv.DEMO_MODE;
});

function enquiryRequest(phone: string) {
  return app.request('/enquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Demo Enquiry',
      phone,
      preferredSharing: '2',
      message: 'Looking for a room',
    }),
  });
}

describe('Demo seed data', () => {
  it('holds no UPI handle on a real bank and no invented testimonial', () => {
    for (const file of ['seed.ts', 'seed-dashboard-telemetry.ts']) {
      const source = readFileSync(new URL(`../scripts/${file}`, import.meta.url), 'utf8');
      expect(source).not.toMatch(/@(ok[a-z]+|ybl|ibl|axl|paytm|icici|upi)\b/);
      expect(source).not.toMatch(/quote:/);
    }
  });
});

describe('Demo privacy guards', () => {
  it('accepts the clearly invalid Indian demo phone range only in demo mode', async () => {
    const demoPhone = '+910000000001';
    expect(isValidPhoneNumber(demoPhone)).toBe(false);
    expect(isValidPhoneNumber(demoPhone, undefined, { demoMode: true })).toBe(true);
    expect(isValidPhoneNumber('0000000001', undefined, { demoMode: true })).toBe(true);

    env.DEMO_MODE = false;
    const refused = await enquiryRequest(demoPhone);
    expect(refused.status).toBe(400);

    env.DEMO_MODE = true;
    const accepted = await enquiryRequest(demoPhone);
    expect(accepted.status).toBe(201);
  });

  it('blocks email, push and WhatsApp links on the server in demo mode', async () => {
    const calls: string[] = [];
    globalThis.fetch = ((input: string | URL | Request) => {
      calls.push(String(input));
      return Promise.resolve(
        new Response(JSON.stringify({ id: 'demo-mail' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }) as typeof fetch;

    env.NODE_ENV = 'production';
    env.RESEND_API_KEY = 're_real_looking_key_for_guard_test';
    env.DEMO_MODE = true;

    expect(buildWhatsAppUrl('+910000000001', 'Your invoice is ready')).toBe('');
    expect(await publishToNtfy({ topic: 'resident-demo', title: 'Rent due', message: 'Pay' })).toBe(
      false,
    );
    const mail = await sendPasswordResetEmail('resident@example.com', 'token', 'Resident');
    expect(mail.sent).toBe(false);
    expect(calls).toEqual([]);
  });
});

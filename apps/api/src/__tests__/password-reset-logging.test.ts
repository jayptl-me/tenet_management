/**
 * Regression tests for password reset logging and Pino redaction.
 * Verifies that plaintext reset URLs and tokens are never emitted to
 * production logs when Resend is unavailable or throws an error.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Hono } from 'hono';
import pino from 'pino';
import { User } from '../models/user.js';

const SAMPLE_TOKEN = 'a'.repeat(64);
const RESET_URL_PATTERN = /\/reset-password\?token=/i;

function capturePinoOutput(targetLogger: pino.Logger): {
  lines: string[];
  restore: () => void;
} {
  const lines: string[] = [];
  const loggerRecord = targetLogger as unknown as Record<symbol, unknown>;
  const streamSym = pino.symbols.streamSym;
  const originalStream = loggerRecord[streamSym];

  loggerRecord[streamSym] = {
    write(chunk: string) {
      lines.push(chunk);
    },
  };

  return {
    lines,
    restore() {
      loggerRecord[streamSym] = originalStream;
    },
  };
}

describe('Password reset logging and redaction in production', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalResendKey = process.env.RESEND_API_KEY;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    process.env.RESEND_API_KEY = originalResendKey;
    vi.doUnmock('resend');
    vi.restoreAllMocks();
  });

  it('redacts top-level resetUrl and nested *.resetUrl in logger', async () => {
    vi.resetModules();
    process.env.NODE_ENV = 'production';
    process.env.RESEND_API_KEY = 're_demo';

    const { logger } = await import('../lib/logger.js');
    const capture = capturePinoOutput(logger);

    try {
      const resetUrl = `http://localhost:3000/reset-password?token=${SAMPLE_TOKEN}`;
      logger.info({ email: 'user@example.com', resetUrl }, 'Direct resetUrl test');
      logger.info({ payload: { resetUrl } }, 'Nested resetUrl test');

      const combined = capture.lines.join('\n');
      expect(combined).not.toMatch(RESET_URL_PATTERN);
      expect(combined).not.toContain(SAMPLE_TOKEN);
      expect(combined).toContain('[Redacted]');
    } finally {
      capture.restore();
    }
  });

  it('does not log or return resetUrl when Resend is unavailable in production', async () => {
    vi.resetModules();
    process.env.NODE_ENV = 'production';
    process.env.RESEND_API_KEY = 're_demo';

    const { logger } = await import('../lib/logger.js');
    const { sendPasswordResetEmail } = await import('../services/email.service.js');
    const warnSpy = vi.spyOn(logger, 'warn');
    const capture = capturePinoOutput(logger);

    try {
      const result = await sendPasswordResetEmail('user@example.com', SAMPLE_TOKEN, 'Test User');

      expect(result).toEqual({ sent: false });
      expect('resetUrl' in result).toBe(false);
      expect(warnSpy).toHaveBeenCalledWith(
        { email: 'user@example.com' },
        'Password reset requested (email not sent — Resend unavailable)',
      );

      const combined = capture.lines.join('\n');
      expect(combined).not.toMatch(RESET_URL_PATTERN);
      expect(combined).not.toContain(SAMPLE_TOKEN);
    } finally {
      capture.restore();
    }
  });

  it('does not log resetUrl or resetToken when Resend throws an error in production', async () => {
    vi.resetModules();
    process.env.NODE_ENV = 'production';
    process.env.RESEND_API_KEY = 're_live_test_key';

    vi.doMock('resend', () => {
      return {
        Resend: class MockResend {
          emails = {
            send: vi
              .fn()
              .mockRejectedValue(
                new Error(
                  `Delivery failed for http://localhost:3000/reset-password?token=${SAMPLE_TOKEN} (token=${SAMPLE_TOKEN})`,
                ),
              ),
          };
        },
      };
    });

    const { logger } = await import('../lib/logger.js');
    const { sendPasswordResetEmail } = await import('../services/email.service.js');
    const capture = capturePinoOutput(logger);

    try {
      const result = await sendPasswordResetEmail('user@example.com', SAMPLE_TOKEN, 'Test User');

      expect(result).toEqual({ sent: false });
      expect('resetUrl' in result).toBe(false);

      const combined = capture.lines.join('\n');
      expect(combined).not.toMatch(RESET_URL_PATTERN);
      expect(combined).not.toContain(SAMPLE_TOKEN);
      expect(combined).toContain('[REDACTED]');
    } finally {
      capture.restore();
    }
  });

  it('does not log resetUrl on POST /api/v1/auth/forgot-password in production', async () => {
    vi.resetModules();
    process.env.NODE_ENV = 'production';
    process.env.RESEND_API_KEY = 're_demo';

    // Re-use already-compiled mongoose User model to avoid OverwriteModelError
    vi.doMock('../models/user.js', () => ({ User }));

    const { logger } = await import('../lib/logger.js');
    const { default: authRoutes } = await import('../routes/auth.js');

    await User.create({
      name: 'Verify Reset User',
      email: 'verify-reset@example.com',
      phone: '+919876543211',
      passwordHash: 'SecurePass123!',
      role: 'tenant',
      isActive: true,
    });

    const app = new Hono();
    app.route('/api/v1/auth', authRoutes);

    const capture = capturePinoOutput(logger);

    try {
      const res = await app.request('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'verify-reset@example.com' }),
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as { success: boolean; data: { message: string } };
      expect(body.success).toBe(true);
      expect(body.data.message).toBe(
        'If an account exists with this email, a password reset link has been sent.',
      );

      const updatedUser = await User.findOne({ email: 'verify-reset@example.com' }).select(
        '+passwordResetToken +passwordResetExpires',
      );
      expect(updatedUser?.passwordResetToken).toMatch(/^[0-9a-f]{64}$/i);
      expect(updatedUser?.passwordResetExpires).toBeInstanceOf(Date);

      const combined = capture.lines.join('\n');
      expect(combined).not.toMatch(RESET_URL_PATTERN);
      expect(combined).not.toContain('resetUrl');
    } finally {
      capture.restore();
      vi.doUnmock('../models/user.js');
    }
  });
});

/**
 * Unit tests for email.service.ts with mocked Resend client & serviceAvailability.
 * Ensures zero outbound network calls to Resend.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockSend = vi.fn();
const mockIsServiceAvailable = vi.fn();

vi.mock('resend', () => ({
  Resend: vi.fn().mockImplementation(() => ({
    emails: { send: mockSend },
  })),
}));

vi.mock('../lib/serviceAvailability.js', () => ({
  isServiceAvailable: (...args: unknown[]) => mockIsServiceAvailable(...args),
}));

describe('email.service', () => {
  beforeEach(() => {
    vi.resetModules();
    mockSend.mockReset();
    mockIsServiceAvailable.mockReset();
  });

  it('falls back gracefully and returns sent=false when Resend is unavailable', async () => {
    mockIsServiceAvailable.mockReturnValue(false);
    const { sendPasswordResetEmail } = await import('../services/email.service.js');

    const result = await sendPasswordResetEmail('user@example.com', 'tok-123', 'Rahul');

    expect(result.sent).toBe(false);
    expect(result.resetUrl).toContain('/reset-password?token=tok-123');
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('sends password reset email via Resend when configured', async () => {
    mockIsServiceAvailable.mockReturnValue(true);
    mockSend.mockResolvedValue({ id: 'email-1' });
    const { sendPasswordResetEmail } = await import('../services/email.service.js');

    const result = await sendPasswordResetEmail('user@example.com', 'tok-456', 'Priya');

    expect(result.sent).toBe(true);
    expect(result.resetUrl).toContain('tok-456');
    expect(mockSend).toHaveBeenCalledOnce();
    const payload = mockSend.mock.calls[0]?.[0] as { to: string; html: string };
    expect(payload.to).toBe('user@example.com');
    expect(payload.html).toContain('Priya');
  });

  it('returns sent=false when Resend send throws an error', async () => {
    mockIsServiceAvailable.mockReturnValue(true);
    mockSend.mockRejectedValue(new Error('Resend API 500'));
    const { sendPasswordResetEmail } = await import('../services/email.service.js');

    const result = await sendPasswordResetEmail('user@example.com', 'tok-789', 'Amit');

    expect(result.sent).toBe(false);
    expect(result.resetUrl).toContain('tok-789');
  });
});

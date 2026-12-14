import { describe, it, expect, vi, beforeEach } from 'vitest';

const { sendMock } = vi.hoisted(() => ({
  sendMock: vi.fn(),
}));

vi.mock('resend', () => ({
  Resend: class {
    emails = {
      send: sendMock,
    };
  },
}));

vi.mock('../lib/serviceAvailability.js', () => ({
  isServiceAvailable: vi.fn(() => true),
}));

import { env } from '../lib/env.js';
import {
  sendPasswordResetEmail,
  sendStayTermsUpdatedEmail,
  sendCheckoutStatementEmail,
  sendReinstatementEmail,
  sendStatementLinkEmail,
} from '../services/email.service.js';

describe('email.service Resend error handling', () => {
  beforeEach(() => {
    sendMock.mockReset();
  });

  it('returns { sent: false, resetUrl } when Resend resolves with an error object', async () => {
    sendMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'API key is invalid' },
    });

    const result = await sendPasswordResetEmail('resident@example.com', 'tok123', 'Alex');
    expect(result).toEqual({
      sent: false,
      resetUrl: `${env.FRONTEND_URL}/reset-password?token=tok123`,
    });
  });

  it('returns sent: false across all transactional email helpers when Resend returns an error', async () => {
    const resendError = { data: null, error: { message: 'API key is invalid' } };
    sendMock.mockResolvedValue(resendError);

    const stayTerms = await sendStayTermsUpdatedEmail({
      email: 'resident@example.com',
      recipientName: 'Alex',
      residentName: 'Alex',
      summaryLines: ['Monthly rent changed to 9500'],
    });
    expect(stayTerms).toEqual({ sent: false });

    const checkout = await sendCheckoutStatementEmail({
      email: 'resident@example.com',
      recipientName: 'Alex',
      residentName: 'Alex',
      statementUrl: 'https://tenet.test/statements/checkout.pdf',
      roomLabel: 'Room 101',
      moveOutDate: '2026-12-31',
    });
    expect(checkout).toEqual({
      sent: false,
      statementUrl: 'https://tenet.test/statements/checkout.pdf',
    });

    const reinstate = await sendReinstatementEmail({
      email: 'resident@example.com',
      recipientName: 'Alex',
      residentName: 'Alex',
      roomLabel: 'Room 101',
      bedId: 'A',
    });
    expect(reinstate).toEqual({ sent: false });

    const statementLink = await sendStatementLinkEmail({
      email: 'resident@example.com',
      recipientName: 'Alex',
      residentName: 'Alex',
      statementUrl: 'https://tenet.test/statements/reissued.pdf',
    });
    expect(statementLink).toEqual({
      sent: false,
      statementUrl: 'https://tenet.test/statements/reissued.pdf',
    });
  });

  it('returns sent: true when Resend resolves without an error', async () => {
    sendMock.mockResolvedValueOnce({
      data: { id: 'email_123' },
      error: null,
    });

    const result = await sendPasswordResetEmail('resident@example.com', 'tok456', 'Alex');
    expect(result).toEqual({
      sent: true,
      resetUrl: `${env.FRONTEND_URL}/reset-password?token=tok456`,
    });
  });
});

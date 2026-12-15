/**
 * Email service — sends transactional emails via Resend.
 */
import { Resend } from 'resend';
import { env } from '../lib/env.js';
import { isServiceAvailable } from '../lib/serviceAvailability.js';
import { logger } from '../lib/logger.js';

let resendClient: Resend | null = null;

function getClient(): Resend | null {
  if (resendClient) return resendClient;
  if (!isServiceAvailable('resend')) {
    logger.warn('Resend not configured — emails will not be sent');
    return null;
  }
  resendClient = new Resend(env.RESEND_API_KEY);
  return resendClient;
}

/**
 * Send a password reset email with a reset link.
 * The reset URL carries a live token: it is returned to the caller and put
 * in the email body only — it is never written to application logs.
 */
export async function sendPasswordResetEmail(
  email: string,
  resetToken: string,
  name: string,
): Promise<{ sent: boolean; resetUrl: string }> {
  const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${resetToken}`;
  const client = getClient();

  if (!client) {
    logger.info(
      { reason: 'resend_unavailable' },
      'Password reset requested (email not sent — Resend unavailable)',
    );
    return { sent: false, resetUrl };
  }

  try {
    const result = await client.emails.send({
      from: `PG Management <noreply@${new URL(env.FRONTEND_URL).hostname}>`,
      to: email,
      subject: 'Reset your PG Management password',
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
          <h2>Password Reset</h2>
          <p>Hi ${name},</p>
          <p>You requested a password reset. Click the link below to set a new password. This link expires in 1 hour.</p>
          <p><a href="${resetUrl}" style="display: inline-block; padding: 12px 24px; background: #2563eb; color: white; text-decoration: none; border-radius: 6px;">Reset Password</a></p>
          <p>If you didn't request this, you can safely ignore this email.</p>
          <hr />
          <p style="color: #6b7280; font-size: 12px;">If the button doesn't work, copy this URL: ${resetUrl}</p>
        </div>
      `,
    });

    if (result?.error) {
      logger.error(
        { err: result.error, reason: 'send_failed' },
        'Failed to send password reset email',
      );
      return { sent: false, resetUrl };
    }

    logger.info({ outcome: 'sent' }, 'Password reset email sent');
    return { sent: true, resetUrl };
  } catch (err) {
    logger.error({ err, reason: 'send_failed' }, 'Failed to send password reset email');
    return { sent: false, resetUrl };
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function senderAddress(): string {
  return `PG Management <noreply@${new URL(env.FRONTEND_URL).hostname}>`;
}

export interface StayTermsUpdatedEmailParams {
  email: string;
  recipientName: string;
  residentName: string;
  summaryLines: string[];
}

/**
 * Send a transactional email when a resident's room, bed, or monthly rent changes.
 */
export async function sendStayTermsUpdatedEmail(
  params: StayTermsUpdatedEmailParams,
): Promise<{ sent: boolean }> {
  const { email, recipientName, residentName, summaryLines } = params;
  const client = getClient();

  if (!client) {
    logger.info(
      { email, residentName, summaryLines },
      'Stay terms update notification (email not sent — Resend unavailable)',
    );
    return { sent: false };
  }

  const listItems = summaryLines.map((line) => `<li>${escapeHtml(line)}</li>`).join('');

  try {
    const result = await client.emails.send({
      from: senderAddress(),
      to: email,
      subject: `Stay terms updated for ${residentName}`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
          <h2>Stay terms updated</h2>
          <p>Hi ${escapeHtml(recipientName)},</p>
          <p>The stay details for ${escapeHtml(residentName)} have been updated:</p>
          <ul>${listItems}</ul>
          <p>Contact the office if you have any questions about these updated terms.</p>
        </div>
      `,
    });

    if (result?.error) {
      logger.error(
        { err: result.error, email, residentName },
        'Failed to send stay terms updated email',
      );
      return { sent: false };
    }

    logger.info({ email, residentName }, 'Stay terms updated email sent');
    return { sent: true };
  } catch (err) {
    logger.error({ err, email, residentName }, 'Failed to send stay terms updated email');
    return { sent: false };
  }
}

export interface CheckoutStatementEmailParams {
  email: string;
  recipientName: string;
  residentName: string;
  statementUrl: string;
  roomLabel?: string;
  moveOutDate?: string;
}

/**
 * Send checkout confirmation with a 30-day signed Statement of Account download link.
 * Falls back to logging the generated statement URL when Resend is unavailable.
 */
export async function sendCheckoutStatementEmail(
  params: CheckoutStatementEmailParams,
): Promise<{ sent: boolean; statementUrl: string }> {
  const { email, recipientName, residentName, statementUrl, roomLabel, moveOutDate } = params;
  const client = getClient();

  if (!client) {
    logger.info(
      { email, residentName, statementUrl },
      'Checkout statement link issued (email not sent — Resend unavailable)',
    );
    return { sent: false, statementUrl };
  }

  const detailParts = [
    roomLabel ? `Room: ${escapeHtml(roomLabel)}` : null,
    moveOutDate ? `Checkout date: ${escapeHtml(moveOutDate)}` : null,
  ].filter(Boolean);

  try {
    const result = await client.emails.send({
      from: senderAddress(),
      to: email,
      subject: `Checkout confirmation and final statement for ${residentName}`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
          <h2>Checkout confirmed</h2>
          <p>Hi ${escapeHtml(recipientName)},</p>
          <p>The stay for ${escapeHtml(residentName)} has been closed and portal access has been deactivated.</p>
          ${detailParts.length > 0 ? `<p>${detailParts.join(' &middot; ')}</p>` : ''}
          <p>You can download the final Statement of Account PDF using the link below. This link remains valid for 30 days and does not require logging in.</p>
          <p><a href="${escapeHtml(statementUrl)}" style="display: inline-block; padding: 12px 24px; background: #2563eb; color: white; text-decoration: none; border-radius: 6px;">Download Statement PDF</a></p>
          <hr />
          <p style="color: #6b7280; font-size: 12px;">If the button does not work, copy this URL: ${escapeHtml(statementUrl)}</p>
        </div>
      `,
    });

    if (result?.error) {
      logger.error(
        { err: result.error, email, residentName },
        'Failed to send checkout statement email',
      );
      return { sent: false, statementUrl };
    }

    logger.info({ email, residentName }, 'Checkout statement email sent');
    return { sent: true, statementUrl };
  } catch (err) {
    logger.error({ err, email, residentName }, 'Failed to send checkout statement email');
    return { sent: false, statementUrl };
  }
}

export interface ReinstatementEmailParams {
  email: string;
  recipientName: string;
  residentName: string;
  roomLabel: string;
  bedId: string;
}

/**
 * Send a transactional email when a checked-out resident is reinstated.
 */
export async function sendReinstatementEmail(
  params: ReinstatementEmailParams,
): Promise<{ sent: boolean }> {
  const { email, recipientName, residentName, roomLabel, bedId } = params;
  const client = getClient();

  if (!client) {
    logger.info(
      { email, residentName, roomLabel, bedId },
      'Reinstatement notification (email not sent — Resend unavailable)',
    );
    return { sent: false };
  }

  try {
    const result = await client.emails.send({
      from: senderAddress(),
      to: email,
      subject: `Stay reinstated for ${residentName}`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
          <h2>Stay reinstated</h2>
          <p>Hi ${escapeHtml(recipientName)},</p>
          <p>The stay for ${escapeHtml(residentName)} has been reinstated on ${escapeHtml(roomLabel)}, Bed ${escapeHtml(bedId)}.</p>
          <p>Portal access is active again.</p>
        </div>
      `,
    });

    if (result?.error) {
      logger.error(
        { err: result.error, email, residentName },
        'Failed to send reinstatement email',
      );
      return { sent: false };
    }

    logger.info({ email, residentName }, 'Reinstatement email sent');
    return { sent: true };
  } catch (err) {
    logger.error({ err, email, residentName }, 'Failed to send reinstatement email');
    return { sent: false };
  }
}

export interface StatementLinkEmailParams {
  email: string;
  recipientName: string;
  residentName: string;
  statementUrl: string;
}

/**
 * Send a freshly generated 30-day signed Statement of Account download link.
 * Falls back to logging the generated statement URL when Resend is unavailable.
 */
export async function sendStatementLinkEmail(
  params: StatementLinkEmailParams,
): Promise<{ sent: boolean; statementUrl: string }> {
  const { email, recipientName, residentName, statementUrl } = params;
  const client = getClient();

  if (!client) {
    logger.info(
      { email, residentName, statementUrl },
      'Statement download link reissued (email not sent — Resend unavailable)',
    );
    return { sent: false, statementUrl };
  }

  try {
    const result = await client.emails.send({
      from: senderAddress(),
      to: email,
      subject: `Statement of Account download link for ${residentName}`,
      html: `
        <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
          <h2>Statement of Account</h2>
          <p>Hi ${escapeHtml(recipientName)},</p>
          <p>A new Statement of Account download link has been issued for ${escapeHtml(residentName)}. This link remains valid for 30 days and does not require logging in.</p>
          <p><a href="${escapeHtml(statementUrl)}" style="display: inline-block; padding: 12px 24px; background: #2563eb; color: white; text-decoration: none; border-radius: 6px;">Download Statement PDF</a></p>
          <hr />
          <p style="color: #6b7280; font-size: 12px;">If the button does not work, copy this URL: ${escapeHtml(statementUrl)}</p>
        </div>
      `,
    });

    if (result?.error) {
      logger.error(
        { err: result.error, email, residentName },
        'Failed to send statement download link email',
      );
      return { sent: false, statementUrl };
    }

    logger.info({ email, residentName }, 'Statement download link email sent');
    return { sent: true, statementUrl };
  } catch (err) {
    logger.error({ err, email, residentName }, 'Failed to send statement download link email');
    return { sent: false, statementUrl };
  }
}

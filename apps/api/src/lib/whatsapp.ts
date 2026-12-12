import type { IRegionalProfile } from '@pg/types';
import { formatHumanDate, formatHumanMonth, formatMoney } from './presentation.js';

/**
 * Zero-dependency WhatsApp share URL builder.
 * Uses https://wa.me/ deep link — no API keys, no templates, no paid messaging.
 *
 * Fallback: if WhatsApp is not installed, the calling client should
 * copy the text to clipboard and show a toast.
 */

/**
 * Builds a wa.me URL with a pre-filled message.
 * @param phone Mobile number in E.164 international format
 * @param text The message to pre-fill
 * @returns Full wa.me URL
 */
export function buildWhatsAppUrl(phone: string, text: string): string {
  // Strip any non-digit chars except leading +
  const cleaned = phone.replace(/[^\d+]/g, '');
  const encodedText = encodeURIComponent(text);
  return `https://wa.me/${cleaned}?text=${encodedText}`;
}

/**
 * Formats invoice details as a WhatsApp share text.
 */
export function formatInvoiceShareText(params: {
  tenantName: string;
  roomNumber: string;
  month: string;
  totalAmount: number;
  invoiceNumber: string;
  upiId?: string | null;
  paymentInstructions?: string | null;
  regional?: Partial<IRegionalProfile> | null;
}): string {
  const paymentLine = params.paymentInstructions?.trim()
    ? params.paymentInstructions.trim()
    : params.upiId
      ? `Pay via UPI: ${params.upiId}`
      : 'Please contact the property office for payment details.';

  const referenceHint = params.upiId
    ? 'Please submit your UTR reference after payment.'
    : 'Please submit your payment reference after completing the transfer.';

  const lines = [
    `Hello ${params.tenantName},`,
    '',
    `Your invoice for ${formatHumanMonth(params.month, params.regional)} is ready:`,
    `Room: ${params.roomNumber}`,
    `Invoice: ${params.invoiceNumber}`,
    `Amount Due: ${formatMoney(params.totalAmount, params.regional)}`,
    '',
    paymentLine,
    '',
    referenceHint,
  ];
  return lines.join('\n');
}

/**
 * Formats a generic payment reminder as WhatsApp share text.
 */
export function formatPaymentReminderText(params: {
  tenantName: string;
  month: string;
  amount: number;
  dueDate: string;
  upiId?: string | null;
  paymentInstructions?: string | null;
  regional?: Partial<IRegionalProfile> | null;
}): string {
  const paymentLine = params.paymentInstructions?.trim()
    ? params.paymentInstructions.trim()
    : params.upiId
      ? `Pay via UPI: ${params.upiId}`
      : 'Please contact the property office for payment details.';

  const lines = [
    `Hello ${params.tenantName},`,
    '',
    `Reminder: Your payment of ${formatMoney(params.amount, params.regional)} for ${formatHumanMonth(params.month, params.regional)} is due by ${formatHumanDate(params.dueDate, params.regional)}.`,
    '',
    paymentLine,
    '',
    'Please ignore if already paid.',
  ];
  return lines.join('\n');
}

/**
 * Formats an announcement or notice as WhatsApp share text.
 */
export function formatAnnouncementText(params: {
  title: string;
  content: string;
  pgName: string;
}): string {
  const lines = [`${params.pgName} - Announcement`, '', `${params.title}`, '', params.content];
  return lines.join('\n');
}

/**
 * Formats an emergency alert for WhatsApp sharing.
 */
export function formatEmergencyAlertText(params: {
  title: string;
  message: string;
  pgName: string;
}): string {
  const lines = [
    `URGENT - ${params.pgName}`,
    '',
    `${params.title}`,
    '',
    params.message,
    '',
    'Please acknowledge this message immediately.',
  ];
  return lines.join('\n');
}

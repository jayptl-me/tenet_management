import type { IRegionalProfile } from '@pg/types';
import { formatHumanMonth, formatMoney } from './presentation.js';
import { env } from './env.js';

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
  // Demo mode blocks outbound messaging on the server: no wa.me link is produced.
  if (env.DEMO_MODE) return '';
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

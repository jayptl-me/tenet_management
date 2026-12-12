import { formatHumanMonth, formatMoneyINR } from './presentation.js';

/**
 * Zero-dependency WhatsApp share URL builder.
 * Uses https://wa.me/ deep link — no API keys, no templates, no paid messaging.
 *
 * Fallback: if WhatsApp is not installed, the calling client should
 * copy the text to clipboard and show a toast.
 */

/**
 * Builds a wa.me URL with a pre-filled message.
 * @param phone Indian mobile number in +91XXXXXXXXXX format (or international)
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
  upiId: string;
}): string {
  const lines = [
    `Hello ${params.tenantName},`,
    '',
    `Your invoice for ${formatHumanMonth(params.month)} is ready:`,
    `Room: ${params.roomNumber}`,
    `Invoice: ${params.invoiceNumber}`,
    `Amount Due: ${formatMoneyINR(params.totalAmount)}`,
    '',
    `Pay via UPI: ${params.upiId}`,
    '',
    'Please submit your UTR reference after payment.',
  ];
  return lines.join('\n');
}

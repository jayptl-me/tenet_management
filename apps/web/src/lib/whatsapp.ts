import { normalizePhone } from '@/lib/phone';

export function generateWhatsAppUrl(phone: string, text: string): string {
  const normalized = normalizePhone(phone);
  const cleanPhone = normalized.replace(/[^\d]/g, '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}

export function copyToClipboard(text: string): Promise<void> {
  return navigator.clipboard.writeText(text);
}

/**
 * Opens WhatsApp with a pre-filled message, or copies the text if WhatsApp is unavailable.
 */
export async function shareViaWhatsApp(phone: string, text: string): Promise<void> {
  const url = generateWhatsAppUrl(phone, text);
  let opened: Window | null = null;
  try {
    opened = window.open(url, '_blank', 'noopener,noreferrer');
  } catch {
    opened = null;
  }
  if (!opened) {
    await copyToClipboard(text);
  }
}

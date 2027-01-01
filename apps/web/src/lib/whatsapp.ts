import { toast } from '@/components/ui/Toast';
import { getActiveDemoMode } from './regional';

export function generateWhatsAppUrl(phone: string, text: string): string {
  if (getActiveDemoMode()) return '';
  const cleanPhone = phone.replace(/[^\d]/g, '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}

/** Opens a WhatsApp link; in demo mode there is none, so say so instead of a blank tab. */
export function openWhatsApp(url: string): void {
  if (!url) {
    toast.info('Demo mode: WhatsApp messages are not sent');
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function copyToClipboard(text: string): Promise<void> {
  return navigator.clipboard.writeText(text);
}

/**
 * Opens WhatsApp with a pre-filled message, or copies the text if WhatsApp is unavailable.
 */
export async function shareViaWhatsApp(phone: string, text: string): Promise<void> {
  const url = generateWhatsAppUrl(phone, text);
  if (!url) return;
  try {
    window.open(url, '_blank', 'noopener,noreferrer');
  } catch {
    await copyToClipboard(text);
  }
}

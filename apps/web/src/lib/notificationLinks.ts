import type { INotification } from '@pg/types';

export interface NotificationTargetDescriptor {
  href: string;
  label: string;
  key: string;
}

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

/** Returns true when a string looks like a raw 24-character MongoDB ObjectId. */
export function isRawObjectId(value: unknown): boolean {
  return typeof value === 'string' && OBJECT_ID_RE.test(value.trim());
}

const PAYLOAD_LINK_RULES: ReadonlyArray<{
  key: string;
  routePrefix: string;
  label: string;
}> = [
  { key: 'complaintId', routePrefix: '/complaints', label: 'Open Complaint' },
  { key: 'noticeId', routePrefix: '/notices', label: 'Open Notice' },
  { key: 'paymentId', routePrefix: '/payments', label: 'Open Payment' },
  { key: 'invoiceId', routePrefix: '/invoices', label: 'Open Invoice' },
  { key: 'billId', routePrefix: '/electricity', label: 'Open Electricity Bill' },
  { key: 'assetId', routePrefix: '/assets', label: 'Open Asset' },
  { key: 'leaveId', routePrefix: '/leaves', label: 'Open Leave' },
  { key: 'serviceId', routePrefix: '/services', label: 'Open Service' },
  { key: 'roomId', routePrefix: '/rooms', label: 'Open Room' },
  { key: 'tenantId', routePrefix: '/tenants', label: 'Open Tenant' },
];

/**
 * Resolve the admin destination and context-aware action label for a notification
 * from its structured `data` payload. Returns null when no specific admin record
 * is referenced.
 */
export function notificationTarget(
  notif: Pick<INotification, 'type' | 'data'>,
): NotificationTargetDescriptor | null {
  const data = notif.data;
  if (!data) return null;

  for (const rule of PAYLOAD_LINK_RULES) {
    const rawId = data[rule.key];
    const id = typeof rawId === 'string' ? rawId.trim() : '';
    if (!id) continue;
    const label =
      rule.key === 'tenantId' && notif.type === 'kyc_uploaded' ? 'Review Document' : rule.label;
    return {
      href: `${rule.routePrefix}/${encodeURIComponent(id)}`,
      label,
      key: rule.key,
    };
  }

  return null;
}

/**
 * Resolve the admin surface a notification should deep-link to, if any.
 * Returns null when the notification has no specific destination and the
 * generic notification detail page should be used.
 */
export function notificationTargetHref(notif: Pick<INotification, 'type' | 'data'>): string | null {
  return notificationTarget(notif)?.href ?? null;
}

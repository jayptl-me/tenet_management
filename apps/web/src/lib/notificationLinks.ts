import type { INotification } from '@pg/types';
import { isObjectId } from './auditResourceLinks';

export interface NotificationTarget {
  href: string;
  label: string;
}

interface NotificationEntityRoute {
  key: string;
  prefix: string;
  label: string;
}

/**
 * Backend notification.data entity ID keys mapped in resolution priority order.
 * `paymentId` precedes `invoiceId` so `payment_verified` payloads containing both
 * resolve their primary target to the payment record.
 */
const ENTITY_ROUTES: readonly NotificationEntityRoute[] = [
  { key: 'complaintId', prefix: '/complaints', label: 'View Complaint' },
  { key: 'paymentId', prefix: '/payments', label: 'View Payment' },
  { key: 'invoiceId', prefix: '/invoices', label: 'View Invoice' },
  { key: 'serviceId', prefix: '/services', label: 'View Service' },
  { key: 'leaveId', prefix: '/leaves', label: 'View Leave' },
  { key: 'billId', prefix: '/electricity', label: 'View Electricity Bill' },
  { key: 'noticeId', prefix: '/notices', label: 'View Notice' },
  { key: 'slotId', prefix: '/laundry', label: 'View Laundry Slot' },
  { key: 'visitorId', prefix: '/visitors', label: 'View Visitor' },
  { key: 'assetId', prefix: '/assets', label: 'View Asset' },
  { key: 'roomId', prefix: '/rooms', label: 'View Room' },
  { key: 'feedbackId', prefix: '/meals', label: 'View Meal Feedback' },
  { key: 'tenantId', prefix: '/tenants', label: 'View Tenant' },
];

const ENTITY_PREFIX_BY_KEY: Record<string, string> = Object.fromEntries(
  ENTITY_ROUTES.map(({ key, prefix }) => [key, prefix]),
);

/**
 * Resolve an individual notification.data key/value pair to its admin detail route
 * when the key is a known entity ID and the value is a valid 24-char ObjectId.
 */
export function notificationDataKeyHref(key: string, value: unknown): string | null {
  if (typeof value !== 'string' || !isObjectId(value)) return null;
  const prefix = ENTITY_PREFIX_BY_KEY[key];
  if (!prefix) return null;
  return `${prefix}/${value.trim()}`;
}

/**
 * Resolve the primary admin surface and action label for a notification, if any.
 * Returns null when the notification has no valid linked entity ID so callers
 * can fall back to the notification detail page.
 */
export function notificationTarget(
  notif: Pick<INotification, 'type' | 'data'>,
): NotificationTarget | null {
  const data = notif.data;
  if (!data) return null;

  if (notif.type === 'kyc_uploaded' && isObjectId(data.tenantId)) {
    return {
      href: `/tenants/${data.tenantId.trim()}`,
      label: 'Review Document',
    };
  }

  for (const { key, prefix, label } of ENTITY_ROUTES) {
    const value = data[key];
    if (isObjectId(value)) {
      return {
        href: `${prefix}/${value.trim()}`,
        label,
      };
    }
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

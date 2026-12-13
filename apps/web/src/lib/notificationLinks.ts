import type { INotification } from '@pg/types';

function nonEmptyId(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

const SERVICE_UPDATE_ROUTE_KEYS: ReadonlyArray<readonly [key: string, prefix: string]> = [
  ['roomId', '/rooms/'],
  ['visitorId', '/visitors/'],
  ['slotId', '/laundry/'],
  ['serviceId', '/services/'],
  ['leaveId', '/leaves/'],
  ['assetId', '/assets/'],
  ['tenantId', '/tenants/'],
];

/**
 * Resolve the admin surface a notification should deep-link to, if any.
 * Returns null when the notification has no specific destination and the
 * generic notification detail page should be used.
 */
export function notificationTargetHref(notif: Pick<INotification, 'type' | 'data'>): string | null {
  const data = notif.data;
  if (!data) return null;

  switch (notif.type) {
    case 'kyc_uploaded': {
      const tenantId = nonEmptyId(data.tenantId);
      return tenantId ? `/tenants/${tenantId}` : null;
    }
    case 'payment_verified': {
      const paymentId = nonEmptyId(data.paymentId);
      if (paymentId) return `/payments/${paymentId}`;
      const invoiceId = nonEmptyId(data.invoiceId);
      return invoiceId ? `/invoices/${invoiceId}` : null;
    }
    case 'payment_reminder':
    case 'electricity_bill': {
      const invoiceId = nonEmptyId(data.invoiceId);
      return invoiceId ? `/invoices/${invoiceId}` : null;
    }
    case 'complaint_update': {
      const complaintId = nonEmptyId(data.complaintId);
      return complaintId ? `/complaints/${complaintId}` : null;
    }
    case 'announcement': {
      const noticeId = nonEmptyId(data.noticeId);
      return noticeId ? `/notices/${noticeId}` : null;
    }
    case 'service_update': {
      for (const [key, prefix] of SERVICE_UPDATE_ROUTE_KEYS) {
        const id = nonEmptyId(data[key]);
        if (id) return `${prefix}${id}`;
      }
      return null;
    }
    default:
      return null;
  }
}

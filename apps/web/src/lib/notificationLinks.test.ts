import { describe, expect, it } from 'bun:test';
import {
  notificationDataKeyHref,
  notificationTarget,
  notificationTargetHref,
} from './notificationLinks';

const VALID_ID = '507f1f77bcf86cd799439011';
const SECOND_ID = '507f1f77bcf86cd799439012';
const UPPER_ID = '507F1F77BCF86CD799439011';

describe('notificationTarget and notificationTargetHref', () => {
  const cases = [
    {
      key: 'complaintId',
      type: 'complaint_update' as const,
      href: `/complaints/${VALID_ID}`,
      label: 'View Complaint',
    },
    {
      key: 'paymentId',
      type: 'payment_verified' as const,
      href: `/payments/${VALID_ID}`,
      label: 'View Payment',
    },
    {
      key: 'invoiceId',
      type: 'payment_reminder' as const,
      href: `/invoices/${VALID_ID}`,
      label: 'View Invoice',
    },
    {
      key: 'serviceId',
      type: 'service_update' as const,
      href: `/services/${VALID_ID}`,
      label: 'View Service',
    },
    {
      key: 'leaveId',
      type: 'announcement' as const,
      href: `/leaves/${VALID_ID}`,
      label: 'View Leave',
    },
    {
      key: 'billId',
      type: 'electricity_bill' as const,
      href: `/electricity/${VALID_ID}`,
      label: 'View Electricity Bill',
    },
    {
      key: 'noticeId',
      type: 'announcement' as const,
      href: `/notices/${VALID_ID}`,
      label: 'View Notice',
    },
    {
      key: 'slotId',
      type: 'service_update' as const,
      href: `/laundry/${VALID_ID}`,
      label: 'View Laundry Slot',
    },
    {
      key: 'visitorId',
      type: 'announcement' as const,
      href: `/visitors/${VALID_ID}`,
      label: 'View Visitor',
    },
    {
      key: 'assetId',
      type: 'announcement' as const,
      href: `/assets/${VALID_ID}`,
      label: 'View Asset',
    },
    {
      key: 'roomId',
      type: 'announcement' as const,
      href: `/rooms/${VALID_ID}`,
      label: 'View Room',
    },
    {
      key: 'feedbackId',
      type: 'meal_feedback' as const,
      href: `/meals/${VALID_ID}`,
      label: 'View Meal Feedback',
    },
    {
      key: 'tenantId',
      type: 'welcome' as const,
      href: `/tenants/${VALID_ID}`,
      label: 'View Tenant',
    },
  ];

  it('resolves all 13 backend entity ID keys to their admin detail routes and labels', () => {
    for (const { key, type, href, label } of cases) {
      const notif = { type, data: { [key]: VALID_ID } };
      expect(notificationTarget(notif)).toEqual({ href, label });
      expect(notificationTargetHref(notif)).toBe(href);
    }
  });

  it('gives paymentId precedence over invoiceId when both are present', () => {
    const notif = {
      type: 'payment_verified' as const,
      data: {
        invoiceId: SECOND_ID,
        paymentId: VALID_ID,
      },
    };
    expect(notificationTarget(notif)).toEqual({
      href: `/payments/${VALID_ID}`,
      label: 'View Payment',
    });
    expect(notificationTargetHref(notif)).toBe(`/payments/${VALID_ID}`);
  });

  it('falls back to invoiceId when paymentId is invalid', () => {
    const notif = {
      type: 'payment_verified' as const,
      data: {
        paymentId: 'invalid-id',
        invoiceId: SECOND_ID,
      },
    };
    expect(notificationTarget(notif)).toEqual({
      href: `/invoices/${SECOND_ID}`,
      label: 'View Invoice',
    });
  });

  it('preserves the Review Document label for kyc_uploaded notifications', () => {
    const notif = {
      type: 'kyc_uploaded' as const,
      data: { tenantId: VALID_ID },
    };
    expect(notificationTarget(notif)).toEqual({
      href: `/tenants/${VALID_ID}`,
      label: 'Review Document',
    });
    expect(notificationTargetHref(notif)).toBe(`/tenants/${VALID_ID}`);
  });

  it('trims surrounding whitespace on valid ObjectIds', () => {
    const notif = {
      type: 'complaint_update' as const,
      data: { complaintId: `  ${UPPER_ID}  ` },
    };
    expect(notificationTarget(notif)).toEqual({
      href: `/complaints/${UPPER_ID}`,
      label: 'View Complaint',
    });
  });

  it('returns null when data is missing, has no entity IDs, or has invalid ObjectIds', () => {
    expect(notificationTarget({ type: 'emergency', data: undefined })).toBeNull();
    expect(notificationTargetHref({ type: 'emergency', data: undefined })).toBeNull();
    expect(notificationTarget({ type: 'welcome', data: {} })).toBeNull();
    expect(notificationTarget({ type: 'payment_reminder', data: { month: '2026-11' } })).toBeNull();
    expect(
      notificationTarget({ type: 'kyc_uploaded', data: { tenantId: 'not-an-id' } }),
    ).toBeNull();
    expect(notificationTarget({ type: 'complaint_update', data: { complaintId: '' } })).toBeNull();
    expect(
      notificationTarget({
        type: 'complaint_update',
        data: { complaintId: '507f1f77bcf86cd79943901z' },
      }),
    ).toBeNull();
  });
});

describe('notificationDataKeyHref', () => {
  it('resolves all 13 entity ID keys individually when the value is a valid ObjectId', () => {
    expect(notificationDataKeyHref('complaintId', VALID_ID)).toBe(`/complaints/${VALID_ID}`);
    expect(notificationDataKeyHref('paymentId', VALID_ID)).toBe(`/payments/${VALID_ID}`);
    expect(notificationDataKeyHref('invoiceId', VALID_ID)).toBe(`/invoices/${VALID_ID}`);
    expect(notificationDataKeyHref('serviceId', VALID_ID)).toBe(`/services/${VALID_ID}`);
    expect(notificationDataKeyHref('leaveId', VALID_ID)).toBe(`/leaves/${VALID_ID}`);
    expect(notificationDataKeyHref('billId', VALID_ID)).toBe(`/electricity/${VALID_ID}`);
    expect(notificationDataKeyHref('noticeId', VALID_ID)).toBe(`/notices/${VALID_ID}`);
    expect(notificationDataKeyHref('slotId', VALID_ID)).toBe(`/laundry/${VALID_ID}`);
    expect(notificationDataKeyHref('visitorId', VALID_ID)).toBe(`/visitors/${VALID_ID}`);
    expect(notificationDataKeyHref('assetId', VALID_ID)).toBe(`/assets/${VALID_ID}`);
    expect(notificationDataKeyHref('roomId', VALID_ID)).toBe(`/rooms/${VALID_ID}`);
    expect(notificationDataKeyHref('feedbackId', VALID_ID)).toBe(`/meals/${VALID_ID}`);
    expect(notificationDataKeyHref('tenantId', VALID_ID)).toBe(`/tenants/${VALID_ID}`);
    expect(notificationDataKeyHref('paymentId', ` ${UPPER_ID} `)).toBe(`/payments/${UPPER_ID}`);
  });

  it('returns null for unknown keys, non-string values, and invalid ObjectIds', () => {
    expect(notificationDataKeyHref('month', '2026-11')).toBeNull();
    expect(notificationDataKeyHref('url', 'https://tenet.test/docs')).toBeNull();
    expect(notificationDataKeyHref('unknownId', VALID_ID)).toBeNull();
    expect(notificationDataKeyHref('paymentId', 'not-an-object-id')).toBeNull();
    expect(notificationDataKeyHref('paymentId', '')).toBeNull();
    expect(notificationDataKeyHref('paymentId', null)).toBeNull();
    expect(notificationDataKeyHref('paymentId', undefined)).toBeNull();
    expect(notificationDataKeyHref('paymentId', 12345)).toBeNull();
  });
});

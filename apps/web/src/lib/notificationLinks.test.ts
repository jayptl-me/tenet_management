import { describe, expect, it } from 'bun:test';
import { isRawObjectId, notificationTarget, notificationTargetHref } from './notificationLinks';

const OID = '507f1f77bcf86cd799439011';

describe('notificationTarget and notificationTargetHref', () => {
  const cases: Array<{
    name: string;
    type:
      | 'complaint_update'
      | 'announcement'
      | 'payment_reminder'
      | 'payment_verified'
      | 'electricity_bill'
      | 'service_update'
      | 'kyc_uploaded'
      | 'welcome';
    data: Record<string, string>;
    href: string;
    label: string;
    key: string;
  }> = [
    {
      name: 'complaintId',
      type: 'complaint_update',
      data: { complaintId: OID },
      href: `/complaints/${OID}`,
      label: 'Open Complaint',
      key: 'complaintId',
    },
    {
      name: 'noticeId',
      type: 'announcement',
      data: { noticeId: OID },
      href: `/notices/${OID}`,
      label: 'Open Notice',
      key: 'noticeId',
    },
    {
      name: 'invoiceId',
      type: 'payment_reminder',
      data: { invoiceId: OID, month: '2026-10' },
      href: `/invoices/${OID}`,
      label: 'Open Invoice',
      key: 'invoiceId',
    },
    {
      name: 'billId',
      type: 'electricity_bill',
      data: { billId: OID, month: '2026-10' },
      href: `/electricity/${OID}`,
      label: 'Open Electricity Bill',
      key: 'billId',
    },
    {
      name: 'roomId',
      type: 'service_update',
      data: { roomId: OID, roomNumber: '101' },
      href: `/rooms/${OID}`,
      label: 'Open Room',
      key: 'roomId',
    },
    {
      name: 'assetId',
      type: 'service_update',
      data: { assetId: OID, assetName: 'Geyser' },
      href: `/assets/${OID}`,
      label: 'Open Asset',
      key: 'assetId',
    },
    {
      name: 'leaveId',
      type: 'service_update',
      data: { leaveId: OID, status: 'approved' },
      href: `/leaves/${OID}`,
      label: 'Open Leave',
      key: 'leaveId',
    },
    {
      name: 'serviceId',
      type: 'service_update',
      data: { serviceId: OID },
      href: `/services/${OID}`,
      label: 'Open Service',
      key: 'serviceId',
    },
    {
      name: 'paymentId',
      type: 'payment_verified',
      data: { paymentId: OID },
      href: `/payments/${OID}`,
      label: 'Open Payment',
      key: 'paymentId',
    },
    {
      name: 'tenantId (kyc_uploaded)',
      type: 'kyc_uploaded',
      data: { tenantId: OID },
      href: `/tenants/${OID}`,
      label: 'Review Document',
      key: 'tenantId',
    },
    {
      name: 'tenantId (welcome)',
      type: 'welcome',
      data: { tenantId: OID },
      href: `/tenants/${OID}`,
      label: 'Open Tenant',
      key: 'tenantId',
    },
  ];

  for (const tc of cases) {
    it(`maps ${tc.name} to ${tc.href} (${tc.label})`, () => {
      expect(notificationTargetHref({ type: tc.type, data: tc.data })).toBe(tc.href);
      expect(notificationTarget({ type: tc.type, data: tc.data })).toEqual({
        href: tc.href,
        label: tc.label,
        key: tc.key,
      });
    });
  }

  it('prefers the more specific operational record when multiple IDs are present', () => {
    const paymentId = '507f1f77bcf86cd799439022';
    const invoiceId = '507f1f77bcf86cd799439033';
    expect(
      notificationTarget({
        type: 'payment_verified',
        data: { invoiceId, paymentId },
      }),
    ).toEqual({
      href: `/payments/${paymentId}`,
      label: 'Open Payment',
      key: 'paymentId',
    });
  });

  it('returns null when no structured entity ID is present or values are blank', () => {
    expect(notificationTargetHref({ type: 'announcement', data: undefined })).toBeNull();
    expect(notificationTargetHref({ type: 'announcement', data: {} })).toBeNull();
    expect(
      notificationTargetHref({ type: 'payment_reminder', data: { month: '2026-10' } }),
    ).toBeNull();
    expect(
      notificationTargetHref({ type: 'complaint_update', data: { complaintId: '   ' } }),
    ).toBeNull();
  });
});

describe('isRawObjectId', () => {
  it('detects 24-character hex ObjectIds and ignores normal values', () => {
    expect(isRawObjectId(OID)).toBe(true);
    expect(isRawObjectId('507F1F77BCF86CD799439011')).toBe(true);
    expect(isRawObjectId('INV-202610-001')).toBe(false);
    expect(isRawObjectId('2026-10')).toBe(false);
    expect(isRawObjectId('507f1f77bcf86cd79943901')).toBe(false);
    expect(isRawObjectId(null)).toBe(false);
  });
});

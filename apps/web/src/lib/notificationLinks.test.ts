import { describe, expect, it } from 'bun:test';
import { notificationTargetHref } from './notificationLinks';

describe('notificationTargetHref', () => {
  it('routes kyc_uploaded to the tenant detail page', () => {
    expect(notificationTargetHref({ type: 'kyc_uploaded', data: { tenantId: 'ten-1' } })).toBe(
      '/tenants/ten-1',
    );
  });

  it('routes payment_verified to payment detail or falls back to invoice detail', () => {
    expect(
      notificationTargetHref({
        type: 'payment_verified',
        data: { paymentId: 'pay-1', invoiceId: 'inv-1' },
      }),
    ).toBe('/payments/pay-1');

    expect(
      notificationTargetHref({
        type: 'payment_verified',
        data: { invoiceId: 'inv-2' },
      }),
    ).toBe('/invoices/inv-2');
  });

  it('routes payment_reminder and electricity_bill to invoice detail', () => {
    expect(
      notificationTargetHref({ type: 'payment_reminder', data: { invoiceId: 'inv-10' } }),
    ).toBe('/invoices/inv-10');

    expect(
      notificationTargetHref({ type: 'electricity_bill', data: { invoiceId: 'inv-20' } }),
    ).toBe('/invoices/inv-20');
  });

  it('routes complaint_update and announcement to their detail pages', () => {
    expect(
      notificationTargetHref({ type: 'complaint_update', data: { complaintId: 'cmp-7' } }),
    ).toBe('/complaints/cmp-7');

    expect(notificationTargetHref({ type: 'announcement', data: { noticeId: 'not-9' } })).toBe(
      '/notices/not-9',
    );
  });

  it('routes service_update using the matching entity ID in priority order', () => {
    expect(notificationTargetHref({ type: 'service_update', data: { roomId: 'rm-1' } })).toBe(
      '/rooms/rm-1',
    );
    expect(notificationTargetHref({ type: 'service_update', data: { visitorId: 'vis-2' } })).toBe(
      '/visitors/vis-2',
    );
    expect(notificationTargetHref({ type: 'service_update', data: { slotId: 'slot-3' } })).toBe(
      '/laundry/slot-3',
    );
    expect(notificationTargetHref({ type: 'service_update', data: { serviceId: 'srv-4' } })).toBe(
      '/services/srv-4',
    );
    expect(notificationTargetHref({ type: 'service_update', data: { leaveId: 'lv-5' } })).toBe(
      '/leaves/lv-5',
    );
    expect(notificationTargetHref({ type: 'service_update', data: { assetId: 'ast-6' } })).toBe(
      '/assets/ast-6',
    );
    expect(notificationTargetHref({ type: 'service_update', data: { tenantId: 'ten-7' } })).toBe(
      '/tenants/ten-7',
    );
  });

  it('trims IDs and rejects empty or whitespace-only values', () => {
    expect(notificationTargetHref({ type: 'kyc_uploaded', data: { tenantId: '  ten-42  ' } })).toBe(
      '/tenants/ten-42',
    );

    expect(notificationTargetHref({ type: 'kyc_uploaded', data: { tenantId: '' } })).toBeNull();
    expect(notificationTargetHref({ type: 'kyc_uploaded', data: { tenantId: '   ' } })).toBeNull();
    expect(
      notificationTargetHref({
        type: 'payment_verified',
        data: { paymentId: '   ', invoiceId: ' inv-99 ' },
      }),
    ).toBe('/invoices/inv-99');
  });

  it('returns null when data is missing or notification type has no deep link', () => {
    expect(notificationTargetHref({ type: 'payment_reminder' })).toBeNull();
    expect(notificationTargetHref({ type: 'service_update', data: {} })).toBeNull();
    expect(notificationTargetHref({ type: 'welcome', data: { tenantId: 'ten-1' } })).toBeNull();
    expect(notificationTargetHref({ type: 'emergency', data: { noticeId: 'not-1' } })).toBeNull();
    expect(
      notificationTargetHref({ type: 'meal_feedback', data: { tenantId: 'ten-1' } }),
    ).toBeNull();
  });
});

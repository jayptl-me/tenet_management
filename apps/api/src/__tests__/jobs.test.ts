/**
 * Cron Jobs HTTP Route Tests (/api/v1/jobs/*).
 * Verifies x-cron-secret authentication guard and all 5 scheduled job routes.
 */
import { describe, it, expect } from 'vitest';
import { env } from '../lib/env.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { WashingMachine } from '../models/washingMachine.js';
import { Notification } from '../models/notification.js';
import { getCurrentMonth } from '../services/invoice.service.js';
import { apiRequest, seedAdmin, seedFloorAndRoom, createTenantViaApi } from './helpers.js';

const CRON_HEADERS = { 'x-cron-secret': env.CRON_SECRET };

describe('Jobs HTTP Routes (/api/v1/jobs)', () => {
  it('rejects requests without or with wrong x-cron-secret with 401', async () => {
    const missing = await apiRequest('POST', '/api/v1/jobs/overdue-check');
    expect(missing.status).toBe(401);

    const wrong = await apiRequest('POST', '/api/v1/jobs/overdue-check', {
      headers: { 'x-cron-secret': 'wrong-secret' },
    });
    expect(wrong.status).toBe(401);
  });

  it('POST /jobs/generate-invoices generates monthly invoices for active tenants', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2, 8500);
    await createTenantViaApi(token, roomId, 'A', { monthlyRent: 8500 });

    const res = await apiRequest('POST', '/api/v1/jobs/generate-invoices', {
      headers: CRON_HEADERS,
    });
    expect(res.status).toBe(200);
    expect(res.json.success).toBe(true);

    const count = await Invoice.countDocuments({ month: getCurrentMonth() });
    expect(count).toBeGreaterThanOrEqual(1);
  });

  it('POST /jobs/overdue-check marks past-due pending payments and sent invoices overdue', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2, 8000);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A', { monthlyRent: 8000 });

    const pastDate = new Date(Date.now() - 5 * 86_400_000);
    const inv = await Invoice.create({
      invoiceNumber: 'INV-202601-001',
      tenantId,
      month: '2026-01',
      rentAmount: 8000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 8000,
      dueDate: pastDate,
      status: 'sent',
    });
    await Payment.create({
      tenantId,
      invoiceId: inv._id,
      amount: 8000,
      type: 'rent',
      method: 'upi',
      status: 'pending',
      month: '2026-01',
      dueDate: pastDate,
    });

    const res = await apiRequest('POST', '/api/v1/jobs/overdue-check', {
      headers: CRON_HEADERS,
    });
    expect(res.status).toBe(200);
    const data = res.json.data as { paymentsOverdue: number; invoicesOverdue: number };
    expect(data.paymentsOverdue).toBe(1);
    expect(data.invoicesOverdue).toBe(1);
  });

  it('POST /jobs/send-reminders dispatches payment reminder notifications for pending dues', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2, 8000);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A', { monthlyRent: 8000 });
    const month = getCurrentMonth();

    const inv = await Invoice.create({
      invoiceNumber: `INV-${month.replace('-', '')}-001`,
      tenantId,
      month,
      rentAmount: 8000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 8000,
      dueDate: new Date(Date.now() + 86_400_000),
      status: 'sent',
    });
    await Payment.create({
      tenantId,
      invoiceId: inv._id,
      amount: 8000,
      type: 'rent',
      method: 'upi',
      status: 'pending',
      month,
      dueDate: new Date(Date.now() + 86_400_000),
    });

    const res = await apiRequest('POST', '/api/v1/jobs/send-reminders', {
      headers: CRON_HEADERS,
    });
    expect(res.status).toBe(200);
    const data = res.json.data as {
      remindersLoggedCount: number;
      notificationsDispatched: number;
    };
    expect(data.remindersLoggedCount).toBe(1);
    expect(data.notificationsDispatched).toBe(1);
  });

  it('POST /jobs/meal-prompts creates a broadcast meal feedback notification for active tenants', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    await createTenantViaApi(token, roomId, 'A');

    const res = await apiRequest('POST', '/api/v1/jobs/meal-prompts', {
      headers: CRON_HEADERS,
    });
    expect(res.status).toBe(200);
    expect((res.json.data as { tenantsPromptedCount: number }).tenantsPromptedCount).toBe(1);

    const notifCount = await Notification.countDocuments({ type: 'meal_feedback' });
    expect(notifCount).toBe(1);
  });

  it('POST /jobs/release-washing-machines releases expired in-use machines', async () => {
    const { floorId } = await seedFloorAndRoom(2);
    const machine = await WashingMachine.create({
      machineNumber: 1,
      floorId,
      status: 'in_use',
      claimedAt: new Date(Date.now() - 7_200_000),
      timerEndsAt: new Date(Date.now() - 60_000),
    });

    const res = await apiRequest('POST', '/api/v1/jobs/release-washing-machines', {
      headers: CRON_HEADERS,
    });
    expect(res.status).toBe(200);
    expect((res.json.data as { releasedCount: number }).releasedCount).toBe(1);

    const updated = await WashingMachine.findById(machine._id).lean();
    expect(updated?.status).toBe('available');
    expect(updated?.timerEndsAt).toBeNull();
  });
});

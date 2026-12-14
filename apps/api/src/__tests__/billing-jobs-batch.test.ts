import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Notification } from '../models/notification.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import jobRoutes from '../routes/jobs.js';
import { env } from '../lib/env.js';
import { logger } from '../lib/logger.js';
import * as broadcastBadgesMod from '../lib/broadcast-badges.js';
import { getCurrentMonth } from '../services/invoice.service.js';
import { runDailyOverdueCheck } from '../services/billing-jobs.service.js';
import { runScheduledDailyOverdueCheck, runScheduledPaymentReminders } from '../jobs/scheduler.js';

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/jobs', jobRoutes);
app.route('/', api);

async function seedTenants(count: number, prefix: string) {
  const floor = await Floor.create({
    floorNumber: 1,
    label: `${prefix} Floor`,
    totalRooms: Math.max(1, Math.ceil(count / 4)),
  });
  const rooms = await Room.insertMany(
    Array.from({ length: Math.max(1, Math.ceil(count / 4)) }, (_, i) => ({
      floorId: floor._id,
      roomNumber: `${prefix}-${i + 1}`,
      sharingType: 4,
      monthlyRent: 8000,
      beds: Room.generateBeds(4),
    })),
  );

  const users = await User.insertMany(
    Array.from({ length: count }, (_, i) => ({
      name: `${prefix} Tenant ${i + 1}`,
      email: `${prefix}-${i + 1}-${Date.now()}@example.com`,
      phone: `+91981${String(1000000 + Math.floor(Math.random() * 8000000) + i)}`,
      passwordHash: 'Password123!',
      role: 'tenant',
      isActive: true,
    })),
  );

  const bedLabels = ['A', 'B', 'C', 'D'];
  const tenants = await Tenant.insertMany(
    users.map((u, i) => ({
      userId: u._id,
      roomId: rooms[Math.floor(i / 4)]!._id,
      bedId: bedLabels[i % 4],
      monthlyRent: 8000,
      depositPaid: 8000,
      moveInDate: new Date('2026-01-01T00:00:00.000Z'),
      isActive: true,
    })),
  );

  return { users, tenants, rooms };
}

describe('Batched overdue and payment reminder job service', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('batches tenant lookups and notifications in POST /jobs/overdue-check without per-item queries and preserves partial invoices', async () => {
    const { users, tenants } = await seedTenants(7, 'ov-http');
    const month = '2026-01';
    const pastDue = new Date('2026-01-05T00:00:00.000Z');
    const futureDue = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    // 5 past-due 'sent' invoices + 5 pending payments
    const sentInvoices = await Invoice.insertMany(
      tenants.slice(0, 5).map((t, i) => ({
        tenantId: t._id,
        invoiceNumber: `INV-202601-${String(i + 1).padStart(3, '0')}`,
        month,
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: pastDue,
        status: 'sent',
      })),
    );
    await Payment.insertMany(
      tenants.slice(0, 5).map((t, i) => ({
        tenantId: t._id,
        invoiceId: sentInvoices[i]!._id,
        type: 'rent',
        month,
        amount: 8000,
        dueDate: pastDue,
        status: 'pending',
      })),
    );

    // 1 past-due 'partial' invoice (must remain 'partial')
    const partialInvoice = await Invoice.create({
      tenantId: tenants[5]!._id,
      invoiceNumber: 'INV-202601-006',
      month,
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: pastDue,
      status: 'partial',
    });

    // 1 future-due 'sent' invoice (must remain 'sent')
    const futureInvoice = await Invoice.create({
      tenantId: tenants[6]!._id,
      invoiceNumber: 'INV-202601-007',
      month,
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: futureDue,
      status: 'sent',
    });

    const tenantFindByIdSpy = vi.spyOn(Tenant, 'findById');
    const tenantFindSpy = vi.spyOn(Tenant, 'find');
    const notifCreateSpy = vi.spyOn(Notification, 'create');
    const notifInsertManySpy = vi.spyOn(Notification, 'insertMany');
    const badgeSpy = vi.spyOn(broadcastBadgesMod, 'broadcastBadgesUpdate');

    const res = await app.request('/api/v1/jobs/overdue-check', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      success: boolean;
      message: string;
      data: { paymentsOverdue: number; invoicesOverdue: number; invoicesNotified: number };
    };
    expect(json).toEqual({
      success: true,
      message: 'Daily overdue check complete',
      data: {
        paymentsOverdue: 5,
        invoicesOverdue: 5,
        invoicesNotified: 5,
      },
    });

    // Guardrail: no per-item Tenant.findById or Notification.create loops
    expect(tenantFindByIdSpy).not.toHaveBeenCalled();
    expect(notifCreateSpy).not.toHaveBeenCalled();
    expect(tenantFindSpy).toHaveBeenCalledTimes(1);
    expect(notifInsertManySpy).toHaveBeenCalledTimes(1);
    expect(badgeSpy).toHaveBeenCalledTimes(1);

    // Verify statuses
    const refreshedPartial = await Invoice.findById(partialInvoice._id).lean();
    expect(refreshedPartial?.status).toBe('partial');
    const refreshedFuture = await Invoice.findById(futureInvoice._id).lean();
    expect(refreshedFuture?.status).toBe('sent');

    // Verify notifications content
    const notifications = await Notification.find({ type: 'payment_reminder' }).lean();
    expect(notifications).toHaveLength(5);
    const recipientIds = new Set(notifications.map((n) => String(n.recipientUserIds[0])));
    for (const u of users.slice(0, 5)) {
      expect(recipientIds.has(String(u._id))).toBe(true);
    }
    expect(notifications[0]?.title).toBe('Invoice overdue');
    expect(String(notifications[0]?.body)).toContain('January 2026');
  });

  it('batches reminder and overdue notifications in POST /jobs/send-reminders and deduplicates users', async () => {
    const { users, tenants } = await seedTenants(4, 'rem-http');
    const month = getCurrentMonth();
    const monthKey = month.replace('-', '');
    const pastDue = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
    const futureDue = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);

    // 2 past-due sent invoices + 2 future sent invoices
    const invoices = await Invoice.insertMany([
      {
        tenantId: tenants[0]!._id,
        invoiceNumber: `INV-${monthKey}-001`,
        month,
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: pastDue,
        status: 'sent',
      },
      {
        tenantId: tenants[1]!._id,
        invoiceNumber: `INV-${monthKey}-002`,
        month,
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: pastDue,
        status: 'sent',
      },
      {
        tenantId: tenants[2]!._id,
        invoiceNumber: `INV-${monthKey}-003`,
        month,
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: futureDue,
        status: 'sent',
      },
      {
        tenantId: tenants[3]!._id,
        invoiceNumber: `INV-${monthKey}-004`,
        month,
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: futureDue,
        status: 'sent',
      },
    ]);

    // 5 delinquent payments across 4 tenants (tenant 0 has two pending payments -> 1 reminder)
    await Payment.insertMany([
      {
        tenantId: tenants[0]!._id,
        invoiceId: invoices[0]!._id,
        type: 'rent',
        month,
        amount: 8000,
        dueDate: pastDue,
        status: 'pending',
      },
      {
        tenantId: tenants[0]!._id,
        invoiceId: invoices[0]!._id,
        type: 'electricity',
        month,
        amount: 500,
        dueDate: futureDue,
        status: 'pending',
      },
      {
        tenantId: tenants[1]!._id,
        invoiceId: invoices[1]!._id,
        type: 'rent',
        month,
        amount: 8000,
        dueDate: pastDue,
        status: 'pending',
      },
      {
        tenantId: tenants[2]!._id,
        invoiceId: invoices[2]!._id,
        type: 'rent',
        month,
        amount: 8000,
        dueDate: futureDue,
        status: 'pending',
      },
      {
        tenantId: tenants[3]!._id,
        invoiceId: invoices[3]!._id,
        type: 'rent',
        month,
        amount: 8000,
        dueDate: futureDue,
        status: 'overdue',
      },
    ]);

    const tenantFindByIdSpy = vi.spyOn(Tenant, 'findById');
    const tenantFindSpy = vi.spyOn(Tenant, 'find');
    const notifCreateSpy = vi.spyOn(Notification, 'create');
    const notifInsertManySpy = vi.spyOn(Notification, 'insertMany');
    const badgeSpy = vi.spyOn(broadcastBadgesMod, 'broadcastBadgesUpdate');

    const res = await app.request('/api/v1/jobs/send-reminders', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      success: boolean;
      message: string;
      data: {
        remindersLoggedCount: number;
        notificationsDispatched: number;
        paymentsMarkedOverdue: number;
        invoicesMarkedOverdue: number;
        invoicesNotified: number;
      };
    };
    expect(json).toEqual({
      success: true,
      message: 'Payment reminders processed',
      data: {
        remindersLoggedCount: 5,
        notificationsDispatched: 4,
        paymentsMarkedOverdue: 2,
        invoicesMarkedOverdue: 2,
        invoicesNotified: 2,
      },
    });

    // Guardrail: no per-item queries
    expect(tenantFindByIdSpy).not.toHaveBeenCalled();
    expect(notifCreateSpy).not.toHaveBeenCalled();
    // 1 batched Tenant.find for reminders + 1 for overdue sweep
    expect(tenantFindSpy).toHaveBeenCalledTimes(2);
    // 1 insertMany for 4 reminders + 1 insertMany for 2 overdue invoices
    expect(notifInsertManySpy).toHaveBeenCalledTimes(2);
    // At most once per batch
    expect(badgeSpy).toHaveBeenCalledTimes(2);

    const reminderNotifs = await Notification.find({ title: 'Payment Reminder' }).lean();
    expect(reminderNotifs).toHaveLength(4);
    const reminderRecipients = new Set(reminderNotifs.map((n) => String(n.recipientUserIds[0])));
    for (const u of users) {
      expect(reminderRecipients.has(String(u._id))).toBe(true);
    }

    const overdueNotifs = await Notification.find({ title: 'Invoice overdue' }).lean();
    expect(overdueNotifs).toHaveLength(2);
  });

  it('uses batched queries in scheduled runners (runScheduledDailyOverdueCheck and runScheduledPaymentReminders)', async () => {
    const { tenants } = await seedTenants(3, 'sched-batch');
    const now = new Date('2026-12-11T09:00:00.000Z');
    const pastDue = new Date('2026-12-05T00:00:00.000Z');

    const invoices = await Invoice.insertMany(
      tenants.map((t, i) => ({
        tenantId: t._id,
        invoiceNumber: `INV-202612-${String(i + 1).padStart(3, '0')}`,
        month: '2026-12',
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: pastDue,
        status: 'sent',
      })),
    );
    await Payment.insertMany(
      tenants.map((t, i) => ({
        tenantId: t._id,
        invoiceId: invoices[i]!._id,
        type: 'rent',
        month: '2026-12',
        amount: 8000,
        dueDate: pastDue,
        status: 'pending',
      })),
    );

    const tenantFindByIdSpy = vi.spyOn(Tenant, 'findById');
    const notifCreateSpy = vi.spyOn(Notification, 'create');
    const notifInsertManySpy = vi.spyOn(Notification, 'insertMany');

    const remExecuted = await runScheduledPaymentReminders({ ownerId: 'test-sched-1', now });
    expect(remExecuted).toBe(true);

    const ovExecuted = await runScheduledDailyOverdueCheck({ ownerId: 'test-sched-1', now });
    expect(ovExecuted).toBe(true);

    expect(tenantFindByIdSpy).not.toHaveBeenCalled();
    expect(notifCreateSpy).not.toHaveBeenCalled();
    expect(notifInsertManySpy).toHaveBeenCalledTimes(2);
  });

  it('skips invoices with missing tenants or missing userId, logs structured warnings, and delivers valid notifications', async () => {
    const { users, tenants, rooms } = await seedTenants(2, 'missing-user');
    const pastDue = new Date('2026-01-05T00:00:00.000Z');
    const orphanTenantId = new mongoose.Types.ObjectId();

    // Insert a tenant record with no userId directly into the collection
    const noUserTenantId = new mongoose.Types.ObjectId();
    await Tenant.collection.insertOne({
      _id: noUserTenantId,
      roomId: rooms[0]!._id,
      bedId: 'C',
      monthlyRent: 8000,
      depositPaid: 8000,
      moveInDate: new Date('2026-01-01T00:00:00.000Z'),
      isActive: true,
    });

    await Invoice.insertMany([
      {
        tenantId: tenants[0]!._id,
        invoiceNumber: 'INV-202601-101',
        month: '2026-01',
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: pastDue,
        status: 'sent',
      },
      {
        tenantId: orphanTenantId,
        invoiceNumber: 'INV-202601-102',
        month: '2026-01',
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: pastDue,
        status: 'sent',
      },
      {
        tenantId: noUserTenantId,
        invoiceNumber: 'INV-202601-103',
        month: '2026-01',
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: pastDue,
        status: 'sent',
      },
      {
        tenantId: tenants[1]!._id,
        invoiceNumber: 'INV-202601-104',
        month: '2026-01',
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: pastDue,
        status: 'sent',
      },
    ]);

    const warnSpy = vi.spyOn(logger, 'warn');
    const notifInsertManySpy = vi.spyOn(Notification, 'insertMany');

    const result = await runDailyOverdueCheck();
    expect(result.invoicesOverdue).toBe(4);
    expect(result.invoicesNotified).toBe(4);

    // Structured warning logged for each skipped invoice (2 skipped)
    const skippedWarnings = warnSpy.mock.calls.filter(
      (args) => args[1] === 'Overdue invoice notification skipped: tenant has no user',
    );
    expect(skippedWarnings).toHaveLength(2);

    // Valid tenants still receive their notifications in a single batch
    expect(notifInsertManySpy).toHaveBeenCalledTimes(1);
    const notifs = await Notification.find({ title: 'Invoice overdue' }).lean();
    expect(notifs).toHaveLength(2);
    const recipientIds = new Set(notifs.map((n) => String(n.recipientUserIds[0])));
    expect(recipientIds.has(String(users[0]!._id))).toBe(true);
    expect(recipientIds.has(String(users[1]!._id))).toBe(true);
  });

  it('catches notification batch failures without failing or rolling back overdue status updates', async () => {
    const { tenants } = await seedTenants(2, 'notif-err');
    const pastDue = new Date('2026-01-05T00:00:00.000Z');

    const invoices = await Invoice.insertMany(
      tenants.map((t, i) => ({
        tenantId: t._id,
        invoiceNumber: `INV-202601-20${i + 1}`,
        month: '2026-01',
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: pastDue,
        status: 'sent',
      })),
    );
    await Payment.insertMany(
      tenants.map((t, i) => ({
        tenantId: t._id,
        invoiceId: invoices[i]!._id,
        type: 'rent',
        month: '2026-01',
        amount: 8000,
        dueDate: pastDue,
        status: 'pending',
      })),
    );

    const errorSpy = vi.spyOn(logger, 'error');
    vi.spyOn(Notification, 'insertMany').mockRejectedValueOnce(
      new Error('Simulated insert failure'),
    );

    const result = await runDailyOverdueCheck();
    expect(result.paymentsOverdue).toBe(2);
    expect(result.invoicesOverdue).toBe(2);
    expect(result.invoicesNotified).toBe(2);
    expect(errorSpy).toHaveBeenCalled();

    const updatedInvoices = await Invoice.find({ status: 'overdue' }).lean();
    const updatedPayments = await Payment.find({ status: 'overdue' }).lean();
    expect(updatedInvoices).toHaveLength(2);
    expect(updatedPayments).toHaveLength(2);
  });

  it('preserves x-cron-secret 401 authentication on overdue-check and send-reminders', async () => {
    const res1 = await app.request('/api/v1/jobs/overdue-check', {
      method: 'POST',
      headers: { 'x-cron-secret': 'wrong-secret' },
    });
    expect(res1.status).toBe(401);

    const res2 = await app.request('/api/v1/jobs/send-reminders', {
      method: 'POST',
    });
    expect(res2.status).toBe(401);
  });
});

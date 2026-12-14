import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import {
  executeDailyOverdueCheck,
  executeMealFeedbackPrompt,
  executeMonthlyOverdueSweep,
  executePaymentReminders,
  executeWashingMachineExpiry,
  notifyOverdueInvoices,
} from '../jobs/job-tasks.js';
import {
  runDailyOverdueCheck,
  runMonthlyOverdueSweep,
  runScheduledDailyOverdueCheck,
  runScheduledMealFeedbackPrompt,
  runScheduledPaymentReminders,
  runScheduledWashingMachineExpiry,
} from '../jobs/scheduler.js';
import jobRoutes from '../routes/jobs.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { env } from '../lib/env.js';
import { getCurrentMonth } from '../services/invoice.service.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Notification } from '../models/notification.js';
import { WashingMachine } from '../models/washingMachine.js';

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/jobs', jobRoutes);
app.route('/', api);

let seq = 0;

async function seedTenantFixture(label: string) {
  seq += 1;
  const floor = await Floor.create({
    floorNumber: seq,
    label: `Floor ${seq}`,
    totalRooms: 4,
  });
  const room = await Room.create({
    floorId: floor._id,
    roomNumber: `${seq}01`,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });
  const user = await User.create({
    name: `Tenant ${label}`,
    email: `job-task-${label}-${seq}@example.com`,
    phone: `+91987654${String(seq).padStart(4, '0')}`,
    passwordHash: 'Password123!',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await Tenant.create({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    monthlyRent: 8000,
    depositPaid: 8000,
    moveInDate: new Date('2026-01-01T00:00:00.000Z'),
    isActive: true,
  });
  return { floor, room, user, tenant };
}

describe('Shared job-tasks module', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('executeDailyOverdueCheck marks past-due sent invoices and pending payments overdue, preserves partial invoices, and notifies tenants', async () => {
    const { user, tenant } = await seedTenantFixture('daily-overdue');
    const now = new Date('2026-06-10T09:00:00.000Z');

    const pastDueSent = await Invoice.create({
      tenantId: tenant._id,
      invoiceNumber: 'INV-202606-001',
      month: '2026-06',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date('2026-06-05T00:00:00.000Z'),
      status: 'sent',
    });
    const pastDuePartial = await Invoice.create({
      tenantId: tenant._id,
      invoiceNumber: 'INV-202605-001',
      month: '2026-05',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date('2026-05-05T00:00:00.000Z'),
      status: 'partial',
    });
    const futureSent = await Invoice.create({
      tenantId: tenant._id,
      invoiceNumber: 'INV-202607-001',
      month: '2026-07',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date('2026-07-05T00:00:00.000Z'),
      status: 'sent',
    });

    const pastDuePayment = await Payment.create({
      tenantId: tenant._id,
      invoiceId: pastDueSent._id,
      type: 'rent',
      month: '2026-06',
      amount: 8000,
      dueDate: new Date('2026-06-05T00:00:00.000Z'),
      status: 'pending',
    });

    const result = await executeDailyOverdueCheck(now);

    expect(result).toEqual({
      paymentsOverdue: 1,
      invoicesOverdue: 1,
      invoicesNotified: 1,
    });

    expect((await Invoice.findById(pastDueSent._id).lean())?.status).toBe('overdue');
    expect((await Invoice.findById(pastDuePartial._id).lean())?.status).toBe('partial');
    expect((await Invoice.findById(futureSent._id).lean())?.status).toBe('sent');
    expect((await Payment.findById(pastDuePayment._id).lean())?.status).toBe('overdue');

    const notifications = await Notification.find({ targetIds: user._id }).lean();
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.title).toBe('Invoice overdue');
    expect(notifications[0]?.body).toContain('INV-202606-001');
  });

  it('executeMonthlyOverdueSweep only marks records for the requested month and notifies tenants', async () => {
    const { user, tenant } = await seedTenantFixture('monthly-sweep');
    const now = new Date('2026-06-10T09:00:00.000Z');

    const targetInvoice = await Invoice.create({
      tenantId: tenant._id,
      invoiceNumber: 'INV-202606-002',
      month: '2026-06',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date('2026-06-05T00:00:00.000Z'),
      status: 'sent',
    });
    const otherMonthInvoice = await Invoice.create({
      tenantId: tenant._id,
      invoiceNumber: 'INV-202605-002',
      month: '2026-05',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date('2026-05-05T00:00:00.000Z'),
      status: 'sent',
    });
    const targetPayment = await Payment.create({
      tenantId: tenant._id,
      invoiceId: targetInvoice._id,
      type: 'rent',
      month: '2026-06',
      amount: 8000,
      dueDate: new Date('2026-06-05T00:00:00.000Z'),
      status: 'pending',
    });
    const otherMonthPayment = await Payment.create({
      tenantId: tenant._id,
      invoiceId: otherMonthInvoice._id,
      type: 'rent',
      month: '2026-05',
      amount: 8000,
      dueDate: new Date('2026-05-05T00:00:00.000Z'),
      status: 'pending',
    });

    const result = await executeMonthlyOverdueSweep('2026-06', now);

    expect(result).toEqual({
      paymentsMarkedOverdue: 1,
      invoicesMarkedOverdue: 1,
      invoicesNotified: 1,
    });

    expect((await Invoice.findById(targetInvoice._id).lean())?.status).toBe('overdue');
    expect((await Invoice.findById(otherMonthInvoice._id).lean())?.status).toBe('sent');
    expect((await Payment.findById(targetPayment._id).lean())?.status).toBe('overdue');
    expect((await Payment.findById(otherMonthPayment._id).lean())?.status).toBe('pending');

    const notifications = await Notification.find({ targetIds: user._id }).lean();
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.body).toContain('INV-202606-002');
  });

  it('executePaymentReminders deduplicates tenant reminders and sweeps past-due records for the month', async () => {
    const { user, tenant } = await seedTenantFixture('reminders');
    const now = new Date('2026-06-10T09:00:00.000Z');

    const invoice = await Invoice.create({
      tenantId: tenant._id,
      invoiceNumber: 'INV-202606-003',
      month: '2026-06',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date('2026-06-05T00:00:00.000Z'),
      status: 'sent',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: invoice._id,
      type: 'rent',
      month: '2026-06',
      amount: 5000,
      dueDate: new Date('2026-06-05T00:00:00.000Z'),
      status: 'pending',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: invoice._id,
      type: 'electricity',
      month: '2026-06',
      amount: 1000,
      dueDate: new Date('2026-06-05T00:00:00.000Z'),
      status: 'overdue',
    });

    const result = await executePaymentReminders('2026-06', now);

    expect(result).toEqual({
      remindersLoggedCount: 2,
      notificationsDispatched: 1,
      paymentsMarkedOverdue: 1,
      invoicesMarkedOverdue: 1,
      invoicesNotified: 1,
    });

    const notifications = await Notification.find({ targetIds: user._id }).lean();
    expect(notifications).toHaveLength(2);
    expect(notifications.map((n) => n.title).sort()).toEqual([
      'Invoice overdue',
      'Payment Reminder',
    ]);
  });

  it('executeMealFeedbackPrompt broadcasts only when active tenants exist', async () => {
    const emptyResult = await executeMealFeedbackPrompt();
    expect(emptyResult).toEqual({ tenantsPromptedCount: 0 });
    expect(await Notification.countDocuments({ type: 'meal_feedback' })).toBe(0);

    await seedTenantFixture('meal-active');
    const activeResult = await executeMealFeedbackPrompt();
    expect(activeResult).toEqual({ tenantsPromptedCount: 1 });
    expect(await Notification.countDocuments({ type: 'meal_feedback' })).toBe(1);
  });

  it('executeWashingMachineExpiry releases only machines expired at or before now', async () => {
    const { floor, tenant } = await seedTenantFixture('washing-machine');
    const now = new Date('2026-06-10T09:00:00.000Z');

    const expired = await WashingMachine.create({
      floorId: floor._id,
      machineNumber: 1,
      label: 'WM-1',
      status: 'in_use',
      currentUserId: tenant._id,
      claimedAt: new Date(now.getTime() - 45 * 60 * 1000),
      timerEndsAt: new Date(now.getTime() - 1000),
    });
    const active = await WashingMachine.create({
      floorId: floor._id,
      machineNumber: 2,
      label: 'WM-2',
      status: 'in_use',
      currentUserId: tenant._id,
      claimedAt: new Date(now.getTime() - 10 * 60 * 1000),
      timerEndsAt: new Date(now.getTime() + 20 * 60 * 1000),
    });

    const result = await executeWashingMachineExpiry(now);
    expect(result).toEqual({ releasedCount: 1 });

    const expiredAfter = await WashingMachine.findById(expired._id).lean();
    const activeAfter = await WashingMachine.findById(active._id).lean();
    expect(expiredAfter?.status).toBe('available');
    expect(expiredAfter?.currentUserId).toBeNull();
    expect(activeAfter?.status).toBe('in_use');
  });

  it('notifyOverdueInvoices skips missing tenant records without throwing', async () => {
    await expect(
      notifyOverdueInvoices([
        {
          _id: '507f1f77bcf86cd799439011',
          tenantId: '507f1f77bcf86cd799439012',
          invoiceNumber: 'INV-MISSING',
          month: '2026-06',
        },
      ]),
    ).resolves.toBeUndefined();
    expect(await Notification.countDocuments()).toBe(0);
  });

  it('maintains parity between scheduler runners and HTTP job routes', async () => {
    const currentMonth = getCurrentMonth();
    const pastDueDate = new Date('2020-01-05T00:00:00.000Z');

    // 1. Overdue check parity: HTTP endpoint vs runDailyOverdueCheck / runScheduledDailyOverdueCheck
    const httpOverdueFixture = await seedTenantFixture('parity-http-overdue');
    const httpOverdueInvoice = await Invoice.create({
      tenantId: httpOverdueFixture.tenant._id,
      invoiceNumber: 'INV-202001-101',
      month: '2020-01',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: pastDueDate,
      status: 'sent',
    });
    await Payment.create({
      tenantId: httpOverdueFixture.tenant._id,
      invoiceId: httpOverdueInvoice._id,
      type: 'rent',
      month: '2020-01',
      amount: 8000,
      dueDate: pastDueDate,
      status: 'pending',
    });

    const overdueRes = await app.request('/api/v1/jobs/overdue-check', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });
    expect(overdueRes.status).toBe(200);
    const overdueJson = (await overdueRes.json()) as {
      success: boolean;
      message: string;
      data: { paymentsOverdue: number; invoicesOverdue: number; invoicesNotified: number };
    };
    expect(overdueJson).toEqual({
      success: true,
      message: 'Daily overdue check complete',
      data: { paymentsOverdue: 1, invoicesOverdue: 1, invoicesNotified: 1 },
    });

    const cronOverdueFixture = await seedTenantFixture('parity-cron-overdue');
    const cronOverdueInvoice = await Invoice.create({
      tenantId: cronOverdueFixture.tenant._id,
      invoiceNumber: 'INV-202001-102',
      month: '2020-01',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: pastDueDate,
      status: 'sent',
    });
    await Payment.create({
      tenantId: cronOverdueFixture.tenant._id,
      invoiceId: cronOverdueInvoice._id,
      type: 'rent',
      month: '2020-01',
      amount: 8000,
      dueDate: pastDueDate,
      status: 'pending',
    });

    await runDailyOverdueCheck();
    expect((await Invoice.findById(cronOverdueInvoice._id).lean())?.status).toBe('overdue');
    expect(await Notification.countDocuments({ targetIds: cronOverdueFixture.user._id })).toBe(1);

    // 2. Payment reminders + monthly overdue sweep parity
    const reminderFixture = await seedTenantFixture('parity-reminders');
    const reminderInvoice = await Invoice.create({
      tenantId: reminderFixture.tenant._id,
      invoiceNumber: `INV-${currentMonth.replace('-', '')}-103`,
      month: currentMonth,
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: pastDueDate,
      status: 'sent',
    });
    await Payment.create({
      tenantId: reminderFixture.tenant._id,
      invoiceId: reminderInvoice._id,
      type: 'rent',
      month: currentMonth,
      amount: 8000,
      dueDate: pastDueDate,
      status: 'pending',
    });

    const remindersRes = await app.request('/api/v1/jobs/send-reminders', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });
    expect(remindersRes.status).toBe(200);
    const remindersJson = (await remindersRes.json()) as {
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
    expect(remindersJson).toEqual({
      success: true,
      message: 'Payment reminders processed',
      data: {
        remindersLoggedCount: 1,
        notificationsDispatched: 1,
        paymentsMarkedOverdue: 1,
        invoicesMarkedOverdue: 1,
        invoicesNotified: 1,
      },
    });

    // Verify runMonthlyOverdueSweep and runScheduled* also update records identically
    const cronSweepFixture = await seedTenantFixture('parity-sweep');
    const cronSweepInvoice = await Invoice.create({
      tenantId: cronSweepFixture.tenant._id,
      invoiceNumber: 'INV-202002-104',
      month: '2020-02',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: pastDueDate,
      status: 'sent',
    });
    await runMonthlyOverdueSweep('2020-02');
    expect((await Invoice.findById(cronSweepInvoice._id).lean())?.status).toBe('overdue');
    expect(await Notification.countDocuments({ targetIds: cronSweepFixture.user._id })).toBe(1);

    // 3. Meal prompts HTTP response & cron parity
    const mealRes = await app.request('/api/v1/jobs/meal-prompts', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });
    expect(mealRes.status).toBe(200);
    const mealJson = (await mealRes.json()) as {
      success: boolean;
      message: string;
      data: { tenantsPromptedCount: number };
    };
    expect(mealJson.success).toBe(true);
    expect(mealJson.message).toBe('Meal feedback prompts processed');
    expect(mealJson.data.tenantsPromptedCount).toBeGreaterThan(0);

    // 4. Washing machine release HTTP response & cron parity
    await WashingMachine.create({
      floorId: reminderFixture.floor._id,
      machineNumber: 99,
      label: 'WM-99',
      status: 'in_use',
      currentUserId: reminderFixture.tenant._id,
      claimedAt: pastDueDate,
      timerEndsAt: pastDueDate,
    });
    const wmRes = await app.request('/api/v1/jobs/release-washing-machines', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });
    expect(wmRes.status).toBe(200);
    const wmJson = (await wmRes.json()) as {
      success: boolean;
      message: string;
      data: { releasedCount: number };
    };
    expect(wmJson).toEqual({
      success: true,
      message: 'Expired washing machine timers released',
      data: { releasedCount: 1 },
    });

    // 5. Scheduled runners execute cleanly with injected clock
    const now = new Date('2026-06-15T10:00:00.000Z');
    expect(await runScheduledDailyOverdueCheck({ ownerId: 'parity', now })).toBe(true);
    expect(await runScheduledPaymentReminders({ ownerId: 'parity', now })).toBe(true);
    expect(await runScheduledMealFeedbackPrompt({ ownerId: 'parity', now })).toBe(true);
    expect(await runScheduledWashingMachineExpiry({ ownerId: 'parity', now })).toBe(true);
  });
});

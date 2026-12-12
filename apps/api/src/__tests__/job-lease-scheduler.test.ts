import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { JobLease } from '../models/jobLease.js';
import { acquireJobLease, withJobLease } from '../lib/jobLease.js';
import {
  isSchedulerRunning,
  runScheduledDailyOverdueCheck,
  runScheduledMealFeedbackPrompt,
  runScheduledMonthlyInvoices,
  runScheduledPaymentReminders,
  runScheduledWashingMachineExpiry,
  startScheduler,
  stopScheduler,
} from '../jobs/scheduler.js';
import { WashingMachine } from '../models/washingMachine.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { User } from '../models/user.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Notification } from '../models/notification.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import jobRoutes from '../routes/jobs.js';
import { env } from '../lib/env.js';

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/jobs', jobRoutes);
app.route('/', api);

describe('Distributed Cron Leases & Scheduler', () => {
  afterEach(() => {
    stopScheduler();
    vi.restoreAllMocks();
  });

  it('registers a TTL index on JobLease.expiresAt for crash recovery cleanup', async () => {
    await JobLease.syncIndexes();
    const indexes = await JobLease.collection.indexes();
    const ttlIndex = indexes.find(
      (idx) => idx.key?.expiresAt === 1 && idx.expireAfterSeconds === 0,
    );
    expect(ttlIndex).toBeDefined();
  });

  it('allows only one replica to acquire a lease concurrently and blocks completed windows', async () => {
    const now = new Date('2026-12-11T08:00:00.000Z');
    let executions = 0;

    const [a, b] = await Promise.all([
      withJobLease(
        {
          jobName: 'test-job',
          windowKey: '2026-12-11',
          leaseDurationMs: 60_000,
          ownerId: 'replica-a',
          now,
        },
        async () => {
          executions += 1;
          await new Promise((r) => setTimeout(r, 20));
          return 'ok';
        },
      ),
      withJobLease(
        {
          jobName: 'test-job',
          windowKey: '2026-12-11',
          leaseDurationMs: 60_000,
          ownerId: 'replica-b',
          now,
        },
        async () => {
          executions += 1;
          await new Promise((r) => setTimeout(r, 20));
          return 'ok';
        },
      ),
    ]);

    expect([a.executed, b.executed].filter(Boolean)).toHaveLength(1);
    expect(executions).toBe(1);

    // A third replica arriving slightly later in the same window must also skip
    const lateReplica = await withJobLease(
      {
        jobName: 'test-job',
        windowKey: '2026-12-11',
        leaseDurationMs: 60_000,
        ownerId: 'replica-c',
        now: new Date(now.getTime() + 500),
      },
      async () => {
        executions += 1;
        return 'late';
      },
    );

    expect(lateReplica.executed).toBe(false);
    expect(executions).toBe(1);
  });

  it('allows another replica to take over an expired running lease after a worker crash', async () => {
    const t0 = new Date('2026-12-11T08:00:00.000Z');
    const first = await acquireJobLease({
      jobName: 'crash-job',
      windowKey: '2026-12-11',
      leaseDurationMs: 5_000,
      ownerId: 'crashed-replica',
      now: t0,
    });
    expect(first).not.toBeNull();

    // Before expiry, replica B cannot steal
    const beforeExpiry = await acquireJobLease({
      jobName: 'crash-job',
      windowKey: '2026-12-11',
      leaseDurationMs: 5_000,
      ownerId: 'healthy-replica',
      now: new Date(t0.getTime() + 2_000),
    });
    expect(beforeExpiry).toBeNull();

    // After expiry, replica B atomically takes over the running lease
    const afterExpiry = await acquireJobLease({
      jobName: 'crash-job',
      windowKey: '2026-12-11',
      leaseDurationMs: 5_000,
      ownerId: 'healthy-replica',
      now: new Date(t0.getTime() + 6_000),
    });
    expect(afterExpiry).not.toBeNull();
    expect(afterExpiry?.ownerId).toBe('healthy-replica');
  });

  it('executes each of the 5 scheduled jobs only once per window under concurrent triggers', async () => {
    const floor = await Floor.create({ floorNumber: 1, label: 'Floor 1', totalRooms: 4 });
    const room = await Room.create({
      floorId: floor._id,
      roomNumber: '101',
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    });
    const user = await User.create({
      name: 'Cron Tenant',
      email: `cron-tenant-${Date.now()}@example.com`,
      phone: '+919876543210',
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

    const now = new Date('2026-12-11T09:00:00.000Z');
    const invoice = await Invoice.create({
      tenantId: tenant._id,
      invoiceNumber: 'INV-202612-001',
      month: '2026-12',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      status: 'sent',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: invoice._id,
      type: 'rent',
      month: '2026-12',
      amount: 8000,
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      status: 'pending',
    });
    await WashingMachine.create({
      floorId: floor._id,
      machineNumber: 1,
      label: 'WM-1',
      status: 'in_use',
      currentUserId: tenant._id,
      claimedAt: new Date(now.getTime() - 60 * 60 * 1000),
      timerEndsAt: new Date(now.getTime() - 60 * 1000),
    });

    // 1. Monthly invoices
    const [invA, invB] = await Promise.all([
      runScheduledMonthlyInvoices({ ownerId: 'replica-a', now }),
      runScheduledMonthlyInvoices({ ownerId: 'replica-b', now }),
    ]);
    expect([invA, invB].filter(Boolean)).toHaveLength(1);

    // 2. Payment reminders
    const [remA, remB] = await Promise.all([
      runScheduledPaymentReminders({ ownerId: 'replica-a', now }),
      runScheduledPaymentReminders({ ownerId: 'replica-b', now }),
    ]);
    expect([remA, remB].filter(Boolean)).toHaveLength(1);

    // 3. Daily overdue check
    const [ovA, ovB] = await Promise.all([
      runScheduledDailyOverdueCheck({ ownerId: 'replica-a', now }),
      runScheduledDailyOverdueCheck({ ownerId: 'replica-b', now }),
    ]);
    expect([ovA, ovB].filter(Boolean)).toHaveLength(1);

    // 4. Meal feedback prompt
    const [mealA, mealB] = await Promise.all([
      runScheduledMealFeedbackPrompt({ ownerId: 'replica-a', now }),
      runScheduledMealFeedbackPrompt({ ownerId: 'replica-b', now }),
    ]);
    expect([mealA, mealB].filter(Boolean)).toHaveLength(1);
    const mealNotifs = await Notification.countDocuments({ type: 'meal_feedback' });
    expect(mealNotifs).toBe(1);

    // 5. Washing machine expiry
    const [wmA, wmB] = await Promise.all([
      runScheduledWashingMachineExpiry({ ownerId: 'replica-a', now }),
      runScheduledWashingMachineExpiry({ ownerId: 'replica-b', now }),
    ]);
    expect([wmA, wmB].filter(Boolean)).toHaveLength(1);
    const wm = await WashingMachine.findOne({ machineNumber: 1 }).lean();
    expect(wm?.status).toBe('available');
  });

  it('supports starting/stopping scheduler and keeps x-cron-secret HTTP job routes operational when scheduler is disabled', async () => {
    expect(typeof env.ENABLE_IN_PROCESS_CRON).toBe('boolean');
    expect(isSchedulerRunning()).toBe(false);

    startScheduler();
    expect(isSchedulerRunning()).toBe(true);
    stopScheduler();
    expect(isSchedulerRunning()).toBe(false);

    // External x-cron-secret HTTP trigger still works when in-process scheduler is stopped/disabled
    const res = await app.request('/api/v1/jobs/release-washing-machines', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: boolean };
    expect(json.success).toBe(true);
  });
});

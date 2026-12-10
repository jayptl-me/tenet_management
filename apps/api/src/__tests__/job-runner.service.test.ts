import { describe, it, expect, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { JobLock } from '../models/jobLock.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { WashingMachine } from '../models/washingMachine.js';
import {
  buildWindowKey,
  executeWithJobLock,
  runGenerateInvoicesJob,
  runMealPromptsJob,
  runOverdueCheckJob,
  runReleaseWashingMachinesJob,
  runSendRemindersJob,
} from '../services/job-runner.service.js';
import jobRoutes from '../routes/jobs.js';
import { env } from '../lib/env.js';

describe('job-runner.service', () => {
  beforeEach(async () => {
    await JobLock.syncIndexes();
  });

  it('executes concurrent calls in the same window only once and skips the second caller', async () => {
    let executions = 0;

    const handler = async () => {
      executions += 1;
      await new Promise((resolve) => setTimeout(resolve, 60));
      return { count: executions };
    };

    const windowKey = 'test-concurrent-window-1';
    const [r1, r2] = await Promise.all([
      executeWithJobLock('send-reminders', handler, {
        windowKey,
        workerId: 'worker-a',
      }),
      executeWithJobLock('send-reminders', handler, {
        windowKey,
        workerId: 'worker-b',
      }),
    ]);

    expect(executions).toBe(1);

    const executedResults = [r1, r2].filter((r) => r.executed);
    const skippedResults = [r1, r2].filter((r) => r.skipped);

    expect(executedResults).toHaveLength(1);
    expect(skippedResults).toHaveLength(1);
    expect(['already_locked', 'already_completed']).toContain(skippedResults[0]!.reason);

    // Subsequent call in the same window also skips as already_completed
    const r3 = await executeWithJobLock('send-reminders', handler, {
      windowKey,
      workerId: 'worker-c',
    });
    expect(executions).toBe(1);
    expect(r3.executed).toBe(false);
    expect(r3.skipped).toBe(true);
    expect(r3.reason).toBe('already_completed');
    expect(r3.data).toEqual({ count: 1 });
  });

  it('re-acquires a stale running lease once lockedUntil has passed', async () => {
    const windowKey = 'test-stale-lease-1';
    const pastDate = new Date(Date.now() - 60_000);

    await JobLock.create({
      jobName: 'overdue-check',
      windowKey,
      lockedBy: 'crashed-worker',
      lockedUntil: pastDate,
      status: 'running',
      lastResult: null,
    });

    let ran = false;
    const res = await executeWithJobLock(
      'overdue-check',
      async () => {
        ran = true;
        return { recovered: true };
      },
      { windowKey, workerId: 'healthy-worker' },
    );

    expect(ran).toBe(true);
    expect(res.executed).toBe(true);
    expect(res.skipped).toBe(false);
    expect(res.data).toEqual({ recovered: true });

    const lock = await JobLock.findOne({ jobName: 'overdue-check', windowKey }).lean();
    expect(lock?.status).toBe('completed');
    expect(lock?.lockedBy).toBe('healthy-worker');
  });

  it('marks lock failed on error in finally block and allows immediate retry', async () => {
    const windowKey = 'test-failure-retry-1';

    await expect(
      executeWithJobLock(
        'meal-prompts',
        async () => {
          throw new Error('simulated transient failure');
        },
        { windowKey, workerId: 'worker-1' },
      ),
    ).rejects.toThrow('simulated transient failure');

    const failedLock = await JobLock.findOne({ jobName: 'meal-prompts', windowKey }).lean();
    expect(failedLock?.status).toBe('failed');

    const retry = await executeWithJobLock(
      'meal-prompts',
      async () => ({ recovered: 1 }),
      { windowKey, workerId: 'worker-2' },
    );

    expect(retry.executed).toBe(true);
    expect(retry.data).toEqual({ recovered: 1 });
  });

  it('runs overdue-check and release-washing-machines through shared job runner', async () => {
    const pastDue = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const tenantId = new mongoose.Types.ObjectId();

    const inv = await Invoice.create({
      invoiceNumber: 'INV-202611-001',
      tenantId,
      month: '2026-11',
      lineItems: [{ description: 'Rent', amount: 8000 }],
      rentAmount: 8000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 8000,
      status: 'sent',
      dueDate: pastDue,
    });

    await Payment.create({
      tenantId,
      invoiceId: inv._id,
      amount: 8000,
      type: 'rent',
      method: 'upi',
      status: 'pending',
      month: '2026-11',
      dueDate: pastDue,
    });

    const wmFloor = await Floor.create({
      floorNumber: 92,
      label: 'WM Floor',
      totalRooms: 1,
    });

    await WashingMachine.create({
      machineNumber: 1,
      floorId: wmFloor._id,
      status: 'in_use',
      timerEndsAt: new Date(Date.now() - 5_000),
    });

    const overdueRes = await runOverdueCheckJob({ windowKey: 'overdue-test-1' });
    expect(overdueRes.executed).toBe(true);
    expect(overdueRes.data?.paymentsOverdue).toBe(1);
    expect(overdueRes.data?.invoicesOverdue).toBe(1);

    const wmRes = await runReleaseWashingMachinesJob({ windowKey: 'wm-test-1' });
    expect(wmRes.executed).toBe(true);
    expect(wmRes.data?.releasedCount).toBe(1);

    const updatedWm = await WashingMachine.findOne({ machineNumber: 1 }).lean();
    expect(updatedWm?.status).toBe('available');
  });

  it('runs generate-invoices, send-reminders, meal-prompts and HTTP jobs route adapter', async () => {
    const floor = await Floor.create({
      floorNumber: 91,
      label: 'Job Floor',
      totalRooms: 1,
    });
    const room = await Room.create({
      roomNumber: 'J901',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 7500,
      beds: Room.generateBeds(2),
    });
    const user = await User.create({
      name: 'Job Resident',
      email: `job-res-${Date.now()}@example.com`,
      phone: `+91987${String(Date.now()).slice(-7)}`,
      passwordHash: 'Password123!',
      role: 'tenant',
      isActive: true,
    });
    await Tenant.create({
      userId: user._id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 7500,
      isActive: true,
    });

    const genRes = await runGenerateInvoicesJob({ windowKey: 'gen-test-1' });
    expect(genRes.executed).toBe(true);
    expect(genRes.data?.generated).toBe(1);

    const remRes = await runSendRemindersJob({ windowKey: 'rem-test-1' });
    expect(remRes.executed).toBe(true);
    expect(remRes.data?.remindersLoggedCount).toBeGreaterThanOrEqual(1);

    const mealRes = await runMealPromptsJob({ windowKey: 'meal-test-1' });
    expect(mealRes.executed).toBe(true);
    expect(mealRes.data?.tenantsPromptedCount).toBe(1);

    // Verify HTTP adapter executes once and skips second call in same window
    const req1 = new Request('http://localhost/overdue-check', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });
    const httpRes1 = await jobRoutes.fetch(req1);
    expect(httpRes1.status).toBe(200);
    const body1 = (await httpRes1.json()) as { success: boolean; skipped?: boolean };
    expect(body1.success).toBe(true);
    expect(body1.skipped).toBeUndefined();

    const req2 = new Request('http://localhost/overdue-check', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });
    const httpRes2 = await jobRoutes.fetch(req2);
    expect(httpRes2.status).toBe(200);
    const body2 = (await httpRes2.json()) as {
      success: boolean;
      skipped?: boolean;
      reason?: string;
    };
    expect(body2.success).toBe(true);
    expect(body2.skipped).toBe(true);
    expect(body2.reason).toBe('already_completed');
  });

  it('builds deterministic window keys per job granularity', () => {
    const sampleDate = new Date(2026, 11, 10, 14, 35, 0);
    expect(buildWindowKey('generate-invoices', sampleDate)).toBe('2026-12');
    expect(buildWindowKey('overdue-check', sampleDate)).toBe('2026-12-10');
    expect(buildWindowKey('send-reminders', sampleDate)).toBe('2026-12-10');
    expect(buildWindowKey('meal-prompts', sampleDate)).toBe('2026-12-10-14');
    expect(buildWindowKey('release-washing-machines', sampleDate)).toBe('2026-12-10T14:35');
  });
});

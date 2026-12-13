import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import jobRoutes from '../routes/jobs.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { env } from '../lib/env.js';
import { getCurrentMonth } from '../services/invoice.service.js';
import { acquireJobLease, withJobLease } from '../lib/jobLease.js';
import { JobLease } from '../models/jobLease.js';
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

const JOB_PATHS = [
  '/api/v1/jobs/generate-invoices',
  '/api/v1/jobs/overdue-check',
  '/api/v1/jobs/send-reminders',
  '/api/v1/jobs/meal-prompts',
  '/api/v1/jobs/release-washing-machines',
] as const;

async function seedTenantFixture() {
  const floor = await Floor.create({ floorNumber: 1, label: 'Floor 1', totalRooms: 4 });
  const room = await Room.create({
    floorId: floor._id,
    roomNumber: '101',
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });
  const user = await User.create({
    name: 'Cron Route Tenant',
    email: `cron-route-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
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

  return { floor, room, user, tenant };
}

describe('Cron HTTP routes (/api/v1/jobs/*)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('x-cron-secret authentication', () => {
    it.each(JOB_PATHS)(
      'returns 401 UNAUTHORIZED when x-cron-secret is missing on %s',
      async (path) => {
        const res = await app.request(path, { method: 'POST' });
        expect(res.status).toBe(401);
        const body = (await res.json()) as {
          success: boolean;
          error: { code: string; message: string };
        };
        expect(body).toEqual({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Invalid or missing cron secret' },
        });
      },
    );

    it.each(JOB_PATHS)(
      'returns 401 UNAUTHORIZED when x-cron-secret is invalid on %s',
      async (path) => {
        const res = await app.request(path, {
          method: 'POST',
          headers: { 'x-cron-secret': 'wrong-cron-secret-value' },
        });
        expect(res.status).toBe(401);
        const body = (await res.json()) as {
          success: boolean;
          error: { code: string; message: string };
        };
        expect(body.success).toBe(false);
        expect(body.error.code).toBe('UNAUTHORIZED');
      },
    );
  });

  describe('200 success responses across all five routes', () => {
    it('POST /generate-invoices creates monthly invoices for active tenants', async () => {
      await seedTenantFixture();

      const res = await app.request('/api/v1/jobs/generate-invoices', {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        success: boolean;
        message: string;
        data: { generated: number; skipped: number; errors: number };
      };
      expect(body.success).toBe(true);
      expect(body.message).toBe('Monthly invoice generation complete');
      expect(body.data.generated).toBeGreaterThanOrEqual(1);
    });

    it('POST /overdue-check marks past-due pending payments and sent invoices overdue and notifies tenants', async () => {
      const { tenant } = await seedTenantFixture();
      const pastDue = new Date(Date.now() - 48 * 60 * 60 * 1000);
      const month = getCurrentMonth();

      const invoice = await Invoice.create({
        tenantId: tenant._id,
        invoiceNumber: `INV-${month.replace('-', '')}-001`,
        month,
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: pastDue,
        status: 'sent',
      });
      await Payment.create({
        tenantId: tenant._id,
        invoiceId: invoice._id,
        type: 'rent',
        month,
        amount: 8000,
        dueDate: pastDue,
        status: 'pending',
      });

      const res = await app.request('/api/v1/jobs/overdue-check', {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        success: boolean;
        data: { paymentsOverdue: number; invoicesOverdue: number; invoicesNotified: number };
      };
      expect(body.success).toBe(true);
      expect(body.data).toEqual({
        paymentsOverdue: 1,
        invoicesOverdue: 1,
        invoicesNotified: 1,
      });

      const updatedInvoice = await Invoice.findById(invoice._id).lean();
      expect(updatedInvoice?.status).toBe('overdue');
      const notifCount = await Notification.countDocuments({ type: 'payment_reminder' });
      expect(notifCount).toBe(1);
    });

    it('POST /send-reminders dispatches payment reminders and marks current-month past-due items overdue', async () => {
      const { tenant } = await seedTenantFixture();
      const pastDue = new Date(Date.now() - 48 * 60 * 60 * 1000);
      const month = getCurrentMonth();

      const invoice = await Invoice.create({
        tenantId: tenant._id,
        invoiceNumber: `INV-${month.replace('-', '')}-002`,
        month,
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: pastDue,
        status: 'sent',
      });
      await Payment.create({
        tenantId: tenant._id,
        invoiceId: invoice._id,
        type: 'rent',
        month,
        amount: 8000,
        dueDate: pastDue,
        status: 'pending',
      });

      const res = await app.request('/api/v1/jobs/send-reminders', {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        success: boolean;
        data: {
          remindersLoggedCount: number;
          notificationsDispatched: number;
          paymentsMarkedOverdue: number;
          invoicesMarkedOverdue: number;
          invoicesNotified: number;
        };
      };
      expect(body.success).toBe(true);
      expect(body.data).toEqual({
        remindersLoggedCount: 1,
        notificationsDispatched: 1,
        paymentsMarkedOverdue: 1,
        invoicesMarkedOverdue: 1,
        invoicesNotified: 1,
      });
    });

    it('POST /meal-prompts creates a notification when active tenants exist and skips when none exist', async () => {
      // Zero active tenants -> no notification
      const emptyRes = await app.request('/api/v1/jobs/meal-prompts', {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      });
      expect(emptyRes.status).toBe(200);
      const emptyBody = (await emptyRes.json()) as {
        success: boolean;
        data: { tenantsPromptedCount: number };
      };
      expect(emptyBody.success).toBe(true);
      expect(emptyBody.data.tenantsPromptedCount).toBe(0);
      expect(await Notification.countDocuments({ type: 'meal_feedback' })).toBe(0);

      // With active tenant -> creates meal_feedback notification
      await seedTenantFixture();
      const res = await app.request('/api/v1/jobs/meal-prompts', {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        success: boolean;
        data: { tenantsPromptedCount: number };
      };
      expect(body.success).toBe(true);
      expect(body.data.tenantsPromptedCount).toBe(1);
      expect(await Notification.countDocuments({ type: 'meal_feedback' })).toBe(1);
    });

    it('POST /release-washing-machines releases only expired in_use machines', async () => {
      const { floor, tenant } = await seedTenantFixture();
      const now = Date.now();

      await WashingMachine.create({
        floorId: floor._id,
        machineNumber: 1,
        label: 'WM-Expired',
        status: 'in_use',
        currentUserId: tenant._id,
        claimedAt: new Date(now - 90 * 60 * 1000),
        timerEndsAt: new Date(now - 60 * 1000),
      });
      await WashingMachine.create({
        floorId: floor._id,
        machineNumber: 2,
        label: 'WM-Active',
        status: 'in_use',
        currentUserId: tenant._id,
        claimedAt: new Date(now - 10 * 60 * 1000),
        timerEndsAt: new Date(now + 30 * 60 * 1000),
      });

      const res = await app.request('/api/v1/jobs/release-washing-machines', {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        success: boolean;
        data: { releasedCount: number };
      };
      expect(body.success).toBe(true);
      expect(body.data.releasedCount).toBe(1);

      const expired = await WashingMachine.findOne({ machineNumber: 1 }).lean();
      const active = await WashingMachine.findOne({ machineNumber: 2 }).lean();
      expect(expired?.status).toBe('available');
      expect(expired?.currentUserId).toBeNull();
      expect(active?.status).toBe('in_use');
    });
  });

  describe('500 JOB_FAILED responses across all five routes', () => {
    it('returns 500 JOB_FAILED on /generate-invoices failure', async () => {
      vi.spyOn(mongoose.Query.prototype, 'exec').mockRejectedValueOnce(
        new Error('db down during invoice generation'),
      );

      const res = await app.request('/api/v1/jobs/generate-invoices', {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      });
      expect(res.status).toBe(500);
      const body = (await res.json()) as {
        success: boolean;
        error: { code: string; message: string };
      };
      expect(body).toEqual({
        success: false,
        error: { code: 'JOB_FAILED', message: 'db down during invoice generation' },
      });
    });

    it('returns 500 JOB_FAILED on /overdue-check failure', async () => {
      vi.spyOn(Invoice, 'find').mockImplementationOnce(() => {
        throw new Error('invoice query failed');
      });

      const res = await app.request('/api/v1/jobs/overdue-check', {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      });
      expect(res.status).toBe(500);
      const body = (await res.json()) as {
        success: boolean;
        error: { code: string; message: string };
      };
      expect(body).toEqual({
        success: false,
        error: { code: 'JOB_FAILED', message: 'invoice query failed' },
      });
    });

    it('returns 500 JOB_FAILED on /send-reminders failure', async () => {
      vi.spyOn(Payment, 'find').mockImplementationOnce(() => {
        throw new Error('payment query failed');
      });

      const res = await app.request('/api/v1/jobs/send-reminders', {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      });
      expect(res.status).toBe(500);
      const body = (await res.json()) as {
        success: boolean;
        error: { code: string; message: string };
      };
      expect(body).toEqual({
        success: false,
        error: { code: 'JOB_FAILED', message: 'payment query failed' },
      });
    });

    it('returns 500 JOB_FAILED on /meal-prompts failure', async () => {
      vi.spyOn(Tenant, 'find').mockImplementationOnce(() => {
        throw new Error('tenant lookup failed');
      });

      const res = await app.request('/api/v1/jobs/meal-prompts', {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      });
      expect(res.status).toBe(500);
      const body = (await res.json()) as {
        success: boolean;
        error: { code: string; message: string };
      };
      expect(body).toEqual({
        success: false,
        error: { code: 'JOB_FAILED', message: 'tenant lookup failed' },
      });
    });

    it('returns 500 JOB_FAILED on /release-washing-machines failure', async () => {
      vi.spyOn(WashingMachine, 'updateMany').mockRejectedValueOnce(new Error('updateMany failed'));

      const res = await app.request('/api/v1/jobs/release-washing-machines', {
        method: 'POST',
        headers: { 'x-cron-secret': env.CRON_SECRET },
      });
      expect(res.status).toBe(500);
      const body = (await res.json()) as {
        success: boolean;
        error: { code: string; message: string };
      };
      expect(body).toEqual({
        success: false,
        error: { code: 'JOB_FAILED', message: 'updateMany failed' },
      });
    });
  });
});

describe('jobLease failure persistence and cleanup error handling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('persists status "failed" with completedAt and rethrows when job fn throws', async () => {
    const now = new Date('2026-12-12T10:00:00.000Z');

    await expect(
      withJobLease(
        {
          jobName: 'failing-job',
          windowKey: '2026-12-12',
          leaseDurationMs: 30_000,
          completedRetentionMs: 180_000,
          ownerId: 'worker-fail',
          now,
        },
        async () => {
          throw new Error('boom in job');
        },
      ),
    ).rejects.toThrow('boom in job');

    const lease = await JobLease.findById('failing-job:2026-12-12').lean();
    expect(lease).not.toBeNull();
    expect(lease?.status).toBe('failed');
    expect(lease?.ownerId).toBe('worker-fail');
    expect(lease?.completedAt).toBeInstanceOf(Date);

    // Failed lease blocks duplicate execution in the same window
    const retry = await withJobLease(
      {
        jobName: 'failing-job',
        windowKey: '2026-12-12',
        leaseDurationMs: 30_000,
        ownerId: 'worker-retry',
        now: new Date(now.getTime() + 60_000),
      },
      async () => 'should-not-run',
    );
    expect(retry).toEqual({ executed: false });
  });

  it('swallows lease completion update errors and still returns the job result', async () => {
    vi.spyOn(JobLease, 'updateOne').mockRejectedValueOnce(new Error('mongo write error'));

    const outcome = await withJobLease(
      {
        jobName: 'cleanup-error-success',
        windowKey: '2026-12-12',
        leaseDurationMs: 30_000,
        ownerId: 'worker-1',
      },
      async () => ({ processed: 3 }),
    );

    expect(outcome).toEqual({ executed: true, result: { processed: 3 } });
  });

  it('swallows lease failure update errors and preserves the original job error', async () => {
    vi.spyOn(JobLease, 'updateOne').mockRejectedValueOnce(new Error('lease update failed'));

    await expect(
      withJobLease(
        {
          jobName: 'cleanup-error-failure',
          windowKey: '2026-12-12',
          leaseDurationMs: 30_000,
          ownerId: 'worker-2',
        },
        async () => {
          throw new Error('original business error');
        },
      ),
    ).rejects.toThrow('original business error');
  });

  it('rethrows non-duplicate-key errors from acquireJobLease', async () => {
    vi.spyOn(JobLease, 'create').mockRejectedValueOnce(new Error('network timeout'));

    await expect(
      acquireJobLease({
        jobName: 'create-error-job',
        windowKey: '2026-12-12',
        leaseDurationMs: 30_000,
      }),
    ).rejects.toThrow('network timeout');
  });
});

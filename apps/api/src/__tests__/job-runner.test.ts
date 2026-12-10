import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Notification } from '../models/notification.js';
import { WashingMachine } from '../models/washingMachine.js';
import { createNotification } from '../services/notification.service.js';
import {
  runDailyOverdueCheckJob,
  runMealFeedbackPromptsJob,
  runMonthlyInvoiceGenerationJob,
  runPaymentRemindersJob,
  runWashingMachineTimerReleaseJob,
} from '../services/job-runner.service.js';
import { subscribe, clearAll } from '../lib/eventBus.js';
import { env } from '../lib/env.js';
import jobRoutes from '../routes/jobs.js';
import type { SSEMessage } from '@pg/types';

type DocMap = Record<string, unknown>;

const floorCreate = Floor.create.bind(Floor) as unknown as (doc: DocMap) => Promise<DocMap>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: DocMap) => Promise<DocMap>;
const userCreate = User.create.bind(User) as unknown as (doc: DocMap) => Promise<DocMap>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: DocMap) => Promise<DocMap>;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: DocMap) => Promise<DocMap>;
const paymentCreate = Payment.create.bind(Payment) as unknown as (doc: DocMap) => Promise<DocMap>;
const machineCreate = WashingMachine.create.bind(WashingMachine) as unknown as (
  doc: DocMap,
) => Promise<DocMap>;

let counter = 0;

function uniqueTag(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}`;
}

async function seedUser(role: 'admin' | 'tenant' | 'guardian', isActive = true) {
  const tag = uniqueTag(role);
  return userCreate({
    name: `Test ${role} ${counter}`,
    email: `${tag}@example.com`,
    phone: `+9197${String(10000000 + counter).slice(-8)}`,
    passwordHash: 'hashed-password',
    role,
    isActive,
  });
}

async function seedTenantWithRoom(rent = 8500) {
  const tag = uniqueTag('tenant');
  const floor = await floorCreate({
    floorNumber: 100 + counter,
    label: `Floor ${tag}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    roomNumber: `R${counter}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: rent,
    beds: Room.generateBeds(2),
  });
  const user = await seedUser('tenant', true);
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: rent,
    isActive: true,
  });
  return { floor, room, user, tenant };
}

describe('Shared job runner service and admin alerts', () => {
  const capturedEvents: SSEMessage[] = [];
  let unsubscribe: (() => void) | null = null;

  beforeEach(() => {
    clearAll();
    capturedEvents.length = 0;
    unsubscribe = subscribe('test-admin-client', (msg) => {
      capturedEvents.push(msg);
    });
  });

  afterEach(() => {
    unsubscribe?.();
    unsubscribe = null;
    clearAll();
    vi.restoreAllMocks();
  });

  it('resolves targetType admins only to active admin users and keeps all residents-only', async () => {
    const activeAdmin = await seedUser('admin', true);
    const inactiveAdmin = await seedUser('admin', false);
    const activeTenant = await seedUser('tenant', true);
    const activeGuardian = await seedUser('guardian', true);

    const adminAlert = await createNotification({
      targetType: 'admins',
      title: 'System Alert Test',
      body: 'Admin-only alert body',
      type: 'system_alert',
      sendPush: false,
    });

    const adminRecipients = adminAlert.recipientUserIds.map(String);
    expect(adminRecipients).toEqual([String(activeAdmin._id)]);
    expect(adminRecipients).not.toContain(String(inactiveAdmin._id));
    expect(adminRecipients).not.toContain(String(activeTenant._id));
    expect(adminRecipients).not.toContain(String(activeGuardian._id));

    const residentBroadcast = await createNotification({
      targetType: 'all',
      title: 'Resident Announcement',
      body: 'Residents-only body',
      type: 'announcement',
      sendPush: false,
    });

    const residentRecipients = residentBroadcast.recipientUserIds.map(String);
    expect(residentRecipients).toEqual([String(activeTenant._id)]);
    expect(residentRecipients).not.toContain(String(activeAdmin._id));
    expect(residentRecipients).not.toContain(String(activeGuardian._id));
  });

  it('returns 0 cleanly for missing electricity bill with no system_alert on clean invoice batch', async () => {
    await seedUser('admin', true);
    await seedTenantWithRoom(9000);

    const result = await runMonthlyInvoiceGenerationJob('cron', '2026-04');

    expect(result.generated).toBe(1);
    expect(result.skipped).toBe(0);
    expect(result.errors).toBe(0);
    expect(result.failedTenants).toHaveLength(0);
    expect(result.electricityWarnings).toHaveLength(0);

    const alerts = await Notification.find({ type: 'system_alert' } as DocMap).lean();
    expect(alerts).toHaveLength(0);

    const eventNames = capturedEvents.map((e) => e.event);
    expect(eventNames).toContain('job_completed');
    expect(eventNames).toContain('badges-update');
  });

  it('alerts active admins when generateSingleInvoice fails for a tenant', async () => {
    const activeAdmin = await seedUser('admin', true);
    const inactiveAdmin = await seedUser('admin', false);
    const tenantUser = await seedUser('tenant', true);

    // Tenant pointing to a non-existent room forces generateSingleInvoice to throw
    const brokenTenant = await tenantCreate({
      userId: tenantUser._id,
      roomId: new mongoose.Types.ObjectId(),
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8000,
      isActive: true,
    });

    const brokenTenantId = String(brokenTenant._id);
    const result = await runMonthlyInvoiceGenerationJob('cron', '2026-05');

    expect(result.generated).toBe(0);
    expect(result.errors).toBe(1);
    expect(result.failedTenants).toHaveLength(1);
    expect(result.failedTenants[0]?.tenantId).toBe(brokenTenantId);
    expect(result.failedTenants[0]?.reason).toContain('Room not found');

    const alerts = await Notification.find({ type: 'system_alert' } as DocMap).lean();
    expect(alerts).toHaveLength(1);
    const alert = alerts[0] as unknown as {
      targetType: string;
      body: string;
      recipientUserIds: unknown[];
    };
    expect(alert.targetType).toBe('admins');
    expect(alert.body).toContain(brokenTenantId);
    expect(alert.body).toContain('Room not found');
    expect(alert.recipientUserIds.map(String)).toEqual([String(activeAdmin._id)]);
    expect(alert.recipientUserIds.map(String)).not.toContain(String(inactiveAdmin._id));
    expect(alert.recipientUserIds.map(String)).not.toContain(String(tenantUser._id));

    const eventNames = capturedEvents.map((e) => e.event);
    expect(eventNames).toContain('job_completed');
    expect(eventNames).toContain('badges-update');
  });

  it('alerts active admins when calculateElectricityShare hits an unexpected error', async () => {
    const activeAdmin = await seedUser('admin', true);
    const { tenant } = await seedTenantWithRoom(9200);
    const tenantId = String(tenant._id);

    vi.spyOn(ElectricityBill, 'findOne').mockRejectedValueOnce(
      new Error('Simulated electricity DB timeout'),
    );

    const result = await runMonthlyInvoiceGenerationJob('http', '2026-06');

    expect(result.generated).toBe(1);
    expect(result.errors).toBe(0);
    expect(result.electricityWarnings).toHaveLength(1);
    expect(result.electricityWarnings[0]?.tenantId).toBe(tenantId);
    expect(result.electricityWarnings[0]?.reason).toContain('Simulated electricity DB timeout');

    const alerts = await Notification.find({ type: 'system_alert' } as DocMap).lean();
    expect(alerts).toHaveLength(1);
    const alert = alerts[0] as unknown as {
      targetType: string;
      body: string;
      recipientUserIds: unknown[];
    };
    expect(alert.targetType).toBe('admins');
    expect(alert.body).toContain(tenantId);
    expect(alert.body).toContain('Simulated electricity DB timeout');
    expect(alert.recipientUserIds.map(String)).toEqual([String(activeAdmin._id)]);
  });

  it('marks past-due payments/invoices overdue, alerts admins, and broadcasts SSE events', async () => {
    const activeAdmin = await seedUser('admin', true);
    const { tenant } = await seedTenantWithRoom(8000);
    const pastDue = new Date(Date.now() - 48 * 60 * 60 * 1000);

    const sentInvoice = await invoiceCreate({
      invoiceNumber: `INV-202602-${String(counter).padStart(3, '0')}`,
      tenantId: tenant._id,
      month: '2026-02',
      lineItems: [{ description: 'Room Rent', amount: 8000 }],
      rentAmount: 8000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 8000,
      status: 'sent',
      dueDate: pastDue,
    });

    const partialInvoice = await invoiceCreate({
      invoiceNumber: `INV-202601-${String(counter + 100).padStart(3, '0')}`,
      tenantId: tenant._id,
      month: '2026-01',
      lineItems: [{ description: 'Room Rent', amount: 8000 }],
      rentAmount: 8000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 8000,
      status: 'partial',
      dueDate: pastDue,
    });

    await paymentCreate({
      tenantId: tenant._id,
      invoiceId: sentInvoice._id,
      amount: 8000,
      type: 'rent',
      method: 'upi',
      status: 'pending',
      month: '2026-02',
      dueDate: pastDue,
    });

    const result = await runDailyOverdueCheckJob('cron');

    expect(result.paymentsOverdue).toBe(1);
    expect(result.invoicesOverdue).toBe(1);

    // Partial invoice must not be clobbered to overdue
    const refreshedPartial = await Invoice.findById(String(partialInvoice._id)).lean();
    expect((refreshedPartial as unknown as { status: string }).status).toBe('partial');

    const alerts = await Notification.find({ type: 'system_alert' } as DocMap).lean();
    expect(alerts).toHaveLength(1);
    expect(
      (alerts[0] as unknown as { recipientUserIds: unknown[] }).recipientUserIds.map(String),
    ).toEqual([String(activeAdmin._id)]);

    const eventNames = capturedEvents.map((e) => e.event);
    expect(eventNames).toContain('job_completed');
    expect(eventNames).toContain('badges-update');
  });

  it('releases expired washing machines and broadcasts SSE, but stays silent on zero-change runs', async () => {
    await seedUser('admin', true);

    // Zero-change run: no expired machines
    const emptyResult = await runWashingMachineTimerReleaseJob('cron');
    expect(emptyResult.releasedCount).toBe(0);
    expect(capturedEvents).toHaveLength(0);
    expect(await Notification.countDocuments({})).toBe(0);

    // Seed an expired in-use washing machine
    const floor = await floorCreate({
      floorNumber: 200 + counter,
      label: `Laundry Floor ${counter}`,
      totalRooms: 1,
    });
    await machineCreate({
      name: 'Washer 1',
      machineNumber: counter,
      floorId: floor._id,
      status: 'in_use',
      claimedAt: new Date(Date.now() - 60 * 60 * 1000),
      timerEndsAt: new Date(Date.now() - 60 * 1000),
    });

    const releaseResult = await runWashingMachineTimerReleaseJob('cron');
    expect(releaseResult.releasedCount).toBe(1);

    const eventNames = capturedEvents.map((e) => e.event);
    expect(eventNames).toContain('job_completed');
    expect(eventNames).toContain('badges-update');
    // Routine washing machine release should not emit noisy system_alert notifications
    expect(await Notification.countDocuments({ type: 'system_alert' } as DocMap)).toBe(0);
  });

  it('emits system_alert and job_failed SSE event when a job throws an unhandled error', async () => {
    const activeAdmin = await seedUser('admin', true);
    vi.spyOn(WashingMachine, 'updateMany').mockRejectedValueOnce(new Error('Mongo write failure'));

    await expect(runWashingMachineTimerReleaseJob('cron')).rejects.toThrow('Mongo write failure');

    const alerts = await Notification.find({ type: 'system_alert' } as DocMap).lean();
    expect(alerts).toHaveLength(1);
    const alert = alerts[0] as unknown as { body: string; recipientUserIds: unknown[] };
    expect(alert.body).toContain('release-washing-machines');
    expect(alert.body).toContain('Mongo write failure');
    expect(alert.recipientUserIds.map(String)).toEqual([String(activeAdmin._id)]);

    const eventNames = capturedEvents.map((e) => e.event);
    expect(eventNames).toContain('job_failed');
    expect(eventNames).toContain('badges-update');
  });

  it('does not crash or roll back completed job mutations if admin alert persistence fails', async () => {
    const { tenant } = await seedTenantWithRoom(7500);
    const pastDue = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const sentInvoice = await invoiceCreate({
      invoiceNumber: `INV-202602-${String(counter + 200).padStart(3, '0')}`,
      tenantId: tenant._id,
      month: '2026-02',
      lineItems: [{ description: 'Room Rent', amount: 7500 }],
      rentAmount: 7500,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 7500,
      status: 'sent',
      dueDate: pastDue,
    });

    vi.spyOn(Notification, 'create').mockRejectedValueOnce(new Error('Notification store offline'));

    const result = await runDailyOverdueCheckJob('cron');
    expect(result.invoicesOverdue).toBe(1);

    const updated = await Invoice.findById(String(sentInvoice._id)).lean();
    expect((updated as unknown as { status: string }).status).toBe('overdue');
  });

  it('delegates HTTP job routes to shared runner and returns structured JSON summaries', async () => {
    await seedUser('admin', true);
    await seedTenantWithRoom(8800);

    const app = new Hono();
    app.route('/jobs', jobRoutes);

    const res = await app.request('/jobs/generate-invoices', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      success: boolean;
      data: {
        generated: number;
        failedTenants: unknown[];
        electricityWarnings: unknown[];
      };
    };
    expect(json.success).toBe(true);
    expect(json.data.generated).toBe(1);
    expect(Array.isArray(json.data.failedTenants)).toBe(true);
    expect(Array.isArray(json.data.electricityWarnings)).toBe(true);

    // Also verify send-reminders and meal-prompts execute cleanly via shared runner
    const reminders = await runPaymentRemindersJob('http');
    expect(reminders.notificationsDispatched).toBeGreaterThanOrEqual(0);

    const meals = await runMealFeedbackPromptsJob('http');
    expect(meals.tenantsPromptedCount).toBe(1);
  });
});

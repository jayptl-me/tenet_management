/**
 * Transactional atomicity, rollback, concurrency, and side-effect deferral tests
 * for financial routes (payments, invoices, electricity distribution) and withTransaction.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import mongoose from 'mongoose';
import { Hono } from 'hono';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { AuditLog } from '../models/auditLog.js';
import { Notification } from '../models/notification.js';
import { withTransaction } from '../lib/transaction.js';
import { generateSingleInvoice } from '../services/invoice.service.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import paymentRoutes from '../routes/payments.js';
import invoiceRoutes from '../routes/invoices.js';
import electricityRoutes from '../routes/electricity.js';

type AnyDoc = Record<string, unknown>;

function buildTestApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/payments', paymentRoutes);
  api.route('/invoices', invoiceRoutes);
  api.route('/electricity', electricityRoutes);
  app.route('/', api);
  return app;
}

const app = buildTestApp();

async function req(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<{ status: number; json: AnyDoc }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: AnyDoc = {};
  try {
    json = JSON.parse(text) as AnyDoc;
  } catch {
    json = { rawText: text };
  }
  return { status: res.status, json };
}

let seedCounter = 0;

async function seedFixture(tenantCount = 1, rent = 10000) {
  seedCounter++;
  const tag = `${Date.now()}-${seedCounter}-${Math.random().toString(36).slice(2, 6)}`;

  const floor = await Floor.create({
    floorNumber: 100 + seedCounter,
    label: `Tx Floor ${tag}`,
    totalRooms: 1,
  });

  const room = await Room.create({
    roomNumber: `TX${seedCounter}${tag.slice(-3)}`,
    floorId: floor._id,
    sharingType: Math.max(2, tenantCount) as 1 | 2 | 3 | 4,
    monthlyRent: rent,
    beds: Room.generateBeds(Math.max(2, tenantCount)),
  });

  const adminUser = await User.create({
    name: 'Tx Admin',
    email: `tx-admin-${tag}@example.com`,
    phone: `+91900${String(1000000 + seedCounter)}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });

  const adminToken = await signAccessToken({
    sub: String(adminUser._id),
    role: 'admin',
    email: adminUser.email,
  });

  const tenants: Array<{
    user: Awaited<ReturnType<typeof User.create>>;
    tenant: Awaited<ReturnType<typeof Tenant.create>>;
  }> = [];

  for (let i = 0; i < tenantCount; i++) {
    const bedId = String.fromCharCode(65 + i);
    const user = await User.create({
      name: `Tx Tenant ${i + 1}`,
      email: `tx-tenant-${i}-${tag}@example.com`,
      phone: `+9191${String(seedCounter).padStart(2, '0')}${String(100000 + i)}`,
      passwordHash: 'dummyhash',
      role: 'tenant',
      isActive: true,
    });
    const tenant = await Tenant.create({
      userId: user._id,
      roomId: room._id,
      bedId,
      moveInDate: new Date('2026-01-01'),
      monthlyRent: rent,
      isActive: true,
    });
    tenants.push({ user, tenant });
  }

  return { floor, room, adminUser, adminToken, tenants };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Shared withTransaction helper', () => {
  it('commits on success and closes session in finally', async () => {
    const startSessionSpy = vi.spyOn(mongoose, 'startSession');
    let endSessionSpy: ReturnType<typeof vi.spyOn> | null = null;

    const result = await withTransaction(async (session) => {
      endSessionSpy = vi.spyOn(session, 'endSession');
      const [floor] = await Floor.create(
        [{ floorNumber: 501, label: 'Commit Floor', totalRooms: 1 }],
        { session },
      );
      return String(floor!._id);
    });

    expect(startSessionSpy).toHaveBeenCalledTimes(1);
    expect(endSessionSpy).not.toBeNull();
    expect(endSessionSpy!).toHaveBeenCalledTimes(1);

    const saved = await Floor.findById(result);
    expect(saved).not.toBeNull();
    expect(saved!.label).toBe('Commit Floor');
  });

  it('aborts and rolls back writes on error while still closing session', async () => {
    let endSessionSpy: ReturnType<typeof vi.spyOn> | null = null;

    await expect(
      withTransaction(async (session) => {
        endSessionSpy = vi.spyOn(session, 'endSession');
        await Floor.create([{ floorNumber: 502, label: 'Rollback Floor', totalRooms: 1 }], {
          session,
        });
        throw new Error('Simulated mid-transaction failure');
      }),
    ).rejects.toThrow('Simulated mid-transaction failure');

    expect(endSessionSpy).not.toBeNull();
    expect(endSessionSpy!).toHaveBeenCalledTimes(1);

    const count = await Floor.countDocuments({ label: 'Rollback Floor' });
    expect(count).toBe(0);
  });
});

describe('POST /payments/offline transactional atomicity', () => {
  it('commits partial offline payment, cancels duplicate pending row, creates residual pending, and updates invoice', async () => {
    const { adminToken, tenants } = await seedFixture(1, 10000);
    const tenantId = String(tenants[0]!.tenant._id);
    const invoice = await generateSingleInvoice({ tenantId, month: '2026-05' });

    // Seed a duplicate pending payment row so we verify cancellation in the same transaction
    const extraPending = await new Payment({
      tenantId: tenants[0]!.tenant._id,
      invoiceId: invoice._id,
      amount: 10000,
      type: 'rent',
      method: 'upi',
      status: 'pending',
      month: '2026-05',
      dueDate: invoice.dueDate,
    }).save();

    const res = await req('POST', '/api/v1/payments/offline', {
      token: adminToken,
      body: {
        tenantId,
        invoiceId: String(invoice._id),
        amount: 4000,
        method: 'cash',
        paidAt: '2026-05-03T10:00:00.000Z',
        notes: 'Partial cash',
      },
    });

    expect(res.status).toBe(201);
    expect(res.json.success).toBe(true);

    const refreshedInvoice = await Invoice.findById(invoice._id);
    expect(refreshedInvoice!.status).toBe('partial');

    const payments = await Payment.find({ invoiceId: invoice._id }).lean();
    const paid = payments.filter((p) => p.status === 'paid');
    const pending = payments.filter((p) => p.status === 'pending');
    const cancelled = payments.filter((p) => p.status === 'cancelled');

    expect(paid).toHaveLength(1);
    expect(paid[0]!.amount).toBe(4000);
    expect(pending).toHaveLength(1);
    expect(pending[0]!.amount).toBe(6000);
    expect(cancelled.some((p) => String(p._id) === String(extraPending._id))).toBe(true);
  });

  it('rolls back all Payment and Invoice writes when updateInvoicePaymentStatus fails mid-flow', async () => {
    const { adminToken, tenants } = await seedFixture(1, 10000);
    const tenantId = String(tenants[0]!.tenant._id);
    const invoice = await generateSingleInvoice({ tenantId, month: '2026-06' });

    const originalPending = await Payment.findOne({ invoiceId: invoice._id }).lean();
    expect(originalPending).not.toBeNull();

    // Inject a failure on the final Invoice status update inside updateInvoicePaymentStatus
    vi.spyOn(Invoice, 'findByIdAndUpdate').mockRejectedValueOnce(
      new Error('Simulated DB error on invoice status update'),
    );

    const res = await req('POST', '/api/v1/payments/offline', {
      token: adminToken,
      body: {
        tenantId,
        invoiceId: String(invoice._id),
        amount: 4000,
        method: 'cash',
        paidAt: '2026-06-03T10:00:00.000Z',
      },
    });

    expect(res.status).toBe(500);
    expect(res.json.success).toBe(false);

    // Zero partial commits: invoice still sent, only original pending row remains unchanged, no audit log
    const afterInvoice = await Invoice.findById(invoice._id).lean();
    expect(afterInvoice!.status).toBe('sent');

    const afterPayments = await Payment.find({ invoiceId: invoice._id }).lean();
    expect(afterPayments).toHaveLength(1);
    expect(String(afterPayments[0]!._id)).toBe(String(originalPending!._id));
    expect(afterPayments[0]!.status).toBe('pending');
    expect(afterPayments[0]!.amount).toBe(10000);

    const auditCount = await AuditLog.countDocuments({ resource: 'payment' });
    expect(auditCount).toBe(0);
  });
});

describe('PUT /invoices/:id and DELETE /invoices/:id transactional atomicity', () => {
  it('PUT /invoices/:id rolls back invoice edit when pending payment sync fails', async () => {
    const { adminToken, tenants } = await seedFixture(1, 9000);
    const tenantId = String(tenants[0]!.tenant._id);
    const invoice = await generateSingleInvoice({ tenantId, month: '2026-07' });

    const origPaymentSave = Payment.prototype.save;
    vi.spyOn(Payment.prototype, 'save').mockImplementationOnce(async function (this: unknown) {
      throw new Error('Simulated DB error syncing pending payment');
    });

    const res = await req('PUT', `/api/v1/invoices/${String(invoice._id)}`, {
      token: adminToken,
      body: { rentAmount: 12000 },
    });

    expect(res.status).toBe(500);
    expect(res.json.success).toBe(false);

    // Restore so subsequent reads work cleanly
    Payment.prototype.save = origPaymentSave;

    const afterInvoice = await Invoice.findById(invoice._id).lean();
    expect(afterInvoice!.rentAmount).toBe(9000);
    expect(afterInvoice!.totalAmount).toBe(9000);

    const afterPayment = await Payment.findOne({ invoiceId: invoice._id }).lean();
    expect(afterPayment!.amount).toBe(9000);

    const auditCount = await AuditLog.countDocuments({ resource: 'invoice', action: 'update' });
    expect(auditCount).toBe(0);
  });

  it('DELETE /invoices/:id rolls back payment deletion when invoice deletion fails', async () => {
    const { adminToken, tenants } = await seedFixture(1, 9000);
    const tenantId = String(tenants[0]!.tenant._id);
    const invoice = await generateSingleInvoice({ tenantId, month: '2026-08' });

    vi.spyOn(Invoice, 'findByIdAndDelete').mockRejectedValueOnce(
      new Error('Simulated DB error deleting invoice'),
    );

    const res = await req('DELETE', `/api/v1/invoices/${String(invoice._id)}`, {
      token: adminToken,
    });

    expect(res.status).toBe(500);
    expect(res.json.success).toBe(false);

    // Both invoice and its linked pending payment must remain intact
    const afterInvoice = await Invoice.findById(invoice._id).lean();
    expect(afterInvoice).not.toBeNull();

    const afterPayments = await Payment.find({ invoiceId: invoice._id }).lean();
    expect(afterPayments).toHaveLength(1);
    expect(afterPayments[0]!.status).toBe('pending');

    const auditCount = await AuditLog.countDocuments({ resource: 'invoice', action: 'delete' });
    expect(auditCount).toBe(0);
  });

  it('concurrent DELETE /invoices/:id and POST /payments/:id/verify preserves ledger invariants', async () => {
    for (let round = 0; round < 3; round++) {
      const { adminToken, tenants } = await seedFixture(1, 8500);
      const tenantId = String(tenants[0]!.tenant._id);
      const month = `2026-${String(9 + round).padStart(2, '0')}`;
      const invoice = await generateSingleInvoice({ tenantId, month });
      const pending = await Payment.findOne({ invoiceId: invoice._id }).lean();
      expect(pending).not.toBeNull();

      const [deleteRes, verifyRes] = await Promise.all([
        req('DELETE', `/api/v1/invoices/${String(invoice._id)}`, {
          token: adminToken,
        }),
        req('POST', `/api/v1/payments/${String(pending!._id)}/verify`, {
          token: adminToken,
          body: { approved: true, notes: 'Verified concurrently' },
        }),
      ]);

      const afterInvoice = await Invoice.findById(invoice._id).lean();
      const afterPayment = await Payment.findById(pending!._id).lean();

      if (verifyRes.status === 200) {
        // Payment became paid: delete MUST NOT have succeeded or removed the paid payment
        expect([409, 422]).toContain(deleteRes.status);
        expect(afterPayment).not.toBeNull();
        expect(afterPayment!.status).toBe('paid');
        expect(afterInvoice).not.toBeNull();
        expect(afterInvoice!.status).toBe('paid');
      } else {
        // Delete won first: invoice and payment both gone, verify returned 404
        expect(deleteRes.status).toBe(200);
        expect(verifyRes.status).toBe(404);
        expect(afterInvoice).toBeNull();
        expect(afterPayment).toBeNull();
      }
    }
  });
});

describe('POST /electricity/:id/distribute transactional atomicity and notification deferral', () => {
  it('commits bill status, invoice updates, new invoices, and dispatches notifications only after commit', async () => {
    const { room, adminToken, tenants } = await seedFixture(2, 8000);
    const tenant1Id = String(tenants[0]!.tenant._id);
    const tenant2Id = String(tenants[1]!.tenant._id);
    const month = '2026-04';

    // Tenant 1 already has an invoice; Tenant 2 does not (will be generated via generateSingleInvoice)
    const inv1 = await generateSingleInvoice({ tenantId: tenant1Id, month });

    const bill = await ElectricityBill.create({
      month,
      totalBillAmount: 1000,
      status: 'finalized',
      roomEntries: [
        {
          roomId: room._id,
          previousReading: 100,
          currentReading: 200,
          unitsConsumed: 100,
          ratePerUnit: 10,
          amount: 1000,
        },
      ],
    });

    const res = await req('POST', `/api/v1/electricity/${String(bill._id)}/distribute`, {
      token: adminToken,
    });

    expect(res.status).toBe(200);
    expect(res.json.success).toBe(true);
    const data = res.json.data as AnyDoc;
    expect(data.distributed).toBe(2);
    expect(data.updated).toBe(1);
    expect(data.created).toBe(1);
    expect(data.errors).toBe(0);
    expect(data.fullyDistributed).toBe(true);

    const afterBill = await ElectricityBill.findById(bill._id).lean();
    expect(afterBill!.status).toBe('distributed');

    const afterInv1 = await Invoice.findById(inv1._id).lean();
    expect(afterInv1!.electricityAmount).toBe(500);
    expect(afterInv1!.totalAmount).toBe(8500);

    const afterPay1 = await Payment.findOne({ invoiceId: inv1._id, status: 'pending' }).lean();
    expect(afterPay1!.amount).toBe(8500);

    const afterInv2 = await Invoice.findOne({ tenantId: tenant2Id, month }).lean();
    expect(afterInv2).not.toBeNull();
    expect(afterInv2!.electricityAmount).toBe(500);
    expect(afterInv2!.totalAmount).toBe(8500);

    const afterPay2 = await Payment.findOne({
      invoiceId: afterInv2!._id,
      status: 'pending',
    }).lean();
    expect(afterPay2!.amount).toBe(8500);

    // Give post-commit fire-and-forget notification promises a tick to persist
    await new Promise((resolve) => setTimeout(resolve, 100));
    const notifCount = await Notification.countDocuments({ type: 'electricity_bill' });
    expect(notifCount).toBe(2);
  });

  it('rolls back bill status, invoices, and payments and sends zero notifications on mid-flow failure', async () => {
    const { room, adminToken, tenants } = await seedFixture(2, 8000);
    const tenant1Id = String(tenants[0]!.tenant._id);
    const tenant2Id = String(tenants[1]!.tenant._id);
    const month = '2026-05';

    // Tenant 1 already has an invoice; Tenant 2 does not
    const inv1 = await generateSingleInvoice({ tenantId: tenant1Id, month });

    const bill = await ElectricityBill.create({
      month,
      totalBillAmount: 1000,
      status: 'finalized',
      roomEntries: [
        {
          roomId: room._id,
          previousReading: 100,
          currentReading: 200,
          unitsConsumed: 100,
          ratePerUnit: 10,
          amount: 1000,
        },
      ],
    });

    // Allow Tenant 1's invoice + payment saves to succeed, then fail on Tenant 2's payment save
    const origSave = Payment.prototype.save;
    let saveCalls = 0;
    vi.spyOn(Payment.prototype, 'save').mockImplementation(function (
      this: unknown,
      ...args: unknown[]
    ) {
      saveCalls++;
      if (saveCalls === 2) {
        return Promise.reject(new Error('Simulated mid-distribution DB failure'));
      }
      return (origSave as (...a: unknown[]) => Promise<unknown>).apply(this, args);
    });

    const res = await req('POST', `/api/v1/electricity/${String(bill._id)}/distribute`, {
      token: adminToken,
    });

    expect(res.status).toBe(500);
    expect(res.json.success).toBe(false);

    // Bill status must be rolled back to finalized
    const afterBill = await ElectricityBill.findById(bill._id).lean();
    expect(afterBill!.status).toBe('finalized');

    // Tenant 1's invoice and pending payment must be completely rolled back
    const afterInv1 = await Invoice.findById(inv1._id).lean();
    expect(afterInv1!.electricityAmount).toBe(0);
    expect(afterInv1!.totalAmount).toBe(8000);

    const afterPay1 = await Payment.findOne({ invoiceId: inv1._id, status: 'pending' }).lean();
    expect(afterPay1!.amount).toBe(8000);

    // Tenant 2 must have zero created invoice or payment
    const afterInv2 = await Invoice.findOne({ tenantId: tenant2Id, month }).lean();
    expect(afterInv2).toBeNull();
    const afterPay2 = await Payment.findOne({ tenantId: tenant2Id, month }).lean();
    expect(afterPay2).toBeNull();

    // Zero notifications dispatched when transaction aborts
    await new Promise((resolve) => setTimeout(resolve, 100));
    const notifCount = await Notification.countDocuments({ type: 'electricity_bill' });
    expect(notifCount).toBe(0);

    // Zero audit logs written when transaction aborts
    const auditCount = await AuditLog.countDocuments({ resource: 'electricity' });
    expect(auditCount).toBe(0);
  });
});

describe('Other payment mutation routes rollback on mid-flow failure', () => {
  it('POST /payments/:id/void rolls back payment status when invoice status update fails', async () => {
    const { adminToken, tenants } = await seedFixture(1, 7500);
    const tenantId = String(tenants[0]!.tenant._id);
    const invoice = await generateSingleInvoice({ tenantId, month: '2026-03' });
    const pending = await Payment.findOne({ invoiceId: invoice._id });
    pending!.status = 'paid';
    pending!.paidAt = new Date();
    await pending!.save();
    await Invoice.findByIdAndUpdate(invoice._id, { status: 'paid' });

    vi.spyOn(Invoice, 'findByIdAndUpdate').mockRejectedValueOnce(
      new Error('Simulated DB error on invoice status sync'),
    );

    const res = await req('POST', `/api/v1/payments/${String(pending!._id)}/void`, {
      token: adminToken,
      body: { notes: 'Reversal test' },
    });

    expect(res.status).toBe(500);
    const afterPayment = await Payment.findById(pending!._id).lean();
    expect(afterPayment!.status).toBe('paid');
    const afterInvoice = await Invoice.findById(invoice._id).lean();
    expect(afterInvoice!.status).toBe('paid');
  });

  it('DELETE /payments/:id rolls back payment deletion when invoice status update fails', async () => {
    const { adminToken, tenants } = await seedFixture(1, 7500);
    const tenantId = String(tenants[0]!.tenant._id);
    const invoice = await generateSingleInvoice({ tenantId, month: '2026-02' });
    const pending = await Payment.findOne({ invoiceId: invoice._id }).lean();

    vi.spyOn(Invoice, 'findByIdAndUpdate').mockRejectedValueOnce(
      new Error('Simulated DB error on invoice status sync'),
    );

    const res = await req('DELETE', `/api/v1/payments/${String(pending!._id)}`, {
      token: adminToken,
    });

    expect(res.status).toBe(500);
    const afterPayment = await Payment.findById(pending!._id).lean();
    expect(afterPayment).not.toBeNull();
    expect(afterPayment!.status).toBe('pending');
  });
});

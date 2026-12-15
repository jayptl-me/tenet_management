import { describe, it, expect, vi, afterEach } from 'vitest';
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
import { AuditLog } from '../models/auditLog.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import * as broadcastBadgesMod from '../lib/broadcast-badges.js';
import electricityRoutes from '../routes/electricity.js';

type AnyDoc = Record<string, unknown>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/electricity', electricityRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

async function req(
  method: string,
  path: string,
  token: string,
  body?: unknown,
): Promise<{ status: number; json: AnyDoc }> {
  const res = await app.request(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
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

async function seedAdmin() {
  const n = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const admin = await User.create({
    name: 'Batch Admin',
    email: `batch-admin-${n}@example.com`,
    phone: `+91988${String(Math.floor(1000000 + Math.random() * 8999999))}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });
  const token = await signAccessToken({
    sub: String(admin._id),
    role: 'admin',
    email: admin.email,
  });
  return { admin, token };
}

/**
 * Counts every MongoDB round trip executed through Mongoose (via mongoose debug
 * hook, which also captures `Model.collection.find` raw driver calls).
 * Excludes background DDL `createIndex` calls triggered by Mongoose autoIndex.
 */
function startRoundTripCounter() {
  const ops: string[] = [];
  const debugCallback = (collectionName: string, methodName: string) => {
    if (methodName === 'createIndex') return;
    ops.push(`${collectionName}.${methodName}`);
  };
  mongoose.set('debug', debugCallback);

  return {
    ops,
    stop() {
      mongoose.set('debug', false);
      return [...ops];
    },
  };
}

function collectPlanStages(plan: unknown, stages: string[] = []): string[] {
  if (!plan || typeof plan !== 'object') return stages;
  const obj = plan as Record<string, unknown>;
  if (typeof obj.stage === 'string') stages.push(obj.stage);
  if (obj.inputStage) collectPlanStages(obj.inputStage, stages);
  if (Array.isArray(obj.inputStages)) {
    for (const child of obj.inputStages) collectPlanStages(child, stages);
  }
  if (obj.winningPlan) collectPlanStages(obj.winningPlan, stages);
  if (obj.queryPlan) collectPlanStages(obj.queryPlan, stages);
  if (obj.queryPlanner) collectPlanStages(obj.queryPlanner, stages);
  return stages;
}

afterEach(() => {
  mongoose.set('debug', false);
  vi.restoreAllMocks();
});

describe('Electricity batch distribute & void performance and invariants', () => {
  it('distributes to 100 rooms / 300 tenants in <= 15 DB round trips and voids in <= 9 DB round trips', async () => {
    const { admin, token } = await seedAdmin();
    const month = '2026-07';

    const floors = await Floor.insertMany([
      { floorNumber: 101, label: 'Scale Floor 1', totalRooms: 50 },
      { floorNumber: 102, label: 'Scale Floor 2', totalRooms: 50 },
    ]);

    const roomDocs = Array.from({ length: 100 }, (_, i) => ({
      _id: new mongoose.Types.ObjectId(),
      roomNumber: `S${String(i + 1).padStart(3, '0')}`,
      floorId: floors[i < 50 ? 0 : 1]!._id,
      sharingType: 3,
      monthlyRent: 6000,
      beds: Room.generateBeds(3),
    }));
    await Room.insertMany(roomDocs);

    const userDocs: Array<Record<string, unknown>> = [];
    const tenantDocs: Array<Record<string, unknown>> = [];
    const invoiceDocs: Array<Record<string, unknown>> = [];
    const paymentDocs: Array<Record<string, unknown>> = [];
    const bedIds = ['A', 'B', 'C'];

    let tenantCounter = 0;
    for (let r = 0; r < 100; r++) {
      const room = roomDocs[r]!;
      for (let b = 0; b < 3; b++) {
        tenantCounter++;
        const userId = new mongoose.Types.ObjectId();
        const tenantId = new mongoose.Types.ObjectId();

        userDocs.push({
          _id: userId,
          name: `Resident ${tenantCounter}`,
          email: `res-${tenantCounter}@scale.test`,
          phone: `+9191${String(tenantCounter).padStart(8, '0')}`,
          passwordHash: 'dummyhash',
          role: 'tenant',
          isActive: true,
        });
        tenantDocs.push({
          _id: tenantId,
          userId,
          roomId: room._id,
          bedId: bedIds[b],
          moveInDate: new Date('2026-01-01'),
          monthlyRent: 6000,
          isActive: true,
        });

        // Pre-create invoices for the first 150 tenants (mixed batch: 150 existing + 150 new).
        if (tenantCounter <= 150) {
          const invoiceId = new mongoose.Types.ObjectId();
          invoiceDocs.push({
            _id: invoiceId,
            invoiceNumber: `INV-202607-${String(tenantCounter).padStart(3, '0')}`,
            tenantId,
            month,
            lineItems: [
              {
                description: `Room Rent - Room ${room.roomNumber} (3-sharing)`,
                amount: 6000,
                type: 'rent',
              },
            ],
            rentAmount: 6000,
            electricityAmount: 0,
            otherCharges: 0,
            totalAmount: 6000,
            outstandingBalance: 6000,
            status: 'sent',
            dueDate: new Date('2026-07-05T18:29:59.000Z'),
          });
          paymentDocs.push({
            tenantId,
            invoiceId,
            amount: 6000,
            type: 'rent',
            method: 'upi',
            status: 'pending',
            month,
            dueDate: new Date('2026-07-05T18:29:59.000Z'),
          });
        }
      }
    }

    await User.insertMany(userDocs);
    await Tenant.insertMany(tenantDocs);
    await Invoice.insertMany(invoiceDocs);
    await Payment.insertMany(paymentDocs);

    // Advance counter past the 150 pre-created invoices so newly generated ones don't collide.
    await mongoose.connection.collection('counters').insertOne({
      _id: 'invoice-202607' as unknown as mongoose.Types.ObjectId,
      seq: 150,
    });

    const bill = await ElectricityBill.create({
      month,
      totalBillAmount: 90000,
      status: 'finalized',
      roomEntries: roomDocs.map((room) => ({
        roomId: room._id,
        previousReading: 100,
        currentReading: 200,
        unitsConsumed: 100,
        ratePerUnit: 9,
        amount: 900,
      })),
    });

    // Spy on Notification.countDocuments to confirm broadcastBadgesUpdate runs once.
    const notifCountSpy = vi.spyOn(Notification, 'countDocuments');

    // Measure POST /electricity/:id/distribute
    const distCounter = startRoundTripCounter();
    const distRes = await req('POST', `/api/v1/electricity/${bill._id}/distribute`, token);
    const distOps = distCounter.stop();

    // Separate SSE fanout writes from core DB operations and filter out async badge-count queries.
    const distSseOps = distOps.filter((op) => op.startsWith('sseevents.'));
    const distSyncOps = distOps.filter(
      (op) =>
        !op.startsWith('sseevents.') &&
        op !== 'notifications.countDocuments' &&
        op !== 'complaints.countDocuments' &&
        op !== 'enquiries.countDocuments',
    );
    const distSseInsertMany = distSseOps.filter((op) => op === 'sseevents.insertMany');
    const distSseInsertOne = distSseOps.filter((op) => op === 'sseevents.insertOne');

    expect(distRes.status).toBe(200);
    expect(distRes.json.success).toBe(true);
    const distData = distRes.json.data as AnyDoc;
    expect(distData.distributed).toBe(300);
    expect(distData.updated).toBe(150);
    expect(distData.created).toBe(150);
    expect(distData.errors).toBe(0);
    expect(distData.fullyDistributed).toBe(true);
    // Budget (all O(1) in tenants/rooms): auth, claim, regional profile,
    // rooms+tenants+invoices+payments prefetch, invoice-number counter,
    // invoice+payment bulkWrite, recipient resolve, notifications insertMany
    // (12) + audit insert (1) + batched SSE fanout insertMany (1) + badges
    // fanout persist (1, async) = 15. At test birth (65f3ef68) distribute
    // counted 11 ops against a budget of 12 (1 slack), with no authGuard
    // DB lookup, regional read, or SSE fanout persistence; those features
    // added 4 counted ops since (auth, regional, SSE batch + badges
    // persists), absorbed as budget +3 (12 -> 15) after the original
    // slack. Any per-row write (e.g. one sseevents.insertOne per
    // notification = 464) still fails.
    expect(distSyncOps.length, `distSyncOps=${JSON.stringify(distSyncOps)}`).toBeLessThanOrEqual(
      15,
    );
    expect(
      distSseInsertMany.length,
      `distSseOps=${JSON.stringify(distSseOps)}`,
    ).toBeLessThanOrEqual(1);
    expect(distSseInsertOne.length, `distSseOps=${JSON.stringify(distSseOps)}`).toBeLessThanOrEqual(
      1,
    );
    expect(distSseOps.length, `distSseOps=${JSON.stringify(distSseOps)}`).toBe(
      distSseInsertMany.length + distSseInsertOne.length,
    );

    // Allow background badge broadcast to settle and confirm it ran once.
    await vi.waitFor(
      () => {
        expect(notifCountSpy).toHaveBeenCalledTimes(1);
      },
      { timeout: 5000 },
    );

    // Verify all 300 invoices have exact totals, electricityAmount=300, and synced payments.
    const allInvoices = await Invoice.find({ month }).lean();
    expect(allInvoices).toHaveLength(300);
    for (const inv of allInvoices) {
      expect(inv.electricityAmount).toBe(300);
      expect(inv.totalAmount).toBe(6300);
      expect(inv.outstandingBalance).toBe(6300);
      expect(String(inv.electricityBillId)).toBe(String(bill._id));
    }

    const allPayments = await Payment.find({ month, status: 'pending' }).lean();
    expect(allPayments).toHaveLength(300);
    for (const pay of allPayments) {
      expect(pay.amount).toBe(6300);
    }

    // Verify audit log written
    const distAudit = await AuditLog.findOne({
      resource: 'electricity',
      resourceId: String(bill._id),
    }).lean();
    expect(distAudit).toBeTruthy();
    expect((distAudit?.details as AnyDoc)?.distributed).toBe(300);

    // Reset spy before void
    notifCountSpy.mockClear();

    // Measure POST /electricity/:id/void
    const voidCounter = startRoundTripCounter();
    const voidRes = await req('POST', `/api/v1/electricity/${bill._id}/void`, token, {
      notes: 'Reversing scale test bill',
    });
    const voidOps = voidCounter.stop();

    // Separate SSE fanout writes from core DB operations; background reversal notifications & badge broadcast run asynchronously after void response.
    const voidSseOps = voidOps.filter((op) => op.startsWith('sseevents.'));
    const voidSyncOps = voidOps.filter(
      (op) =>
        !op.startsWith('sseevents.') &&
        op !== 'appconfigs.findOne' &&
        op !== 'users.find' &&
        op !== 'notifications.insertMany' &&
        op !== 'notifications.countDocuments' &&
        op !== 'complaints.countDocuments' &&
        op !== 'enquiries.countDocuments',
    );
    const voidSseInsertMany = voidSseOps.filter((op) => op === 'sseevents.insertMany');
    const voidSseInsertOne = voidSseOps.filter((op) => op === 'sseevents.insertOne');

    expect(voidRes.status).toBe(200);
    expect(voidRes.json.success).toBe(true);
    expect((voidRes.json.data as AnyDoc).reversedInvoices).toBe(300);
    // Void is likewise all O(1): auth, bill read, invoices+tenants+payments
    // prefetch, invoice+payment bulkWrite, bill save, audit = 9. The
    // original 8 predated the authGuard isActive lookup (background
    // notification ops above stay filtered out).
    expect(voidSyncOps.length, `voidSyncOps=${JSON.stringify(voidSyncOps)}`).toBeLessThanOrEqual(9);
    expect(
      voidSseInsertMany.length,
      `voidSseOps=${JSON.stringify(voidSseOps)}`,
    ).toBeLessThanOrEqual(1);
    expect(voidSseInsertOne.length, `voidSseOps=${JSON.stringify(voidSseOps)}`).toBeLessThanOrEqual(
      1,
    );
    expect(voidSseOps.length, `voidSseOps=${JSON.stringify(voidSseOps)}`).toBe(
      voidSseInsertMany.length + voidSseInsertOne.length,
    );

    // Wait for background reversal notifications + single badge broadcast to complete.
    await vi.waitFor(
      () => {
        expect(notifCountSpy).toHaveBeenCalledTimes(1);
      },
      { timeout: 5000 },
    );

    const reversedInvoices = await Invoice.find({ month }).lean();
    for (const inv of reversedInvoices) {
      expect(inv.electricityAmount).toBe(0);
      expect(inv.totalAmount).toBe(6000);
      expect(inv.outstandingBalance).toBe(6000);
      expect(inv.lineItems.some((li) => li.type === 'electricity')).toBe(false);
    }

    const reversedPayments = await Payment.find({ month, status: 'pending' }).lean();
    expect(reversedPayments).toHaveLength(300);
    for (const pay of reversedPayments) {
      expect(pay.amount).toBe(6000);
    }

    const reversalNotifs = await Notification.find({
      type: 'electricity_bill',
      title: { $regex: /reversed/i },
    }).lean();
    expect(reversalNotifs).toHaveLength(300);

    // Ensure admin user wasn't leaked as unused
    expect(admin._id).toBeTruthy();
  }, 30_000);

  it('preserves skipped entries, paid-without-electricity residual, excess open payment cancellation, and legacy hex-string invoiceId matching', async () => {
    const { token } = await seedAdmin();
    const month = '2026-08';

    const floor = await Floor.create({ floorNumber: 201, label: 'Edge Floor', totalRooms: 4 });
    const rooms = await Room.insertMany([
      {
        roomNumber: 'E1',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 5000,
        beds: Room.generateBeds(2),
      },
      {
        roomNumber: 'E2',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 5000,
        beds: Room.generateBeds(2),
      },
      {
        roomNumber: 'E3',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 5000,
        beds: Room.generateBeds(2),
      },
      {
        roomNumber: 'E4',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 5000,
        beds: Room.generateBeds(2),
      },
    ]);

    const users = await User.insertMany(
      [1, 2, 3, 4].map((i) => ({
        name: `Edge Resident ${i}`,
        email: `edge-${i}@example.com`,
        phone: `+91920000000${i}`,
        passwordHash: 'dummyhash',
        role: 'tenant',
        isActive: true,
      })),
    );

    const tenants = await Tenant.insertMany(
      rooms.map((room, i) => ({
        userId: users[i]!._id,
        roomId: room._id,
        bedId: 'A',
        moveInDate: new Date('2026-01-01'),
        monthlyRent: 5000,
        isActive: true,
      })),
    );

    // Tenant 0: cancelled invoice -> must be skipped (INVOICE_CANCELLED)
    const cancelledInv = await Invoice.create({
      invoiceNumber: 'INV-202608-001',
      tenantId: tenants[0]!._id,
      month,
      lineItems: [{ description: 'Rent', amount: 5000, type: 'rent' }],
      rentAmount: 5000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 5000,
      status: 'cancelled',
      dueDate: new Date('2026-08-05'),
    });

    // Tenant 1: paid invoice that ALREADY has electricity -> must be skipped (ALREADY_PAID_WITH_ELECTRICITY)
    const paidWithElecInv = await Invoice.create({
      invoiceNumber: 'INV-202608-002',
      tenantId: tenants[1]!._id,
      month,
      lineItems: [
        { description: 'Rent', amount: 5000, type: 'rent' },
        { description: 'Electricity', amount: 200, type: 'electricity' },
      ],
      rentAmount: 5000,
      electricityAmount: 200,
      otherCharges: 0,
      totalAmount: 5200,
      outstandingBalance: 0,
      status: 'paid',
      dueDate: new Date('2026-08-05'),
    });

    // Tenant 2: paid invoice WITHOUT electricity, with legacy hex-string invoiceId on paid payment
    // -> must add electricity (400), create residual pending payment (400), transition to partial!
    const paidNoElecInv = await Invoice.create({
      invoiceNumber: 'INV-202608-003',
      tenantId: tenants[2]!._id,
      month,
      lineItems: [{ description: 'Rent', amount: 5000, type: 'rent' }],
      rentAmount: 5000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 5000,
      outstandingBalance: 0,
      status: 'paid',
      dueDate: new Date('2026-08-05'),
    });
    // Insert paid payment with legacy plain hex-string invoiceId directly via raw driver.
    await Payment.collection.insertOne({
      tenantId: tenants[2]!._id,
      invoiceId: String(paidNoElecInv._id),
      amount: 5000,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month,
      dueDate: new Date('2026-08-05'),
      paidAt: new Date('2026-08-02'),
      createdAt: new Date('2026-08-01'),
      updatedAt: new Date('2026-08-02'),
    });

    // Tenant 3: sent invoice with TWO duplicate open pending payments -> first updated to 5400, second cancelled
    const dupInv = await Invoice.create({
      invoiceNumber: 'INV-202608-004',
      tenantId: tenants[3]!._id,
      month,
      lineItems: [{ description: 'Rent', amount: 5000, type: 'rent' }],
      rentAmount: 5000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 5000,
      outstandingBalance: 5000,
      status: 'sent',
      dueDate: new Date('2026-08-05'),
    });
    const firstPending = await Payment.create({
      tenantId: tenants[3]!._id,
      invoiceId: dupInv._id,
      amount: 5000,
      type: 'rent',
      method: 'upi',
      status: 'pending',
      month,
      dueDate: new Date('2026-08-05'),
      createdAt: new Date('2026-08-01T00:00:00Z'),
    });
    const secondPending = await Payment.create({
      tenantId: tenants[3]!._id,
      invoiceId: dupInv._id,
      amount: 5000,
      type: 'rent',
      method: 'upi',
      status: 'pending',
      month,
      dueDate: new Date('2026-08-05'),
      createdAt: new Date('2026-08-02T00:00:00Z'),
    });

    const bill = await ElectricityBill.create({
      month,
      totalBillAmount: 1600,
      status: 'finalized',
      roomEntries: rooms.map((room) => ({
        roomId: room._id,
        previousReading: 0,
        currentReading: 40,
        unitsConsumed: 40,
        ratePerUnit: 10,
        amount: 400,
      })),
    });

    const res = await req('POST', `/api/v1/electricity/${bill._id}/distribute`, token);
    expect(res.status).toBe(200);
    const data = res.json.data as AnyDoc;
    expect(data.distributed).toBe(2);
    expect(data.updated).toBe(2);
    expect(data.skippedCount).toBe(2);

    const skipped = data.skipped as Array<AnyDoc>;
    expect(skipped.map((s) => s.code).sort()).toEqual([
      'ALREADY_PAID_WITH_ELECTRICITY',
      'INVOICE_CANCELLED',
    ]);

    // Cancelled & paid-with-electricity untouched
    const reloadedCancelled = await Invoice.findById(cancelledInv._id).lean();
    expect(reloadedCancelled?.electricityAmount).toBe(0);
    const reloadedPaidWithElec = await Invoice.findById(paidWithElecInv._id).lean();
    expect(reloadedPaidWithElec?.electricityAmount).toBe(200);

    // Legacy hex-string paid invoice: total=5400, paid=5000 -> residual=400, status=partial
    const reloadedPaidNoElec = await Invoice.findById(paidNoElecInv._id).lean();
    expect(reloadedPaidNoElec?.totalAmount).toBe(5400);
    expect(reloadedPaidNoElec?.outstandingBalance).toBe(400);
    expect(reloadedPaidNoElec?.status).toBe('partial');

    const residualPayments = await Payment.find({
      invoiceId: paidNoElecInv._id,
      status: 'pending',
    }).lean();
    expect(residualPayments).toHaveLength(1);
    expect(residualPayments[0]?.amount).toBe(400);

    // Duplicate open payment: first updated to 5400, second cancelled
    const reloadedFirst = await Payment.findById(firstPending._id).lean();
    const reloadedSecond = await Payment.findById(secondPending._id).lean();
    expect(reloadedFirst?.status).toBe('pending');
    expect(reloadedFirst?.amount).toBe(5400);
    expect(reloadedSecond?.status).toBe('cancelled');

    // Voiding must be blocked (409 BILL_HAS_SETTLED_CHARGES) because paidNoElecInv is partial
    const voidBlocked = await req('POST', `/api/v1/electricity/${bill._id}/void`, token, {});
    expect(voidBlocked.status).toBe(409);
    expect((voidBlocked.json.error as AnyDoc).code).toBe('BILL_HAS_SETTLED_CHARGES');
  });

  it('rolls back to finalized on distributed === 0 (409) and on per-tenant validation error (fullyDistributed: false)', async () => {
    const { token } = await seedAdmin();
    const month = '2026-09';

    const floor = await Floor.create({ floorNumber: 301, label: 'Rollback Floor', totalRooms: 2 });
    const [roomA, roomB] = await Room.insertMany([
      {
        roomNumber: 'RB1',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 5000,
        beds: Room.generateBeds(2),
      },
      {
        roomNumber: 'RB2',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 5000,
        beds: Room.generateBeds(2),
      },
    ]);

    const [userA, userB] = await User.insertMany([
      {
        name: 'RB A',
        email: 'rba@example.com',
        phone: '+919300000001',
        passwordHash: 'dummyhash',
        role: 'tenant',
        isActive: true,
      },
      {
        name: 'RB B',
        email: 'rbb@example.com',
        phone: '+919300000002',
        passwordHash: 'dummyhash',
        role: 'tenant',
        isActive: true,
      },
    ]);

    const [tenantA, tenantB] = await Tenant.insertMany([
      {
        userId: userA!._id,
        roomId: roomA!._id,
        bedId: 'A',
        moveInDate: new Date('2026-01-01'),
        monthlyRent: 5000,
        isActive: true,
      },
      {
        userId: userB!._id,
        roomId: roomB!._id,
        bedId: 'A',
        moveInDate: new Date('2026-01-01'),
        monthlyRent: 5000,
        isActive: true,
      },
    ]);
    // Force legacy/zero rent on tenantB so totalAmount <= 0 triggers InvoiceValidationError.
    await Tenant.collection.updateOne({ _id: tenantB!._id }, { $set: { monthlyRent: 0 } });

    // Case 1: distributed === 0 (cancelled invoice only) -> HTTP 409 and bill rolled back to finalized
    await Invoice.create({
      invoiceNumber: 'INV-202609-001',
      tenantId: tenantA!._id,
      month,
      lineItems: [{ description: 'Rent', amount: 5000, type: 'rent' }],
      rentAmount: 5000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 5000,
      status: 'cancelled',
      dueDate: new Date('2026-09-05'),
    });

    const zeroBill = await ElectricityBill.create({
      month,
      totalBillAmount: 500,
      status: 'finalized',
      roomEntries: [
        {
          roomId: roomA!._id,
          previousReading: 0,
          currentReading: 50,
          unitsConsumed: 50,
          ratePerUnit: 10,
          amount: 500,
        },
      ],
    });

    const zeroRes = await req('POST', `/api/v1/electricity/${zeroBill._id}/distribute`, token);
    expect(zeroRes.status).toBe(409);
    expect((zeroRes.json.error as AnyDoc).code).toBe('DISTRIBUTION_CHARGED_NOBODY');
    const reloadedZeroBill = await ElectricityBill.findById(zeroBill._id).lean();
    expect(reloadedZeroBill?.status).toBe('finalized');

    // Case 2: per-tenant validation error on tenantB while tenantA succeeds (month 2026-10)
    const partialBill = await ElectricityBill.create({
      month: '2026-10',
      totalBillAmount: 500,
      status: 'finalized',
      roomEntries: [
        {
          roomId: roomA!._id,
          previousReading: 0,
          currentReading: 50,
          unitsConsumed: 50,
          ratePerUnit: 10,
          amount: 500,
        },
        {
          roomId: roomB!._id,
          previousReading: 0,
          currentReading: 0,
          unitsConsumed: 0,
          ratePerUnit: 10,
          amount: 0,
        },
      ],
    });

    const partialRes = await req(
      'POST',
      `/api/v1/electricity/${partialBill._id}/distribute`,
      token,
    );
    expect(partialRes.status).toBe(200);
    const partialData = partialRes.json.data as AnyDoc;
    expect(partialData.distributed).toBe(1);
    expect(partialData.errors).toBe(1);
    expect(partialData.fullyDistributed).toBe(false);
    const reloadedPartialBill = await ElectricityBill.findById(partialBill._id).lean();
    expect(reloadedPartialBill?.status).toBe('finalized');
    expect(tenantB._id).toBeTruthy();
  });

  it('coalesces concurrent broadcastBadgesUpdate calls via single-flight trailing-edge guard', async () => {
    let resolveFirst!: () => void;
    let callCount = 0;
    const origCount = Notification.countDocuments.bind(Notification);

    const spy = vi.spyOn(Notification, 'countDocuments').mockImplementation((...args) => {
      callCount++;
      if (callCount === 1) {
        return new Promise((resolve) => {
          resolveFirst = () => {
            void origCount(...args).then(resolve);
          };
        }) as unknown as ReturnType<typeof Notification.countDocuments>;
      }
      return origCount(...args);
    });

    // Fire 10 overlapping broadcastBadgesUpdate calls concurrently.
    const promises = Array.from({ length: 10 }, () => broadcastBadgesMod.broadcastBadgesUpdate());
    await new Promise((r) => setTimeout(r, 10));
    resolveFirst();
    await Promise.all(promises);

    // 1 active pass + at most 1 trailing-edge follow-up pass = 2 total (not 10).
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('uses the new partial index on Notification for getBadgeCounts query (IXSCAN)', async () => {
    await Notification.syncIndexes();

    const userId = new mongoose.Types.ObjectId();
    await Notification.create({
      targetType: 'individual',
      targetIds: [String(userId)],
      title: 'Index Check',
      body: 'Verifying partial index scan',
      type: 'electricity_bill',
      recipientUserIds: [userId],
      unreadBy: [userId],
      isArchived: false,
    });

    const explain = await Notification.collection
      .find({ 'unreadBy.0': { $exists: true }, isArchived: { $ne: true } })
      .explain('executionStats');

    const stages = collectPlanStages(explain);
    expect(stages).toContain('IXSCAN');
    expect(stages).not.toContain('COLLSCAN');
  });
});

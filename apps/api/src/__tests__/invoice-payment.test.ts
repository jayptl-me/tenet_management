/**
 * Invoice + payment happy path (finance critical flow).
 *
 * Drives the real generateSingleInvoice service entry (creates invoice + pending
 * payment), then the production updateInvoicePaymentStatus helper after marking
 * the pending payment paid — same status derivation used by offline/verify routes.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import invoiceRoutes from '../routes/invoices.js';
import { generateSingleInvoice } from '../services/invoice.service.js';
import { updateInvoicePaymentStatus } from '../services/payment-status.service.js';
import { getPaymentsMonthSummary } from '../routes/payments.js';

type AnyDoc = Record<string, unknown>;

const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

async function seedActiveTenant(rent = 9000) {
  const n = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const floor = await floorCreate({
    floorNumber: 40 + (Date.now() % 50),
    label: `Finance Floor ${n}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    roomNumber: `F${n.slice(-6)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: rent,
    beds: Room.generateBeds(2),
  });
  const user = await userCreate({
    name: 'Finance Tenant',
    email: `fin-${n}@example.com`,
    phone: `+91988${String(Date.now()).slice(-7)}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: rent,
    isActive: true,
  });
  const fullRoom = await Room.findById(room._id as string);
  if (!fullRoom) throw new Error('room seed failed');
  const bed = fullRoom.beds.find((b) => b.bedId === 'A');
  if (bed) {
    bed.isOccupied = true;
    bed.tenantId = tenant._id as unknown as mongoose.Schema.Types.ObjectId;
  }
  fullRoom.occupancyCount = 1;
  await fullRoom.save();

  const fullTenant = await Tenant.findById(tenant._id as string);
  if (!fullTenant) throw new Error('tenant seed failed');
  return { tenant: fullTenant, rent };
}

describe('Invoice-Payment happy path', () => {
  it('generateSingleInvoice creates invoice+pending payment; full pay marks invoice paid', async () => {
    const { tenant, rent } = await seedActiveTenant(9500);
    const month = '2026-03';

    const invoice = await generateSingleInvoice({
      tenantId: String(tenant._id),
      month,
    });

    expect(invoice).toBeTruthy();
    expect(invoice.status).toBe('sent');
    expect(invoice.month).toBe(month);
    expect(invoice.rentAmount).toBe(rent);
    // pre-save recomputes total from rent + electricity + other
    const reloaded = await Invoice.findById(invoice._id);
    expect(reloaded).toBeTruthy();
    expect((reloaded!.totalAmount as number) >= rent).toBe(true);

    const pending = await Payment.findOne({
      invoiceId: String(invoice._id),
      status: 'pending',
    } as Record<string, unknown>);
    expect(pending).toBeTruthy();
    expect(pending!.tenantId.toString()).toBe(String(tenant._id));
    expect(pending!.amount).toBe(reloaded!.totalAmount);

    // Mirror offline/verify success: mark pending payment paid, recompute invoice
    pending!.status = 'paid';
    pending!.paidAt = new Date();
    pending!.method = 'cash';
    await pending!.save();

    await updateInvoicePaymentStatus(String(invoice._id));

    const paidInvoice = await Invoice.findById(invoice._id);
    expect(paidInvoice!.status).toBe('paid');

    const paidPayment = await Payment.findById(pending!._id);
    expect(paidPayment!.status).toBe('paid');
    expect(paidPayment!.paidAt).toBeTruthy();
  });

  it('partial payment leaves invoice partial', async () => {
    const { tenant, rent } = await seedActiveTenant(10000);
    const month = '2026-04';

    const invoice = await generateSingleInvoice({
      tenantId: String(tenant._id),
      month,
    });
    const reloaded = await Invoice.findById(invoice._id);
    const total = reloaded!.totalAmount as number;
    expect(total).toBe(rent);

    const pending = await Payment.findOne({
      invoiceId: String(invoice._id),
      status: 'pending',
    } as Record<string, unknown>);
    expect(pending).toBeTruthy();

    pending!.amount = Math.floor(total / 2);
    pending!.status = 'paid';
    pending!.paidAt = new Date();
    await pending!.save();

    await updateInvoicePaymentStatus(String(invoice._id));

    const partial = await Invoice.findById(invoice._id);
    expect(partial!.status).toBe('partial');
  });

  it('getPaymentsMonthSummary aggregates via bound Payment.aggregate (summary path)', async () => {
    const { tenant, rent } = await seedActiveTenant(8000);
    // Use current calendar month so summary $match hits the seeded rows
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const invoice = await generateSingleInvoice({
      tenantId: String(tenant._id),
      month,
    });
    const reloaded = await Invoice.findById(invoice._id);
    const total = reloaded!.totalAmount as number;
    expect(total).toBe(rent);

    // Before pay: expected includes pending, collected is 0
    const before = await getPaymentsMonthSummary(month);
    expect(before.month).toBe(month);
    expect(before.expected).toBeGreaterThanOrEqual(total);
    expect(before.collected).toBeGreaterThanOrEqual(0);

    const pending = await Payment.findOne({
      invoiceId: String(invoice._id),
      status: 'pending',
    } as Record<string, unknown>);
    expect(pending).toBeTruthy();
    pending!.status = 'paid';
    pending!.paidAt = new Date();
    await pending!.save();
    await updateInvoicePaymentStatus(String(invoice._id));

    const after = await getPaymentsMonthSummary(month);
    expect(after.collected).toBeGreaterThanOrEqual(total);
    expect(after.expected).toBeGreaterThanOrEqual(after.collected);
    expect(after.pending).toBe(after.expected - after.collected);
  });
});

interface ExplainStatsSummary {
  totalDocsExamined: number;
  indexNames: string[];
}

function extractExplainStats(explainOutput: unknown): ExplainStatsSummary {
  let totalDocsExamined = 0;
  const indexNames: string[] = [];

  function visit(node: unknown): void {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (typeof obj.totalDocsExamined === 'number') {
      totalDocsExamined = obj.totalDocsExamined;
    }
    if (obj.stage === 'IXSCAN' && typeof obj.indexName === 'string') {
      indexNames.push(obj.indexName);
    }
    for (const val of Object.values(obj)) {
      visit(val);
    }
  }

  visit(explainOutput);
  return { totalDocsExamined, indexNames };
}

function buildInvoicesApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  app.route('/invoices', invoiceRoutes);
  return app;
}

async function seedAdminToken(): Promise<string> {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const admin = await userCreate({
    name: 'Aging Admin',
    email: `aging-admin-${suffix}@example.com`,
    phone: `+91987${String(Date.now()).slice(-7)}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });
  return signAccessToken({ sub: String(admin._id), role: 'admin' });
}

describe('GET /invoices/aging', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns zeroed buckets and skips Payment.aggregate when zero open invoices exist', async () => {
    const app = buildInvoicesApp();
    const adminToken = await seedAdminToken();
    const { tenant } = await seedActiveTenant(9000);

    const paidInvoice = await Invoice.create({
      invoiceNumber: 'INV-202601-001',
      tenantId: tenant._id,
      month: '2026-01',
      rentAmount: 9000,
      totalAmount: 9000,
      dueDate: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
      status: 'paid',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: paidInvoice._id,
      amount: 9000,
      type: 'rent',
      method: 'cash',
      status: 'paid',
      month: '2026-01',
      dueDate: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
      paidAt: new Date(),
    });

    const aggregateSpy = vi.spyOn(Payment, 'aggregate');

    const res = await app.request('/invoices/aging', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      success: boolean;
      data: {
        buckets: Record<string, { count: number; amount: number }>;
        totalOutstanding: number;
      };
    };

    expect(body).toEqual({
      success: true,
      data: {
        buckets: {
          current: { count: 0, amount: 0 },
          days1_30: { count: 0, amount: 0 },
          days31_60: { count: 0, amount: 0 },
          days61_90: { count: 0, amount: 0 },
          days90Plus: { count: 0, amount: 0 },
        },
        totalOutstanding: 0,
      },
    });
    expect(aggregateSpy).not.toHaveBeenCalled();
  });

  it('scopes Payment.aggregate to open invoice ObjectIds and computes exact aging bucket totals', async () => {
    const app = buildInvoicesApp();
    const adminToken = await seedAdminToken();
    const { tenant } = await seedActiveTenant(10000);
    const dayMs = 24 * 60 * 60 * 1000;
    const now = Date.now();

    // Seed historical paid invoices + payments that should be excluded from aggregation
    const historicalMonths = ['2025-01', '2025-02', '2025-03', '2025-04'];
    const historicalIds: string[] = [];
    for (let i = 0; i < historicalMonths.length; i += 1) {
      const m = historicalMonths[i]!;
      const inv = await Invoice.create({
        invoiceNumber: `INV-20250${i + 1}-001`,
        tenantId: tenant._id,
        month: m,
        rentAmount: 10000,
        totalAmount: 10000,
        dueDate: new Date(now - 200 * dayMs),
        status: 'paid',
      });
      historicalIds.push(String(inv._id));
      await Payment.create({
        tenantId: tenant._id,
        invoiceId: inv._id,
        amount: 10000,
        type: 'rent',
        method: 'upi',
        status: 'paid',
        month: m,
        dueDate: new Date(now - 200 * dayMs),
        paidAt: new Date(now - 195 * dayMs),
      });
    }

    // Seed open invoices across all five aging buckets + a fully covered open invoice
    const invCurrent = await Invoice.create({
      invoiceNumber: 'INV-202612-001',
      tenantId: tenant._id,
      month: '2026-12',
      rentAmount: 5000,
      totalAmount: 5000,
      dueDate: new Date(now + 5 * dayMs),
      status: 'sent',
    });

    const inv1To30 = await Invoice.create({
      invoiceNumber: 'INV-202611-001',
      tenantId: tenant._id,
      month: '2026-11',
      rentAmount: 10000,
      totalAmount: 10000,
      dueDate: new Date(now - 10 * dayMs),
      status: 'partial',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: inv1To30._id,
      amount: 3500,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-11',
      dueDate: new Date(now - 10 * dayMs),
      paidAt: new Date(now - 5 * dayMs),
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: inv1To30._id,
      amount: 6500,
      type: 'rent',
      method: 'upi',
      status: 'pending',
      month: '2026-11',
      dueDate: new Date(now - 10 * dayMs),
    });

    const inv31To60 = await Invoice.create({
      invoiceNumber: 'INV-202610-001',
      tenantId: tenant._id,
      month: '2026-10',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date(now - 45 * dayMs),
      status: 'overdue',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: inv31To60._id,
      amount: 1500,
      type: 'rent',
      method: 'cash',
      status: 'paid',
      month: '2026-10',
      dueDate: new Date(now - 45 * dayMs),
      paidAt: new Date(now - 30 * dayMs),
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: inv31To60._id,
      amount: 500,
      type: 'rent',
      method: 'cash',
      status: 'paid',
      month: '2026-10',
      dueDate: new Date(now - 45 * dayMs),
      paidAt: new Date(now - 20 * dayMs),
    });

    const inv61To90 = await Invoice.create({
      invoiceNumber: 'INV-202609-001',
      tenantId: tenant._id,
      month: '2026-09',
      rentAmount: 7000,
      totalAmount: 7000,
      dueDate: new Date(now - 75 * dayMs),
      status: 'overdue',
    });

    const inv90Plus = await Invoice.create({
      invoiceNumber: 'INV-202607-001',
      tenantId: tenant._id,
      month: '2026-07',
      rentAmount: 9000,
      totalAmount: 9000,
      dueDate: new Date(now - 120 * dayMs),
      status: 'overdue',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: inv90Plus._id,
      amount: 2000,
      type: 'rent',
      method: 'bank_transfer',
      status: 'paid',
      month: '2026-07',
      dueDate: new Date(now - 120 * dayMs),
      paidAt: new Date(now - 100 * dayMs),
    });

    // Open invoice with zero remaining balance should be filtered out (balance <= 0.001)
    const invZeroBalance = await Invoice.create({
      invoiceNumber: 'INV-202608-001',
      tenantId: tenant._id,
      month: '2026-08',
      rentAmount: 4000,
      totalAmount: 4000,
      dueDate: new Date(now - 15 * dayMs),
      status: 'partial',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: invZeroBalance._id,
      amount: 4000,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-08',
      dueDate: new Date(now - 15 * dayMs),
      paidAt: new Date(now - 10 * dayMs),
    });

    const aggregateSpy = vi.spyOn(Payment, 'aggregate');

    const res = await app.request('/invoices/aging', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      success: boolean;
      data: {
        buckets: {
          current: { count: number; amount: number };
          days1_30: { count: number; amount: number };
          days31_60: { count: number; amount: number };
          days61_90: { count: number; amount: number };
          days90Plus: { count: number; amount: number };
        };
        totalOutstanding: number;
      };
    };

    expect(body).toEqual({
      success: true,
      data: {
        buckets: {
          current: { count: 1, amount: 5000 },
          days1_30: { count: 1, amount: 6500 },
          days31_60: { count: 1, amount: 6000 },
          days61_90: { count: 1, amount: 7000 },
          days90Plus: { count: 1, amount: 7000 },
        },
        totalOutstanding: 31500,
      },
    });

    expect(aggregateSpy).toHaveBeenCalledTimes(1);
    const pipeline = aggregateSpy.mock.calls[0]?.[0] as Array<Record<string, unknown>>;
    const matchStage = pipeline[0]?.$match as {
      status: string;
      invoiceId: { $in: unknown[] };
    };
    expect(matchStage.status).toBe('paid');
    const matchedIds = matchStage.invoiceId.$in;
    expect(matchedIds).toHaveLength(6);
    for (const id of matchedIds) {
      expect(id).toBeInstanceOf(mongoose.Types.ObjectId);
      expect(historicalIds).not.toContain(String(id));
    }
    const matchedIdStrings = new Set(matchedIds.map((id) => String(id)));
    for (const openInv of [invCurrent, inv1To30, inv31To60, inv61To90, inv90Plus, invZeroBalance]) {
      expect(matchedIdStrings.has(String(openInv._id))).toBe(true);
    }
  });

  it('uses IXSCAN on { status: 1, invoiceId: 1 } and reduces totalDocsExamined', async () => {
    await Payment.syncIndexes();
    const indexes = await Payment.collection.indexes();
    expect(
      indexes.some(
        (idx) =>
          idx.key &&
          (idx.key as Record<string, number>).status === 1 &&
          (idx.key as Record<string, number>).invoiceId === 1,
      ),
    ).toBe(true);

    const { tenant } = await seedActiveTenant(8000);
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    // Seed 30 historical paid payments across closed invoices
    const historicalPayments = [];
    for (let i = 0; i < 30; i += 1) {
      const year = 2022 + Math.floor(i / 12);
      const monthNum = String((i % 12) + 1).padStart(2, '0');
      const month = `${year}-${monthNum}`;
      const inv = await Invoice.create({
        invoiceNumber: `INV-${year}${monthNum}-${String(i + 1).padStart(3, '0')}`,
        tenantId: tenant._id,
        month,
        rentAmount: 8000,
        totalAmount: 8000,
        dueDate: new Date(now - 365 * dayMs),
        status: 'paid',
      });
      historicalPayments.push({
        tenantId: tenant._id,
        invoiceId: inv._id,
        amount: 8000,
        type: 'rent' as const,
        method: 'upi' as const,
        status: 'paid' as const,
        month,
        dueDate: new Date(now - 365 * dayMs),
        paidAt: new Date(now - 360 * dayMs),
      });
    }
    await Payment.insertMany(historicalPayments);

    // Seed 1 open partial invoice with 2 paid payments
    const openInvoice = await Invoice.create({
      invoiceNumber: 'INV-202612-099',
      tenantId: tenant._id,
      month: '2026-12',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date(now - 10 * dayMs),
      status: 'partial',
    });
    await Payment.insertMany([
      {
        tenantId: tenant._id,
        invoiceId: openInvoice._id,
        amount: 2500,
        type: 'rent',
        method: 'upi',
        status: 'paid',
        month: '2026-12',
        dueDate: new Date(now - 10 * dayMs),
        paidAt: new Date(now - 5 * dayMs),
      },
      {
        tenantId: tenant._id,
        invoiceId: openInvoice._id,
        amount: 1500,
        type: 'rent',
        method: 'cash',
        status: 'paid',
        month: '2026-12',
        dueDate: new Date(now - 10 * dayMs),
        paidAt: new Date(now - 2 * dayMs),
      },
    ]);

    const unscopedExplain = await Payment.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: '$invoiceId', total: { $sum: '$amount' } } },
    ]).explain('executionStats');

    const scopedExplain = await Payment.aggregate([
      { $match: { status: 'paid', invoiceId: { $in: [openInvoice._id] } } },
      { $group: { _id: '$invoiceId', total: { $sum: '$amount' } } },
    ]).explain('executionStats');

    const unscopedStats = extractExplainStats(unscopedExplain);
    const scopedStats = extractExplainStats(scopedExplain);

    expect(scopedStats.indexNames).toContain('status_1_invoiceId_1');
    expect(unscopedStats.totalDocsExamined).toBe(32);
    expect(scopedStats.totalDocsExamined).toBe(2);
    expect(scopedStats.totalDocsExamined).toBeLessThan(unscopedStats.totalDocsExamined);
  });
});

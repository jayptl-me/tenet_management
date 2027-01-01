/**
 * Admin list batch enrichment (?include=dues, ?include=wardDues,
 * ?include=linkedInvoices, ?include=occupantCounts).
 *
 * Verifies:
 *  1. Parity between buildDuesSummariesForTenants and buildDuesSummary (including
 *     partial payments, electricity pro-rating, pending payments, checked-out
 *     tenants, and null-balance preservation).
 *  2. Chunking over more than MAX_SETTLEMENT_IDS (500) unpaid invoices so
 *     invoices past 500 never silently turn into balance: null.
 *  3. Strict opt-in behavior across all four list routes (omitting `include`
 *     returns the exact legacy shape with zero extra summary queries).
 *  4. Constant O(1) summary MongoDB query counts regardless of page size N.
 */
import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import tenantRoutes, { buildDuesSummary, buildDuesSummariesForTenants } from '../routes/tenants.js';
import guardianRoutes from '../routes/guardians.js';
import electricityRoutes from '../routes/electricity.js';
import roomRoutes from '../routes/rooms.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/tenants', tenantRoutes);
  api.route('/guardians', guardianRoutes);
  api.route('/electricity', electricityRoutes);
  api.route('/rooms', roomRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

async function req(
  method: string,
  path: string,
  token: string,
): Promise<{ status: number; json: Json }> {
  const res = await app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  let json: Json;
  try {
    json = (await res.json()) as Json;
  } catch {
    json = { parseError: true };
  }
  return { status: res.status, json };
}

const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const guardianCreate = Guardian.create.bind(Guardian) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const paymentCreate = Payment.create.bind(Payment) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const billCreate = ElectricityBill.create.bind(ElectricityBill) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;

let seq = 0;
function next(): number {
  seq += 1;
  return seq;
}

function nextInvoiceNumber(month: string): string {
  const ym = month.replace('-', '');
  const n = next();
  return `INV-${ym}-${String(n).padStart(3, '0')}`;
}

async function seedAdmin(): Promise<string> {
  const n = next();
  const admin = await userCreate({
    name: `Batch Admin ${n}`,
    email: `batch-admin-${n}@example.com`,
    phone: `+9100${'10'}${String(String(20000000 + n).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });
  return signAccessToken({ sub: String(admin._id), role: 'admin' });
}

async function seedFloorAndRoom(label: string, sharingType: 2 | 3 | 4 = 4) {
  const n = next();
  const floor = await floorCreate({
    floorNumber: 50 + n,
    label: `Batch Floor ${label}-${n}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    roomNumber: `BR${String(10000 + n)}`,
    floorId: floor._id,
    sharingType,
    monthlyRent: 10000,
    beds: Room.generateBeds(sharingType),
    isActive: true,
  });
  return { floor, room };
}

async function seedTenantInRoom(
  roomId: unknown,
  label: string,
  opts: { isActive?: boolean; archivedAt?: Date | null; depositPaid?: number; bedId?: string } = {},
) {
  const n = next();
  const user = await userCreate({
    name: `Resident ${label} ${n}`,
    email: `batch-res-${label}-${n}@example.com`,
    phone: `+9100${'11'}${String(String(20000000 + n).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: opts.isActive ?? true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId,
    bedId: opts.bedId ?? 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 10000,
    depositPaid: opts.depositPaid ?? 15000,
    isActive: opts.isActive ?? true,
    archivedAt: opts.archivedAt ?? null,
  });
  return { user, tenant };
}

async function seedGuardianForTenant(tenantId: unknown, label: string) {
  const n = next();
  const gUser = await userCreate({
    name: `Guardian ${label} ${n}`,
    email: `batch-guard-${label}-${n}@example.com`,
    phone: `+9100${'12'}${String(String(20000000 + n).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'guardian',
    isActive: true,
  });
  const guardian = await guardianCreate({
    userId: gUser._id,
    tenantId,
    name: `Guardian ${label} ${n}`,
    phone: `+9100${'13'}${String(String(20000000 + n).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    email: `batch-guard-${label}-${n}@example.com`,
    relation: 'father',
    isEmergencyContact: true,
    isActive: true,
  });
  return guardian;
}

describe('Admin list batch enrichment', () => {
  it('buildDuesSummariesForTenants matches buildDuesSummary across active, unknown-balance, clear, and checked-out tenants', async () => {
    const { room } = await seedFloorAndRoom('parity', 4);

    const { tenant: activeOwing } = await seedTenantInRoom(room._id, 'owing', {
      isActive: true,
      depositPaid: 20000,
      bedId: 'A',
    });
    const { tenant: activeUnknown } = await seedTenantInRoom(room._id, 'unknown', {
      isActive: true,
      depositPaid: 10000,
      bedId: 'B',
    });
    const { tenant: activeClear } = await seedTenantInRoom(room._id, 'clear', {
      isActive: true,
      depositPaid: 12000,
      bedId: 'C',
    });
    const { tenant: checkedOut } = await seedTenantInRoom(room._id, 'out', {
      isActive: false,
      depositPaid: 0,
      bedId: 'D',
    });

    // Active owing tenant: 2 unpaid invoices (1 partial with electricity, 1 overdue) + 2 pending payments
    const inv1 = await invoiceCreate({
      invoiceNumber: nextInvoiceNumber('2026-08'),
      tenantId: activeOwing._id,
      month: '2026-08',
      rentAmount: 10000,
      electricityAmount: 1000,
      totalAmount: 11000,
      status: 'partial',
      dueDate: new Date('2026-08-05'),
      lineItems: [
        { description: 'Rent', amount: 10000, type: 'rent' },
        { description: 'Electricity', amount: 1000, type: 'electricity' },
      ],
    });
    await paymentCreate({
      tenantId: activeOwing._id,
      invoiceId: inv1._id,
      amount: 5500,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-08',
      dueDate: new Date('2026-08-05'),
      paidAt: new Date(),
    });
    const inv2 = await invoiceCreate({
      invoiceNumber: nextInvoiceNumber('2026-09'),
      tenantId: activeOwing._id,
      month: '2026-09',
      rentAmount: 10000,
      electricityAmount: 500,
      totalAmount: 10500,
      status: 'overdue',
      dueDate: new Date('2026-09-05'),
      lineItems: [
        { description: 'Rent', amount: 10000, type: 'rent' },
        { description: 'Electricity', amount: 500, type: 'electricity' },
      ],
    });
    await paymentCreate({
      tenantId: activeOwing._id,
      invoiceId: inv1._id,
      amount: 5500,
      type: 'rent',
      method: 'upi',
      status: 'pending',
      month: '2026-08',
      dueDate: new Date('2026-08-05'),
    });
    await paymentCreate({
      tenantId: activeOwing._id,
      invoiceId: inv2._id,
      amount: 10500,
      type: 'rent',
      method: 'upi',
      status: 'pending_verification',
      month: '2026-09',
      dueDate: new Date('2026-09-05'),
    });

    // Active tenant with null/missing totalAmount (unknown balance)
    const unknownInvId = new mongoose.Types.ObjectId();
    await Invoice.collection.insertOne({
      _id: unknownInvId,
      invoiceNumber: nextInvoiceNumber('2026-09'),
      tenantId: activeUnknown._id,
      month: '2026-09',
      status: 'sent',
      dueDate: new Date('2026-09-05'),
      lineItems: [],
    });

    // Checked-out tenant with a stale open invoice (D9: reported, labelled checkedOut)
    await invoiceCreate({
      invoiceNumber: nextInvoiceNumber('2026-07'),
      tenantId: checkedOut._id,
      month: '2026-07',
      rentAmount: 8000,
      totalAmount: 8000,
      status: 'overdue',
      dueDate: new Date('2026-07-05'),
      lineItems: [{ description: 'Rent', amount: 8000, type: 'rent' }],
    });

    const tenantDocs = (await Tenant.find({
      _id: { $in: [activeOwing._id, activeUnknown._id, activeClear._id, checkedOut._id] },
    }).lean()) as unknown as Array<Record<string, unknown>>;

    const batchMap = await buildDuesSummariesForTenants(tenantDocs);

    for (const doc of tenantDocs) {
      const expected = await buildDuesSummary(doc);
      const actual = batchMap.get(String(doc._id));
      expect(actual).toEqual(expected);
    }

    // Explicit sanity checks on unknown balance & checked out
    const unknownSummary = batchMap.get(String(activeUnknown._id))!;
    expect(unknownSummary.unknownBalanceInvoices).toBe(1);
    expect(unknownSummary.totalDue).toBe(0);
    expect(unknownSummary.unpaidInvoices[0]?.remaining).toBeNull();

    const owingSummary = batchMap.get(String(activeOwing._id))!;
    expect(owingSummary.totalDue).toBe(16000);
    expect(owingSummary.electricityDues).toBe(1000);
    expect(owingSummary.pendingPayments).toBe(2);

    const outSummary = batchMap.get(String(checkedOut._id))!;
    expect(outSummary.checkedOut).toBe(true);
    expect(outSummary.totalDue).toBe(8000);
    expect(outSummary.unpaidInvoices).toHaveLength(1);
  });

  it('chunks getInvoiceSettlements past MAX_SETTLEMENT_IDS (500) without producing null balances', async () => {
    const { room } = await seedFloorAndRoom('chunk500', 4);
    const { tenant: t1 } = await seedTenantInRoom(room._id, 'chunk1', {
      isActive: true,
      bedId: 'A',
    });
    const { tenant: t2 } = await seedTenantInRoom(room._id, 'chunk2', {
      isActive: true,
      bedId: 'B',
    });

    // 260 distinct months per tenant = 520 total unpaid invoices (> MAX_SETTLEMENT_IDS = 500)
    const perTenant = 260;
    const bulkInvoices = [];
    for (let i = 0; i < perTenant * 2; i += 1) {
      const isFirst = i < perTenant;
      const offset = isFirst ? i : i - perTenant;
      const year = 2000 + Math.floor(offset / 12);
      const monthNum = (offset % 12) + 1;
      const month = `${year}-${String(monthNum).padStart(2, '0')}`;
      bulkInvoices.push({
        _id: new mongoose.Types.ObjectId(),
        invoiceNumber: `INV-${year}${String(monthNum).padStart(2, '0')}-${String(next()).padStart(4, '0')}`,
        tenantId: isFirst ? t1._id : t2._id,
        month,
        rentAmount: 100,
        electricityAmount: 0,
        totalAmount: 100,
        status: 'sent',
        dueDate: new Date('2026-01-05'),
        lineItems: [{ description: 'Rent', amount: 100, type: 'rent' }],
      });
    }
    await Invoice.collection.insertMany(bulkInvoices);

    // Pay 40 towards the 515th invoice (strictly beyond MAX_SETTLEMENT_IDS = 500)
    const lateInvoice = bulkInvoices[514]!;
    await paymentCreate({
      tenantId: lateInvoice.tenantId,
      invoiceId: lateInvoice._id,
      amount: 40,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: lateInvoice.month,
      dueDate: lateInvoice.dueDate,
      paidAt: new Date(),
    });

    const tenantDocs = (await Tenant.find({
      _id: { $in: [t1._id, t2._id] },
    }).lean()) as unknown as Array<Record<string, unknown>>;

    const batchMap = await buildDuesSummariesForTenants(tenantDocs);
    const s1 = batchMap.get(String(t1._id))!;
    const s2 = batchMap.get(String(t2._id))!;

    expect(s1.unknownBalanceInvoices).toBe(0);
    expect(s2.unknownBalanceInvoices).toBe(0);
    expect(s1.totalDue).toBe(perTenant * 100);
    expect(s2.totalDue).toBe(perTenant * 100 - 40);

    const settledLate = s2.unpaidInvoices.find(
      (inv) => String(inv._id) === String(lateInvoice._id),
    );
    expect(settledLate).toBeDefined();
    expect(settledLate?.paidAmount).toBe(40);
    expect(settledLate?.remaining).toBe(60);
  });

  it('supports opt-in ?include=dues on GET /tenants and ?include=wardDues on GET /guardians', async () => {
    const token = await seedAdmin();
    const { room } = await seedFloorAndRoom('http-dues', 4);
    const { tenant: activeTenant } = await seedTenantInRoom(room._id, 'active', {
      isActive: true,
      bedId: 'A',
    });
    const { tenant: inactiveTenant } = await seedTenantInRoom(room._id, 'inactive', {
      isActive: false,
      bedId: 'B',
    });

    await invoiceCreate({
      invoiceNumber: nextInvoiceNumber('2026-10'),
      tenantId: activeTenant._id,
      month: '2026-10',
      rentAmount: 9000,
      electricityAmount: 600,
      totalAmount: 9600,
      status: 'sent',
      dueDate: new Date('2026-10-05'),
      lineItems: [
        { description: 'Rent', amount: 9000, type: 'rent' },
        { description: 'Electricity', amount: 600, type: 'electricity' },
      ],
    });

    await seedGuardianForTenant(activeTenant._id, 'g1');
    await seedGuardianForTenant(activeTenant._id, 'g2'); // shared ward
    await seedGuardianForTenant(inactiveTenant._id, 'g3');

    // Without include: exact existing shape (no dues / wardDues field)
    const plainTenants = await req('GET', '/api/v1/tenants?limit=50', token);
    expect(plainTenants.status).toBe(200);
    const plainTenantRows = plainTenants.json.data as Array<Record<string, unknown>>;
    expect(plainTenantRows.some((r) => 'dues' in r)).toBe(false);

    const plainGuardians = await req('GET', '/api/v1/guardians?limit=50', token);
    expect(plainGuardians.status).toBe(200);
    const plainGuardianRows = plainGuardians.json.data as Array<Record<string, unknown>>;
    expect(plainGuardianRows.some((r) => 'wardDues' in r)).toBe(false);

    // Reference single-record dues
    const activeDuesRes = await req(
      'GET',
      `/api/v1/tenants/${String(activeTenant._id)}/dues`,
      token,
    );
    const inactiveDuesRes = await req(
      'GET',
      `/api/v1/tenants/${String(inactiveTenant._id)}/dues`,
      token,
    );
    expect(activeDuesRes.status).toBe(200);
    expect(inactiveDuesRes.status).toBe(200);

    // With include=dues
    const enrichedTenants = await req('GET', '/api/v1/tenants?limit=50&include=dues', token);
    expect(enrichedTenants.status).toBe(200);
    const enrichedTenantRows = enrichedTenants.json.data as Array<Record<string, unknown>>;
    const activeRow = enrichedTenantRows.find((r) => String(r._id) === String(activeTenant._id));
    const inactiveRow = enrichedTenantRows.find(
      (r) => String(r._id) === String(inactiveTenant._id),
    );
    expect(activeRow?.dues).toEqual(activeDuesRes.json.data);
    expect(inactiveRow && 'dues' in inactiveRow).toBe(false);

    // With include=wardDues
    const enrichedGuardians = await req(
      'GET',
      '/api/v1/guardians?limit=50&include=wardDues',
      token,
    );
    expect(enrichedGuardians.status).toBe(200);
    const enrichedGuardianRows = enrichedGuardians.json.data as Array<Record<string, unknown>>;
    const gActiveRows = enrichedGuardianRows.filter(
      (r) => String(r.tenantId) === String(activeTenant._id),
    );
    expect(gActiveRows.length).toBeGreaterThanOrEqual(2);
    for (const gRow of gActiveRows) {
      expect(gRow.wardDues).toEqual(activeDuesRes.json.data);
    }
    const gInactiveRow = enrichedGuardianRows.find(
      (r) => String(r.tenantId) === String(inactiveTenant._id),
    );
    expect(gInactiveRow?.wardDues).toEqual(inactiveDuesRes.json.data);
  });

  it('supports opt-in ?include=linkedInvoices on GET /electricity with parity to GET /electricity/:id', async () => {
    const token = await seedAdmin();
    const { room } = await seedFloorAndRoom('elec', 2);
    const { tenant } = await seedTenantInRoom(room._id, 'elec-res', {
      isActive: true,
      bedId: 'A',
    });

    const distributedBill = await billCreate({
      month: '2026-06',
      totalBillAmount: 1600,
      computedRoomTotal: 1600,
      variance: 0,
      status: 'distributed',
      roomEntries: [
        {
          roomId: room._id,
          previousReading: 100,
          currentReading: 300,
          unitsConsumed: 200,
          ratePerUnit: 8,
          amount: 1600,
        },
      ],
    });
    const draftBill = await billCreate({
      month: '2026-07',
      totalBillAmount: 800,
      computedRoomTotal: 800,
      variance: 0,
      status: 'draft',
      roomEntries: [
        {
          roomId: room._id,
          previousReading: 300,
          currentReading: 400,
          unitsConsumed: 100,
          ratePerUnit: 8,
          amount: 800,
        },
      ],
    });

    await invoiceCreate({
      invoiceNumber: nextInvoiceNumber('2026-06'),
      tenantId: tenant._id,
      month: '2026-06',
      rentAmount: 10000,
      electricityAmount: 1600,
      electricityBillId: distributedBill._id,
      totalAmount: 11600,
      status: 'sent',
      dueDate: new Date('2026-06-05'),
      lineItems: [
        { description: 'Rent', amount: 10000, type: 'rent' },
        { description: 'Electricity', amount: 1600, type: 'electricity' },
      ],
    });

    // Without include: no linkedInvoices
    const plainRes = await req('GET', '/api/v1/electricity?limit=25', token);
    expect(plainRes.status).toBe(200);
    const plainRows = plainRes.json.data as Array<Record<string, unknown>>;
    expect(plainRows.some((b) => 'linkedInvoices' in b)).toBe(false);

    // Detail reference
    const detailRes = await req('GET', `/api/v1/electricity/${String(distributedBill._id)}`, token);
    expect(detailRes.status).toBe(200);
    const expectedLinked = (detailRes.json.data as Record<string, unknown>).linkedInvoices;

    // With include=linkedInvoices
    const enrichedRes = await req(
      'GET',
      '/api/v1/electricity?limit=25&include=linkedInvoices',
      token,
    );
    expect(enrichedRes.status).toBe(200);
    const enrichedRows = enrichedRes.json.data as Array<Record<string, unknown>>;
    const distRow = enrichedRows.find((b) => String(b._id) === String(distributedBill._id));
    const draftRow = enrichedRows.find((b) => String(b._id) === String(draftBill._id));

    expect(distRow?.linkedInvoices).toEqual(expectedLinked);
    expect(draftRow && 'linkedInvoices' in draftRow).toBe(false);
  });

  it('supports opt-in ?include=occupantCounts on GET /rooms counting only active non-archived tenants', async () => {
    const token = await seedAdmin();
    const { room: roomTwo } = await seedFloorAndRoom('occ2', 4);
    const { room: roomEmpty } = await seedFloorAndRoom('occ0', 2);

    // 2 active non-archived, 1 checked-out, 1 archived
    await seedTenantInRoom(roomTwo._id, 'a1', { isActive: true, archivedAt: null, bedId: 'A' });
    await seedTenantInRoom(roomTwo._id, 'a2', { isActive: true, archivedAt: null, bedId: 'B' });
    await seedTenantInRoom(roomTwo._id, 'inactive', {
      isActive: false,
      archivedAt: null,
      bedId: 'C',
    });
    await seedTenantInRoom(roomTwo._id, 'archived', {
      isActive: true,
      archivedAt: new Date(),
      bedId: 'D',
    });

    // Without include: activeOccupantCount omitted
    const plainRes = await req('GET', '/api/v1/rooms?limit=50&isActive=true', token);
    expect(plainRes.status).toBe(200);
    const plainRows = plainRes.json.data as Array<Record<string, unknown>>;
    expect(plainRows.some((r) => 'activeOccupantCount' in r)).toBe(false);

    // With include=occupantCounts
    const enrichedRes = await req(
      'GET',
      '/api/v1/rooms?limit=50&isActive=true&include=occupantCounts',
      token,
    );
    expect(enrichedRes.status).toBe(200);
    const enrichedRows = enrichedRes.json.data as Array<Record<string, unknown>>;
    const r2 = enrichedRows.find((r) => String(r._id) === String(roomTwo._id));
    const r0 = enrichedRows.find((r) => String(r._id) === String(roomEmpty._id));

    expect(r2?.activeOccupantCount).toBe(2);
    expect(r0?.activeOccupantCount).toBe(0);
  });

  it('keeps summary MongoDB queries constant O(1) for N rows across all four list endpoints', async () => {
    const token = await seedAdmin();
    const N = 12;
    for (let i = 0; i < N; i += 1) {
      const month = `2024-${String((i % 12) + 1).padStart(2, '0')}`;
      const { room } = await seedFloorAndRoom(`scale-${i}`, 2);
      const { tenant } = await seedTenantInRoom(room._id, `scale-${i}`, {
        isActive: true,
        bedId: 'A',
      });
      await seedGuardianForTenant(tenant._id, `scale-${i}`);
      const bill = await billCreate({
        month,
        totalBillAmount: 800,
        computedRoomTotal: 800,
        variance: 0,
        status: 'distributed',
        roomEntries: [
          {
            roomId: room._id,
            previousReading: 0,
            currentReading: 100,
            unitsConsumed: 100,
            ratePerUnit: 8,
            amount: 800,
          },
        ],
      });
      const inv = await invoiceCreate({
        invoiceNumber: nextInvoiceNumber(month),
        tenantId: tenant._id,
        month,
        rentAmount: 10000,
        electricityAmount: 800,
        electricityBillId: bill._id,
        totalAmount: 10800,
        status: 'sent',
        dueDate: new Date('2026-01-05'),
        lineItems: [{ description: 'Rent', amount: 10000, type: 'rent' }],
      });
      await paymentCreate({
        tenantId: tenant._id,
        invoiceId: inv._id,
        amount: 10800,
        type: 'rent',
        method: 'upi',
        status: 'pending',
        month,
        dueDate: new Date('2026-01-05'),
      });
    }

    const invoiceFindSpy = vi.spyOn(Invoice, 'find');
    const paymentAggSpy = vi.spyOn(Payment, 'aggregate');
    const tenantFindSpy = vi.spyOn(Tenant, 'find');
    const tenantAggSpy = vi.spyOn(Tenant, 'aggregate');

    try {
      // 1. GET /tenants without include -> 0 summary queries
      invoiceFindSpy.mockClear();
      paymentAggSpy.mockClear();
      await req('GET', '/api/v1/tenants?limit=50', token);
      expect(invoiceFindSpy).toHaveBeenCalledTimes(0);
      expect(paymentAggSpy).toHaveBeenCalledTimes(0);

      // 2. GET /tenants?include=dues -> 1 Invoice.find + 2 Payment.aggregate (settlements + pending)
      invoiceFindSpy.mockClear();
      paymentAggSpy.mockClear();
      await req('GET', '/api/v1/tenants?limit=50&include=dues', token);
      expect(invoiceFindSpy).toHaveBeenCalledTimes(1);
      expect(paymentAggSpy).toHaveBeenCalledTimes(2);

      // 3. GET /guardians?include=wardDues -> 1 Invoice.find + 2 Payment.aggregate
      invoiceFindSpy.mockClear();
      paymentAggSpy.mockClear();
      await req('GET', '/api/v1/guardians?limit=50&include=wardDues', token);
      expect(invoiceFindSpy).toHaveBeenCalledTimes(1);
      expect(paymentAggSpy).toHaveBeenCalledTimes(2);

      // 4. GET /electricity?include=linkedInvoices -> 1 Invoice.find + 1 Tenant.find
      invoiceFindSpy.mockClear();
      tenantFindSpy.mockClear();
      await req('GET', '/api/v1/electricity?limit=50&include=linkedInvoices', token);
      expect(invoiceFindSpy).toHaveBeenCalledTimes(1);
      expect(tenantFindSpy).toHaveBeenCalledTimes(1);

      // 5. GET /rooms?include=occupantCounts -> 1 Tenant.aggregate (vs 0 without include)
      tenantAggSpy.mockClear();
      await req('GET', '/api/v1/rooms?limit=50&isActive=true', token);
      expect(tenantAggSpy).toHaveBeenCalledTimes(0);

      tenantAggSpy.mockClear();
      await req('GET', '/api/v1/rooms?limit=50&isActive=true&include=occupantCounts', token);
      expect(tenantAggSpy).toHaveBeenCalledTimes(1);
    } finally {
      invoiceFindSpy.mockRestore();
      paymentAggSpy.mockRestore();
      tenantFindSpy.mockRestore();
      tenantAggSpy.mockRestore();
    }
  });
});

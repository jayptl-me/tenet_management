/**
 * Automated verification for MongoDB aggregations, batched invoice balances,
 * and bounded pagination across dashboard, invoices, attendance, tenants,
 * guardians, payments, complaints, and visitors routes.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Hono } from 'hono';

const renderedStatements: Array<Record<string, unknown>> = [];
vi.mock('@react-pdf/renderer', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    default: {
      ...(typeof actual.default === 'object' && actual.default !== null ? actual.default : {}),
      renderToBuffer: vi.fn(async (el: { props?: { statement?: Record<string, unknown> } }) => {
        if (el?.props?.statement) renderedStatements.push(el.props.statement);
        return Buffer.from('%PDF-1.4 mock');
      }),
    },
  };
});
import mongoose from 'mongoose';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Complaint } from '../models/complaint.js';
import { Visitor } from '../models/visitor.js';
import { Guardian } from '../models/guardian.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { AppConfig } from '../models/appConfig.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { monthStringInTZ, todayInTZ } from '../lib/dates.js';
import { getInvoiceBalance, getInvoiceBalances } from '../services/payment-status.service.js';
import dashboardRoutes from '../routes/dashboard.js';
import invoiceRoutes from '../routes/invoices.js';
import paymentRoutes from '../routes/payments.js';
import attendanceRoutes from '../routes/attendance.js';
import tenantRoutes from '../routes/tenants.js';
import guardianRoutes from '../routes/guardians.js';
import complaintRoutes from '../routes/complaints.js';
import visitorRoutes from '../routes/visitors.js';

type AnyDoc = Record<string, unknown>;

function buildTestApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/dashboard', dashboardRoutes);
  api.route('/invoices', invoiceRoutes);
  api.route('/payments', paymentRoutes);
  api.route('/attendance', attendanceRoutes);
  api.route('/tenants', tenantRoutes);
  api.route('/guardians', guardianRoutes);
  api.route('/complaints', complaintRoutes);
  api.route('/visitors', visitorRoutes);
  app.route('/', api);
  return app;
}

const app = buildTestApp();

async function req(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<{ status: number; json: AnyDoc; contentType: string | null }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const contentType = res.headers.get('content-type');
  if (contentType?.includes('application/pdf')) {
    await res.arrayBuffer();
    return { status: res.status, json: {}, contentType };
  }
  const text = await res.text();
  let json: AnyDoc = {};
  try {
    json = JSON.parse(text) as AnyDoc;
  } catch {
    json = { rawText: text };
  }
  return { status: res.status, json, contentType };
}

let seq = 0;
function nextPhone(): string {
  seq += 1;
  return `+9198${String(10000000 + seq).slice(-8)}`;
}

async function enableAllFeatures() {
  await AppConfig.findOneAndUpdate(
    {},
    {
      $set: {
        'features.attendanceEnabled': true,
        'features.guardianPortalEnabled': true,
        'features.visitorManagementEnabled': true,
      },
    },
    { upsert: true },
  );
  invalidateFeatureFlagCache();
}

async function createAdminToken(): Promise<{ adminId: string; token: string }> {
  seq += 1;
  const admin = await User.create({
    name: `Admin ${seq}`,
    email: `admin-${seq}-${Date.now()}@example.com`,
    phone: nextPhone(),
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });
  const token = await signAccessToken({
    sub: String(admin._id),
    email: admin.email,
    role: 'admin',
  });
  return { adminId: String(admin._id), token };
}

async function createRoomWithFloor(sharingType: 1 | 2 | 3 | 4 = 2, isActive = true) {
  seq += 1;
  const floor = await Floor.create({
    floorNumber: seq,
    label: `Floor ${seq}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `R${seq}`,
    floorId: floor._id,
    sharingType,
    monthlyRent: 8000,
    beds: Room.generateBeds(sharingType),
    isActive,
  });
  return { floor, room };
}

async function createTenantWithUser(
  roomId: mongoose.Types.ObjectId,
  bedId: 'A' | 'B' | 'C' | 'D',
  opts: { moveInDate?: Date; moveOutDate?: Date | null; isActive?: boolean } = {},
) {
  seq += 1;
  const user = await User.create({
    name: `Tenant ${seq}`,
    email: `tenant-${seq}-${Date.now()}@example.com`,
    phone: nextPhone(),
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await Tenant.create({
    userId: user._id,
    roomId,
    bedId,
    moveInDate: opts.moveInDate ?? new Date('2025-01-01'),
    moveOutDate: opts.moveOutDate ?? null,
    monthlyRent: 8000,
    depositPaid: 10000,
    isActive: opts.isActive ?? true,
  });
  const token = await signAccessToken({
    sub: String(user._id),
    email: user.email,
    role: 'tenant',
  });
  return { user, tenant, token };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Dashboard occupancy aggregation', () => {
  it('computes identical 6-month occupancy history via MongoDB aggregation without Tenant.find or Room.find', async () => {
    const { token: adminToken } = await createAdminToken();
    const { room: activeRoom1 } = await createRoomWithFloor(2, true);
    const { room: activeRoom2 } = await createRoomWithFloor(3, true);
    await createRoomWithFloor(4, false); // inactive room excluded from totalBeds (2 + 3 = 5)

    const now = new Date();
    const monthAt = (offset: number, day: number) =>
      new Date(now.getFullYear(), now.getMonth() - offset, day, 12, 0, 0);

    // Tenant 1: stayed across all 6 months (active)
    await createTenantWithUser(activeRoom1._id as mongoose.Types.ObjectId, 'A', {
      moveInDate: monthAt(8, 1),
      moveOutDate: null,
      isActive: true,
    });
    // Tenant 2: moved in 4 months ago, moved out 2 months ago (inactive)
    await createTenantWithUser(activeRoom1._id as mongoose.Types.ObjectId, 'B', {
      moveInDate: monthAt(4, 10),
      moveOutDate: monthAt(2, 15),
      isActive: false,
    });
    // Tenant 3: moved in 1 month ago (active)
    await createTenantWithUser(activeRoom2._id as mongoose.Types.ObjectId, 'A', {
      moveInDate: monthAt(1, 5),
      moveOutDate: null,
      isActive: true,
    });
    // Tenant 4: moved out before the 6-month window
    await createTenantWithUser(activeRoom2._id as mongoose.Types.ObjectId, 'B', {
      moveInDate: monthAt(10, 1),
      moveOutDate: monthAt(7, 20),
      isActive: false,
    });
    // Tenant 5: future move-in (after current month)
    await createTenantWithUser(activeRoom2._id as mongoose.Types.ObjectId, 'C', {
      moveInDate: new Date(now.getFullYear(), now.getMonth() + 2, 1),
      moveOutDate: null,
      isActive: true,
    });

    const last6Months: string[] = [];
    for (let i = 5; i >= 0; i--) {
      last6Months.push(monthStringInTZ(new Date(now.getFullYear(), now.getMonth() - i, 1)));
    }
    // Expected counts per month index (5..0 months ago):
    // 5 ago: T1 (1)
    // 4 ago: T1, T2 (2)
    // 3 ago: T1, T2 (2)
    // 2 ago: T1, T2 (2)
    // 1 ago: T1, T3 (2)
    // 0 ago: T1, T3 (2)
    const expected = [
      { month: last6Months[0], occupied: 1, total: 5 },
      { month: last6Months[1], occupied: 2, total: 5 },
      { month: last6Months[2], occupied: 2, total: 5 },
      { month: last6Months[3], occupied: 2, total: 5 },
      { month: last6Months[4], occupied: 2, total: 5 },
      { month: last6Months[5], occupied: 2, total: 5 },
    ];

    const tenantFindSpy = vi.spyOn(Tenant, 'find');
    const roomFindSpy = vi.spyOn(Room, 'find');

    const histRes = await req('GET', '/api/v1/dashboard/occupancy-history', { token: adminToken });
    expect(histRes.status).toBe(200);
    expect(histRes.json.success).toBe(true);
    expect(histRes.json.data).toEqual(expected);
    expect(tenantFindSpy).not.toHaveBeenCalled();
    expect(roomFindSpy).not.toHaveBeenCalled();

    tenantFindSpy.mockClear();
    const statsRes = await req('GET', '/api/v1/dashboard/stats', { token: adminToken });
    expect(statsRes.status).toBe(200);
    expect((statsRes.json.data as AnyDoc).occupancyHistory).toEqual(expected);
    // stats never calls unbounded Tenant.find({})
    for (const call of tenantFindSpy.mock.calls) {
      expect(call[0]).not.toEqual({});
    }
  });
});

describe('AR Aging MongoDB aggregation', () => {
  it('computes all five aging buckets and totalOutstanding inside MongoDB without scanning settled invoices', async () => {
    const { token: adminToken } = await createAdminToken();
    const { room } = await createRoomWithFloor(2, true);
    const { tenant } = await createTenantWithUser(room._id as mongoose.Types.ObjectId, 'A');

    const nowMs = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    const invCurrentFuture = await Invoice.create({
      invoiceNumber: 'INV-202601-001',
      tenantId: tenant._id,
      month: '2026-01',
      rentAmount: 5000,
      totalAmount: 5000,
      dueDate: new Date(nowMs + 5 * dayMs),
      status: 'sent',
    });
    await Invoice.create({
      invoiceNumber: 'INV-202602-001',
      tenantId: tenant._id,
      month: '2026-02',
      rentAmount: 3000,
      totalAmount: 3000,
      dueDate: null,
      status: 'sent',
    });
    const inv1_30 = await Invoice.create({
      invoiceNumber: 'INV-202603-001',
      tenantId: tenant._id,
      month: '2026-03',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date(nowMs - 10 * dayMs),
      status: 'partial',
    });
    // Partial paid payment of 2500 -> remaining 5500
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: inv1_30._id,
      amount: 2500,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-03',
      dueDate: new Date(nowMs - 10 * dayMs),
    });
    // Pending payment must not reduce balance
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: invCurrentFuture._id,
      amount: 1000,
      type: 'rent',
      method: 'upi',
      status: 'pending',
      month: '2026-01',
      dueDate: new Date(nowMs + 5 * dayMs),
    });

    await Invoice.create({
      invoiceNumber: 'INV-202604-001',
      tenantId: tenant._id,
      month: '2026-04',
      rentAmount: 4000,
      totalAmount: 4000,
      dueDate: new Date(nowMs - 45 * dayMs),
      status: 'overdue',
    });
    await Invoice.create({
      invoiceNumber: 'INV-202605-001',
      tenantId: tenant._id,
      month: '2026-05',
      rentAmount: 6000,
      totalAmount: 6000,
      dueDate: new Date(nowMs - 75 * dayMs),
      status: 'overdue',
    });
    await Invoice.create({
      invoiceNumber: 'INV-202606-001',
      tenantId: tenant._id,
      month: '2026-06',
      rentAmount: 9000,
      totalAmount: 9000,
      dueDate: new Date(nowMs - 120 * dayMs),
      status: 'overdue',
    });
    // Settled paid invoice (must be excluded)
    const paidInv = await Invoice.create({
      invoiceNumber: 'INV-202607-001',
      tenantId: tenant._id,
      month: '2026-07',
      rentAmount: 7000,
      totalAmount: 7000,
      dueDate: new Date(nowMs - 100 * dayMs),
      status: 'paid',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: paidInv._id,
      amount: 7000,
      type: 'rent',
      method: 'cash',
      status: 'paid',
      month: '2026-07',
      dueDate: new Date(nowMs - 100 * dayMs),
    });
    // Open invoice already fully paid (balance = 0, must be excluded)
    const zeroBalInv = await Invoice.create({
      invoiceNumber: 'INV-202608-001',
      tenantId: tenant._id,
      month: '2026-08',
      rentAmount: 4500,
      totalAmount: 4500,
      dueDate: new Date(nowMs - 20 * dayMs),
      status: 'partial',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: zeroBalInv._id,
      amount: 4500,
      type: 'rent',
      method: 'cash',
      status: 'paid',
      month: '2026-08',
      dueDate: new Date(nowMs - 20 * dayMs),
    });

    const invoiceFindSpy = vi.spyOn(Invoice, 'find');
    const paymentAggSpy = vi.spyOn(Payment, 'aggregate');

    const res = await req('GET', '/api/v1/invoices/aging', { token: adminToken });
    expect(res.status).toBe(200);
    expect(invoiceFindSpy).not.toHaveBeenCalled();
    expect(paymentAggSpy).not.toHaveBeenCalled();

    const data = res.json.data as {
      buckets: Record<string, { count: number; amount: number }>;
      totalOutstanding: number;
    };
    expect(data.buckets.current).toEqual({ count: 2, amount: 8000 });
    expect(data.buckets.days1_30).toEqual({ count: 1, amount: 5500 });
    expect(data.buckets.days31_60).toEqual({ count: 1, amount: 4000 });
    expect(data.buckets.days61_90).toEqual({ count: 1, amount: 6000 });
    expect(data.buckets.days90Plus).toEqual({ count: 1, amount: 9000 });
    expect(data.totalOutstanding).toBe(32500);
  });
});

describe('Attendance summary aggregation, date cap, and today pagination', () => {
  it('enforces 366-day max span and aggregates daily counts in MongoDB', async () => {
    await enableAllFeatures();
    const { token: adminToken } = await createAdminToken();
    const { room } = await createRoomWithFloor(3, true);
    const { tenant: t1 } = await createTenantWithUser(room._id as mongoose.Types.ObjectId, 'A');
    const { tenant: t2 } = await createTenantWithUser(room._id as mongoose.Types.ObjectId, 'B');
    const { tenant: t3 } = await createTenantWithUser(room._id as mongoose.Types.ObjectId, 'C');

    // Reject > 366 days with HTTP 400
    const tooWide = await req(
      'GET',
      '/api/v1/attendance/summary?fromDate=2024-01-01&toDate=2025-01-01',
      { token: adminToken },
    );
    expect(tooWide.status).toBe(400);

    // Allow exactly 366 inclusive days (leap year)
    const leapYearOk = await req(
      'GET',
      '/api/v1/attendance/summary?fromDate=2024-01-01&toDate=2024-12-31',
      { token: adminToken },
    );
    expect(leapYearOk.status).toBe(200);

    await AttendanceRecord.create([
      { tenantId: t1._id, date: '2026-05-01', status: 'present', method: 'app' },
      { tenantId: t2._id, date: '2026-05-01', status: 'absent', method: 'manual' },
      { tenantId: t3._id, date: '2026-05-01', status: 'on_leave', method: 'manual' },
      { tenantId: t1._id, date: '2026-05-02', status: 'not_returned', method: 'manual' },
    ]);

    const findSpy = vi.spyOn(AttendanceRecord, 'find');
    const res = await req(
      'GET',
      '/api/v1/attendance/summary?fromDate=2026-05-01&toDate=2026-05-02',
      { token: adminToken },
    );
    expect(res.status).toBe(200);
    expect(findSpy).not.toHaveBeenCalled();

    const days = (res.json.data as { days: Record<string, AnyDoc> }).days;
    expect(days['2026-05-01']).toEqual({
      present: 1,
      absent: 1,
      on_leave: 1,
      not_returned: 0,
      total: 3,
    });
    expect(days['2026-05-02']).toEqual({
      present: 0,
      absent: 0,
      on_leave: 0,
      not_returned: 1,
      total: 1,
    });

    // Filtered by tenantId
    const filteredRes = await req(
      'GET',
      `/api/v1/attendance/summary?fromDate=2026-05-01&toDate=2026-05-02&tenantId=${String(t1._id)}`,
      { token: adminToken },
    );
    expect(filteredRes.status).toBe(200);
    const t1Days = (filteredRes.json.data as { days: Record<string, AnyDoc> }).days;
    expect(t1Days['2026-05-01']).toEqual({
      present: 1,
      absent: 0,
      on_leave: 0,
      not_returned: 0,
      total: 1,
    });
    expect(t1Days['2026-05-02']).toEqual({
      present: 0,
      absent: 0,
      on_leave: 0,
      not_returned: 1,
      total: 1,
    });
  });

  it('aggregates /attendance/today summary counts in MongoDB and paginates records', async () => {
    await enableAllFeatures();
    const { token: adminToken } = await createAdminToken();
    const { room } = await createRoomWithFloor(4, true);
    const { tenant: t1 } = await createTenantWithUser(room._id as mongoose.Types.ObjectId, 'A');
    const { tenant: t2 } = await createTenantWithUser(room._id as mongoose.Types.ObjectId, 'B');
    const { tenant: t3 } = await createTenantWithUser(room._id as mongoose.Types.ObjectId, 'C');
    await createTenantWithUser(room._id as mongoose.Types.ObjectId, 'D'); // active, not recorded

    const todayStr = todayInTZ();
    await AttendanceRecord.create([
      { tenantId: t1._id, date: todayStr, status: 'present', method: 'app' },
      { tenantId: t2._id, date: todayStr, status: 'absent', method: 'manual' },
      { tenantId: t3._id, date: todayStr, status: 'on_leave', method: 'manual' },
    ]);

    const res = await req('GET', '/api/v1/attendance/today?page=1&limit=2', { token: adminToken });
    expect(res.status).toBe(200);
    const data = res.json.data as { summary: AnyDoc; records: unknown[] };
    expect(data.summary).toEqual({
      total: 4,
      present: 1,
      absent: 1,
      onLeave: 1,
      notReturned: 1,
    });
    expect(data.records).toHaveLength(2);
    expect(res.json.meta).toEqual({ total: 3, page: 1, limit: 2, totalPages: 2 });

    const page2 = await req('GET', '/api/v1/attendance/today?page=2&limit=2', {
      token: adminToken,
    });
    expect(page2.status).toBe(200);
    expect((page2.json.data as { records: unknown[] }).records).toHaveLength(1);
    expect(page2.json.meta).toEqual({ total: 3, page: 2, limit: 2, totalPages: 2 });
  });
});

describe('Batched invoice balances across dues, checkout, statement PDF, and guardians', () => {
  it('matches getInvoiceBalance exactly and executes one Payment.aggregate instead of N+1 queries', async () => {
    await enableAllFeatures();
    const { token: adminToken } = await createAdminToken();
    const { room } = await createRoomWithFloor(2, true);
    const { tenant } = await createTenantWithUser(room._id as mongoose.Types.ObjectId, 'A');

    const inv1 = await Invoice.create({
      invoiceNumber: 'INV-202601-101',
      tenantId: tenant._id,
      month: '2026-01',
      rentAmount: 8000,
      electricityAmount: 1000,
      totalAmount: 9000,
      status: 'sent',
    });
    const inv2 = await Invoice.create({
      invoiceNumber: 'INV-202602-102',
      tenantId: tenant._id,
      month: '2026-02',
      rentAmount: 8000,
      electricityAmount: 2000,
      totalAmount: 10000,
      status: 'partial',
    });
    const inv3 = await Invoice.create({
      invoiceNumber: 'INV-202603-103',
      tenantId: tenant._id,
      month: '2026-03',
      rentAmount: 5000,
      totalAmount: 5000,
      status: 'partial',
    });

    await Payment.create([
      {
        tenantId: tenant._id,
        invoiceId: inv2._id,
        amount: 4000,
        type: 'rent',
        method: 'upi',
        status: 'paid',
        month: '2026-02',
        dueDate: new Date('2026-02-05'),
      },
      {
        tenantId: tenant._id,
        invoiceId: inv3._id,
        amount: 5000,
        type: 'rent',
        method: 'cash',
        status: 'paid',
        month: '2026-03',
        dueDate: new Date('2026-03-05'),
      },
      {
        tenantId: tenant._id,
        invoiceId: inv1._id,
        amount: 9000,
        type: 'rent',
        method: 'upi',
        status: 'pending',
        month: '2026-01',
        dueDate: new Date('2026-01-05'),
      },
    ]);

    // Parity check between getInvoiceBalances and getInvoiceBalance
    const batchMap = await getInvoiceBalances([inv1, inv2, inv3]);
    for (const inv of [inv1, inv2, inv3]) {
      const single = await getInvoiceBalance(String(inv._id), inv.totalAmount);
      expect(batchMap.get(String(inv._id))).toBe(single);
    }
    expect(batchMap.get(String(inv1._id))).toBe(9000);
    expect(batchMap.get(String(inv2._id))).toBe(6000);
    expect(batchMap.get(String(inv3._id))).toBe(0);

    // 1. GET /tenants/:id/dues -> 1 Payment.aggregate, 0 Payment.find
    const payAggSpy = vi.spyOn(Payment, 'aggregate');
    const payFindSpy = vi.spyOn(Payment, 'find');
    const duesRes = await req('GET', `/api/v1/tenants/${String(tenant._id)}/dues`, {
      token: adminToken,
    });
    expect(duesRes.status).toBe(200);
    expect(payAggSpy).toHaveBeenCalledTimes(1);
    expect(payFindSpy).not.toHaveBeenCalled();
    const dues = duesRes.json.data as AnyDoc;
    expect(dues.totalDue).toBe(15000);
    expect(dues.pendingPayments).toBe(1);
    expect((dues.unpaidInvoices as unknown[]).length).toBe(2);
    // Electricity dues: inv1 = 1000, inv2 = 6000 * (2000/10000) = 1200 => 2200
    expect(dues.electricityDues).toBe(2200);

    // 2. POST /tenants/:id/checkout -> 1 Payment.aggregate, 0 Payment.find, blocks with 409
    payAggSpy.mockClear();
    payFindSpy.mockClear();
    const checkoutRes = await req('POST', `/api/v1/tenants/${String(tenant._id)}/checkout`, {
      token: adminToken,
    });
    expect(checkoutRes.status).toBe(409);
    expect(payAggSpy).toHaveBeenCalledTimes(1);
    expect(payFindSpy).not.toHaveBeenCalled();
    expect((checkoutRes.json.error as AnyDoc).code).toBe('UNPAID_INVOICES');

    // 3. GET /tenants/:id/statement.pdf -> 1 Payment.aggregate for balances
    payAggSpy.mockClear();
    renderedStatements.length = 0;
    const pdfRes = await req('GET', `/api/v1/tenants/${String(tenant._id)}/statement.pdf`, {
      token: adminToken,
    });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.contentType).toContain('application/pdf');
    expect(payAggSpy).toHaveBeenCalledTimes(1);
    expect(renderedStatements).toHaveLength(1);
    expect((renderedStatements[0] as { totals: AnyDoc }).totals).toEqual({
      invoiced: 24000,
      paid: 9000,
      outstanding: 15000,
      depositHeld: 10000,
    });

    // 4. GET /guardians/me/ward -> 1 Payment.aggregate, 0 Payment.find
    seq += 1;
    const guardianUser = await User.create({
      name: `Guardian ${seq}`,
      email: `guardian-${seq}-${Date.now()}@example.com`,
      phone: nextPhone(),
      passwordHash: 'dummyhash',
      role: 'guardian',
      isActive: true,
    });
    await Guardian.create({
      userId: guardianUser._id,
      tenantId: tenant._id,
      name: guardianUser.name,
      phone: guardianUser.phone,
      relation: 'father',
      isActive: true,
    });
    const guardianToken = await signAccessToken({
      sub: String(guardianUser._id),
      email: guardianUser.email,
      role: 'guardian',
    });

    payAggSpy.mockClear();
    payFindSpy.mockClear();
    const guardianRes = await req('GET', '/api/v1/guardians/me/ward', { token: guardianToken });
    expect(guardianRes.status).toBe(200);
    expect(payAggSpy).toHaveBeenCalledTimes(1);
    expect(payFindSpy).not.toHaveBeenCalled();
    const duesSummary = (guardianRes.json.data as { duesSummary: AnyDoc }).duesSummary;
    expect(duesSummary.totalDue).toBe(15000);
    expect(duesSummary.unpaidCount).toBe(3);
    expect(duesSummary.isClear).toBe(false);
  });
});

describe('Bounded pagination on resident /my and tenant sub-resource routes', () => {
  it('paginates /invoices/my, /payments/my, /complaints/my, /visitors/my and tenant sub-resources with meta and max limit 100', async () => {
    await enableAllFeatures();
    const { token: adminToken } = await createAdminToken();
    const { room } = await createRoomWithFloor(2, true);
    const { tenant, token: tenantToken } = await createTenantWithUser(
      room._id as mongoose.Types.ObjectId,
      'A',
    );
    const tenantId = String(tenant._id);

    const invoices = [];
    for (let i = 1; i <= 3; i++) {
      const inv = await Invoice.create({
        invoiceNumber: `INV-20260${i}-20${i}`,
        tenantId: tenant._id,
        month: `2026-0${i}`,
        rentAmount: 8000,
        totalAmount: 8000,
        status: 'sent',
      });
      invoices.push(inv);
      await Payment.create({
        tenantId: tenant._id,
        invoiceId: inv._id,
        amount: 8000,
        type: 'rent',
        method: 'upi',
        status: 'paid',
        month: `2026-0${i}`,
        dueDate: new Date(`2026-0${i}-05`),
      });
      await Complaint.create({
        tenantId: tenant._id,
        roomId: room._id,
        category: 'wifi',
        title: `Wifi issue number ${i}`,
        description: `Detailed description for issue ${i}`,
        priority: 'medium',
      });
      await Visitor.create({
        tenantId: tenant._id,
        visitorName: `Visitor ${i}`,
        visitorPhone: nextPhone(),
        purpose: 'Family visit',
        expectedArrival: new Date(Date.now() + i * 3600 * 1000),
      });
    }
    await LeaveApplication.create({
      tenantId: tenant._id,
      fromDate: '2026-06-01',
      toDate: '2026-06-03',
      reason: 'Home visit',
      status: 'pending',
    });

    const paginatedThreeItemRoutes = [
      { path: '/api/v1/invoices/my', token: tenantToken },
      { path: '/api/v1/payments/my', token: tenantToken },
      { path: '/api/v1/complaints/my', token: tenantToken },
      { path: '/api/v1/visitors/my', token: tenantToken },
      { path: `/api/v1/tenants/${tenantId}/payments`, token: adminToken },
      { path: `/api/v1/tenants/${tenantId}/complaints`, token: adminToken },
      { path: `/api/v1/tenants/${tenantId}/invoices`, token: adminToken },
    ];

    for (const route of paginatedThreeItemRoutes) {
      const p1 = await req('GET', `${route.path}?page=1&limit=2`, { token: route.token });
      expect(p1.status).toBe(200);
      expect(p1.json.success).toBe(true);
      expect(p1.json.data as unknown[]).toHaveLength(2);
      expect(p1.json.meta).toEqual({ total: 3, page: 1, limit: 2, totalPages: 2 });

      const p2 = await req('GET', `${route.path}?page=2&limit=2`, { token: route.token });
      expect(p2.status).toBe(200);
      expect(p2.json.data as unknown[]).toHaveLength(1);
      expect(p2.json.meta).toEqual({ total: 3, page: 2, limit: 2, totalPages: 2 });

      // Hard upper bound of 100 enforced via parsePagination
      const capped = await req('GET', `${route.path}?limit=500`, { token: route.token });
      expect(capped.status).toBe(200);
      expect((capped.json.meta as AnyDoc).limit).toBe(100);
    }

    // Tenant activity timeline: 1 move_in + 3 payments + 3 complaints + 1 leave = 8 events
    const act1 = await req('GET', `/api/v1/tenants/${tenantId}/activity?page=1&limit=3`, {
      token: adminToken,
    });
    expect(act1.status).toBe(200);
    expect(act1.json.success).toBe(true);
    expect(act1.json.data as unknown[]).toHaveLength(3);
    expect(act1.json.meta).toEqual({ total: 8, page: 1, limit: 3, totalPages: 3 });

    const act3 = await req('GET', `/api/v1/tenants/${tenantId}/activity?page=3&limit=3`, {
      token: adminToken,
    });
    expect(act3.status).toBe(200);
    expect(act3.json.data as unknown[]).toHaveLength(2);
    expect(act3.json.meta).toEqual({ total: 8, page: 3, limit: 3, totalPages: 3 });
  });
});

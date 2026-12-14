/**
 * Opt-in `meta.statusCounts` across all 11 admin list endpoints (?include=statusCounts).
 *
 * Verifies:
 *  1. Count parity against filtered list totals across all 9 status-based routes
 *     and 2 active-state routes (`rooms`, `tenants`) under empty filters, status /
 *     isActive filters, date/month/floor/category/view filters, and cross-collection
 *     search filters.
 *  2. Strict opt-in isolation: omitting `include=statusCounts` omits `statusCounts`
 *     from `meta` and runs zero extra `$group` aggregations.
 *  3. Combined `include` flags (`dues,statusCounts`, `occupantCounts,statusCounts`,
 *     `linkedInvoices,statusCounts`).
 *  4. `empty: true` fast paths (`tenants`, `attendance`, `meals/feedback`, `leaves`)
 *     return zeroed `meta.statusCounts` with zero main-collection queries.
 *  5. Domain guardrails: `washing-machines` tenant floor scoping, `assets` `view=low`
 *     and `view=service`, soft-delete (`archivedAt`/`isArchived`) exclusion, and
 *     backward compatibility of `GET /invoices/status-counts` and `GET /payments/status-counts`.
 *  6. Constant query count per request (cross-collection search runs once per request;
 *     count aggregation runs 0 times without opt-in and 1 time with opt-in).
 */
import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Asset } from '../models/asset.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { WashingMachine } from '../models/washingMachine.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Visitor } from '../models/visitor.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import invoiceRoutes from '../routes/invoices.js';
import paymentRoutes from '../routes/payments.js';
import roomRoutes from '../routes/rooms.js';
import tenantRoutes from '../routes/tenants.js';
import assetRoutes from '../routes/assets.js';
import attendanceRoutes from '../routes/attendance.js';
import washingMachineRoutes from '../routes/washingMachines.js';
import electricityRoutes from '../routes/electricity.js';
import visitorRoutes from '../routes/visitors.js';
import mealRoutes from '../routes/meals.js';
import leaveRoutes from '../routes/leaves.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/invoices', invoiceRoutes);
  api.route('/payments', paymentRoutes);
  api.route('/rooms', roomRoutes);
  api.route('/tenants', tenantRoutes);
  api.route('/assets', assetRoutes);
  api.route('/attendance', attendanceRoutes);
  api.route('/washing-machines', washingMachineRoutes);
  api.route('/electricity', electricityRoutes);
  api.route('/visitors', visitorRoutes);
  api.route('/meals', mealRoutes);
  api.route('/leaves', leaveRoutes);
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
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const paymentCreate = Payment.create.bind(Payment) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const assetCreate = Asset.create.bind(Asset) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const attendanceCreate = AttendanceRecord.create.bind(AttendanceRecord) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const machineCreate = WashingMachine.create.bind(WashingMachine) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const billCreate = ElectricityBill.create.bind(ElectricityBill) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const visitorCreate = Visitor.create.bind(Visitor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const feedbackCreate = MealFeedback.create.bind(MealFeedback) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const leaveCreate = LeaveApplication.create.bind(LeaveApplication) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;

let seq = 0;
function next(): number {
  seq += 1;
  return seq;
}

async function seedAdmin(): Promise<string> {
  const n = next();
  const admin = await userCreate({
    name: `SC Admin ${n}`,
    email: `sc-admin-${n}@example.com`,
    phone: `+9198${String(30000000 + n).slice(-8)}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });
  return signAccessToken({ sub: String(admin._id), role: 'admin' });
}

async function seedFloor(label: string) {
  const n = next();
  return floorCreate({
    floorNumber: 100 + n,
    label: `SC Floor ${label}-${n}`,
    totalRooms: 4,
  });
}

async function seedRoom(
  floorId: unknown,
  label: string,
  opts: { isActive?: boolean; archivedAt?: Date | null; sharingType?: 2 | 3 | 4 } = {},
) {
  const n = next();
  const sharingType = opts.sharingType ?? 2;
  return roomCreate({
    roomNumber: `SC${label}${n}`,
    floorId,
    sharingType,
    monthlyRent: 9000,
    beds: Room.generateBeds(sharingType),
    isActive: opts.isActive ?? true,
    archivedAt: opts.archivedAt ?? null,
  });
}

async function seedTenant(
  roomId: unknown,
  name: string,
  opts: { isActive?: boolean; archivedAt?: Date | null; bedId?: string } = {},
) {
  const n = next();
  const user = await userCreate({
    name,
    email: `sc-tenant-${n}@example.com`,
    phone: `+9197${String(30000000 + n).slice(-8)}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: opts.isActive ?? true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId,
    bedId: opts.bedId ?? 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 9000,
    depositPaid: 10000,
    isActive: opts.isActive ?? true,
    archivedAt: opts.archivedAt ?? null,
  });
  const token = await signAccessToken({ sub: String(user._id), role: 'tenant' });
  return { user, tenant, token };
}

function getMeta(json: Json): Record<string, unknown> {
  return (json.meta ?? {}) as Record<string, unknown>;
}

describe('Admin list opt-in meta.statusCounts', () => {
  it('invoices & payments: parity under month/status/search filters, opt-in isolation, constant queries, and legacy /status-counts intact', async () => {
    const token = await seedAdmin();
    const floor = await seedFloor('inv');
    const room = await seedRoom(floor._id, 'I');
    const { tenant: tA } = await seedTenant(room._id, 'Alpha Resident', { bedId: 'A' });
    const { tenant: tA2 } = await seedTenant(room._id, 'Alpha Two Resident', { bedId: 'C' });
    const { tenant: tB } = await seedTenant(room._id, 'Beta Resident', { bedId: 'B' });

    const inv1 = await invoiceCreate({
      invoiceNumber: `INV-202608-001`,
      tenantId: tA._id,
      month: '2026-08',
      rentAmount: 9000,
      totalAmount: 9000,
      status: 'sent',
      dueDate: new Date('2026-08-05'),
      lineItems: [{ description: 'Rent', amount: 9000, type: 'rent' }],
    });
    const inv2 = await invoiceCreate({
      invoiceNumber: `INV-202608-002`,
      tenantId: tA2._id,
      month: '2026-08',
      rentAmount: 9000,
      totalAmount: 9000,
      status: 'overdue',
      dueDate: new Date('2026-08-05'),
      lineItems: [{ description: 'Rent', amount: 9000, type: 'rent' }],
    });
    const inv3 = await invoiceCreate({
      invoiceNumber: `INV-202609-003`,
      tenantId: tB._id,
      month: '2026-09',
      rentAmount: 9000,
      totalAmount: 9000,
      status: 'paid',
      dueDate: new Date('2026-09-05'),
      lineItems: [{ description: 'Rent', amount: 9000, type: 'rent' }],
    });

    await paymentCreate({
      tenantId: tA._id,
      invoiceId: inv1._id,
      amount: 9000,
      type: 'rent',
      method: 'upi',
      status: 'pending_verification',
      month: '2026-08',
      dueDate: new Date('2026-08-05'),
    });
    await paymentCreate({
      tenantId: tA2._id,
      invoiceId: inv2._id,
      amount: 4500,
      type: 'rent',
      method: 'cash',
      status: 'paid',
      month: '2026-08',
      dueDate: new Date('2026-08-05'),
      paidAt: new Date(),
    });
    await paymentCreate({
      tenantId: tB._id,
      invoiceId: inv3._id,
      amount: 9000,
      type: 'rent',
      method: 'upi',
      status: 'overdue',
      month: '2026-09',
      dueDate: new Date('2026-09-05'),
    });

    const invAggSpy = vi.spyOn(Invoice, 'aggregate');
    const payAggSpy = vi.spyOn(Payment, 'aggregate');
    const userFindSpy = vi.spyOn(User, 'find');

    try {
      // Without include=statusCounts -> no statusCounts in meta, 0 Invoice.aggregate calls
      invAggSpy.mockClear();
      userFindSpy.mockClear();
      const plainInv = await req(
        'GET',
        '/api/v1/invoices?month=2026-08&status=sent&search=Alpha',
        token,
      );
      expect(plainInv.status).toBe(200);
      expect('statusCounts' in getMeta(plainInv.json)).toBe(false);
      expect(invAggSpy).toHaveBeenCalledTimes(0);
      const plainInvUserFindCalls = userFindSpy.mock.calls.length;

      // With include=statusCounts + status + search -> statusCounts covers baseFilter (without status)
      invAggSpy.mockClear();
      userFindSpy.mockClear();
      const filteredInv = await req(
        'GET',
        '/api/v1/invoices?month=2026-08&status=sent&search=Alpha&include=statusCounts',
        token,
      );
      expect(filteredInv.status).toBe(200);
      expect(getMeta(filteredInv.json).total).toBe(1);
      expect(getMeta(filteredInv.json).statusCounts).toEqual({
        all: 2,
        draft: 0,
        sent: 1,
        partial: 0,
        paid: 0,
        overdue: 1,
        cancelled: 0,
      });
      expect(invAggSpy).toHaveBeenCalledTimes(1);
      expect(userFindSpy).toHaveBeenCalledTimes(plainInvUserFindCalls);

      // Legacy /invoices/status-counts remains intact
      const legacyInv = await req('GET', '/api/v1/invoices/status-counts?month=2026-08', token);
      expect(legacyInv.status).toBe(200);
      expect(legacyInv.json.data).toEqual({
        all: 2,
        draft: 0,
        sent: 1,
        partial: 0,
        paid: 0,
        overdue: 1,
        cancelled: 0,
      });

      // Payments without include -> no statusCounts, 0 Payment.aggregate
      payAggSpy.mockClear();
      userFindSpy.mockClear();
      const plainPay = await req(
        'GET',
        '/api/v1/payments?month=2026-08&status=paid&search=Alpha',
        token,
      );
      expect(plainPay.status).toBe(200);
      expect('statusCounts' in getMeta(plainPay.json)).toBe(false);
      expect(payAggSpy).toHaveBeenCalledTimes(0);
      const plainPayUserFindCalls = userFindSpy.mock.calls.length;

      // Payments with include=statusCounts + status + search
      payAggSpy.mockClear();
      userFindSpy.mockClear();
      const filteredPay = await req(
        'GET',
        '/api/v1/payments?month=2026-08&status=paid&search=Alpha&include=statusCounts',
        token,
      );
      expect(filteredPay.status).toBe(200);
      expect(getMeta(filteredPay.json).total).toBe(1);
      expect(getMeta(filteredPay.json).statusCounts).toEqual({
        all: 2,
        pending_verification: 1,
        paid: 1,
        pending: 0,
        overdue: 0,
        cancelled: 0,
      });
      expect(payAggSpy).toHaveBeenCalledTimes(1);
      expect(userFindSpy).toHaveBeenCalledTimes(plainPayUserFindCalls);

      // Legacy /payments/status-counts remains intact
      const legacyPay = await req('GET', '/api/v1/payments/status-counts?month=2026-08', token);
      expect(legacyPay.status).toBe(200);
      expect(legacyPay.json.data).toEqual({
        all: 2,
        pending_verification: 1,
        paid: 1,
        pending: 0,
        overdue: 0,
        cancelled: 0,
      });
    } finally {
      invAggSpy.mockRestore();
      payAggSpy.mockRestore();
      userFindSpy.mockRestore();
    }
  });

  it('rooms & tenants: isActive grouping, floor/search filters, combined include flags, and empty fast path', async () => {
    const token = await seedAdmin();
    const floorA = await seedFloor('rtA');
    const floorB = await seedFloor('rtB');
    const roomA1 = await seedRoom(floorA._id, 'A1', { isActive: true });
    await seedRoom(floorA._id, 'A2', { isActive: false });
    await seedRoom(floorA._id, 'A3', { isActive: true, archivedAt: new Date() });
    const roomB1 = await seedRoom(floorB._id, 'B1', { isActive: true });

    await seedTenant(roomA1._id, 'Gamma Active', { isActive: true, bedId: 'A' });
    await seedTenant(roomA1._id, 'Gamma Inactive', { isActive: false, bedId: 'B' });
    await seedTenant(roomA1._id, 'Gamma Archived', {
      isActive: true,
      archivedAt: new Date(),
      bedId: 'C',
    });
    await seedTenant(roomB1._id, 'Delta Active', { isActive: true, bedId: 'A' });

    const roomAggSpy = vi.spyOn(Room, 'aggregate');
    const tenantAggSpy = vi.spyOn(Tenant, 'aggregate');

    try {
      // Rooms without include=statusCounts -> 1 aggregate (stats only), no statusCounts
      roomAggSpy.mockClear();
      const plainRooms = await req(
        'GET',
        `/api/v1/rooms?floorId=${String(floorA._id)}&isActive=true`,
        token,
      );
      expect(plainRooms.status).toBe(200);
      expect('statusCounts' in getMeta(plainRooms.json)).toBe(false);
      expect(roomAggSpy).toHaveBeenCalledTimes(1);

      // Rooms with include=occupantCounts,statusCounts -> 2 Room.aggregate (stats + statusCounts)
      roomAggSpy.mockClear();
      const enrichedRooms = await req(
        'GET',
        `/api/v1/rooms?floorId=${String(floorA._id)}&isActive=true&include=occupantCounts,statusCounts`,
        token,
      );
      expect(enrichedRooms.status).toBe(200);
      expect(getMeta(enrichedRooms.json).total).toBe(1);
      expect(getMeta(enrichedRooms.json).statusCounts).toEqual({
        all: 2,
        true: 1,
        false: 1,
      });
      const roomRows = enrichedRooms.json.data as Array<Record<string, unknown>>;
      expect(roomRows[0]?.activeOccupantCount).toBe(1);
      expect(roomAggSpy).toHaveBeenCalledTimes(2);

      // Tenants without include=statusCounts -> 0 Tenant.aggregate
      tenantAggSpy.mockClear();
      const plainTenants = await req(
        'GET',
        `/api/v1/tenants?floorId=${String(floorA._id)}&isActive=true`,
        token,
      );
      expect(plainTenants.status).toBe(200);
      expect('statusCounts' in getMeta(plainTenants.json)).toBe(false);
      expect(tenantAggSpy).toHaveBeenCalledTimes(0);

      // Tenants with include=dues,statusCounts + floorId + search + isActive
      tenantAggSpy.mockClear();
      const enrichedTenants = await req(
        'GET',
        `/api/v1/tenants?floorId=${String(floorA._id)}&search=Gamma&isActive=true&include=dues,statusCounts`,
        token,
      );
      expect(enrichedTenants.status).toBe(200);
      expect(getMeta(enrichedTenants.json).total).toBe(1);
      expect(getMeta(enrichedTenants.json).statusCounts).toEqual({
        all: 2,
        true: 1,
        false: 1,
      });
      const tenantRows = enrichedTenants.json.data as Array<Record<string, unknown>>;
      expect('dues' in (tenantRows[0] ?? {})).toBe(true);
      expect(tenantAggSpy).toHaveBeenCalledTimes(1);

      // Tenants empty: true fast path -> zeroed statusCounts, 0 Tenant.aggregate
      tenantAggSpy.mockClear();
      const emptyTenants = await req(
        'GET',
        '/api/v1/tenants?search=NoSuchResidentXYZ&include=statusCounts',
        token,
      );
      expect(emptyTenants.status).toBe(200);
      expect(getMeta(emptyTenants.json).statusCounts).toEqual({ all: 0, true: 0, false: 0 });
      expect(tenantAggSpy).toHaveBeenCalledTimes(0);
    } finally {
      roomAggSpy.mockRestore();
      tenantAggSpy.mockRestore();
    }
  });

  it('assets: status counts under category, search, view=low, view=service, and archivedAt exclusion', async () => {
    const token = await seedAdmin();
    const soon = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);

    await assetCreate({
      name: 'SC Cooler A',
      category: 'appliance',
      location: 'Hall 1',
      quantity: 1,
      lowStockThreshold: 2,
      status: 'available',
      nextServiceDate: soon,
    });
    await assetCreate({
      name: 'SC Cooler B',
      category: 'appliance',
      location: 'Hall 2',
      quantity: 1,
      lowStockThreshold: 2,
      status: 'damaged',
      nextServiceDate: soon,
    });
    await assetCreate({
      name: 'SC Cooler Retired',
      category: 'appliance',
      location: 'Store',
      quantity: 5,
      lowStockThreshold: 1,
      status: 'retired',
      nextServiceDate: soon,
    });
    await assetCreate({
      name: 'SC Cooler Archived',
      category: 'appliance',
      location: 'Store',
      quantity: 1,
      lowStockThreshold: 2,
      status: 'available',
      archivedAt: new Date(),
    });

    const assetAggSpy = vi.spyOn(Asset, 'aggregate');
    try {
      // Without opt-in
      assetAggSpy.mockClear();
      const plain = await req('GET', '/api/v1/assets?category=appliance&search=SC%20Cooler', token);
      expect(plain.status).toBe(200);
      expect('statusCounts' in getMeta(plain.json)).toBe(false);
      expect(assetAggSpy).toHaveBeenCalledTimes(0);

      // Register view with status filter
      assetAggSpy.mockClear();
      const withCounts = await req(
        'GET',
        '/api/v1/assets?category=appliance&search=SC%20Cooler&status=available&include=statusCounts',
        token,
      );
      expect(withCounts.status).toBe(200);
      expect(getMeta(withCounts.json).total).toBe(1);
      expect(getMeta(withCounts.json).statusCounts).toEqual({
        all: 3,
        available: 1,
        in_use: 0,
        under_maintenance: 0,
        damaged: 1,
        retired: 1,
      });
      expect(assetAggSpy).toHaveBeenCalledTimes(1);

      // view=low
      const lowView = await req(
        'GET',
        '/api/v1/assets?category=appliance&search=SC%20Cooler&view=low&include=statusCounts',
        token,
      );
      expect(lowView.status).toBe(200);
      expect(getMeta(lowView.json).statusCounts).toEqual({
        all: 2,
        available: 1,
        in_use: 0,
        under_maintenance: 0,
        damaged: 1,
        retired: 0,
      });

      // view=service excludes retired
      const serviceView = await req(
        'GET',
        '/api/v1/assets?category=appliance&search=SC%20Cooler&view=service&include=statusCounts',
        token,
      );
      expect(serviceView.status).toBe(200);
      expect(getMeta(serviceView.json).total).toBe(2);
      expect(getMeta(serviceView.json).statusCounts).toEqual({
        all: 2,
        available: 1,
        in_use: 0,
        under_maintenance: 0,
        damaged: 1,
        retired: 0,
      });
    } finally {
      assetAggSpy.mockRestore();
    }
  });

  it('washing-machines: floor filter, tenant floor scoping, and opt-in isolation', async () => {
    const adminToken = await seedAdmin();
    const floor1 = await seedFloor('wm1');
    const floor2 = await seedFloor('wm2');
    const room1 = await seedRoom(floor1._id, 'WM1');
    const { token: tenantToken } = await seedTenant(room1._id, 'Laundry Resident', { bedId: 'A' });

    await machineCreate({ floorId: floor1._id, machineNumber: 1, status: 'available' });
    await machineCreate({ floorId: floor1._id, machineNumber: 2, status: 'down' });
    await machineCreate({
      floorId: floor1._id,
      machineNumber: 3,
      status: 'available',
      archivedAt: new Date(),
    });
    await machineCreate({ floorId: floor2._id, machineNumber: 1, status: 'in_use' });

    const wmAggSpy = vi.spyOn(WashingMachine, 'aggregate');
    try {
      wmAggSpy.mockClear();
      const plain = await req(
        'GET',
        `/api/v1/washing-machines?floorId=${String(floor1._id)}`,
        adminToken,
      );
      expect(plain.status).toBe(200);
      expect('statusCounts' in getMeta(plain.json)).toBe(false);
      expect(wmAggSpy).toHaveBeenCalledTimes(0);

      wmAggSpy.mockClear();
      const adminFiltered = await req(
        'GET',
        `/api/v1/washing-machines?floorId=${String(floor1._id)}&status=available&include=statusCounts`,
        adminToken,
      );
      expect(adminFiltered.status).toBe(200);
      expect(getMeta(adminFiltered.json).total).toBe(1);
      expect(getMeta(adminFiltered.json).statusCounts).toEqual({
        all: 2,
        available: 1,
        in_use: 0,
        under_maintenance: 0,
        down: 1,
      });
      expect(wmAggSpy).toHaveBeenCalledTimes(1);

      // Tenant requesting floor2 must still be scoped to floor1 for both rows and statusCounts
      const tenantScoped = await req(
        'GET',
        `/api/v1/washing-machines?floorId=${String(floor2._id)}&include=statusCounts`,
        tenantToken,
      );
      expect(tenantScoped.status).toBe(200);
      expect(getMeta(tenantScoped.json).total).toBe(2);
      expect(getMeta(tenantScoped.json).statusCounts).toEqual({
        all: 2,
        available: 1,
        in_use: 0,
        under_maintenance: 0,
        down: 1,
      });
    } finally {
      wmAggSpy.mockRestore();
    }
  });

  it('electricity & visitors: statusCounts parity, combined include, and soft-delete exclusion', async () => {
    const token = await seedAdmin();
    const floor = await seedFloor('ev');
    const room = await seedRoom(floor._id, 'EV');
    const { tenant } = await seedTenant(room._id, 'Visitor Host', { bedId: 'A' });

    const roomEntry = {
      roomId: room._id,
      previousReading: 100,
      currentReading: 200,
      unitsConsumed: 100,
      ratePerUnit: 10,
      amount: 1000,
    };

    await billCreate({
      month: '2026-04',
      totalBillAmount: 1000,
      computedRoomTotal: 1000,
      variance: 0,
      status: 'draft',
      roomEntries: [roomEntry],
    });
    await billCreate({
      month: '2026-05',
      totalBillAmount: 1200,
      computedRoomTotal: 1200,
      variance: 0,
      status: 'distributed',
      roomEntries: [{ ...roomEntry, currentReading: 220, unitsConsumed: 120, amount: 1200 }],
    });
    await billCreate({
      month: '2026-06',
      totalBillAmount: 900,
      computedRoomTotal: 900,
      variance: 0,
      status: 'voided',
      roomEntries: [{ ...roomEntry, currentReading: 190, unitsConsumed: 90, amount: 900 }],
    });

    await visitorCreate({
      tenantId: tenant._id,
      visitorName: 'SC Guest One',
      visitorPhone: '+919876543211',
      purpose: 'Family visit',
      expectedArrival: new Date('2026-04-10T10:00:00Z'),
      status: 'arrived',
    });
    await visitorCreate({
      tenantId: tenant._id,
      visitorName: 'SC Guest Two',
      visitorPhone: '+919876543212',
      purpose: 'Delivery',
      expectedArrival: new Date('2026-04-10T11:00:00Z'),
      status: 'expected',
    });
    await visitorCreate({
      tenantId: tenant._id,
      visitorName: 'SC Guest Archived',
      visitorPhone: '+919876543213',
      purpose: 'Archived',
      expectedArrival: new Date('2026-04-10T12:00:00Z'),
      status: 'departed',
      isArchived: true,
    });

    const billAggSpy = vi.spyOn(ElectricityBill, 'aggregate');
    const visitorAggSpy = vi.spyOn(Visitor, 'aggregate');

    try {
      billAggSpy.mockClear();
      const plainElec = await req('GET', '/api/v1/electricity', token);
      expect(plainElec.status).toBe(200);
      expect('statusCounts' in getMeta(plainElec.json)).toBe(false);
      expect(billAggSpy).toHaveBeenCalledTimes(0);

      billAggSpy.mockClear();
      const enrichedElec = await req(
        'GET',
        '/api/v1/electricity?status=distributed&include=linkedInvoices,statusCounts',
        token,
      );
      expect(enrichedElec.status).toBe(200);
      expect(getMeta(enrichedElec.json).total).toBe(1);
      expect(getMeta(enrichedElec.json).statusCounts).toEqual({
        all: 3,
        draft: 1,
        finalized: 0,
        distributed: 1,
        voided: 1,
      });
      const elecRows = enrichedElec.json.data as Array<Record<string, unknown>>;
      expect(Array.isArray(elecRows[0]?.linkedInvoices)).toBe(true);
      expect(billAggSpy).toHaveBeenCalledTimes(1);

      visitorAggSpy.mockClear();
      const plainVis = await req(
        'GET',
        `/api/v1/visitors?tenantId=${String(tenant._id)}&search=SC%20Guest`,
        token,
      );
      expect(plainVis.status).toBe(200);
      expect('statusCounts' in getMeta(plainVis.json)).toBe(false);
      expect(visitorAggSpy).toHaveBeenCalledTimes(0);

      visitorAggSpy.mockClear();
      const enrichedVis = await req(
        'GET',
        `/api/v1/visitors?tenantId=${String(tenant._id)}&search=SC%20Guest&status=arrived&include=statusCounts`,
        token,
      );
      expect(enrichedVis.status).toBe(200);
      expect(getMeta(enrichedVis.json).total).toBe(1);
      expect(getMeta(enrichedVis.json).statusCounts).toEqual({
        all: 2,
        expected: 1,
        arrived: 1,
        departed: 0,
        cancelled: 0,
      });
      expect(visitorAggSpy).toHaveBeenCalledTimes(1);
    } finally {
      billAggSpy.mockRestore();
      visitorAggSpy.mockRestore();
    }
  });

  it('attendance, meals/feedback, and leaves: search/date parity, opt-in isolation, and empty fast paths', async () => {
    const token = await seedAdmin();
    const floor = await seedFloor('aml');
    const room = await seedRoom(floor._id, 'AML');
    const { tenant: t1 } = await seedTenant(room._id, 'Zeta Resident', { bedId: 'A' });
    const { tenant: t2 } = await seedTenant(room._id, 'Omega Resident', { bedId: 'B' });

    await attendanceCreate({
      tenantId: t1._id,
      date: '2026-05-10',
      status: 'present',
      method: 'manual',
    });
    await attendanceCreate({
      tenantId: t1._id,
      date: '2026-05-11',
      status: 'absent',
      method: 'manual',
    });
    await attendanceCreate({
      tenantId: t2._id,
      date: '2026-05-10',
      status: 'on_leave',
      method: 'manual',
    });

    await feedbackCreate({
      tenantId: t1._id,
      date: '2026-05-10',
      mealType: 'breakfast',
      rating: 4,
      status: 'submitted',
    });
    await feedbackCreate({
      tenantId: t1._id,
      date: '2026-05-10',
      mealType: 'lunch',
      rating: 5,
      status: 'actioned',
    });
    await feedbackCreate({
      tenantId: t2._id,
      date: '2026-05-10',
      mealType: 'dinner',
      rating: 3,
      status: 'acknowledged',
    });

    await leaveCreate({
      tenantId: t1._id,
      fromDate: '2026-05-10',
      toDate: '2026-05-12',
      reason: 'Home visit',
      status: 'pending',
    });
    await leaveCreate({
      tenantId: t1._id,
      fromDate: '2026-05-15',
      toDate: '2026-05-16',
      reason: 'Exam',
      status: 'approved',
    });
    await leaveCreate({
      tenantId: t2._id,
      fromDate: '2026-05-10',
      toDate: '2026-05-11',
      reason: 'Travel',
      status: 'rejected',
    });

    const attAggSpy = vi.spyOn(AttendanceRecord, 'aggregate');
    const mealAggSpy = vi.spyOn(MealFeedback, 'aggregate');
    const leaveAggSpy = vi.spyOn(LeaveApplication, 'aggregate');

    try {
      // Attendance
      attAggSpy.mockClear();
      const attRes = await req(
        'GET',
        '/api/v1/attendance?search=Zeta&fromDate=2026-05-10&toDate=2026-05-12&status=present&include=statusCounts',
        token,
      );
      expect(attRes.status).toBe(200);
      expect(getMeta(attRes.json).total).toBe(1);
      expect(getMeta(attRes.json).statusCounts).toEqual({
        all: 2,
        present: 1,
        absent: 1,
        on_leave: 0,
        not_returned: 0,
      });
      expect(attAggSpy).toHaveBeenCalledTimes(1);

      attAggSpy.mockClear();
      const attEmpty = await req(
        'GET',
        '/api/v1/attendance?search=NoMatchResidentXYZ&include=statusCounts',
        token,
      );
      expect(attEmpty.status).toBe(200);
      expect(getMeta(attEmpty.json).statusCounts).toEqual({
        all: 0,
        present: 0,
        absent: 0,
        on_leave: 0,
        not_returned: 0,
      });
      expect(attAggSpy).toHaveBeenCalledTimes(0);

      // Meals feedback
      mealAggSpy.mockClear();
      const mealRes = await req(
        'GET',
        '/api/v1/meals/feedback?search=Zeta&date=2026-05-10&status=submitted&include=statusCounts',
        token,
      );
      expect(mealRes.status).toBe(200);
      expect(getMeta(mealRes.json).total).toBe(1);
      expect(getMeta(mealRes.json).statusCounts).toEqual({
        all: 2,
        submitted: 1,
        acknowledged: 0,
        actioned: 1,
      });
      expect(mealAggSpy).toHaveBeenCalledTimes(1);

      mealAggSpy.mockClear();
      const mealEmpty = await req(
        'GET',
        '/api/v1/meals/feedback?search=NoMatchResidentXYZ&include=statusCounts',
        token,
      );
      expect(mealEmpty.status).toBe(200);
      expect(getMeta(mealEmpty.json).statusCounts).toEqual({
        all: 0,
        submitted: 0,
        acknowledged: 0,
        actioned: 0,
      });
      expect(mealAggSpy).toHaveBeenCalledTimes(0);

      // Leaves
      leaveAggSpy.mockClear();
      const leaveRes = await req(
        'GET',
        '/api/v1/leaves?search=Zeta&status=pending&include=statusCounts',
        token,
      );
      expect(leaveRes.status).toBe(200);
      expect(getMeta(leaveRes.json).total).toBe(1);
      expect(getMeta(leaveRes.json).statusCounts).toEqual({
        all: 2,
        pending: 1,
        approved: 1,
        rejected: 0,
        cancelled: 0,
      });
      expect(leaveAggSpy).toHaveBeenCalledTimes(1);

      leaveAggSpy.mockClear();
      const leaveEmpty = await req(
        'GET',
        '/api/v1/leaves?search=NoMatchResidentXYZ&include=statusCounts',
        token,
      );
      expect(leaveEmpty.status).toBe(200);
      expect(getMeta(leaveEmpty.json).statusCounts).toEqual({
        all: 0,
        pending: 0,
        approved: 0,
        rejected: 0,
        cancelled: 0,
      });
      expect(leaveAggSpy).toHaveBeenCalledTimes(0);
    } finally {
      attAggSpy.mockRestore();
      mealAggSpy.mockRestore();
      leaveAggSpy.mockRestore();
    }
  });
});

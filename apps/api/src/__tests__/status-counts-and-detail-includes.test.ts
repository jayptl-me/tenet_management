import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Asset } from '../models/asset.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { Visitor } from '../models/visitor.js';
import { WashingMachine } from '../models/washingMachine.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { Complaint } from '../models/complaint.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import invoiceRoutes from '../routes/invoices.js';
import paymentRoutes from '../routes/payments.js';
import assetRoutes from '../routes/assets.js';
import electricityRoutes from '../routes/electricity.js';
import attendanceRoutes from '../routes/attendance.js';
import visitorRoutes from '../routes/visitors.js';
import washingMachineRoutes from '../routes/washingMachines.js';
import leaveRoutes from '../routes/leaves.js';
import mealRoutes from '../routes/meals.js';
import roomRoutes from '../routes/rooms.js';
import tenantRoutes from '../routes/tenants.js';
import guardianRoutes from '../routes/guardians.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/invoices', invoiceRoutes);
  api.route('/payments', paymentRoutes);
  api.route('/assets', assetRoutes);
  api.route('/electricity', electricityRoutes);
  api.route('/attendance', attendanceRoutes);
  api.route('/visitors', visitorRoutes);
  api.route('/washing-machines', washingMachineRoutes);
  api.route('/leaves', leaveRoutes);
  api.route('/meals', mealRoutes);
  api.route('/rooms', roomRoutes);
  api.route('/tenants', tenantRoutes);
  api.route('/guardians', guardianRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

async function req(
  method: string,
  path: string,
  token?: string,
): Promise<{ status: number; json: Json }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await app.request(path, { method, headers });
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
const assetCreate = Asset.create.bind(Asset) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const billCreate = ElectricityBill.create.bind(ElectricityBill) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const attendanceCreate = AttendanceRecord.create.bind(AttendanceRecord) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const visitorCreate = Visitor.create.bind(Visitor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const machineCreate = WashingMachine.create.bind(WashingMachine) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const leaveCreate = LeaveApplication.create.bind(LeaveApplication) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const feedbackCreate = MealFeedback.create.bind(MealFeedback) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const complaintCreate = Complaint.create.bind(Complaint) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;

let seq = 0;
function next(): number {
  seq += 1;
  return seq;
}

function nextInvNum(month: string): string {
  return `INV-${month.replace('-', '')}-${String(next()).padStart(3, '0')}`;
}

async function seedAdmin(): Promise<{ adminId: string; token: string }> {
  const n = next();
  const admin = await userCreate({
    name: `Counts Admin ${n}`,
    email: `counts-admin-${n}@example.com`,
    phone: `+9198${String(30000000 + n).slice(-8)}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(admin._id), role: 'admin' });
  return { adminId: String(admin._id), token };
}

async function seedFloorRoom(label: string) {
  const n = next();
  const floor = await floorCreate({
    floorNumber: 100 + n,
    label: `Counts Floor ${label}-${n}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    roomNumber: `CR${1000 + n}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
    isActive: true,
  });
  return { floor, room };
}

async function seedTenantUser(
  name: string,
  room: AnyDoc,
  floor: AnyDoc,
  opts: { isActive?: boolean; bedNumber?: number } = {},
) {
  const n = next();
  const user = await userCreate({
    name,
    email: `counts-tenant-${n}@example.com`,
    phone: `+9197${String(40000000 + n).slice(-8)}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: opts.isActive ?? true,
  });
  const bedLabels = ['A', 'B', 'C', 'D'] as const;
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: room._id,
    floorId: floor._id,
    bedId: bedLabels[(opts.bedNumber ?? 1) - 1] ?? 'A',
    monthlyRent: 8000,
    securityDeposit: 16000,
    moveInDate: new Date('2026-01-01T00:00:00.000Z'),
    isActive: opts.isActive ?? true,
  });
  const token = await signAccessToken({ sub: String(user._id), role: 'tenant' });
  return { user, tenant, token };
}

describe('Admin list opt-in include=counts', () => {
  it('GET /invoices returns filtered statusCounts only when include=counts is passed', async () => {
    const { token } = await seedAdmin();
    const { floor, room } = await seedFloorRoom('Inv');
    const { tenant: t1 } = await seedTenantUser('Invoice Tenant 1', room, floor, { bedNumber: 1 });
    const { tenant: t2 } = await seedTenantUser('Invoice Tenant 2', room, floor, { bedNumber: 2 });

    await invoiceCreate({
      invoiceNumber: nextInvNum('2026-04'),
      tenantId: t1._id,
      roomId: room._id,
      month: '2026-04',
      rentAmount: 8000,
      items: [{ description: 'Rent', amount: 8000, type: 'rent' }],
      totalAmount: 8000,
      dueDate: new Date('2026-04-10T00:00:00.000Z'),
      status: 'sent',
    });
    await invoiceCreate({
      invoiceNumber: nextInvNum('2026-04'),
      tenantId: t2._id,
      roomId: room._id,
      month: '2026-04',
      rentAmount: 8000,
      items: [{ description: 'Rent', amount: 8000, type: 'rent' }],
      totalAmount: 8000,
      dueDate: new Date('2026-04-10T00:00:00.000Z'),
      status: 'paid',
    });
    await invoiceCreate({
      invoiceNumber: nextInvNum('2026-03'),
      tenantId: t1._id,
      roomId: room._id,
      month: '2026-03',
      rentAmount: 8000,
      items: [{ description: 'Rent', amount: 8000, type: 'rent' }],
      totalAmount: 8000,
      dueDate: new Date('2026-03-10T00:00:00.000Z'),
      status: 'overdue',
    });

    const without = await req('GET', '/api/v1/invoices?month=2026-04', token);
    expect(without.status).toBe(200);
    expect((without.json.meta as Json).statusCounts).toBeUndefined();

    const withCounts = await req(
      'GET',
      '/api/v1/invoices?month=2026-04&status=sent&include=counts',
      token,
    );
    expect(withCounts.status).toBe(200);
    expect((withCounts.json.data as unknown[]).length).toBe(1);
    expect((withCounts.json.meta as Json).statusCounts).toEqual({
      all: 2,
      draft: 0,
      sent: 1,
      partial: 0,
      paid: 1,
      overdue: 0,
      cancelled: 0,
    });
  });

  it('GET /payments returns filtered statusCounts only when include=counts is passed', async () => {
    const { token } = await seedAdmin();
    const { floor, room } = await seedFloorRoom('Pay');
    const { tenant } = await seedTenantUser('Payment Tenant', room, floor);
    const inv = await invoiceCreate({
      invoiceNumber: nextInvNum('2026-04'),
      tenantId: tenant._id,
      roomId: room._id,
      month: '2026-04',
      rentAmount: 8000,
      items: [{ description: 'Rent', amount: 8000, type: 'rent' }],
      totalAmount: 8000,
      dueDate: new Date('2026-04-10T00:00:00.000Z'),
      status: 'sent',
    });

    await paymentCreate({
      invoiceId: inv._id,
      tenantId: tenant._id,
      type: 'rent',
      month: '2026-04',
      dueDate: new Date('2026-04-10T00:00:00.000Z'),
      amount: 4000,
      method: 'upi',
      status: 'pending_verification',
    });
    await paymentCreate({
      invoiceId: inv._id,
      tenantId: tenant._id,
      type: 'rent',
      month: '2026-04',
      dueDate: new Date('2026-04-10T00:00:00.000Z'),
      amount: 4000,
      method: 'cash',
      status: 'paid',
    });

    const without = await req('GET', `/api/v1/payments?tenantId=${String(tenant._id)}`, token);
    expect(without.status).toBe(200);
    expect((without.json.meta as Json).statusCounts).toBeUndefined();

    const withCounts = await req(
      'GET',
      `/api/v1/payments?tenantId=${String(tenant._id)}&status=pending_verification&include=counts`,
      token,
    );
    expect(withCounts.status).toBe(200);
    expect((withCounts.json.data as unknown[]).length).toBe(1);
    expect((withCounts.json.meta as Json).statusCounts).toEqual({
      all: 2,
      pending: 0,
      pending_verification: 1,
      paid: 1,
      rejected: 0,
      overdue: 0,
      cancelled: 0,
    });
  });

  it('GET /assets returns filtered statusCounts only when include=counts is passed', async () => {
    const { token } = await seedAdmin();
    await assetCreate({
      name: 'Hallway Inverter',
      category: 'electronics',
      location: 'Floor 1',
      quantity: 2,
      status: 'available',
    });
    await assetCreate({
      name: 'Hallway Stabilizer',
      category: 'electronics',
      location: 'Floor 1',
      quantity: 1,
      status: 'under_maintenance',
    });
    await assetCreate({
      name: 'Old Cot',
      category: 'furniture',
      location: 'Store',
      quantity: 1,
      status: 'retired',
    });

    const without = await req('GET', '/api/v1/assets?category=electronics', token);
    expect(without.status).toBe(200);
    expect((without.json.meta as Json).statusCounts).toBeUndefined();

    const withCounts = await req(
      'GET',
      '/api/v1/assets?category=electronics&status=available&include=counts',
      token,
    );
    expect(withCounts.status).toBe(200);
    expect((withCounts.json.data as unknown[]).length).toBe(1);
    expect((withCounts.json.meta as Json).statusCounts).toEqual({
      all: 2,
      available: 1,
      in_use: 0,
      under_maintenance: 1,
      damaged: 0,
      retired: 0,
    });
  });

  it('GET /electricity supports include=linkedInvoices,counts and respects month filter', async () => {
    const { token } = await seedAdmin();
    const { room: room1 } = await seedFloorRoom('Elec1');
    const { room: room2 } = await seedFloorRoom('Elec2');

    await billCreate({
      month: '2026-04',
      totalBillAmount: 500,
      status: 'draft',
      roomEntries: [
        {
          roomId: room1._id,
          previousReading: 100,
          currentReading: 150,
          unitsConsumed: 50,
          ratePerUnit: 10,
          amount: 500,
        },
      ],
    });
    await billCreate({
      month: '2026-03',
      totalBillAmount: 600,
      status: 'finalized',
      roomEntries: [
        {
          roomId: room2._id,
          previousReading: 200,
          currentReading: 260,
          unitsConsumed: 60,
          ratePerUnit: 10,
          amount: 600,
        },
      ],
    });
    await billCreate({
      month: '2026-02',
      totalBillAmount: 500,
      status: 'distributed',
      roomEntries: [
        {
          roomId: room1._id,
          previousReading: 50,
          currentReading: 100,
          unitsConsumed: 50,
          ratePerUnit: 10,
          amount: 500,
        },
      ],
    });

    const without = await req('GET', '/api/v1/electricity', token);
    expect(without.status).toBe(200);
    expect((without.json.meta as Json).statusCounts).toBeUndefined();

    const withCounts = await req(
      'GET',
      '/api/v1/electricity?status=draft&include=linkedInvoices,counts',
      token,
    );
    expect(withCounts.status).toBe(200);
    expect((withCounts.json.data as unknown[]).length).toBe(1);
    expect((withCounts.json.meta as Json).statusCounts).toEqual({
      all: 3,
      draft: 1,
      finalized: 1,
      distributed: 1,
      voided: 0,
    });

    const monthScoped = await req(
      'GET',
      '/api/v1/electricity?month=2026-04&status=finalized&include=counts',
      token,
    );
    expect(monthScoped.status).toBe(200);
    expect((monthScoped.json.data as unknown[]).length).toBe(0);
    expect((monthScoped.json.meta as Json).statusCounts).toEqual({
      all: 1,
      draft: 1,
      finalized: 0,
      distributed: 0,
      voided: 0,
    });
  });

  it('GET /attendance returns filtered statusCounts and zeroed counts on empty search', async () => {
    const { token } = await seedAdmin();
    const { floor, room } = await seedFloorRoom('Att');
    const { tenant: t1 } = await seedTenantUser('Aarav Sharma', room, floor, { bedNumber: 1 });
    const { tenant: t2 } = await seedTenantUser('Meera Nair', room, floor, { bedNumber: 2 });

    await attendanceCreate({
      tenantId: t1._id,
      date: '2026-04-12',
      status: 'present',
      method: 'manual',
    });
    await attendanceCreate({
      tenantId: t2._id,
      date: '2026-04-12',
      status: 'not_returned',
      method: 'manual',
    });

    const without = await req('GET', '/api/v1/attendance?date=2026-04-12', token);
    expect(without.status).toBe(200);
    expect((without.json.meta as Json).statusCounts).toBeUndefined();

    const withCounts = await req(
      'GET',
      '/api/v1/attendance?date=2026-04-12&status=present&include=counts',
      token,
    );
    expect(withCounts.status).toBe(200);
    expect((withCounts.json.data as unknown[]).length).toBe(1);
    expect((withCounts.json.meta as Json).statusCounts).toEqual({
      all: 2,
      present: 1,
      absent: 0,
      on_leave: 0,
      not_returned: 1,
    });

    const emptySearch = await req(
      'GET',
      '/api/v1/attendance?search=NoSuchResidentXYZ&include=counts',
      token,
    );
    expect(emptySearch.status).toBe(200);
    expect((emptySearch.json.meta as Json).statusCounts).toEqual({
      all: 0,
      present: 0,
      absent: 0,
      on_leave: 0,
      not_returned: 0,
    });
  });

  it('GET /visitors returns filtered statusCounts only when include=counts is passed', async () => {
    const { token } = await seedAdmin();
    const { floor, room } = await seedFloorRoom('Vis');
    const { tenant } = await seedTenantUser('Visitor Host', room, floor);

    await visitorCreate({
      tenantId: tenant._id,
      visitorName: 'Ramesh Rao',
      visitorPhone: '+919900000001',
      purpose: 'Family visit',
      expectedArrival: new Date('2026-04-15T10:00:00.000Z'),
      status: 'expected',
    });
    await visitorCreate({
      tenantId: tenant._id,
      visitorName: 'Sita Rao',
      visitorPhone: '+919900000002',
      purpose: 'Drop luggage',
      expectedArrival: new Date('2026-04-15T11:00:00.000Z'),
      status: 'arrived',
    });

    const without = await req('GET', `/api/v1/visitors?tenantId=${String(tenant._id)}`, token);
    expect(without.status).toBe(200);
    expect((without.json.meta as Json).statusCounts).toBeUndefined();

    const withCounts = await req(
      'GET',
      `/api/v1/visitors?tenantId=${String(tenant._id)}&status=expected&include=counts`,
      token,
    );
    expect(withCounts.status).toBe(200);
    expect((withCounts.json.data as unknown[]).length).toBe(1);
    expect((withCounts.json.meta as Json).statusCounts).toEqual({
      all: 2,
      expected: 1,
      arrived: 1,
      departed: 0,
      cancelled: 0,
    });
  });

  it('GET /washing-machines returns floor-filtered statusCounts only when include=counts is passed', async () => {
    const { token } = await seedAdmin();
    const { floor: floorA } = await seedFloorRoom('WMA');
    const { floor: floorB } = await seedFloorRoom('WMB');

    await machineCreate({
      floorId: floorA._id,
      machineNumber: 1,
      status: 'available',
    });
    await machineCreate({
      floorId: floorA._id,
      machineNumber: 2,
      status: 'under_maintenance',
    });
    await machineCreate({
      floorId: floorB._id,
      machineNumber: 1,
      status: 'down',
    });

    const without = await req(
      'GET',
      `/api/v1/washing-machines?floorId=${String(floorA._id)}`,
      token,
    );
    expect(without.status).toBe(200);
    expect((without.json.meta as Json).statusCounts).toBeUndefined();

    const withCounts = await req(
      'GET',
      `/api/v1/washing-machines?floorId=${String(floorA._id)}&status=available&include=counts`,
      token,
    );
    expect(withCounts.status).toBe(200);
    expect((withCounts.json.data as unknown[]).length).toBe(1);
    expect((withCounts.json.meta as Json).statusCounts).toEqual({
      all: 2,
      available: 1,
      in_use: 0,
      under_maintenance: 1,
      down: 0,
    });
  });

  it('GET /leaves returns filtered statusCounts and zeroed counts on empty search', async () => {
    const { token } = await seedAdmin();
    const { floor, room } = await seedFloorRoom('Lv');
    const { tenant } = await seedTenantUser('Leave Resident', room, floor);

    await leaveCreate({
      tenantId: tenant._id,
      fromDate: '2026-04-20',
      toDate: '2026-04-22',
      reason: 'Home visit',
      status: 'pending',
    });
    await leaveCreate({
      tenantId: tenant._id,
      fromDate: '2026-05-01',
      toDate: '2026-05-03',
      reason: 'Festival',
      status: 'approved',
    });

    const without = await req('GET', `/api/v1/leaves?tenantId=${String(tenant._id)}`, token);
    expect(without.status).toBe(200);
    expect((without.json.meta as Json).statusCounts).toBeUndefined();

    const withCounts = await req(
      'GET',
      `/api/v1/leaves?tenantId=${String(tenant._id)}&status=pending&include=counts`,
      token,
    );
    expect(withCounts.status).toBe(200);
    expect((withCounts.json.data as unknown[]).length).toBe(1);
    expect((withCounts.json.meta as Json).statusCounts).toEqual({
      all: 2,
      pending: 1,
      approved: 1,
      rejected: 0,
      cancelled: 0,
    });

    const emptySearch = await req(
      'GET',
      '/api/v1/leaves?search=NoSuchLeavePersonXYZ&include=counts',
      token,
    );
    expect(emptySearch.status).toBe(200);
    expect((emptySearch.json.meta as Json).statusCounts).toEqual({
      all: 0,
      pending: 0,
      approved: 0,
      rejected: 0,
      cancelled: 0,
    });
  });

  it('GET /meals/feedback returns filtered statusCounts and zeroed counts on empty search', async () => {
    const { token } = await seedAdmin();
    const { floor, room } = await seedFloorRoom('Meal');
    const { tenant } = await seedTenantUser('Meal Reviewer', room, floor);

    await feedbackCreate({
      tenantId: tenant._id,
      date: '2026-04-12',
      mealType: 'lunch',
      rating: 4,
      comment: 'Tasty dal',
      status: 'submitted',
    });
    await feedbackCreate({
      tenantId: tenant._id,
      date: '2026-04-12',
      mealType: 'dinner',
      rating: 2,
      comment: 'Too salty',
      status: 'actioned',
    });

    const without = await req('GET', '/api/v1/meals/feedback?date=2026-04-12', token);
    expect(without.status).toBe(200);
    expect((without.json.meta as Json).statusCounts).toBeUndefined();

    const withCounts = await req(
      'GET',
      '/api/v1/meals/feedback?date=2026-04-12&status=submitted&include=counts',
      token,
    );
    expect(withCounts.status).toBe(200);
    expect((withCounts.json.data as unknown[]).length).toBe(1);
    expect((withCounts.json.meta as Json).statusCounts).toEqual({
      all: 2,
      submitted: 1,
      acknowledged: 0,
      actioned: 1,
    });

    const emptySearch = await req(
      'GET',
      '/api/v1/meals/feedback?search=NoSuchMealReviewerXYZ&include=counts',
      token,
    );
    expect(emptySearch.status).toBe(200);
    expect((emptySearch.json.meta as Json).statusCounts).toEqual({
      all: 0,
      submitted: 0,
      acknowledged: 0,
      actioned: 0,
    });
  });

  it('GET /rooms returns isActive statusCounts alongside occupantCounts', async () => {
    const { token } = await seedAdmin();
    const { floor } = await seedFloorRoom('Rm');
    await roomCreate({
      roomNumber: `CR-${next()}`,
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 7500,
      beds: Room.generateBeds(2),
      isActive: false,
    });

    const without = await req('GET', `/api/v1/rooms?floorId=${String(floor._id)}`, token);
    expect(without.status).toBe(200);
    expect((without.json.meta as Json).statusCounts).toBeUndefined();

    const withCounts = await req(
      'GET',
      `/api/v1/rooms?floorId=${String(floor._id)}&isActive=true&include=occupantCounts,counts`,
      token,
    );
    expect(withCounts.status).toBe(200);
    expect((withCounts.json.data as unknown[]).length).toBe(1);
    expect((withCounts.json.meta as Json).statusCounts).toEqual({
      all: 2,
      true: 1,
      false: 1,
    });
  });

  it('GET /tenants returns isActive statusCounts alongside dues and zeroed counts on empty search', async () => {
    const { token } = await seedAdmin();
    const { floor, room } = await seedFloorRoom('Ten');
    await seedTenantUser('Active Resident', room, floor, { isActive: true, bedNumber: 1 });
    await seedTenantUser('CheckedOut Resident', room, floor, { isActive: false, bedNumber: 2 });

    const without = await req('GET', `/api/v1/tenants?floorId=${String(floor._id)}`, token);
    expect(without.status).toBe(200);
    expect((without.json.meta as Json).statusCounts).toBeUndefined();

    const withCounts = await req(
      'GET',
      `/api/v1/tenants?floorId=${String(floor._id)}&isActive=true&include=dues,counts`,
      token,
    );
    expect(withCounts.status).toBe(200);
    expect((withCounts.json.data as unknown[]).length).toBe(1);
    expect((withCounts.json.meta as Json).statusCounts).toEqual({
      all: 2,
      true: 1,
      false: 1,
    });

    const emptySearch = await req(
      'GET',
      '/api/v1/tenants?search=NoSuchTenantXYZ&include=dues,counts',
      token,
    );
    expect(emptySearch.status).toBe(200);
    expect((emptySearch.json.meta as Json).statusCounts).toEqual({
      all: 0,
      true: 0,
      false: 0,
    });
  });
});

describe('Detail opt-in includes (invoices/:id?include=dues & tenants/:id?include=summary)', () => {
  it('GET /invoices/:id?include=dues matches /tenants/:id/dues and enforces auth', async () => {
    const { token: adminToken } = await seedAdmin();
    const { floor, room } = await seedFloorRoom('InvDues');
    const { tenant, token: ownerToken } = await seedTenantUser('Owner Tenant', room, floor, {
      bedNumber: 1,
    });
    const { token: otherToken } = await seedTenantUser('Other Tenant', room, floor, {
      bedNumber: 2,
    });

    const invoice = await invoiceCreate({
      invoiceNumber: nextInvNum('2026-04'),
      tenantId: tenant._id,
      roomId: room._id,
      month: '2026-04',
      rentAmount: 8000,
      items: [{ description: 'Rent', amount: 8000, type: 'rent' }],
      totalAmount: 8000,
      dueDate: new Date('2026-04-10T00:00:00.000Z'),
      status: 'sent',
    });

    const unauth = await req('GET', `/api/v1/invoices/${String(invoice._id)}?include=dues`);
    expect(unauth.status).toBe(401);

    const forbidden = await req(
      'GET',
      `/api/v1/invoices/${String(invoice._id)}?include=dues`,
      otherToken,
    );
    expect(forbidden.status).toBe(403);

    const without = await req('GET', `/api/v1/invoices/${String(invoice._id)}`, adminToken);
    expect(without.status).toBe(200);
    expect((without.json.data as Json).dues).toBeUndefined();

    const [withDuesAdmin, withDuesOwner, directDues] = await Promise.all([
      req('GET', `/api/v1/invoices/${String(invoice._id)}?include=dues`, adminToken),
      req('GET', `/api/v1/invoices/${String(invoice._id)}?include=dues`, ownerToken),
      req('GET', `/api/v1/tenants/${String(tenant._id)}/dues`, adminToken),
    ]);

    expect(withDuesAdmin.status).toBe(200);
    expect(withDuesOwner.status).toBe(200);
    expect(directDues.status).toBe(200);
    expect((withDuesAdmin.json.data as Json).dues).toEqual(directDues.json.data);
    expect((withDuesOwner.json.data as Json).dues).toEqual(directDues.json.data);
  });

  it('GET /tenants/:id?include=summary matches sub-resource endpoints and scopes draft invoices by role', async () => {
    const { token: adminToken } = await seedAdmin();
    const { floor, room } = await seedFloorRoom('TenSum');
    const { tenant, token: ownerToken } = await seedTenantUser('Summary Owner', room, floor, {
      bedNumber: 1,
    });
    const { token: otherToken } = await seedTenantUser('Summary Other', room, floor, {
      bedNumber: 2,
    });

    const guardianUser = await userCreate({
      name: 'Parent Guardian',
      email: `counts-guardian-${next()}@example.com`,
      phone: `+9198${String(50000000 + next()).slice(-8)}`,
      passwordHash: 'dummyhash',
      role: 'guardian',
      isActive: true,
    });
    await guardianCreate({
      userId: guardianUser._id,
      tenantId: tenant._id,
      name: 'Parent Guardian',
      phone: '+919811112222',
      relation: 'father',
      isActive: true,
    });
    const issuedInv = await invoiceCreate({
      invoiceNumber: nextInvNum('2026-04'),
      tenantId: tenant._id,
      roomId: room._id,
      month: '2026-04',
      rentAmount: 8000,
      items: [{ description: 'Rent', amount: 8000, type: 'rent' }],
      totalAmount: 8000,
      dueDate: new Date('2026-04-10T00:00:00.000Z'),
      status: 'sent',
    });
    await invoiceCreate({
      invoiceNumber: nextInvNum('2026-05'),
      tenantId: tenant._id,
      roomId: room._id,
      month: '2026-05',
      rentAmount: 8000,
      items: [{ description: 'Rent', amount: 8000, type: 'rent' }],
      totalAmount: 8000,
      dueDate: new Date('2026-05-10T00:00:00.000Z'),
      status: 'draft',
    });
    await paymentCreate({
      invoiceId: issuedInv._id,
      tenantId: tenant._id,
      type: 'rent',
      month: '2026-04',
      dueDate: new Date('2026-04-10T00:00:00.000Z'),
      amount: 3000,
      method: 'upi',
      status: 'paid',
    });
    await complaintCreate({
      tenantId: tenant._id,
      roomId: room._id,
      category: 'electricity',
      title: 'Fan noise',
      description: 'Ceiling fan rattles at speed 3',
      status: 'open',
    });

    const unauth = await req('GET', `/api/v1/tenants/${String(tenant._id)}?include=summary`);
    expect(unauth.status).toBe(401);

    const forbidden = await req(
      'GET',
      `/api/v1/tenants/${String(tenant._id)}?include=summary`,
      otherToken,
    );
    expect(forbidden.status).toBe(403);

    const without = await req('GET', `/api/v1/tenants/${String(tenant._id)}`, adminToken);
    expect(without.status).toBe(200);
    expect((without.json.data as Json).summary).toBeUndefined();

    const [
      adminSummaryRes,
      ownerSummaryRes,
      directDues,
      directGuardians,
      directPayments,
      directInvoices,
      directComplaints,
      directActivity,
    ] = await Promise.all([
      req('GET', `/api/v1/tenants/${String(tenant._id)}?include=summary`, adminToken),
      req('GET', `/api/v1/tenants/${String(tenant._id)}?include=summary`, ownerToken),
      req('GET', `/api/v1/tenants/${String(tenant._id)}/dues`, adminToken),
      req('GET', `/api/v1/guardians?tenantId=${String(tenant._id)}&limit=10`, adminToken),
      req('GET', `/api/v1/tenants/${String(tenant._id)}/payments?limit=20`, adminToken),
      req('GET', `/api/v1/tenants/${String(tenant._id)}/invoices?limit=20`, adminToken),
      req('GET', `/api/v1/tenants/${String(tenant._id)}/complaints?limit=20`, adminToken),
      req('GET', `/api/v1/tenants/${String(tenant._id)}/activity?limit=20`, adminToken),
    ]);

    expect(adminSummaryRes.status).toBe(200);
    expect(ownerSummaryRes.status).toBe(200);

    const adminSummary = (adminSummaryRes.json.data as Json).summary as Json;
    expect(adminSummary.dues).toEqual(directDues.json.data);
    expect((adminSummary.guardians as unknown[]).length).toBe(
      (directGuardians.json.data as unknown[]).length,
    );
    expect((adminSummary.payments as unknown[]).length).toBe(
      (directPayments.json.data as unknown[]).length,
    );
    expect((adminSummary.invoices as unknown[]).length).toBe(
      (directInvoices.json.data as unknown[]).length,
    );
    expect((adminSummary.complaints as unknown[]).length).toBe(
      (directComplaints.json.data as unknown[]).length,
    );
    expect((adminSummary.activity as unknown[]).length).toBe(
      (directActivity.json.data as unknown[]).length,
    );

    // Admin sees both issued and draft invoices; owning tenant excludes drafts
    const adminInvoices = adminSummary.invoices as Array<{ status: string }>;
    expect(adminInvoices.some((inv) => inv.status === 'draft')).toBe(true);

    const ownerSummary = (ownerSummaryRes.json.data as Json).summary as Json;
    const ownerInvoices = ownerSummary.invoices as Array<{ status: string }>;
    expect(ownerInvoices.some((inv) => inv.status === 'draft')).toBe(false);
    expect(ownerInvoices.length).toBe(1);
  });
});

/**
 * §2.5 exposure residuals (L-91, F1-22 + A3 + A4-minus-adminNotes):
 *  - Staff emails never ride resident/guardian payloads (services
 *    lastUpdatedBy, notice author); admin payloads keep them.
 *  - Attendance internal fields (verificationNotes, archiveReason,
 *    verifiedBy) are absent for tenant/guardian, present for admin.
 *  - Payment internals (idempotencyKey, voidReason, verifiedBy) are
 *    absent for tenant/guardian, present for admin.
 *  - A3: guardians are refused before any washing-machine query on the
 *    list and floor routes; tenant floor-scoping and admin full lists
 *    unchanged.
 *
 * adminNotes is deliberately NOT covered here (ASK A-029 open).
 */
import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Guardian } from '../models/guardian.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { NoticePost } from '../models/noticePost.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { WashingMachine } from '../models/washingMachine.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import serviceRoutes from '../routes/services.js';
import noticeRoutes from '../routes/notices.js';
import attendanceRoutes from '../routes/attendance.js';
import guardianRoutes from '../routes/guardians.js';
import paymentRoutes from '../routes/payments.js';
import invoiceRoutes from '../routes/invoices.js';
import washingRoutes from '../routes/washingMachines.js';
import tenantRoutes from '../routes/tenants.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/services', serviceRoutes);
api.route('/notices', noticeRoutes);
api.route('/attendance', attendanceRoutes);
api.route('/guardians', guardianRoutes);
api.route('/payments', paymentRoutes);
api.route('/invoices', invoiceRoutes);
api.route('/washing-machines', washingRoutes);
api.route('/tenants', tenantRoutes);
app.route('/', api);

async function req(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<{ status: number; json: Json }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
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
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const paymentCreate = Payment.create.bind(Payment) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

let counter = 0;
function stamp(): string {
  counter += 1;
  return `${Date.now()}${counter}`;
}

interface Seeded {
  adminId: string;
  adminToken: string;
  tenantId: string;
  tenantToken: string;
  guardianToken: string;
  floorId: string;
  roomId: string;
}

async function seedHouse(privacy?: Json): Promise<Seeded> {
  const n = stamp();
  const floor = await Floor.create({
    floorNumber: 300000 + Math.floor(Math.random() * 600000),
    label: `L91F ${n}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `X${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  const admin = await userCreate({
    name: 'Office Manager',
    email: `l91-admin-${n}@example.com`,
    phone: `+9100${'10'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'admin',
    isActive: true,
  });
  const tenantUser = await userCreate({
    name: 'Resident',
    email: `l91-tenant-${n}@example.com`,
    phone: `+9100${'11'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: tenantUser._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 9000,
    isActive: true,
    verificationProfile: { dob: new Date('1998-01-01T00:00:00.000Z') },
    ...(privacy ? { privacy } : {}),
  });
  const guardianUser = await userCreate({
    name: 'Guardian',
    email: `l91-guardian-${n}@example.com`,
    phone: `+9100${'12'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'guardian',
    isActive: true,
  });
  await Guardian.create({
    userId: guardianUser._id,
    tenantId: tenant._id,
    name: 'Guardian',
    phone: guardianUser.phone,
    email: guardianUser.email,
    relation: 'father',
    isActive: true,
  });
  return {
    adminId: String(admin._id),
    adminToken: await signAccessToken({ sub: String(admin._id), role: 'admin' }),
    tenantId: String(tenant._id),
    tenantToken: await signAccessToken({ sub: String(tenantUser._id), role: 'tenant' }),
    guardianToken: await signAccessToken({ sub: String(guardianUser._id), role: 'guardian' }),
    floorId: String(floor._id),
    roomId: String(room._id),
  };
}

describe('§2.5 exposures (L-91)', () => {
  it('F1-22 services: staff email absent for tenant/guardian, present for admin', async () => {
    const h = await seedHouse();
    const service = await ServiceStatus.create({
      floorId: new mongoose.Types.ObjectId(h.floorId),
      serviceType: 'water',
      status: 'operational',
      lastUpdatedBy: new mongoose.Types.ObjectId(h.adminId),
    });

    const list = await req('GET', '/api/v1/services', { token: h.tenantToken });
    expect(list.status, 'tenant').toBe(200);
    const row = (list.json.data as Json[])[0]!;
    expect((row.lastUpdatedBy as Json).name).toBe('Office Manager');
    expect((row.lastUpdatedBy as Json).email).toBeUndefined();

    const detail = await req('GET', `/api/v1/services/${String(service._id)}`, {
      token: h.tenantToken,
    });
    expect(detail.status, 'tenant').toBe(200);
    expect(((detail.json.data as Json).lastUpdatedBy as Json).email).toBeUndefined();

    const floorFeed = await req('GET', `/api/v1/services/floor/${h.floorId}/with-complaints`, {
      token: h.tenantToken,
    });
    expect(floorFeed.status, 'tenant').toBe(200);
    const feedRow = ((floorFeed.json.data as Json).services as Json[])[0]!;
    expect((feedRow.lastUpdatedBy as Json).email).toBeUndefined();

    // Guardians are denied services read access altogether (403, no staff email leaked).
    expect((await req('GET', '/api/v1/services', { token: h.guardianToken })).status).toBe(403);
    expect(
      (await req('GET', `/api/v1/services/${String(service._id)}`, { token: h.guardianToken }))
        .status,
    ).toBe(403);
    expect(
      (
        await req('GET', `/api/v1/services/floor/${h.floorId}/with-complaints`, {
          token: h.guardianToken,
        })
      ).status,
    ).toBe(403);

    // Positive control: admin payload keeps the staff email.
    const adminList = await req('GET', '/api/v1/services', { token: h.adminToken });
    const adminRow = (adminList.json.data as Json[])[0]!;
    expect((adminRow.lastUpdatedBy as Json).email).toBeTruthy();
  });

  it('F1-22 notices: author email absent for tenant/guardian, present for admin', async () => {
    const h = await seedHouse();
    const notice = await NoticePost.create({
      title: 'Water shutoff',
      content: 'Water will be off on Sunday morning.',
      authorId: new mongoose.Types.ObjectId(h.adminId),
      targetType: 'all',
      targetIds: [],
    });
    const noticeId = String(notice._id);

    for (const [label, token] of [
      ['tenant', h.tenantToken],
      ['guardian', h.guardianToken],
    ] as const) {
      const feed = await req('GET', '/api/v1/notices', { token });
      expect(feed.status, label).toBe(200);
      const row = (feed.json.data as Json[])[0]!;
      expect((row.author as Json).name).toBe('Office Manager');
      expect((row.author as Json).email).toBeUndefined();

      const detail = await req('GET', `/api/v1/notices/${noticeId}`, { token });
      expect(detail.status, label).toBe(200);
      expect(((detail.json.data as Json).author as Json).email).toBeUndefined();
    }

    const adminDetail = await req('GET', `/api/v1/notices/${noticeId}`, {
      token: h.adminToken,
    });
    expect(((adminDetail.json.data as Json).author as Json).email).toBeTruthy();
  });

  it('A4 attendance: internal fields absent for tenant + guardian (full), present for admin', async () => {
    const h = await seedHouse({
      guardianAttendanceSharing: 'full',
      guardianDuesSharing: 'full',
    });
    const record = await AttendanceRecord.create({
      tenantId: h.tenantId,
      date: '2026-06-02',
      status: 'present',
      method: 'manual',
      checkIn: new Date('2026-06-02T09:00:00.000Z'),
      verificationNotes: 'office verification note',
      archiveReason: 'duplicate entry',
      verifiedBy: new mongoose.Types.ObjectId(h.adminId),
      verifiedAt: new Date('2026-06-02T10:00:00.000Z'),
    });
    const recordId = String(record._id);

    for (const [label, token] of [
      ['tenant', h.tenantToken],
      ['guardian', h.guardianToken],
    ] as const) {
      const detail = await req('GET', `/api/v1/attendance/${recordId}`, { token });
      expect(detail.status, label).toBe(200);
      const data = detail.json.data as Json;
      expect(data.verificationNotes).toBeUndefined();
      expect(data.archiveReason).toBeUndefined();
      expect(data.verifiedBy).toBeUndefined();
      // Own-record operational fields stay.
      expect(data.checkIn).toBeTruthy();
    }

    // Guardian ward list (full mode) strips the same three.
    const wardList = await req('GET', '/api/v1/guardians/me/ward/attendance', {
      token: h.guardianToken,
    });
    expect(wardList.status).toBe(200);
    const wardRow = (wardList.json.data as Json[])[0]!;
    expect(wardRow.verificationNotes).toBeUndefined();
    expect(wardRow.archiveReason).toBeUndefined();
    expect(wardRow.verifiedBy).toBeUndefined();
    expect(wardRow.checkInTime).toBeTruthy();

    // Positive control: admin detail keeps them.
    const adminDetail = await req('GET', `/api/v1/attendance/${recordId}`, {
      token: h.adminToken,
    });
    expect(adminDetail.status).toBe(200);
    const adminData = adminDetail.json.data as Json;
    expect(adminData.verificationNotes).toBe('office verification note');
    // Detail route never populated verifiedBy's name (pre-existing shape:
    // {_id, name: undefined}); presence for staff is the control here.
    expect(adminData.verifiedBy).toBeTruthy();
  });

  it('A4 payments: internals absent for tenant/guardian, present for admin', async () => {
    const h = await seedHouse({ guardianDuesSharing: 'full' });
    const invoice = await invoiceCreate({
      invoiceNumber: `INV-202612-${stamp().slice(-3)}`,
      tenantId: h.tenantId,
      month: '2026-12',
      lineItems: [{ description: 'Room Rent', amount: 9000, type: 'rent' }],
      rentAmount: 9000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 9000,
      status: 'sent',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
    });
    const payment = await paymentCreate({
      tenantId: h.tenantId,
      invoiceId: invoice._id,
      amount: 1000,
      type: 'rent',
      method: 'upi',
      status: 'cancelled',
      month: '2026-12',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      utrNumber: 'UTRL91KEEP0001',
      verifiedBy: new mongoose.Types.ObjectId(h.adminId),
      voidReason: 'duplicate collection',
      idempotencyKey: `idem-${stamp()}`,
    });
    const paymentId = String(payment._id);

    for (const [label, token] of [
      ['tenant', h.tenantToken],
      ['guardian', h.guardianToken],
    ] as const) {
      const detail = await req('GET', `/api/v1/payments/${paymentId}`, { token });
      expect(detail.status, label).toBe(200);
      const data = detail.json.data as Json;
      expect(data.idempotencyKey, label).toBeUndefined();
      expect(data.voidReason, label).toBeUndefined();
      expect(data.verifiedBy, label).toBeUndefined();
      // Own/ward payment evidence stays.
      expect(data.utrNumber).toBe('UTRL91KEEP0001');
    }

    const receipt = await req('GET', `/api/v1/payments/${paymentId}/receipt`, {
      token: h.tenantToken,
    });
    expect(receipt.status).toBe(200);
    expect((receipt.json.data as Json).idempotencyKey).toBeUndefined();

    const mine = await req('GET', '/api/v1/payments/my', { token: h.tenantToken });
    const mineRow = (mine.json.data as Json[])[0]!;
    expect(mineRow.idempotencyKey).toBeUndefined();
    expect(mineRow.voidReason).toBeUndefined();

    // Positive control: admin detail keeps the internals.
    const adminDetail = await req('GET', `/api/v1/payments/${paymentId}`, {
      token: h.adminToken,
    });
    expect(adminDetail.status).toBe(200);
    const adminData = adminDetail.json.data as Json;
    expect(adminData.idempotencyKey).toBeTruthy();
    expect(adminData.voidReason).toBe('duplicate collection');
  });

  it('B1: tenant attendance self-list (/my) carries no internal fields', async () => {
    const h = await seedHouse();
    await AttendanceRecord.create({
      tenantId: h.tenantId,
      date: '2026-06-03',
      status: 'present',
      method: 'manual',
      checkIn: new Date('2026-06-03T09:00:00.000Z'),
      verificationNotes: 'office verification note',
      archiveReason: 'duplicate entry',
      verifiedBy: new mongoose.Types.ObjectId(h.adminId),
      verifiedAt: new Date('2026-06-03T10:00:00.000Z'),
    });

    const res = await req('GET', '/api/v1/attendance/my', { token: h.tenantToken });
    expect(res.status).toBe(200);
    const row = (res.json.data as Json[])[0]!;
    expect(row.verificationNotes).toBeUndefined();
    expect(row.archiveReason).toBeUndefined();
    expect(row.verifiedBy).toBeUndefined();
    // Shape otherwise preserved: times + status still ride the row.
    expect(row.checkInTime).toBeTruthy();
    expect(row.status).toBe('present');
    expect((res.json.meta as Json).total).toBe(1);
  });

  it('B2: invoice-detail embedded payments carry no internals for tenant/guardian; admin keeps', async () => {
    const h = await seedHouse({ guardianDuesSharing: 'full' });
    const invoice = await invoiceCreate({
      invoiceNumber: `INV-202612-${stamp().slice(-3)}`,
      tenantId: h.tenantId,
      month: '2026-12',
      lineItems: [{ description: 'Room Rent', amount: 9000, type: 'rent' }],
      rentAmount: 9000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 9000,
      status: 'sent',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
    });
    await paymentCreate({
      tenantId: h.tenantId,
      invoiceId: invoice._id,
      amount: 4000,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-12',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      paidAt: new Date('2026-12-06T00:00:00.000Z'),
      utrNumber: 'UTRL91EMBED001',
      verifiedBy: new mongoose.Types.ObjectId(h.adminId),
      idempotencyKey: `idem-embed-${stamp()}`,
    });
    const invoiceId = String(invoice._id);

    for (const [label, token] of [
      ['tenant', h.tenantToken],
      ['guardian', h.guardianToken],
    ] as const) {
      const res = await req('GET', `/api/v1/invoices/${invoiceId}`, { token });
      expect(res.status, label).toBe(200);
      const embedded = (res.json.data as Json).payments as Json[];
      expect(embedded.length, label).toBe(1);
      expect(embedded[0]!.idempotencyKey, label).toBeUndefined();
      expect(embedded[0]!.verifiedBy, label).toBeUndefined();
      expect(embedded[0]!.voidReason, label).toBeUndefined();
      expect(embedded[0]!.utrNumber).toBe('UTRL91EMBED001');
    }

    const adminRes = await req('GET', `/api/v1/invoices/${invoiceId}`, {
      token: h.adminToken,
    });
    const adminEmbedded = (adminRes.json.data as Json).payments as Json[];
    expect(adminEmbedded[0]!.idempotencyKey).toBeTruthy();
    expect(adminEmbedded[0]!.verifiedBy).toBeTruthy();
  });

  it('FIX-BACK 2 tenants payments sublist: internals stripped for tenant-self, kept for admin, neighbour 404', async () => {
    const h = await seedHouse();
    const other = await seedHouse();
    const invoice = await invoiceCreate({
      invoiceNumber: `INV-202612-${stamp().slice(-3)}`,
      tenantId: h.tenantId,
      month: '2026-12',
      lineItems: [{ description: 'Room Rent', amount: 9000, type: 'rent' }],
      rentAmount: 9000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 9000,
      status: 'sent',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
    });
    await paymentCreate({
      tenantId: h.tenantId,
      invoiceId: invoice._id,
      amount: 1000,
      type: 'rent',
      method: 'upi',
      status: 'cancelled',
      month: '2026-12',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      utrNumber: 'UTRL91SUBLIST1',
      verifiedBy: new mongoose.Types.ObjectId(h.adminId),
      voidReason: 'duplicate collection',
      idempotencyKey: `idem-sublist-${stamp()}`,
    });

    const own = await req('GET', `/api/v1/tenants/${h.tenantId}/payments`, {
      token: h.tenantToken,
    });
    expect(own.status).toBe(200);
    const ownRow = (own.json.data as Json[])[0]!;
    expect(ownRow.idempotencyKey).toBeUndefined();
    expect(ownRow.voidReason).toBeUndefined();
    expect(ownRow.verifiedBy).toBeUndefined();
    expect(ownRow.utrNumber).toBe('UTRL91SUBLIST1');

    const adminRes = await req('GET', `/api/v1/tenants/${h.tenantId}/payments`, {
      token: h.adminToken,
    });
    expect(adminRes.status).toBe(200);
    const adminRow = (adminRes.json.data as Json[])[0]!;
    expect(adminRow.idempotencyKey).toBeTruthy();
    expect(adminRow.voidReason).toBe('duplicate collection');

    // Neighbour denial unchanged by U4 (helper → 404).
    const neighbour = await req('GET', `/api/v1/tenants/${h.tenantId}/payments`, {
      token: other.tenantToken,
    });
    expect(neighbour.status).toBe(404);
  });

  it('A3 washing list + floor route: guardian refused pre-query; tenant floor-scoped; admin full', async () => {
    const h = await seedHouse();
    const otherFloor = await Floor.create({
      floorNumber: 310000 + Math.floor(Math.random() * 60000),
      label: `L91F-other ${stamp()}`,
      totalRooms: 1,
    });
    await WashingMachine.create({
      machineNumber: 940001,
      floorId: new mongoose.Types.ObjectId(h.floorId),
      status: 'in_use',
      currentUserId: new mongoose.Types.ObjectId(h.tenantId),
    });
    await WashingMachine.create({
      machineNumber: 940002,
      floorId: otherFloor._id,
      status: 'available',
      currentUserId: null,
    });

    const guardianList = await req('GET', '/api/v1/washing-machines', {
      token: h.guardianToken,
    });
    expect(guardianList.status).toBe(403);
    expect(JSON.stringify(guardianList.json)).not.toContain('940001');

    const guardianFloor = await req('GET', `/api/v1/washing-machines/floor/${h.floorId}`, {
      token: h.guardianToken,
    });
    expect(guardianFloor.status).toBe(403);
    expect(JSON.stringify(guardianFloor.json)).not.toContain('940001');

    // Tenant: own floor only (existing narrowing unchanged).
    const tenantList = await req('GET', '/api/v1/washing-machines', { token: h.tenantToken });
    expect(tenantList.status).toBe(200);
    const tenantRows = tenantList.json.data as Json[];
    expect(tenantRows).toHaveLength(1);
    expect(tenantRows[0]!.machineNumber).toBe(940001);

    // Admin: full list across floors.
    const adminList = await req('GET', '/api/v1/washing-machines', { token: h.adminToken });
    expect(adminList.status).toBe(200);
    expect((adminList.json.data as Json[]).length).toBe(2);
  });
});

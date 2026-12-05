import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { LaundrySlot } from '../models/laundrySlot.js';
import { WashingMachine } from '../models/washingMachine.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { AppConfig } from '../models/appConfig.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import roomRoutes from '../routes/rooms.js';
import floorRoutes from '../routes/floors.js';
import laundryRoutes from '../routes/laundry.js';
import washingMachineRoutes from '../routes/washingMachines.js';
import leaveRoutes from '../routes/leaves.js';
import complaintRoutes from '../routes/complaints.js';
import paymentRoutes from '../routes/payments.js';
import invoiceRoutes from '../routes/invoices.js';
import tenantRoutes from '../routes/tenants.js';
import authRoutes from '../routes/auth.js';
import dashboardRoutes from '../routes/dashboard.js';
import appConfigRoutes from '../routes/appConfig.js';
import { updateInvoicePaymentStatus } from '../services/payment-status.service.js';
import { generateSingleInvoice } from '../services/invoice.service.js';
import {
  dateStringInTZ,
  isBusinessDatePastInTZ,
  makeDateInTZ,
  monthKeysEndingInTZ,
  monthStringInTZ,
} from '../lib/dates.js';

type Json = Record<string, unknown>;
const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/rooms', roomRoutes);
api.route('/floors', floorRoutes);
api.route('/laundry-slots', laundryRoutes);
api.route('/washing-machines', washingMachineRoutes);
api.route('/leaves', leaveRoutes);
api.route('/complaints', complaintRoutes);
api.route('/payments', paymentRoutes);
api.route('/invoices', invoiceRoutes);
api.route('/tenants', tenantRoutes);
api.route('/auth', authRoutes);
api.route('/dashboard', dashboardRoutes);
api.route('/app-config', appConfigRoutes);
app.route('/', api);

async function req(method: string, path: string, opts: { token?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  return { status: res.status, json: (await res.json()) as Json };
}

/**
 * A due date that is not past due now and will not become past due mid-run.
 * A literal date here is a clock bomb: on its own calendar day the fixture
 * silently starts reading as overdue, so a test that expects `sent` fails on
 * the wall clock alone with no code change (round1-security-money :411,
 * 5 Dec 2026). Derive it from the clock instead, a few days out so a suite
 * that crosses midnight in PG time still reads the same business day.
 */
function dueDateAhead(daysAhead = 3): Date {
  const target = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return makeDateInTZ(dateStringInTZ(target), '23:59:59') ?? target;
}

async function tokenFor(
  user: { _id: unknown; email?: string },
  role: string,
  extra: Record<string, string> = {},
) {
  return signAccessToken({
    sub: String(user._id),
    role,
    email: user.email ?? `${role}@example.com`,
    ...extra,
  });
}

/**
 * A due date that is still ahead in PG business days. A literal date here is a
 * clock bomb: on its own calendar day the fixture quietly starts reading as past
 * due, and the next full-suite run fails with no code change (5 Dec 2026,
 * round one money truth). Derive it from the clock so it can never age.
 */
function upcomingDueDate(daysAhead = 3): Date {
  const target = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return makeDateInTZ(dateStringInTZ(target), '23:59:59') ?? target;
}

async function seedResidentHouse() {
  await AppConfig.findOneAndUpdate(
    {},
    { $set: { 'features.laundryEnabled': true, 'features.attendanceEnabled': true } },
    { upsert: true },
  );
  invalidateFeatureFlagCache();
  const n = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const floorA = await Floor.create({ floorNumber: 910001, label: `A${n}`, totalRooms: 1 });
  const floorB = await Floor.create({ floorNumber: 910002, label: `B${n}`, totalRooms: 1 });
  const roomA = await Room.create({
    roomNumber: `RA${n.slice(-4)}`,
    floorId: floorA._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });
  const roomB = await Room.create({
    roomNumber: `RB${n.slice(-4)}`,
    floorId: floorB._id,
    sharingType: 2,
    monthlyRent: 7000,
    beds: Room.generateBeds(2),
  });
  const adminUser = await User.create({
    name: 'Admin',
    email: `a${n}@e.com`,
    phone: `+9191${n.slice(-8)}`,
    passwordHash: 'x',
    role: 'admin',
  });
  const userA = await User.create({
    name: 'Resident A',
    email: `ra${n}@e.com`,
    phone: `+9192${n.slice(-8)}`,
    passwordHash: 'x',
    role: 'tenant',
  });
  const userB = await User.create({
    name: 'Resident B',
    email: `rb${n}@e.com`,
    phone: `+9193${n.slice(-8)}`,
    passwordHash: 'x',
    role: 'tenant',
  });
  const tenantA = await Tenant.create({
    userId: userA._id,
    roomId: roomA._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 8000,
    isActive: true,
  });
  const tenantB = await Tenant.create({
    userId: userB._id,
    roomId: roomB._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 7000,
    isActive: true,
  });
  const adminToken = await tokenFor(adminUser, 'admin');
  const tenantAToken = await tokenFor(userA, 'tenant', { tenantId: String(tenantA._id) });
  const tenantBToken = await tokenFor(userB, 'tenant', { tenantId: String(tenantB._id) });
  return {
    floorA,
    floorB,
    roomA,
    roomB,
    adminUser,
    userA,
    userB,
    tenantA,
    tenantB,
    adminToken,
    tenantAToken,
    tenantBToken,
  };
}

describe('round one resident data isolation', () => {
  it('keeps room and floor boards admin-only and redacts room money/roommate details for a tenant', async () => {
    const h = await seedResidentHouse();
    expect((await req('GET', '/api/v1/rooms?limit=100', { token: h.tenantAToken })).status).toBe(
      403,
    );
    expect((await req('GET', '/api/v1/floors', { token: h.tenantAToken })).status).toBe(403);
    expect((await req('GET', '/api/v1/floors/overview', { token: h.tenantAToken })).status).toBe(
      403,
    );
    expect(
      (await req('GET', `/api/v1/floors/${h.floorA._id}/rooms`, { token: h.tenantAToken })).status,
    ).toBe(403);
    expect(
      (await req('GET', `/api/v1/rooms/${h.roomB._id}`, { token: h.tenantAToken })).status,
    ).toBe(403);

    const own = await req('GET', `/api/v1/rooms/${h.roomA._id}`, { token: h.tenantAToken });
    expect(own.status).toBe(200);
    const beds = (own.json.data as Json).beds as Json[];
    expect(beds.some((bed) => 'tenantMonthlyRent' in bed || 'tenantMoveInDate' in bed)).toBe(false);

    const admin = await req('GET', '/api/v1/rooms?limit=100', { token: h.adminToken });
    expect(admin.status).toBe(200);
  });

  it('scopes laundry detail and washing-machine detail to the caller', async () => {
    const h = await seedResidentHouse();
    const slotA = await LaundrySlot.create({
      tenantId: h.tenantA._id,
      slotDate: '2026-12-04',
      slotTime: '09:00',
    });
    const slotB = await LaundrySlot.create({
      tenantId: h.tenantB._id,
      slotDate: '2026-12-04',
      slotTime: '10:00',
    });
    expect(
      (await req('GET', `/api/v1/laundry-slots/${slotA._id}`, { token: h.tenantAToken })).status,
    ).toBe(200);
    expect(
      (await req('GET', `/api/v1/laundry-slots/${slotB._id}`, { token: h.tenantAToken })).status,
    ).toBe(404);

    const machineA = await WashingMachine.create({
      floorId: h.floorA._id,
      machineNumber: 901,
      label: 'A machine',
    });
    const machineB = await WashingMachine.create({
      floorId: h.floorB._id,
      machineNumber: 902,
      label: 'B machine',
    });
    expect(
      (await req('GET', `/api/v1/washing-machines/${machineA._id}`, { token: h.tenantAToken }))
        .status,
    ).toBe(200);
    expect(
      (await req('GET', `/api/v1/washing-machines/${machineB._id}`, { token: h.tenantAToken }))
        .status,
    ).toBe(403);
  });

  it('applies guardian leave sharing and active-link checks on detail access', async () => {
    const h = await seedResidentHouse();
    const guardianUser = await User.create({
      name: 'Guardian',
      email: `g${Date.now()}@e.com`,
      phone: `+9194${String(Date.now()).slice(-8)}`,
      passwordHash: 'x',
      role: 'guardian',
    });
    const guardian = await Guardian.create({
      userId: guardianUser._id,
      tenantId: h.tenantA._id,
      name: 'Guardian',
      phone: guardianUser.phone,
      email: guardianUser.email,
      relation: 'father',
      isActive: true,
    });
    const guardianToken = await tokenFor(guardianUser, 'guardian', {
      guardianId: String(guardian._id),
    });
    const leave = await LeaveApplication.create({
      tenantId: h.tenantA._id,
      fromDate: '2026-12-05',
      toDate: '2026-12-06',
      reason: 'Private family reason',
      status: 'pending',
    });

    expect((await req('GET', `/api/v1/leaves/${leave._id}`, { token: guardianToken })).status).toBe(
      403,
    );
    await Tenant.findByIdAndUpdate(h.tenantA._id, {
      $set: { 'privacy.guardianLeaveSharing': 'dates_status' },
    });
    const datesOnly = await req('GET', `/api/v1/leaves/${leave._id}`, { token: guardianToken });
    expect(datesOnly.status).toBe(200);
    expect((datesOnly.json.data as Json).reason).toBeUndefined();
    await Tenant.findByIdAndUpdate(h.tenantA._id, {
      $set: { 'privacy.guardianLeaveSharing': 'full' },
    });
    expect((await req('GET', `/api/v1/leaves/${leave._id}`, { token: guardianToken })).status).toBe(
      200,
    );
    await Guardian.findByIdAndUpdate(guardian._id, { isActive: false });
    expect((await req('GET', `/api/v1/leaves/${leave._id}`, { token: guardianToken })).status).toBe(
      403,
    );
  });

  it('rejects non-http complaint photo URLs and lets a tenant reach the upload validation path', async () => {
    const h = await seedResidentHouse();
    const bad = await req('POST', '/api/v1/complaints', {
      token: h.tenantAToken,
      body: {
        roomId: String(h.roomA._id),
        category: 'other',
        title: 'Photo scheme validation complaint',
        description: 'A complaint long enough to validate photo schemes.',
        priority: 'low',
        photos: ['javascript:alert(1)'],
      },
    });
    expect(bad.status).toBe(400);

    const form = new FormData();
    const uploadRes = await app.request('/api/v1/complaints/upload-photo', {
      method: 'POST',
      headers: { Authorization: `Bearer ${h.tenantAToken}` },
      body: form,
    });
    expect(uploadRes.status).not.toBe(403);
    expect(uploadRes.status).toBe(400);
  });
});

describe('round one money truth', () => {
  it('uses one invoice-demand definition in summary, trend and dashboard, including legacy invoice keys', async () => {
    const h = await seedResidentHouse();
    const month = monthStringInTZ(new Date());
    const invoice = await Invoice.create({
      invoiceNumber: `INV-${month.replace('-', '')}-901`,
      tenantId: h.tenantA._id,
      month,
      lineItems: [
        { description: 'Rent + Electricity combined row', amount: 5000, type: 'rent' },
        { description: 'Power share', amount: 500, type: 'electricity' },
        { description: 'Late fee', amount: 100, type: 'other' },
      ],
      rentAmount: 5000,
      electricityAmount: 500,
      otherCharges: 100,
      totalAmount: 5600,
      status: 'sent',
      dueDate: dueDateAhead(),
    });
    const legacyInvoiceKey = String(invoice._id);
    await Payment.collection.insertOne({
      tenantId: h.tenantA._id,
      invoiceId: legacyInvoiceKey,
      amount: 1600,
      type: 'rent',
      method: 'cash',
      status: 'paid',
      month,
      dueDate: dueDateAhead(),
      paidAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const summary = await req('GET', `/api/v1/payments/summary?month=${month}`, {
      token: h.adminToken,
    });
    expect(summary.status).toBe(200);
    expect((summary.json.data as Json).expected).toBe(5600);
    expect((summary.json.data as Json).collected).toBe(1600);
    expect((summary.json.data as Json).pending).toBe(4000);

    const trend = await req('GET', '/api/v1/payments/trend?months=1', { token: h.adminToken });
    expect(trend.status).toBe(200);
    const row = ((trend.json.data as Json[])[0] ?? {}) as Json;
    expect(row.month).toBe(month);
    expect(row.expected).toBe(5600);
    expect(row.collected).toBe(1600);
    expect(row.pending).toBe(4000);

    const stats = await req('GET', '/api/v1/dashboard/stats', { token: h.adminToken });
    expect(stats.status).toBe(200);
    const revenue = ((stats.json.data as Json).revenue ?? {}) as Json;
    expect(revenue.expected).toBe(5600);
    expect(revenue.collected).toBe(1600);
    expect(monthKeysEndingInTZ(1)[0]).toBe(month);
  });

  it('voiding a paid payment leaves an open obligation for the unpaid balance', async () => {
    const h = await seedResidentHouse();
    const month = monthStringInTZ(new Date());
    const invoice = await Invoice.create({
      invoiceNumber: `INV-${month.replace('-', '')}-902`,
      tenantId: h.tenantA._id,
      month,
      lineItems: [{ description: 'Room Rent', amount: 3000, type: 'rent' }],
      rentAmount: 3000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 3000,
      status: 'paid',
      dueDate: dueDateAhead(),
    });
    const payment = await Payment.create({
      tenantId: h.tenantA._id,
      invoiceId: invoice._id,
      amount: 3000,
      type: 'rent',
      method: 'cash',
      status: 'paid',
      month,
      dueDate: dueDateAhead(),
      paidAt: new Date(),
    });
    await Payment.create({
      tenantId: h.tenantA._id,
      invoiceId: invoice._id,
      amount: 3000,
      type: 'rent',
      method: 'upi',
      status: 'overdue',
      month,
      dueDate: invoice.dueDate,
    });
    const voided = await req('POST', `/api/v1/payments/${payment._id}/void`, {
      token: h.adminToken,
      body: { notes: 'Entered against the wrong receipt book' },
    });
    expect(voided.status).toBe(200);
    const openRows = await Payment.find({
      invoiceId: invoice._id,
      status: { $in: ['pending', 'pending_verification', 'overdue'] },
    }).lean();
    expect(openRows).toHaveLength(1);
    expect(openRows[0]?.status).toBe('overdue');
    expect(openRows[0]?.amount).toBe(3000);
    const reloaded = await Invoice.findById(invoice._id).lean();
    expect(reloaded?.status).toBe('sent');
  });

  it('a payment collected against a draft moves the invoice out of draft', async () => {
    const h = await seedResidentHouse();
    const month = monthStringInTZ(new Date());
    const invoice = await Invoice.create({
      invoiceNumber: `INV-${month.replace('-', '')}-905`,
      tenantId: h.tenantA._id,
      month,
      lineItems: [{ description: 'Room Rent', amount: 8000, type: 'rent' }],
      rentAmount: 8000,
      totalAmount: 8000,
      status: 'draft',
      dueDate: dueDateAhead(),
    });
    await Payment.create({
      tenantId: h.tenantA._id,
      invoiceId: invoice._id,
      amount: 4000,
      type: 'rent',
      method: 'cash',
      status: 'paid',
      month,
      dueDate: invoice.dueDate,
      paidAt: new Date(),
    });
    await updateInvoicePaymentStatus(String(invoice._id));
    expect((await Invoice.findById(invoice._id).lean())?.status).toBe('partial');
  });

  it('public app config never exposes the attendance geofence', async () => {
    await AppConfig.findOneAndUpdate(
      {},
      {
        $set: {
          attendanceGeofence: {
            latitude: 18.5204,
            longitude: 73.8567,
            radiusMeters: 150,
            maxAccuracyMeters: 100,
          },
        },
      },
      { upsert: true },
    );
    const publicRes = await req('GET', '/api/v1/app-config');
    expect(publicRes.status).toBe(200);
    expect((publicRes.json.data as Json).attendanceGeofence).toBeUndefined();

    const admin = await User.create({
      name: 'Config Admin',
      email: `config-admin-${Date.now()}@example.com`,
      phone: `+9198${String(Date.now()).slice(-8)}`,
      passwordHash: 'x',
      role: 'admin',
    });
    const adminRes = await req('GET', '/api/v1/app-config', {
      token: await tokenFor(admin, 'admin'),
    });
    expect(adminRes.status).toBe(200);
    expect((adminRes.json.data as Json).attendanceGeofence).toBeTruthy();
  });

  it('forgot password says to ask the office when the mailer is unavailable', async () => {
    const user = await User.create({
      name: 'Reset Resident',
      email: `reset-${Date.now()}@example.com`,
      phone: `+9190${String(Date.now()).slice(-8)}`,
      passwordHash: 'dummyhash',
      role: 'tenant',
      isActive: true,
    });
    const res = await req('POST', '/api/v1/auth/forgot-password', { body: { email: user.email } });
    expect(res.status).toBe(200);
    expect(String((res.json.data as Json).message)).toContain('Ask the office');
  });

  it('treats the whole due date as current in the business timezone', () => {
    const due = new Date('2026-12-05T18:29:59.000Z'); // end of 5 Dec in IST
    const sameBusinessDay = new Date('2026-12-05T12:00:00.000Z');
    const nextBusinessDay = new Date('2026-12-06T18:30:00.000Z');
    expect(isBusinessDatePastInTZ(due, sameBusinessDay)).toBe(false);
    expect(isBusinessDatePastInTZ(due, nextBusinessDay)).toBe(true);
  });

  it('ages an invoice one business day after its due date, not after 24 elapsed hours', async () => {
    const h = await seedResidentHouse();
    const todayKey = dateStringInTZ();
    const todayUtc = new Date(`${todayKey}T00:00:00.000Z`);
    todayUtc.setUTCDate(todayUtc.getUTCDate() - 1);
    const yesterdayKey = todayUtc.toISOString().slice(0, 10);
    const dueDate = makeDateInTZ(yesterdayKey, '23:59:59');
    const month = monthStringInTZ(dueDate ?? new Date());
    await Invoice.create({
      invoiceNumber: `INV-${month.replace('-', '')}-905`,
      tenantId: h.tenantA._id,
      month,
      lineItems: [{ description: 'Room Rent', amount: 8000, type: 'rent' }],
      rentAmount: 8000,
      totalAmount: 8000,
      status: 'overdue',
      dueDate,
    });

    const aging = await req('GET', '/api/v1/invoices/aging', { token: h.adminToken });
    expect(aging.status).toBe(200);
    const data = (aging.json.data as Json).buckets as Json;
    expect((data.days1_30 as Json).count).toBe(1);
    expect((data.days1_30 as Json).amount).toBe(8000);
    expect((data.current as Json).count).toBe(0);
  });

  it('issues a generated invoice as sent and makes it visible in resident invoices and dues', async () => {
    const h = await seedResidentHouse();
    const month = monthStringInTZ(new Date());
    const invoice = await generateSingleInvoice({ tenantId: String(h.tenantA._id), month });
    expect(invoice.status).toBe('sent');

    const mine = await req('GET', '/api/v1/invoices/my', { token: h.tenantAToken });
    expect(mine.status).toBe(200);
    expect(
      ((mine.json.data as Json[]) ?? []).some(
        (row) => String(row._id ?? row.id) === String(invoice._id),
      ),
    ).toBe(true);

    const detail = await req('GET', `/api/v1/invoices/${invoice._id}`, { token: h.tenantAToken });
    expect(detail.status).toBe(200);
    const dues = await req('GET', '/api/v1/tenants/me/dues', { token: h.tenantAToken });
    expect(dues.status).toBe(200);
    expect(((dues.json.data as Json).totalDue as number) >= invoice.totalAmount).toBe(true);
  });

  it('releasing an existing draft opens the resident view and the obligation together', async () => {
    const h = await seedResidentHouse();
    const month = monthStringInTZ(new Date());
    const invoice = await Invoice.create({
      invoiceNumber: `INV-${month.replace('-', '')}-904`,
      tenantId: h.tenantA._id,
      month,
      lineItems: [{ description: 'Room Rent', amount: 8000, type: 'rent' }],
      rentAmount: 8000,
      totalAmount: 8000,
      status: 'draft',
      dueDate: dueDateAhead(),
    });
    const released = await req('PUT', `/api/v1/invoices/${invoice._id}`, {
      token: h.adminToken,
      body: { status: 'sent' },
    });
    expect(released.status).toBe(200);
    expect((await Invoice.findById(invoice._id).lean())?.status).toBe('sent');
    const open = await Payment.findOne({ invoiceId: invoice._id, status: 'pending' }).lean();
    expect(open?.amount).toBe(8000);
    expect(
      (await req('GET', `/api/v1/invoices/${invoice._id}`, { token: h.tenantAToken })).status,
    ).toBe(200);
  });

  it('rejects mixed free-text bucketing by requiring typed line items at the schema boundary', async () => {
    await expect(
      Invoice.create({
        invoiceNumber: 'INV-202612-903',
        tenantId: new mongoose.Types.ObjectId(),
        month: '2026-12',
        lineItems: [{ description: 'Rent + Electricity', amount: 8189 }],
        rentAmount: 8189,
        totalAmount: 8189,
        dueDate: new Date(),
      }),
    ).rejects.toThrow();
  });
});

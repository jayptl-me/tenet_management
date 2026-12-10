/**
 * Populate projection helpers & response mapper regression tests.
 *
 * Verifies:
 * 1. Shared populateHelpers builders emit single-pass projected PopulateOptions.
 * 2. All six refactored routers (payments, complaints, attendance, dashboard,
 *    laundry, guardians) omit heavy subdocuments (`documents`, `emergencyContact`,
 *    `verificationProfile`, `lineItems`) from JSON responses.
 * 3. Admin web and Flutter client contracts are preserved (including nested
 *    `tenantId` objects on detail/receipt/payments-list routes, normalized string
 *    `tenantId` on attendance/laundry-list/pending-verification/guardians, and
 *    role-based ownership authorization checks).
 */
import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import mongoose, { type PopulateOptions } from 'mongoose';
import {
  invoiceSummaryPopulate,
  roomWithFloorPopulate,
  tenantIdentityPopulate,
  tenantPopulate,
} from '../lib/populateHelpers.js';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Complaint } from '../models/complaint.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { LaundrySlot } from '../models/laundrySlot.js';
import { Guardian } from '../models/guardian.js';
import { AppConfig } from '../models/appConfig.js';
import { signAccessToken } from '../lib/jwt.js';
import { todayInTZ } from '../lib/dates.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';

import paymentRoutes from '../routes/payments.js';
import complaintRoutes from '../routes/complaints.js';
import attendanceRoutes from '../routes/attendance.js';
import dashboardRoutes from '../routes/dashboard.js';
import laundryRoutes from '../routes/laundry.js';
import guardianRoutes from '../routes/guardians.js';

const FORBIDDEN_HEAVY_KEYS = new Set([
  'documents',
  'emergencyContact',
  'verificationProfile',
  'lineItems',
]);

/** Recursively find any forbidden heavy subdocument key in a JSON payload. */
function findForbiddenKeys(value: unknown, path = '$'): string[] {
  const hits: string[] = [];
  if (Array.isArray(value)) {
    value.forEach((item, idx) => {
      hits.push(...findForbiddenKeys(item, `${path}[${idx}]`));
    });
  } else if (value !== null && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      const nextPath = `${path}.${key}`;
      if (FORBIDDEN_HEAVY_KEYS.has(key)) {
        hits.push(nextPath);
      }
      hits.push(...findForbiddenKeys(nested, nextPath));
    }
  }
  return hits;
}

function buildTestApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/payments', paymentRoutes);
  api.route('/complaints', complaintRoutes);
  api.route('/attendance', attendanceRoutes);
  api.route('/dashboard', dashboardRoutes);
  api.route('/laundry-slots', laundryRoutes);
  api.route('/guardians', guardianRoutes);
  app.route('/', api);
  return app;
}

async function seedHeavyFixture() {
  await AppConfig.create({
    pgName: 'Projection Test PG',
    phone: '+919900000000',
    email: 'pg@projection.test',
    address: {
      line1: '123 MG Road',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411001',
    },
    roomPricing: {
      sharing2: 12000,
      sharing3: 9500,
      sharing4: 8000,
    },
    features: {
      laundryEnabled: true,
      attendanceEnabled: true,
      guardianPortalEnabled: true,
    },
  });

  const adminUser = await User.create({
    name: 'Admin Tester',
    email: 'admin-proj@test.com',
    phone: '+919911111111',
    passwordHash: 'hashedpassword123',
    role: 'admin',
    isActive: true,
  });

  const tenantUser = await User.create({
    name: 'Aarav Sharma',
    email: 'aarav-proj@test.com',
    phone: '+919822222222',
    passwordHash: 'hashedpassword123',
    role: 'tenant',
    isActive: true,
  });

  const otherTenantUser = await User.create({
    name: 'Other Tenant',
    email: 'other-proj@test.com',
    phone: '+919833333333',
    passwordHash: 'hashedpassword123',
    role: 'tenant',
    isActive: true,
  });

  const guardianUser = await User.create({
    name: 'Rajesh Sharma',
    email: 'rajesh-proj@test.com',
    phone: '+919744444444',
    passwordHash: 'hashedpassword123',
    role: 'guardian',
    isActive: true,
  });

  const floor = await Floor.create({
    floorNumber: 2,
    label: 'Second Floor',
    totalRooms: 4,
  });

  const room = await Room.create({
    roomNumber: '201',
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 12000,
    beds: Room.generateBeds(2),
  });

  const tenant = await Tenant.create({
    userId: tenantUser._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 12000,
    isActive: true,
    documents: {
      idType: 'aadhaar',
      idNumberMasked: 'XXXX-XXXX-4321',
      idUrl: 'https://res.cloudinary.com/demo/image/upload/v1/kyc/aadhaar.jpg',
      idPublicId: 'kyc/aadhaar',
      photoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/kyc/photo.jpg',
      photoPublicId: 'kyc/photo',
      isVerified: true,
      consentGiven: true,
    },
    emergencyContact: {
      name: 'Rajesh Sharma',
      phone: '+919744444444',
      relation: 'Father',
    },
    verificationProfile: {
      fatherOrSpouseName: 'Rajesh Sharma',
      gender: 'male',
      bloodGroup: 'B+',
      permanentAddress: {
        street: '42 FC Road',
        city: 'Pune',
        district: 'Pune',
        state: 'Maharashtra',
        pincode: '411004',
        policeStation: 'Deccan Police Station',
      },
      occupation: {
        category: 'salaried',
        organizationName: 'Tech Corp',
        officeAddress: 'Hinjewadi Phase 2',
        idNumber: 'EMP-999',
        contactPhone: '+919600000001',
      },
      localReferences: [
        {
          name: 'Vikram Joshi',
          phone: '+919600000002',
          address: 'Baner, Pune',
          relation: 'Friend',
        },
      ],
      stayPurpose: 'Employment',
    },
  });

  const invoice = await Invoice.create({
    invoiceNumber: 'INV-202612-001',
    tenantId: tenant._id,
    month: '2026-12',
    rentAmount: 12000,
    electricityAmount: 500,
    otherCharges: 200,
    totalAmount: 12700,
    status: 'sent',
    lineItems: [
      { description: 'Monthly Rent', amount: 12000 },
      { description: 'Electricity Bill', amount: 500 },
      { description: 'WiFi & Maintenance', amount: 200 },
    ],
  });

  const payment = await Payment.create({
    tenantId: tenant._id,
    invoiceId: invoice._id,
    amount: 12700,
    month: '2026-12',
    method: 'upi',
    type: 'rent',
    status: 'pending_verification',
    dueDate: new Date('2026-12-05'),
    utrNumber: 'UTR202612999999',
  });

  const complaint = await Complaint.create({
    tenantId: tenant._id,
    roomId: room._id,
    category: 'wifi',
    title: 'WiFi router disconnects every evening',
    description: 'The router on floor 2 drops signal around 8 PM daily.',
    priority: 'high',
    status: 'open',
  });

  const today = todayInTZ();
  const attendance = await AttendanceRecord.create({
    tenantId: tenant._id,
    date: today,
    checkIn: new Date(),
    status: 'present',
    method: 'app',
    recordedBy: adminUser._id,
  });

  const futureDate = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const laundrySlot = await LaundrySlot.create({
    tenantId: tenant._id,
    slotDate: futureDate,
    slotTime: '10:00',
    items: 4,
    status: 'booked',
  });

  const guardian = await Guardian.create({
    userId: guardianUser._id,
    tenantId: tenant._id,
    name: 'Rajesh Sharma',
    phone: '+919744444444',
    email: 'rajesh-proj@test.com',
    relation: 'father',
    isActive: true,
  });

  const [adminToken, tenantToken, otherTenantToken, guardianToken] = await Promise.all([
    signAccessToken({ sub: String(adminUser._id), role: 'admin', email: adminUser.email }),
    signAccessToken({ sub: String(tenantUser._id), role: 'tenant', email: tenantUser.email }),
    signAccessToken({
      sub: String(otherTenantUser._id),
      role: 'tenant',
      email: otherTenantUser.email,
    }),
    signAccessToken({
      sub: String(guardianUser._id),
      role: 'guardian',
      email: guardianUser.email,
    }),
  ]);

  return {
    adminToken,
    tenantToken,
    otherTenantToken,
    guardianToken,
    tenant,
    invoice,
    payment,
    complaint,
    attendance,
    laundrySlot,
    guardian,
  };
}

describe('populateHelpers builders', () => {
  it('builds a single-pass projected tenant populate with room and floor by default', () => {
    const pop = tenantPopulate();
    expect(pop.path).toBe('tenantId');
    expect(pop.select).toBe('_id userId roomId bedId');
    expect(Array.isArray(pop.populate)).toBe(true);
    const nested = pop.populate as PopulateOptions[];
    expect(nested).toHaveLength(2);
    expect(nested[0]).toEqual({ path: 'userId', select: 'name email phone' });
    expect(nested[1]).toEqual(roomWithFloorPopulate('roomId'));
  });

  it('supports extraSelect, custom path, and disabling floor populate', () => {
    const guardianPop = tenantPopulate({ extraSelect: 'isActive' });
    expect(guardianPop.select).toBe('_id userId roomId bedId isActive');

    const attendancePop = tenantPopulate({ userSelect: 'name', includeFloor: false });
    expect(attendancePop.select).toBe('_id userId roomId bedId');
    expect(attendancePop.populate).toEqual([
      { path: 'userId', select: 'name' },
      { path: 'roomId', select: 'roomNumber' },
    ]);

    const complaintTenantPop = tenantPopulate({ path: 'tenant' });
    expect(complaintTenantPop.path).toBe('tenant');
  });

  it('builds minimal tenant identity and invoice summary projections', () => {
    expect(tenantIdentityPopulate('tenantId', 'name')).toEqual({
      path: 'tenantId',
      select: '_id userId',
      populate: { path: 'userId', select: 'name' },
    });

    expect(invoiceSummaryPopulate()).toEqual({
      path: 'invoiceId',
      select: '_id invoiceNumber month totalAmount status',
    });
  });
});

describe('Route populate projections & response contracts', () => {
  const app = buildTestApp();

  async function getJson(path: string, token: string) {
    const res = await app.request(path, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = (await res.json()) as Record<string, unknown>;
    return { status: res.status, body };
  }

  it('regression: all six list/dashboard endpoints omit heavy subdocuments', async () => {
    const { adminToken } = await seedHeavyFixture();

    const endpoints = [
      '/api/v1/payments',
      '/api/v1/attendance',
      '/api/v1/attendance/today',
      '/api/v1/dashboard/stats',
      '/api/v1/laundry-slots',
      '/api/v1/guardians',
      '/api/v1/complaints',
    ];

    for (const ep of endpoints) {
      const { status, body } = await getJson(ep, adminToken);
      expect(status, `${ep} should return 200`).toBe(200);
      expect(findForbiddenKeys(body), `${ep} leaked heavy subdocuments`).toEqual([]);
    }
  });

  it('payments routes project tenantId/invoiceId, preserve client contracts, and enforce ownership', async () => {
    const { adminToken, tenantToken, otherTenantToken, payment, tenant } = await seedHeavyFixture();

    // GET /payments keeps projected tenantId object & invoiceId summary
    const listRes = await getJson('/api/v1/payments', adminToken);
    expect(listRes.status).toBe(200);
    expect(findForbiddenKeys(listRes.body)).toEqual([]);
    const listRow = (listRes.body.data as Array<Record<string, unknown>>)[0]!;
    const listTenant = listRow.tenantId as Record<string, unknown>;
    expect(typeof listTenant).toBe('object');
    expect((listTenant.userId as Record<string, unknown>).name).toBe('Aarav Sharma');
    expect((listTenant.roomId as Record<string, unknown>).roomNumber).toBe('201');
    expect(listTenant.bedId).toBe('A');
    const listInv = listRow.invoiceId as Record<string, unknown>;
    expect(listInv.invoiceNumber).toBe('INV-202612-001');
    expect(listInv.lineItems).toBeUndefined();

    // GET /payments/pending-verification normalizes tenantId to string alongside tenant object
    const pendingRes = await getJson('/api/v1/payments/pending-verification', adminToken);
    expect(pendingRes.status).toBe(200);
    expect(findForbiddenKeys(pendingRes.body)).toEqual([]);
    const pendingRow = (pendingRes.body.data as Array<Record<string, unknown>>)[0]!;
    expect(pendingRow.tenantId).toBe(String(tenant._id));
    expect(
      ((pendingRow.tenant as Record<string, unknown>).user as Record<string, unknown>).name,
    ).toBe('Aarav Sharma');
    expect(pendingRow.invoiceNumber).toBe('INV-202612-001');

    // GET /payments/:id keeps lean projected tenantId object (for detail/edit pages) + tenant
    const detailRes = await getJson(`/api/v1/payments/${String(payment._id)}`, adminToken);
    expect(detailRes.status).toBe(200);
    expect(findForbiddenKeys(detailRes.body)).toEqual([]);
    const detailData = detailRes.body.data as Record<string, unknown>;
    const detailTenantObj = detailData.tenantId as Record<string, unknown>;
    expect(typeof detailTenantObj).toBe('object');
    expect((detailTenantObj.userId as Record<string, unknown>).name).toBe('Aarav Sharma');
    expect((detailTenantObj.roomId as Record<string, unknown>).roomNumber).toBe('201');
    expect(detailData.invoiceNumber).toBe('INV-202612-001');

    // GET /payments/:id/receipt keeps lean projected tenantId for Flutter receipt sheet
    const receiptRes = await getJson(
      `/api/v1/payments/${String(payment._id)}/receipt`,
      tenantToken,
    );
    expect(receiptRes.status).toBe(200);
    expect(findForbiddenKeys(receiptRes.body)).toEqual([]);
    const receiptData = receiptRes.body.data as Record<string, unknown>;
    const receiptTenant = receiptData.tenantId as Record<string, unknown>;
    expect((receiptTenant.userId as Record<string, unknown>).name).toBe('Aarav Sharma');
    expect((receiptTenant.roomId as Record<string, unknown>).roomNumber).toBe('201');

    // Ownership authorization checks still work with projected _id
    const forbiddenDetail = await getJson(
      `/api/v1/payments/${String(payment._id)}`,
      otherTenantToken,
    );
    expect(forbiddenDetail.status).toBe(403);
    const forbiddenReceipt = await getJson(
      `/api/v1/payments/${String(payment._id)}/receipt`,
      otherTenantToken,
    );
    expect(forbiddenReceipt.status).toBe(403);
  });

  it('complaints routes return mapped tenant/room/floor without heavy subdocuments', async () => {
    const { adminToken, tenantToken, complaint } = await seedHeavyFixture();

    for (const [ep, token] of [
      ['/api/v1/complaints', adminToken],
      ['/api/v1/complaints/my', tenantToken],
      [`/api/v1/complaints/${String(complaint._id)}`, adminToken],
    ] as const) {
      const { status, body } = await getJson(ep, token);
      expect(status).toBe(200);
      expect(findForbiddenKeys(body)).toEqual([]);
      const row = Array.isArray(body.data)
        ? (body.data[0] as Record<string, unknown>)
        : (body.data as Record<string, unknown>);
      const mappedTenant = row.tenant as Record<string, unknown>;
      expect((mappedTenant.user as Record<string, unknown>).name).toBe('Aarav Sharma');
      expect((mappedTenant.room as Record<string, unknown>).roomNumber).toBe('201');
      expect(
        ((mappedTenant.room as Record<string, unknown>).floor as Record<string, unknown>).label,
      ).toBe('Second Floor');
    }
  });

  it('attendance routes normalize tenantId to string and preserve ownership checks', async () => {
    const { adminToken, tenantToken, otherTenantToken, attendance, tenant } =
      await seedHeavyFixture();

    const listRes = await getJson('/api/v1/attendance', adminToken);
    expect(listRes.status).toBe(200);
    expect(findForbiddenKeys(listRes.body)).toEqual([]);
    const listRow = (listRes.body.data as Array<Record<string, unknown>>)[0]!;
    expect(listRow.tenantId).toBe(String(tenant._id));
    expect(((listRow.tenant as Record<string, unknown>).user as Record<string, unknown>).name).toBe(
      'Aarav Sharma',
    );
    expect(
      ((listRow.tenant as Record<string, unknown>).room as Record<string, unknown>).roomNumber,
    ).toBe('201');

    const todayRes = await getJson('/api/v1/attendance/today', adminToken);
    expect(todayRes.status).toBe(200);
    expect(findForbiddenKeys(todayRes.body)).toEqual([]);
    const todayData = todayRes.body.data as Record<string, unknown>;
    const todayRow = (todayData.records as Array<Record<string, unknown>>)[0]!;
    expect(todayRow.tenantId).toBe(String(tenant._id));

    const ownDetail = await getJson(`/api/v1/attendance/${String(attendance._id)}`, tenantToken);
    expect(ownDetail.status).toBe(200);
    expect(findForbiddenKeys(ownDetail.body)).toEqual([]);
    expect((ownDetail.body.data as Record<string, unknown>).tenantId).toBe(String(tenant._id));

    const forbiddenDetail = await getJson(
      `/api/v1/attendance/${String(attendance._id)}`,
      otherTenantToken,
    );
    expect(forbiddenDetail.status).toBe(403);
  });

  it('dashboard stats projects recentComplaints fields and tenant user name only', async () => {
    const { adminToken } = await seedHeavyFixture();

    const res = await getJson('/api/v1/dashboard/stats', adminToken);
    expect(res.status).toBe(200);
    expect(findForbiddenKeys(res.body)).toEqual([]);
    const recent = (res.body.data as Record<string, unknown>).recent as Record<string, unknown>;
    const recentComplaints = recent.complaints as Array<Record<string, unknown>>;
    expect(recentComplaints.length).toBeGreaterThan(0);
    const first = recentComplaints[0]!;
    expect(first.title).toBe('WiFi router disconnects every evening');
    expect(first.status).toBe('open');
    expect(first.category).toBe('wifi');
    expect(first.description).toBeUndefined();
    const tenantObj = first.tenantId as Record<string, unknown>;
    expect(Object.keys(tenantObj).sort()).toEqual(['_id', 'userId']);
    const userObj = tenantObj.userId as Record<string, unknown>;
    expect(Object.keys(userObj).sort()).toEqual(['_id', 'name']);
    expect(userObj.name).toBe('Aarav Sharma');
  });

  it('laundry routes normalize tenantId on list and keep projected tenantId object on detail', async () => {
    const { adminToken, tenantToken, laundrySlot, tenant } = await seedHeavyFixture();

    // Admin list -> tenantId normalized to string
    const adminList = await getJson('/api/v1/laundry-slots', adminToken);
    expect(adminList.status).toBe(200);
    expect(findForbiddenKeys(adminList.body)).toEqual([]);
    const adminRow = (adminList.body.data as Array<Record<string, unknown>>)[0]!;
    expect(adminRow.tenantId).toBe(String(tenant._id));
    expect(
      ((adminRow.tenant as Record<string, unknown>).user as Record<string, unknown>).name,
    ).toBe('Aarav Sharma');

    // Tenant list -> tenantId normalized to string
    const tenantList = await getJson('/api/v1/laundry-slots', tenantToken);
    expect(tenantList.status).toBe(200);
    expect(findForbiddenKeys(tenantList.body)).toEqual([]);
    const tenantRow = (tenantList.body.data as Array<Record<string, unknown>>)[0]!;
    expect(tenantRow.tenantId).toBe(String(tenant._id));

    // Detail -> keeps projected tenantId object for edit page
    const detail = await getJson(`/api/v1/laundry-slots/${String(laundrySlot._id)}`, adminToken);
    expect(detail.status).toBe(200);
    expect(findForbiddenKeys(detail.body)).toEqual([]);
    const detailData = detail.body.data as Record<string, unknown>;
    const detailTenantObj = detailData.tenantId as Record<string, unknown>;
    expect(typeof detailTenantObj).toBe('object');
    expect((detailTenantObj.userId as Record<string, unknown>).name).toBe('Aarav Sharma');
    expect((detailTenantObj.userId as Record<string, unknown>).phone).toBe('+919822222222');
    expect((detailTenantObj.roomId as Record<string, unknown>).roomNumber).toBe('201');
  });

  it('guardians routes return isActive and ward details without heavy subdocuments', async () => {
    const { adminToken, guardianToken, guardian, tenant } = await seedHeavyFixture();

    const listRes = await getJson('/api/v1/guardians', adminToken);
    expect(listRes.status).toBe(200);
    expect(findForbiddenKeys(listRes.body)).toEqual([]);
    const row = (listRes.body.data as Array<Record<string, unknown>>)[0]!;
    expect(row.tenantId).toBe(String(tenant._id));
    const mappedTenant = row.tenant as Record<string, unknown>;
    expect(mappedTenant.isActive).toBe(true);
    expect((mappedTenant.user as Record<string, unknown>).name).toBe('Aarav Sharma');
    expect((mappedTenant.room as Record<string, unknown>).roomNumber).toBe('201');

    const wardRes = await getJson('/api/v1/guardians/me/ward', guardianToken);
    expect(wardRes.status).toBe(200);
    expect(findForbiddenKeys(wardRes.body)).toEqual([]);
    const wardData = wardRes.body.data as Record<string, unknown>;
    expect((wardData.tenant as Record<string, unknown>).isActive).toBe(true);

    const detailRes = await getJson(`/api/v1/guardians/${String(guardian._id)}`, adminToken);
    expect(detailRes.status).toBe(200);
    expect(findForbiddenKeys(detailRes.body)).toEqual([]);
  });

  it('executes projected tenant queries in MongoDB (no unselected tenant reads)', async () => {
    const { adminToken } = await seedHeavyFixture();
    // Verify mongoose populate options via Query.prototype.populate spy
    const origPopulate = mongoose.Query.prototype.populate;
    const captured: Array<{ model: string; args: unknown[] }> = [];
    mongoose.Query.prototype.populate = function (...args: unknown[]) {
      captured.push({ model: this.model?.modelName ?? 'unknown', args });
      return (origPopulate as (...a: unknown[]) => unknown).apply(this, args);
    } as typeof mongoose.Query.prototype.populate;

    try {
      await getJson('/api/v1/payments', adminToken);
      await getJson('/api/v1/attendance', adminToken);
      await getJson('/api/v1/laundry-slots', adminToken);
      await getJson('/api/v1/guardians', adminToken);
    } finally {
      mongoose.Query.prototype.populate = origPopulate;
    }

    const tenantPopCalls = captured.filter((c) => {
      const first = c.args[0] as { path?: string } | undefined;
      return first && (first.path === 'tenantId' || first.path === 'tenant');
    });
    expect(tenantPopCalls).toHaveLength(4);
    for (const call of tenantPopCalls) {
      const opt = call.args[0] as { select?: string };
      expect(opt.select).toBeTruthy();
      expect(opt.select).toContain('_id');
      expect(opt.select).toContain('userId');
    }
  });
});

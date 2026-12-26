import { describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';

vi.mock('../lib/serviceAvailability.js', () => ({
  isServiceAvailable: () => true,
  serviceUnavailableError: () => null,
  checkServiceAvailability: () => [],
  getServiceAvailability: () => [],
}));
vi.mock('../services/storage.service.js', () => ({
  uploadKycDocument: vi.fn(),
  deleteKycDocument: vi.fn(),
  generatePrivateDocumentUrl: vi.fn(
    () => 'https://res.cloudinary.com/demo/image/authenticated/signed-photo.jpg',
  ),
  uploadEvidenceImage: vi.fn(),
}));

import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { LaundrySlot } from '../models/laundrySlot.js';
import { Guardian } from '../models/guardian.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { Visitor } from '../models/visitor.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { Complaint } from '../models/complaint.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import paymentsRoutes from '../routes/payments.js';
import invoicesRoutes from '../routes/invoices.js';
import tenantsRoutes from '../routes/tenants.js';
import laundryRoutes from '../routes/laundry.js';
import guardiansRoutes from '../routes/guardians.js';
import attendanceRoutes from '../routes/attendance.js';
import mealsRoutes from '../routes/meals.js';
import visitorsRoutes from '../routes/visitors.js';
import leavesRoutes from '../routes/leaves.js';
import complaintsRoutes from '../routes/complaints.js';
import { todayInTZ } from '../lib/dates.js';

type Json = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/payments', paymentsRoutes);
api.route('/invoices', invoicesRoutes);
api.route('/tenants', tenantsRoutes);
api.route('/laundry-slots', laundryRoutes);
api.route('/guardians', guardiansRoutes);
api.route('/attendance', attendanceRoutes);
api.route('/meals', mealsRoutes);
api.route('/visitors', visitorsRoutes);
api.route('/leaves', leavesRoutes);
api.route('/complaints', complaintsRoutes);
app.route('/', api);

async function req(method: string, path: string, token: string) {
  const res = await app.request(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  return { status: res.status, json: (await res.json()) as Json };
}

/** Collect every object key path matching any forbidden key name anywhere in `value`. */
function findForbiddenKeys(
  value: unknown,
  forbidden: Set<string>,
  path = '$',
  hits: string[] = [],
): string[] {
  if (Array.isArray(value)) {
    value.forEach((item, idx) => findForbiddenKeys(item, forbidden, `${path}[${idx}]`, hits));
    return hits;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const nextPath = `${path}.${key}`;
      if (forbidden.has(key)) {
        hits.push(nextPath);
      }
      findForbiddenKeys(child, forbidden, nextPath, hits);
    }
  }
  return hits;
}

const TENANT_HEAVY_KEYS = new Set([
  'verificationProfile',
  'emergencyContact',
  'privacy',
  'attendanceLocationConsent',
  'consentHistory',
  'beds',
]);

async function seedWorld() {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const floor = await Floor.create({
    floorNumber: 940001,
    label: `Floor ${stamp.slice(-3)}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `PR${stamp.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 9500,
    beds: Room.generateBeds(2),
  });
  const adminUser = await User.create({
    name: 'Office Admin',
    email: `proj-admin-${stamp}@example.com`,
    phone: `+9191${stamp.slice(-8)}`,
    passwordHash: 'x',
    role: 'admin',
  });
  const residentUser = await User.create({
    name: 'Aarav Resident',
    email: `proj-res-${stamp}@example.com`,
    phone: `+9192${stamp.slice(-8)}`,
    passwordHash: 'x',
    role: 'tenant',
  });
  const guardianUser = await User.create({
    name: 'Meera Guardian',
    email: `proj-guard-${stamp}@example.com`,
    phone: `+9193${stamp.slice(-8)}`,
    passwordHash: 'x',
    role: 'guardian',
  });

  const tenant = await Tenant.create({
    userId: residentUser._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-15'),
    monthlyRent: 9500,
    depositPaid: 15000,
    isActive: true,
    documents: {
      idType: 'aadhaar',
      idNumberMasked: 'XXXX-XXXX-4321',
      idPublicId: 'tenet/private-id-doc',
      photoPublicId: 'tenet/private-photo-doc',
      photoPrivate: true,
      photoFormat: 'jpg',
      isVerified: true,
      consentGiven: true,
      consentVersion: 'v1',
      consentHistory: [
        {
          version: 'v1',
          timestamp: new Date('2026-01-15'),
          recordedBy: String(adminUser._id),
          recordedVia: 'office',
        },
      ],
    },
    privacy: { guardianLeaveSharing: 'full' },
    attendanceLocationConsent: { version: 'v1', givenAt: new Date('2026-01-15') },
    emergencyContact: {
      name: 'SENTINEL_EMERGENCY_NAME',
      phone: '+919999999999',
      relation: 'father',
    },
    verificationProfile: {
      fatherOrSpouseName: 'SENTINEL_FATHER_NAME',
      stayPurpose: 'SENTINEL_STAY_PURPOSE',
      permanentAddress: {
        street: '123 Sentinel Lane',
        city: 'Bengaluru',
      },
    },
  });

  const invoice = await Invoice.create({
    invoiceNumber: `INV-202612-${stamp.slice(-3)}`,
    tenantId: tenant._id,
    month: '2026-12',
    rentAmount: 9500,
    electricityAmount: 500,
    otherCharges: 0,
    totalAmount: 10000,
    status: 'sent',
    lineItems: [
      { description: 'Monthly Rent SENTINEL_LINE_ITEM', amount: 9500, type: 'rent' },
      { description: 'Electricity Share', amount: 500, type: 'electricity' },
    ],
  });

  const payment = await Payment.create({
    tenantId: tenant._id,
    invoiceId: invoice._id,
    amount: 4000,
    month: '2026-12',
    type: 'rent',
    method: 'upi',
    status: 'paid',
    dueDate: new Date('2026-12-05'),
    paidAt: new Date('2026-12-05'),
  });

  const laundrySlot = await LaundrySlot.create({
    tenantId: tenant._id,
    slotDate: '2099-05-01',
    slotTime: '09:00',
  });

  const guardian = await Guardian.create({
    userId: guardianUser._id,
    tenantId: tenant._id,
    name: guardianUser.name,
    phone: guardianUser.phone,
    email: guardianUser.email,
    relation: 'mother',
    isActive: true,
  });

  const attendance = await AttendanceRecord.create({
    tenantId: tenant._id,
    date: todayInTZ(),
    status: 'present',
    method: 'manual',
    recordedBy: adminUser._id,
    verificationStatus: 'verified',
  });

  const meal = await MealFeedback.create({
    tenantId: tenant._id,
    date: '2026-12-10',
    mealType: 'dinner',
    rating: 4,
    comment: 'Good meal',
  });

  const visitor = await Visitor.create({
    tenantId: tenant._id,
    visitorName: 'Rohan Visitor',
    visitorPhone: '+919876543210',
    purpose: 'Family visit',
    expectedArrival: new Date('2026-12-12T10:00:00Z'),
    approvedBy: adminUser._id,
  });

  const leave = await LeaveApplication.create({
    tenantId: tenant._id,
    fromDate: '2026-12-20',
    toDate: '2026-12-22',
    reason: 'Home visit',
    status: 'pending',
  });

  const complaint = await Complaint.create({
    tenantId: tenant._id,
    roomId: room._id,
    category: 'electricity',
    title: 'Ceiling fan noise',
    description: 'The ceiling fan makes a rhythmic clicking noise at medium speed.',
    priority: 'medium',
    status: 'open',
  });

  const [adminToken, tenantToken, guardianToken] = await Promise.all([
    signAccessToken({ sub: String(adminUser._id), role: 'admin', email: adminUser.email }),
    signAccessToken({ sub: String(residentUser._id), role: 'tenant', email: residentUser.email }),
    signAccessToken({
      sub: String(guardianUser._id),
      role: 'guardian',
      email: guardianUser.email,
    }),
  ]);

  return {
    floor,
    room,
    residentUser,
    tenant,
    invoice,
    payment,
    laundrySlot,
    guardian,
    attendance,
    meal,
    visitor,
    leave,
    complaint,
    adminToken,
    tenantToken,
    guardianToken,
  };
}

describe('shared projection presets', () => {
  it('omits heavy tenant, room, and invoice subdocuments across payment routes while keeping summary fields', async () => {
    const w = await seedWorld();
    const endpoints = [
      { url: '/api/v1/payments', token: w.adminToken, list: true },
      { url: '/api/v1/payments/my', token: w.tenantToken, list: true },
      { url: `/api/v1/payments/${w.payment._id}`, token: w.adminToken, list: false },
      { url: `/api/v1/payments/${w.payment._id}/receipt`, token: w.adminToken, list: false },
    ];

    const paymentForbidden = new Set([...TENANT_HEAVY_KEYS, 'lineItems']);

    for (const ep of endpoints) {
      const res = await req('GET', ep.url, ep.token);
      expect(res.status).toBe(200);
      const bodyStr = JSON.stringify(res.json);
      expect(bodyStr).not.toContain('SENTINEL_FATHER_NAME');
      expect(bodyStr).not.toContain('SENTINEL_EMERGENCY_NAME');
      expect(bodyStr).not.toContain('SENTINEL_LINE_ITEM');
      expect(findForbiddenKeys(res.json.data, paymentForbidden)).toEqual([]);

      const row = ep.list ? ((res.json.data as Json[])[0] as Json) : (res.json.data as Json);

      if (ep.url === `/api/v1/payments/${w.payment._id}`) {
        expect(row.tenantId).toBe(String(w.tenant._id));
        const tenantInfo = row.tenant as Json;
        const userInfo = tenantInfo.user as Json;
        const roomInfo = tenantInfo.room as Json;
        const floorInfo = roomInfo.floor as Json;

        expect(userInfo.name).toBe(w.residentUser.name);
        expect(roomInfo.roomNumber).toBe(w.room.roomNumber);
        expect(floorInfo.label).toBe(w.floor.label);
        expect(tenantInfo.bedId).toBe('A');

        expect(row.invoiceId).toBe(String(w.invoice._id));
        expect(row.invoiceNumber).toBe(w.invoice.invoiceNumber);
      } else {
        const tenantInfo = row.tenantId as Json;
        const userInfo = tenantInfo.userId as Json;
        const roomInfo = tenantInfo.roomId as Json;
        const floorInfo = roomInfo.floor as Json;

        expect(userInfo.name).toBe(w.residentUser.name);
        expect(roomInfo.roomNumber).toBe(w.room.roomNumber);
        expect(floorInfo.label).toBe(w.floor.label);
        expect(tenantInfo.bedId).toBe('A');

        const invoiceInfo = row.invoiceId as Json;
        expect(invoiceInfo.invoiceNumber).toBe(w.invoice.invoiceNumber);
        expect(invoiceInfo.month).toBe('2026-12');
        expect(invoiceInfo.totalAmount).toBe(10000);
        expect(invoiceInfo.status).toBe('sent');
      }
    }
  });

  it('omits heavy tenant and room subdocuments across invoice routes while preserving invoice lineItems', async () => {
    const w = await seedWorld();

    const listRes = await req('GET', '/api/v1/invoices', w.adminToken);
    expect(listRes.status).toBe(200);
    expect(findForbiddenKeys(listRes.json.data, TENANT_HEAVY_KEYS)).toEqual([]);
    const listRow = (listRes.json.data as Json[])[0] as Json;
    expect(((listRow.tenantId as Json).userId as Json).name).toBe(w.residentUser.name);
    expect(((listRow.tenantId as Json).roomId as Json).roomNumber).toBe(w.room.roomNumber);
    expect((((listRow.tenantId as Json).roomId as Json).floorId as Json).label).toBe(w.floor.label);

    const myRes = await req('GET', '/api/v1/invoices/my', w.tenantToken);
    expect(myRes.status).toBe(200);
    expect(findForbiddenKeys(myRes.json.data, TENANT_HEAVY_KEYS)).toEqual([]);
    const myRow = (myRes.json.data as Json[])[0] as Json;
    expect((myRow.tenantId as Json).bedId).toBe('A');

    const detailRes = await req('GET', `/api/v1/invoices/${w.invoice._id}`, w.adminToken);
    expect(detailRes.status).toBe(200);
    expect(findForbiddenKeys(detailRes.json.data, TENANT_HEAVY_KEYS)).toEqual([]);
    const detailRow = detailRes.json.data as Json;
    expect(Array.isArray(detailRow.lineItems)).toBe(true);
    expect((detailRow.lineItems as Json[]).length).toBe(2);
    expect(((detailRow.tenantId as Json).userId as Json).name).toBe(w.residentUser.name);
  });

  it('projects GET /tenants while keeping redacted photo/ID flags and ?include=dues, and preserves full GET /tenants/:id', async () => {
    const w = await seedWorld();

    const listRes = await req('GET', '/api/v1/tenants?include=dues', w.adminToken);
    expect(listRes.status).toBe(200);
    expect(findForbiddenKeys(listRes.json.data, TENANT_HEAVY_KEYS)).toEqual([]);
    const bodyStr = JSON.stringify(listRes.json);
    expect(bodyStr).not.toContain('SENTINEL_FATHER_NAME');
    expect(bodyStr).not.toContain('SENTINEL_EMERGENCY_NAME');

    const row = (listRes.json.data as Json[])[0] as Json;
    const user = row.user as Json;
    const room = row.room as Json;
    const docs = row.documents as Json;
    const dues = row.dues as Json;

    expect(user.name).toBe(w.residentUser.name);
    expect(user.email).toBe(w.residentUser.email);
    expect(user.phone).toBe(w.residentUser.phone);
    expect(room.roomNumber).toBe(w.room.roomNumber);
    expect((room.floor as Json).label).toBe(w.floor.label);
    expect(docs.isVerified).toBe(true);
    expect(docs.photoAvailable).toBe(true);
    expect(docs.photoReuploadRequired).toBe(false);
    expect(docs.photoUrl).toBe(
      'https://res.cloudinary.com/demo/image/authenticated/signed-photo.jpg',
    );
    expect(docs.idAvailable).toBe(true);
    expect(docs.idReuploadRequired).toBe(false);
    expect(dues.depositHeld).toBe(15000);
    expect(dues.totalDue).toBe(6000);

    // Full-profile GET /tenants/:id must retain verificationProfile, emergencyContact, and consentHistory.
    const detailRes = await req('GET', `/api/v1/tenants/${w.tenant._id}`, w.adminToken);
    expect(detailRes.status).toBe(200);
    const detail = detailRes.json.data as Json;
    expect((detail.verificationProfile as Json)?.fatherOrSpouseName).toBe('SENTINEL_FATHER_NAME');
    expect((detail.emergencyContact as Json)?.name).toBe('SENTINEL_EMERGENCY_NAME');
    expect(Array.isArray((detail.documents as Json)?.consentHistory)).toBe(true);
  });

  it('omits heavy tenant and room subdocuments across operations routes', async () => {
    const w = await seedWorld();
    const opsRoutes = [
      { url: '/api/v1/laundry-slots', token: w.adminToken },
      { url: `/api/v1/laundry-slots/${w.laundrySlot._id}`, token: w.adminToken },
      { url: '/api/v1/guardians?include=wardDues', token: w.adminToken },
      { url: '/api/v1/guardians/me/ward', token: w.guardianToken },
      { url: `/api/v1/guardians/${w.guardian._id}`, token: w.adminToken },
      { url: '/api/v1/attendance', token: w.adminToken },
      { url: '/api/v1/attendance/today', token: w.adminToken },
      { url: `/api/v1/attendance/${w.attendance._id}`, token: w.adminToken },
      { url: '/api/v1/meals/feedback', token: w.adminToken },
      { url: `/api/v1/meals/${w.meal._id}`, token: w.adminToken },
      { url: '/api/v1/visitors', token: w.adminToken },
      { url: `/api/v1/visitors/${w.visitor._id}`, token: w.adminToken },
      { url: '/api/v1/leaves', token: w.adminToken },
      { url: `/api/v1/leaves/${w.leave._id}`, token: w.adminToken },
      { url: '/api/v1/complaints', token: w.adminToken },
      { url: `/api/v1/complaints/${w.complaint._id}`, token: w.adminToken },
    ];

    for (const route of opsRoutes) {
      const res = await req('GET', route.url, route.token);
      expect(res.status, `expected 200 for ${route.url}`).toBe(200);
      const hits = findForbiddenKeys(res.json.data, TENANT_HEAVY_KEYS);
      expect(hits, `unexpected heavy keys in ${route.url}`).toEqual([]);
      const bodyStr = JSON.stringify(res.json);
      expect(bodyStr, `leaked verificationProfile in ${route.url}`).not.toContain(
        'SENTINEL_FATHER_NAME',
      );
      expect(bodyStr, `leaked emergencyContact in ${route.url}`).not.toContain(
        'SENTINEL_EMERGENCY_NAME',
      );
    }

    // Verify guardians ?include=wardDues still receives depositPaid via TENANT_DUES_SELECT.
    const guardiansRes = await req('GET', '/api/v1/guardians?include=wardDues', w.adminToken);
    const guardianRow = (guardiansRes.json.data as Json[])[0] as Json;
    expect((guardianRow.wardDues as Json).depositHeld).toBe(15000);
    expect((guardianRow.wardDues as Json).totalDue).toBe(6000);
  });
});

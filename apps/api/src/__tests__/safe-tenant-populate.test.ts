import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { Visitor } from '../models/visitor.js';
import { signAccessToken } from '../lib/jwt.js';
import { todayInTZ } from '../lib/dates.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import tenantRoutes from '../routes/tenants.js';
import invoiceRoutes from '../routes/invoices.js';
import paymentRoutes from '../routes/payments.js';
import attendanceRoutes from '../routes/attendance.js';
import visitorRoutes from '../routes/visitors.js';

type Json = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/tenants', tenantRoutes);
api.route('/invoices', invoiceRoutes);
api.route('/payments', paymentRoutes);
api.route('/attendance', attendanceRoutes);
api.route('/visitors', visitorRoutes);
app.route('/', api);

const KYC_MARKERS = [
  'marker-kyc-id-pub-001',
  'marker-kyc-aadhaar.pdf',
  'marker-kyc-photo.jpg',
  'Marker Guardian Father',
  '42 Marker Street',
  'XXXX-XXXX-9876',
  'Emergency Contact Marker',
  '+910000000011',
];

const FORBIDDEN_KEYS = new Set(['documents', 'verificationProfile', 'emergencyContact']);

function findForbiddenKeys(value: unknown, path = '$', hits: string[] = []): string[] {
  if (Array.isArray(value)) {
    value.forEach((item, index) => findForbiddenKeys(item, `${path}[${index}]`, hits));
    return hits;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key)) {
        hits.push(`${path}.${key}`);
      }
      findForbiddenKeys(child, `${path}.${key}`, hits);
    }
  }
  return hits;
}

async function httpReq(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  return { status: res.status, text, json: JSON.parse(text) as Json };
}

async function tokenFor(
  user: { _id: unknown; email?: string },
  role: 'admin' | 'tenant' | 'guardian',
) {
  return signAccessToken({
    sub: String(user._id),
    role,
    email: user.email ?? `${role}@example.com`,
  });
}

async function seedFixture() {
  const n = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const floor = await Floor.create({
    floorNumber: 940001 + Math.floor(Math.random() * 10000),
    label: `SafeFloor-${n.slice(-4)}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `SF${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  const adminUser = await User.create({
    name: 'Safe Admin',
    email: `sadmin${n}@example.com`,
    phone: `+9100${'10'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'admin',
  });
  const tenantUser = await User.create({
    name: 'Ward Resident',
    email: `sward${n}@example.com`,
    phone: `+9100${'11'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'tenant',
  });
  const guardianUser = await User.create({
    name: 'Ward Guardian',
    email: `sguard${n}@example.com`,
    phone: `+9100${'12'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'guardian',
  });

  const tenant = await Tenant.create({
    userId: tenantUser._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-15'),
    monthlyRent: 9000,
    isActive: true,
    privacy: {
      guardianLeaveSharing: 'full',
      guardianDuesSharing: 'full',
      guardianAttendanceSharing: 'full',
    },
    documents: {
      idType: 'aadhaar',
      idNumberMasked: 'XXXX-XXXX-9876',
      idUrl: 'https://res.cloudinary.com/demo/image/upload/marker-kyc-aadhaar.pdf',
      idPublicId: 'marker-kyc-id-pub-001',
      aadhaarUrl: 'https://res.cloudinary.com/demo/image/upload/marker-kyc-aadhaar.pdf',
      aadhaarPublicId: 'marker-kyc-id-pub-001',
      photoUrl: 'https://res.cloudinary.com/demo/image/upload/marker-kyc-photo.jpg',
      photoPublicId: 'marker-kyc-photo-pub-001',
      photoPrivate: true,
      photoFormat: 'jpg',
      isVerified: true,
    },
    emergencyContact: {
      name: 'Emergency Contact Marker',
      phone: '+910000000011',
      relation: 'uncle',
    },
    verificationProfile: {
      fatherOrSpouseName: 'Marker Guardian Father',
      permanentAddress: {
        street: '42 Marker Street',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
      },
    },
  });

  await Guardian.create({
    userId: guardianUser._id,
    tenantId: tenant._id,
    name: 'Ward Guardian',
    phone: guardianUser.phone,
    email: guardianUser.email,
    relation: 'father',
    isActive: true,
  });

  const invoice = await Invoice.create({
    invoiceNumber: `INV-202611-${n.slice(-3)}`,
    tenantId: tenant._id,
    month: '2026-11',
    rentAmount: 9000,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 9000,
    dueDate: new Date('2026-11-10'),
    status: 'sent',
  });

  const payment = await Payment.create({
    invoiceId: invoice._id,
    tenantId: tenant._id,
    amount: 9000,
    type: 'rent',
    month: '2026-11',
    dueDate: new Date('2026-11-10'),
    paidAt: new Date('2026-11-05'),
    paymentMethod: 'upi',
    status: 'paid',
    utrNumber: `UTRSAFE${n.slice(-6)}`,
  });

  const todayDate = todayInTZ();
  const checkInAt = new Date(Date.now() - 60_000);
  const attendance = await AttendanceRecord.create({
    tenantId: tenant._id,
    date: todayDate,
    checkIn: checkInAt,
    checkOut: null,
    status: 'present',
    method: 'app',
    verificationStatus: 'not_required',
    sessions: [{ checkIn: checkInAt, checkOut: null, method: 'app' }],
  });

  const visitor = await Visitor.create({
    tenantId: tenant._id,
    visitorName: 'Delivery Guest',
    visitorPhone: '+910000000001',
    purpose: 'Drop off books',
    expectedArrival: new Date(),
    status: 'expected',
  });

  return {
    floor,
    room,
    tenantUser,
    tenant,
    invoice,
    payment,
    attendance,
    visitor,
    adminToken: await tokenFor(adminUser, 'admin'),
    tenantToken: await tokenFor(tenantUser, 'tenant'),
    guardianToken: await tokenFor(guardianUser, 'guardian'),
  };
}

describe('safe tenant populate projection across operational routes', () => {
  it('blocks guardian on GET /api/v1/tenants/:id and omits KYC/PII markers from all nine operational routes', async () => {
    const h = await seedFixture();

    // Control: guardian is still blocked on GET /api/v1/tenants/:id
    const control = await httpReq('GET', `/api/v1/tenants/${h.tenant._id}`, {
      token: h.guardianToken,
    });
    expect(control.status).toBe(403);

    const checks: Array<{
      name: string;
      method: string;
      url: string;
      token: string;
      body?: unknown;
    }> = [
      {
        name: 'guardian GET /invoices/:id',
        method: 'GET',
        url: `/api/v1/invoices/${h.invoice._id}`,
        token: h.guardianToken,
      },
      {
        name: 'guardian GET /payments/:id/receipt',
        method: 'GET',
        url: `/api/v1/payments/${h.payment._id}/receipt`,
        token: h.guardianToken,
      },
      {
        name: 'guardian GET /payments/:id',
        method: 'GET',
        url: `/api/v1/payments/${h.payment._id}`,
        token: h.guardianToken,
      },
      {
        name: 'guardian GET /attendance/:id',
        method: 'GET',
        url: `/api/v1/attendance/${h.attendance._id}`,
        token: h.guardianToken,
      },
      {
        name: 'tenant GET /visitors/:id',
        method: 'GET',
        url: `/api/v1/visitors/${h.visitor._id}`,
        token: h.tenantToken,
      },
      {
        name: 'tenant GET /invoices/my',
        method: 'GET',
        url: '/api/v1/invoices/my',
        token: h.tenantToken,
      },
      {
        name: 'tenant GET /payments/my',
        method: 'GET',
        url: '/api/v1/payments/my',
        token: h.tenantToken,
      },
      {
        name: 'admin GET /attendance/today',
        method: 'GET',
        url: '/api/v1/attendance/today',
        token: h.adminToken,
      },
      {
        name: 'admin POST /attendance/check-out',
        method: 'POST',
        url: '/api/v1/attendance/check-out',
        token: h.adminToken,
        body: { tenantId: String(h.tenant._id) },
      },
      {
        name: 'admin GET /invoices',
        method: 'GET',
        url: '/api/v1/invoices',
        token: h.adminToken,
      },
      {
        name: 'admin GET /payments',
        method: 'GET',
        url: '/api/v1/payments',
        token: h.adminToken,
      },
    ];

    for (const check of checks) {
      const res = await httpReq(check.method, check.url, {
        token: check.token,
        body: check.body,
      });
      expect(res.status, `${check.name} status`).toBe(200);
      const foundMarkers = KYC_MARKERS.filter((m) => res.text.includes(m));
      expect(foundMarkers, `${check.name} leaked KYC markers`).toEqual([]);
      const forbiddenKeys = findForbiddenKeys(res.json);
      expect(forbiddenKeys, `${check.name} leaked forbidden keys`).toEqual([]);
    }
  });

  it('preserves operational tenant display fields and strips raw populated tenantId in mapPayment and mapRecord', async () => {
    const h = await seedFixture();

    // GET /payments/:id uses mapPayment -> tenantId should be a string ID and tenant should keep display context
    const paymentRes = await httpReq('GET', `/api/v1/payments/${h.payment._id}`, {
      token: h.guardianToken,
    });
    expect(paymentRes.status).toBe(200);
    const paymentData = paymentRes.json.data as Json;
    expect(paymentData.tenantId).toBe(String(h.tenant._id));
    const paymentTenant = paymentData.tenant as Json;
    expect(paymentTenant._id).toBe(String(h.tenant._id));
    expect(paymentTenant.bedId).toBe('A');
    expect((paymentTenant.user as Json).name).toBe('Ward Resident');
    expect((paymentTenant.user as Json).email).toBe(h.tenantUser.email);
    expect((paymentTenant.user as Json).phone).toBe(h.tenantUser.phone);
    expect((paymentTenant.room as Json).roomNumber).toBe(h.room.roomNumber);

    // GET /attendance/:id uses mapRecord -> tenantId should be a string ID and tenant should keep display context
    const attendanceRes = await httpReq('GET', `/api/v1/attendance/${h.attendance._id}`, {
      token: h.guardianToken,
    });
    expect(attendanceRes.status).toBe(200);
    const attendanceData = attendanceRes.json.data as Json;
    expect(attendanceData.tenantId).toBe(String(h.tenant._id));
    const attendanceTenant = attendanceData.tenant as Json;
    expect(attendanceTenant._id).toBe(String(h.tenant._id));
    expect((attendanceTenant.user as Json).name).toBe('Ward Resident');
    expect((attendanceTenant.room as Json).roomNumber).toBe(h.room.roomNumber);

    // GET /invoices/:id preserves tenantId display context without KYC fields
    const invoiceRes = await httpReq('GET', `/api/v1/invoices/${h.invoice._id}`, {
      token: h.guardianToken,
    });
    expect(invoiceRes.status).toBe(200);
    const invoiceData = invoiceRes.json.data as Json;
    const invoiceTenant = invoiceData.tenantId as Json;
    expect(String(invoiceTenant._id)).toBe(String(h.tenant._id));
    expect(invoiceTenant.bedId).toBe('A');
    expect((invoiceTenant.userId as Json).name).toBe('Ward Resident');
    expect((invoiceTenant.roomId as Json).roomNumber).toBe(h.room.roomNumber);

    // GET /visitors/:id preserves virtual tenant display context without KYC fields
    const visitorRes = await httpReq('GET', `/api/v1/visitors/${h.visitor._id}`, {
      token: h.tenantToken,
    });
    expect(visitorRes.status).toBe(200);
    const visitorData = visitorRes.json.data as Json;
    const visitorTenant = visitorData.tenant as Json;
    expect(String(visitorTenant._id)).toBe(String(h.tenant._id));
    expect(visitorTenant.bedId).toBe('A');
    expect((visitorTenant.user as Json).name).toBe('Ward Resident');
    expect((visitorTenant.room as Json).roomNumber).toBe(h.room.roomNumber);
  });
});

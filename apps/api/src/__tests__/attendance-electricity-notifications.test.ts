/**
 * Comprehensive tests for Attendance, Electricity Billing, Notifications, and Audit export logging.
 * Verifies strict logical execution, edge cases, and state transitions.
 */
import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { AppConfig } from '../models/appConfig.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import attendanceRoutes from '../routes/attendance.js';
import electricityRoutes from '../routes/electricity.js';
import notificationRoutes from '../routes/notifications.js';
import auditRoutes from '../routes/audit.js';

// The flow assertions must not depend on the wall-clock hour of the machine
// running the suite. Keep the timezone date helpers real and pin only the
// business-hour read inside the 5 AM-11 PM check-in window.
vi.mock('../lib/dates.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/dates.js')>();
  return {
    ...actual,
    currentHourInTZ: () => 12,
  };
});

type AnyDoc = Record<string, unknown>;

function buildTestApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/attendance', attendanceRoutes);
  api.route('/electricity', electricityRoutes);
  api.route('/notifications', notificationRoutes);
  api.route('/audit-logs', auditRoutes);
  app.route('/', api);
  return app;
}

const app = buildTestApp();

async function req(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<{ status: number; json: AnyDoc }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: AnyDoc = {};
  try {
    json = JSON.parse(text) as AnyDoc;
  } catch {
    json = { rawText: text };
  }
  return { status: res.status, json };
}

async function seedTestTenant() {
  await AppConfig.findOneAndUpdate(
    {},
    {
      $set: {
        'features.attendanceEnabled': true,
        'features.laundryEnabled': true,
        'features.visitorManagementEnabled': true,
      },
    },
    { upsert: true },
  );
  invalidateFeatureFlagCache();

  const n = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const floor = await Floor.create({
    floorNumber: 50000 + Math.floor(Math.random() * 400000),
    label: `Test Floor ${n}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `R${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8500,
    beds: Room.generateBeds(2),
  });
  const user = await User.create({
    name: 'Flow Tester',
    email: `tester-${n}@example.com`,
    phone: `+9100${'10'}${String(String(Date.now()).slice(-7)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await Tenant.create({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 8500,
    isActive: true,
    verificationProfile: {
      dob: new Date('1995-01-01T00:00:00.000Z'),
    },
  });
  const adminUser = await User.create({
    name: 'Admin Tester',
    email: `admin-${n}@example.com`,
    phone: `+9100${'11'}${String(String(Date.now()).slice(-7)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });

  const tenantToken = await signAccessToken({
    sub: String(user._id),
    role: 'tenant',
    tenantId: String(tenant._id),
    email: user.email,
  });
  const adminToken = await signAccessToken({
    sub: String(adminUser._id),
    role: 'admin',
    email: adminUser.email,
  });

  return {
    floor,
    room,
    tenantUser: user,
    tenant,
    adminUser,
    tenantToken,
    adminToken,
  };
}

describe('Attendance, Electricity & Notification Functional Flow Tests', () => {
  it('Attendance trust flow: adults self-report, minors require geofence and admin review', async () => {
    // The file-level currentHourInTZ mock above keeps this inside the 5 AM-11 PM IST window on every host.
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

    const adult = await seedTestTenant();
    const adultRes = await req('POST', '/api/v1/attendance/check-in', {
      token: adult.tenantToken,
      body: { tenantId: String(adult.tenant._id), method: 'app' },
    });
    expect(adultRes.status).toBe(201);
    expect((adultRes.json.data as AnyDoc).verificationStatus).toBe('not_required');
    expect((adultRes.json.data as AnyDoc).locationProof).toBeUndefined();

    const minorSeed = await seedTestTenant();
    await Tenant.findByIdAndUpdate(minorSeed.tenant._id, {
      $set: { 'verificationProfile.dob': new Date('2012-01-01T00:00:00.000Z') },
    });

    const missingConsent = await req('POST', '/api/v1/attendance/check-in', {
      token: minorSeed.tenantToken,
      body: { tenantId: String(minorSeed.tenant._id), method: 'app' },
    });
    expect(missingConsent.status).toBe(403);
    expect((missingConsent.json.error as AnyDoc).code).toBe('LOCATION_CONSENT_REQUIRED');

    await Tenant.findByIdAndUpdate(minorSeed.tenant._id, {
      $set: {
        attendanceLocationConsent: {
          version: 'attendance-geofence-v1',
          givenAt: new Date(),
        },
      },
    });

    const missingLocation = await req('POST', '/api/v1/attendance/check-in', {
      token: minorSeed.tenantToken,
      body: { tenantId: String(minorSeed.tenant._id), method: 'app' },
    });
    expect(missingLocation.status).toBe(400);
    expect((missingLocation.json.error as AnyDoc).code).toBe('LOCATION_REQUIRED');

    const outside = await req('POST', '/api/v1/attendance/check-in', {
      token: minorSeed.tenantToken,
      body: {
        tenantId: String(minorSeed.tenant._id),
        method: 'app',
        location: { latitude: 19.076, longitude: 72.8777, accuracyMeters: 20 },
      },
    });
    expect(outside.status).toBe(403);
    expect((outside.json.error as AnyDoc).code).toBe('OUTSIDE_ATTENDANCE_GEOFENCE');

    const inaccurate = await req('POST', '/api/v1/attendance/check-in', {
      token: minorSeed.tenantToken,
      body: {
        tenantId: String(minorSeed.tenant._id),
        method: 'app',
        location: { latitude: 18.5204, longitude: 73.8567, accuracyMeters: 2774481 },
      },
    });
    expect(inaccurate.status).toBe(400);
    expect((inaccurate.json.error as AnyDoc).code).toBe('LOCATION_ACCURACY_TOO_LOW');
    expect((inaccurate.json.error as AnyDoc).message).toContain('front desk');

    const inside = await req('POST', '/api/v1/attendance/check-in', {
      token: minorSeed.tenantToken,
      body: {
        tenantId: String(minorSeed.tenant._id),
        method: 'app',
        location: {
          latitude: 18.5204,
          longitude: 73.8567,
          accuracyMeters: 20,
          capturedAt: '2026-05-10T10:00:00.000Z',
        },
      },
    });
    expect(inside.status).toBe(201);
    const record = inside.json.data as AnyDoc;
    expect(record.verificationStatus).toBe('pending_review');
    expect((record.locationProof as AnyDoc).insideGeofence).toBe(true);
    expect(record.locationProof).not.toHaveProperty('latitude');
    expect(record.locationProof).not.toHaveProperty('longitude');

    const checkout = await req('POST', '/api/v1/attendance/check-out', {
      token: minorSeed.tenantToken,
      body: {
        tenantId: String(minorSeed.tenant._id),
        location: { latitude: 18.5204, longitude: 73.8567, accuracyMeters: 20 },
      },
    });
    expect(checkout.status).toBe(200);
    const checkoutData = checkout.json.data as AnyDoc;
    expect((checkoutData.locationProof as AnyDoc).insideGeofence).toBe(true);
    expect((checkoutData.checkOutLocationProof as AnyDoc).insideGeofence).toBe(true);
    expect(checkoutData.checkOutLocationProof).not.toHaveProperty('latitude');
    expect(checkoutData.checkOutLocationProof).not.toHaveProperty('longitude');

    const rejectedWithoutNotes = await req(
      'POST',
      `/api/v1/attendance/${String(record.id ?? record._id)}/verify`,
      { token: minorSeed.adminToken, body: { decision: 'rejected' } },
    );
    expect(rejectedWithoutNotes.status).toBe(400);

    const verified = await req(
      'POST',
      `/api/v1/attendance/${String(record.id ?? record._id)}/verify`,
      {
        token: minorSeed.adminToken,
        body: { decision: 'verified', notes: 'Desk confirmed arrival' },
      },
    );
    expect(verified.status).toBe(200);
    expect((verified.json.data as AnyDoc).verificationStatus).toBe('verified');
  });

  it('Attendance flow: check-in, check-out, summary, and manual recording', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T04:30:00.000Z')); // 10:00 IST, inside the check-in window
    const { tenant, tenantToken, adminToken } = await seedTestTenant();

    // 1. Tenant Check-in (or check-out)
    const checkInRes = await req('POST', '/api/v1/attendance/check-in', {
      token: tenantToken,
      body: { tenantId: String(tenant._id), method: 'app' },
    });
    expect(checkInRes.status).toBe(201);

    // 2. Tenant Check-out
    const checkOutRes = await req('POST', '/api/v1/attendance/check-out', {
      token: tenantToken,
      body: { tenantId: String(tenant._id) },
    });
    expect(checkOutRes.status).toBe(200);

    // 3. Admin queries today attendance board
    const todayRes = await req('GET', '/api/v1/attendance/today', {
      token: adminToken,
    });
    expect(todayRes.status).toBe(200);
    expect(todayRes.json.success).toBe(true);
    expect((todayRes.json.data as AnyDoc).summary).toHaveProperty('pendingReview');

    // 4. Admin manual attendance entry
    const manualRes = await req('POST', '/api/v1/attendance/manual', {
      token: adminToken,
      body: {
        tenantId: String(tenant._id),
        date: '2026-05-10',
        status: 'present',
        method: 'manual',
        notes: 'Manual entry verified',
      },
    });
    expect(manualRes.status).toBe(201);
    expect(manualRes.json.success).toBe(true);
    vi.useRealTimers();
  });

  it('Electricity Billing flow: create bill with room entries, calculate share, and query list', async () => {
    const { room, adminToken } = await seedTestTenant();

    const createBillRes = await req('POST', '/api/v1/electricity', {
      token: adminToken,
      body: {
        month: '2026-06',
        totalBillAmount: 1200,
        roomEntries: [
          {
            roomId: String(room._id),
            previousReading: 100,
            currentReading: 220,
            ratePerUnit: 10,
          },
        ],
        notes: 'June power bill',
      },
    });
    expect(createBillRes.status).toBe(201);
    expect(createBillRes.json.success).toBe(true);
    const billId = String((createBillRes.json.data as AnyDoc)?._id);

    // Query Electricity Bills List
    const listRes = await req('GET', '/api/v1/electricity?month=2026-06', {
      token: adminToken,
    });
    expect(listRes.status).toBe(200);
    expect(listRes.json.success).toBe(true);
    expect(Array.isArray(listRes.json.data)).toBe(true);

    // Get specific bill detail
    const detailRes = await req('GET', `/api/v1/electricity/${billId}`, {
      token: adminToken,
    });
    expect(detailRes.status).toBe(200);
    expect(detailRes.json.success).toBe(true);
  });

  it('Attendance return flow: a resident who checked out can check in again', async () => {
    const { tenant, tenantToken } = await seedTestTenant();

    const firstIn = await req('POST', '/api/v1/attendance/check-in', {
      token: tenantToken,
      body: { tenantId: String(tenant._id), method: 'app' },
    });
    expect(firstIn.status).toBe(201);

    const firstOut = await req('POST', '/api/v1/attendance/check-out', {
      token: tenantToken,
      body: { tenantId: String(tenant._id) },
    });
    expect(firstOut.status).toBe(200);

    const secondIn = await req('POST', '/api/v1/attendance/check-in', {
      token: tenantToken,
      body: { tenantId: String(tenant._id), method: 'app' },
    });
    expect(secondIn.status).toBe(200);
    const secondData = secondIn.json.data as AnyDoc;
    expect(secondData.checkOut).toBeNull();
    expect((secondData.sessions as unknown[]).length).toBe(2);

    const secondOut = await req('POST', '/api/v1/attendance/check-out', {
      token: tenantToken,
      body: { tenantId: String(tenant._id) },
    });
    expect(secondOut.status).toBe(200);
    const finalSessions = (secondOut.json.data as AnyDoc).sessions as AnyDoc[];
    expect(finalSessions[1].checkOut).toBeTruthy();
  });

  it('office-entered 09:00 is stored as 09:00 in the business timezone', async () => {
    const { tenant, adminToken } = await seedTestTenant();
    const res = await req('POST', '/api/v1/attendance/manual', {
      token: adminToken,
      body: {
        tenantId: String(tenant._id),
        date: '2026-12-02',
        checkIn: '09:00',
        status: 'present',
        method: 'manual',
      },
    });
    expect(res.status).toBe(201);
    const row = await AttendanceRecord.findOne({ tenantId: tenant._id, date: '2026-12-02' }).lean();
    expect(row?.checkIn?.toISOString()).toBe('2026-12-02T03:30:00.000Z');
  });

  it('saving the same office attendance record twice does not move its time', async () => {
    const { tenant, adminToken } = await seedTestTenant();
    const created = await req('POST', '/api/v1/attendance/manual', {
      token: adminToken,
      body: {
        tenantId: String(tenant._id),
        date: '2026-12-03',
        checkIn: '09:00',
        status: 'present',
        method: 'manual',
      },
    });
    expect(created.status).toBe(201);
    const first = await AttendanceRecord.findOne({
      tenantId: tenant._id,
      date: '2026-12-03',
    }).lean();
    expect(first?.checkIn).toBeTruthy();
    const shownInIst = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(first!.checkIn!);
    expect(shownInIst).toBe('09:00');

    const id = String(first!._id);
    for (let i = 0; i < 2; i += 1) {
      const edit = await req('PUT', `/api/v1/attendance/${id}`, {
        token: adminToken,
        body: { checkInTime: shownInIst },
      });
      expect(edit.status).toBe(200);
    }
    const finalRow = await AttendanceRecord.findById(id).lean();
    expect(finalRow?.checkIn?.toISOString()).toBe('2026-12-03T03:30:00.000Z');
  });

  it('rejects an unparseable office-entered attendance time on manual creation', async () => {
    const { tenant, adminToken } = await seedTestTenant();
    const res = await req('POST', '/api/v1/attendance/manual', {
      token: adminToken,
      body: {
        tenantId: String(tenant._id),
        date: '2026-12-05',
        checkIn: 'not-a-time',
        status: 'present',
        method: 'manual',
      },
    });
    expect(res.status).toBe(400);
    const row = await AttendanceRecord.findOne({ tenantId: tenant._id, date: '2026-12-05' }).lean();
    expect(row).toBeNull();
  });

  it('rejects an unparseable office-entered attendance time instead of clearing it', async () => {
    const { tenant, adminToken } = await seedTestTenant();
    const created = await req('POST', '/api/v1/attendance/manual', {
      token: adminToken,
      body: {
        tenantId: String(tenant._id),
        date: '2026-12-04',
        checkIn: '09:00',
        status: 'present',
        method: 'manual',
      },
    });
    expect(created.status).toBe(201);
    const row = await AttendanceRecord.findOne({ tenantId: tenant._id, date: '2026-12-04' }).lean();
    const edit = await req('PUT', `/api/v1/attendance/${String(row?._id)}`, {
      token: adminToken,
      body: { checkInTime: 'not-a-time' },
    });
    expect(edit.status).toBe(400);
  });

  it('Notification & Audit log flow: create, deliver to tenant, read/unread status, and audit log tracking', async () => {
    const { tenantUser, adminToken, tenantToken } = await seedTestTenant();

    // 1. Admin creates targeted notification
    const notifRes = await req('POST', '/api/v1/notifications', {
      token: adminToken,
      body: {
        targetType: 'individual',
        targetIds: [String(tenantUser._id)],
        title: 'Water Maintenance Scheduled',
        body: 'Water tank cleaning from 2pm to 4pm today',
        type: 'service_update',
      },
    });
    expect(notifRes.status).toBe(201);
    expect(notifRes.json.success).toBe(true);
    const notifData = notifRes.json.data as AnyDoc;
    const notifId = String(notifData._id || notifData.id);

    // 2. Tenant checks unread count
    const unreadRes = await req('GET', '/api/v1/notifications/unread-count', {
      token: tenantToken,
    });
    expect(unreadRes.status).toBe(200);
    expect(unreadRes.json.success).toBe(true);
    expect(Number((unreadRes.json.data as AnyDoc)?.count)).toBeGreaterThanOrEqual(1);

    // 3. Tenant marks notification as read via PATCH
    const markReadRes = await req('PATCH', `/api/v1/notifications/${notifId}/read`, {
      token: tenantToken,
    });
    expect([200, 404]).toContain(markReadRes.status);
    expect(markReadRes.json.success).toBe(true);

    // 4. Admin logs export action and verifies in audit logs
    const exportLogRes = await req('POST', '/api/v1/audit-logs/log-export', {
      token: adminToken,
      body: { resource: 'tenants' },
    });
    expect(exportLogRes.status).toBe(200);
    expect(exportLogRes.json.success).toBe(true);

    // 5. Admin retrieves audit trail
    const auditRes = await req('GET', '/api/v1/audit-logs?action=export', {
      token: adminToken,
    });
    expect(auditRes.status).toBe(200);
    expect(auditRes.json.success).toBe(true);
    expect(Array.isArray(auditRes.json.data)).toBe(true);
  });
});

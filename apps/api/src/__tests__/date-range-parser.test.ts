import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { Types } from 'mongoose';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { signAccessToken } from '../lib/jwt.js';
import { ValidationError } from '../lib/errors.js';
import { makeDateInTZ, monthStringInTZ, parseDateRangeInTZ, PG_TIMEZONE } from '../lib/dates.js';
import complaintsRoutes from '../routes/complaints.js';
import enquiriesRoutes from '../routes/enquiries.js';
import auditRoutes from '../routes/audit.js';
import paymentsRoutes from '../routes/payments.js';
import dashboardRoutes from '../routes/dashboard.js';
import { createExportsRouter } from '../routes/exports.js';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Complaint } from '../models/complaint.js';
import { Enquiry } from '../models/enquiry.js';
import { AuditLog } from '../models/auditLog.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';

type AnyDoc = Record<string, unknown>;
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/complaints', complaintsRoutes);
  api.route('/enquiries', enquiriesRoutes);
  api.route('/audit-logs', auditRoutes);
  api.route('/payments', paymentsRoutes);
  api.route('/dashboard', dashboardRoutes);
  api.route('/exports', createExportsRouter());
  app.route('/', api);
  return app;
}

const app = buildApp();

async function createAdminAuth() {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const admin = await userCreate({
    name: 'Date Range Admin',
    email: `admin-dr-${unique}@test.com`,
    phone: `+9198${String(Math.floor(10000000 + Math.random() * 89999999))}`,
    passwordHash: 'hashed-password',
    role: 'admin',
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(admin._id), role: 'admin' });
  return { admin, token };
}

async function createResidentFixture() {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const user = await userCreate({
    name: 'Riya Verma',
    email: `tenant-dr-${unique}@test.com`,
    phone: `+9198${String(Math.floor(10000000 + Math.random() * 89999999))}`,
    passwordHash: 'hashed-password',
    role: 'tenant',
    isActive: true,
  });
  const floor = await floorCreate({
    floorNumber: Math.floor(1 + Math.random() * 9000),
    label: `Floor ${unique}`,
    totalRooms: 10,
  });
  const room = await roomCreate({
    floorId: floor._id,
    roomNumber: `R-${unique.slice(-4)}`,
    sharingType: 2,
    monthlyRent: 8000,
    beds: [
      { bedId: 'A', isOccupied: true },
      { bedId: 'B', isOccupied: false },
    ],
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    monthlyRent: 8000,
    depositPaid: 8000,
    moveInDate: new Date('2026-01-01T00:00:00.000Z'),
    isActive: true,
  });
  return { user, floor, room, tenant };
}

function parseCsvLines(csv: string): string[] {
  return csv
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.length > 0);
}

describe('parseDateRangeInTZ (unit)', () => {
  it('returns null when both fromDate and toDate are omitted or blank', () => {
    expect(parseDateRangeInTZ()).toBeNull();
    expect(parseDateRangeInTZ(undefined, undefined)).toBeNull();
    expect(parseDateRangeInTZ(null, null)).toBeNull();
    expect(parseDateRangeInTZ('', '   ')).toBeNull();
  });

  it('converts a single-day YYYY-MM-DD range into exact PG_TIMEZONE UTC bounds', () => {
    const range = parseDateRangeInTZ('2026-04-15', '2026-04-15');
    expect(range).not.toBeNull();
    expect(range?.$gte).toEqual(makeDateInTZ('2026-04-15', '00:00:00'));
    expect(range?.$lt).toEqual(makeDateInTZ('2026-04-16', '00:00:00'));
    expect(range?.$lte).toBeUndefined();

    if (PG_TIMEZONE === 'Asia/Kolkata') {
      expect(range?.$gte?.toISOString()).toBe('2026-04-14T18:30:00.000Z');
      expect(range?.$lt?.toISOString()).toBe('2026-04-15T18:30:00.000Z');
    }
  });

  it('handles month-end, leap-day, and year-end rollovers cleanly', () => {
    const leapRange = parseDateRangeInTZ('2024-02-28', '2024-02-29');
    expect(leapRange?.$gte).toEqual(makeDateInTZ('2024-02-28', '00:00:00'));
    expect(leapRange?.$lt).toEqual(makeDateInTZ('2024-03-01', '00:00:00'));

    const yearEnd = parseDateRangeInTZ('2026-12-31', '2026-12-31');
    expect(yearEnd?.$gte).toEqual(makeDateInTZ('2026-12-31', '00:00:00'));
    expect(yearEnd?.$lt).toEqual(makeDateInTZ('2027-01-01', '00:00:00'));
  });

  it('supports open-ended ranges with only fromDate or only toDate', () => {
    const onlyFrom = parseDateRangeInTZ('2026-04-15', undefined);
    expect(onlyFrom).toEqual({ $gte: makeDateInTZ('2026-04-15', '00:00:00') });

    const onlyTo = parseDateRangeInTZ(undefined, '2026-04-15');
    expect(onlyTo).toEqual({ $lt: makeDateInTZ('2026-04-16', '00:00:00') });
  });

  it('preserves full ISO-8601 timestamps with explicit time and offset', () => {
    const isoRange = parseDateRangeInTZ(
      '2026-04-15T09:15:30.250+05:30',
      '2026-04-15T17:45:00.000Z',
    );
    expect(isoRange).toEqual({
      $gte: new Date('2026-04-15T03:45:30.250Z'),
      $lte: new Date('2026-04-15T17:45:00.000Z'),
    });

    const compactOffset = parseDateRangeInTZ(
      '2026-04-15T10:00:00+0530',
      '2026-04-15T10:00:00+0530',
    );
    expect(compactOffset).toEqual({
      $gte: new Date('2026-04-15T04:30:00.000Z'),
      $lte: new Date('2026-04-15T04:30:00.000Z'),
    });

    const mixed = parseDateRangeInTZ('2026-04-15', '2026-04-15T12:00:00Z');
    expect(mixed).toEqual({
      $gte: makeDateInTZ('2026-04-15', '00:00:00'),
      $lte: new Date('2026-04-15T12:00:00.000Z'),
    });
  });

  it('throws ValidationError for malformed or nonexistent calendar dates', () => {
    const badInputs = [
      ['not-a-date', undefined],
      [undefined, 'not-a-date'],
      ['2026-02-30', undefined],
      ['2025-02-29', undefined],
      ['2026-13-01', undefined],
      ['2026/04/15', undefined],
      ['2026-04-15T25:00:00Z', undefined],
      ['2026-04-15T10:60:00Z', undefined],
      ['2026-04-15T10:00:00+25:00', undefined],
    ] as const;

    for (const [from, to] of badInputs) {
      expect(() => parseDateRangeInTZ(from, to)).toThrow(ValidationError);
    }
  });

  it('throws ValidationError when fromDate is after toDate', () => {
    expect(() => parseDateRangeInTZ('2026-04-16', '2026-04-15')).toThrow(ValidationError);
    expect(() => parseDateRangeInTZ('2026-04-15T12:00:01Z', '2026-04-15T12:00:00Z')).toThrow(
      ValidationError,
    );

    // ISO fromDate at exact start of next PG business day is after YYYY-MM-DD toDate
    const nextDayStart = makeDateInTZ('2026-04-16', '00:00:00')!;
    expect(() => parseDateRangeInTZ(nextDayStart.toISOString(), '2026-04-15')).toThrow(
      ValidationError,
    );
  });
});

describe('PG_TIMEZONE date-range filtering & export parity (integration)', () => {
  const targetDay = '2026-04-15';
  // Timestamps expressed in PG_TIMEZONE wall-clock time so boundary assertions
  // hold accurately in Asia/Kolkata (00:05 IST is 18:35 UTC of the prior day).
  const prevDayLate = makeDateInTZ('2026-04-14', '23:55:00')!;
  const targetEarly = makeDateInTZ('2026-04-15', '00:05:00')!;
  const targetLate = makeDateInTZ('2026-04-15', '23:55:00')!;
  const nextDayEarly = makeDateInTZ('2026-04-16', '00:05:00')!;

  it('returns identical inclusive single-day results for GET /complaints and GET /exports/complaints', async () => {
    const { token } = await createAdminAuth();
    const { room, tenant } = await createResidentFixture();

    await Complaint.insertMany([
      {
        tenantId: tenant._id,
        roomId: room._id,
        category: 'water',
        title: 'Prev day late complaint',
        description: 'Complaint created right before midnight.',
        priority: 'medium',
        status: 'open',
        createdAt: prevDayLate,
      },
      {
        tenantId: tenant._id,
        roomId: room._id,
        category: 'water',
        title: 'Target day early IST complaint',
        description: 'Complaint created at 00:05 in PG_TIMEZONE.',
        priority: 'high',
        status: 'open',
        createdAt: targetEarly,
      },
      {
        tenantId: tenant._id,
        roomId: room._id,
        category: 'water',
        title: 'Target day late IST complaint',
        description: 'Complaint created at 23:55 in PG_TIMEZONE.',
        priority: 'high',
        status: 'open',
        createdAt: targetLate,
      },
      {
        tenantId: tenant._id,
        roomId: room._id,
        category: 'water',
        title: 'Next day early complaint',
        description: 'Complaint created at 00:05 next day.',
        priority: 'low',
        status: 'open',
        createdAt: nextDayEarly,
      },
    ]);

    const qs = `fromDate=${targetDay}&toDate=${targetDay}`;
    const listRes = await app.request(`/api/v1/complaints?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      data: Array<{ title: string }>;
      meta: { total: number };
    };
    expect(listJson.meta.total).toBe(2);
    expect(listJson.data.map((r) => r.title).sort()).toEqual([
      'Target day early IST complaint',
      'Target day late IST complaint',
    ]);

    const exportRes = await app.request(`/api/v1/exports/complaints?profile=summary&${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get('x-export-row-count')).toBe('2');
    const csv = await exportRes.text();
    expect(parseCsvLines(csv).length).toBe(3); // 1 header + 2 rows
    expect(csv).toContain('Target day early IST complaint');
    expect(csv).toContain('Target day late IST complaint');
    expect(csv).not.toContain('Prev day late complaint');
    expect(csv).not.toContain('Next day early complaint');

    // Open-ended bounds
    const fromOnly = await app.request(`/api/v1/complaints?fromDate=${targetDay}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const fromOnlyJson = (await fromOnly.json()) as { meta: { total: number } };
    expect(fromOnlyJson.meta.total).toBe(3);

    const toOnly = await app.request(`/api/v1/complaints?toDate=${targetDay}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const toOnlyJson = (await toOnly.json()) as { meta: { total: number } };
    expect(toOnlyJson.meta.total).toBe(3);
  });

  it('returns identical inclusive single-day results for GET /enquiries and GET /exports/enquiries', async () => {
    const { token } = await createAdminAuth();

    await Enquiry.insertMany([
      {
        name: 'Prev Day Lead',
        phone: '+919800000001',
        preferredSharing: '2',
        source: 'walk_in',
        createdAt: prevDayLate,
      },
      {
        name: 'Early IST Lead',
        phone: '+919800000002',
        preferredSharing: '2',
        source: 'walk_in',
        createdAt: targetEarly,
      },
      {
        name: 'Late IST Lead',
        phone: '+919800000003',
        preferredSharing: '3',
        source: 'phone_call',
        createdAt: targetLate,
      },
      {
        name: 'Next Day Lead',
        phone: '+919800000004',
        preferredSharing: 'single',
        source: 'referral',
        createdAt: nextDayEarly,
      },
    ]);

    const qs = `fromDate=${targetDay}&toDate=${targetDay}`;
    const listRes = await app.request(`/api/v1/enquiries?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      data: Array<{ name: string }>;
      meta: { total: number };
    };
    expect(listJson.meta.total).toBe(2);
    expect(listJson.data.map((r) => r.name).sort()).toEqual(['Early IST Lead', 'Late IST Lead']);

    const exportRes = await app.request(`/api/v1/exports/enquiries?profile=summary&${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get('x-export-row-count')).toBe('2');
    const csv = await exportRes.text();
    expect(parseCsvLines(csv).length).toBe(3);
    expect(csv).toContain('Early IST Lead');
    expect(csv).toContain('Late IST Lead');
    expect(csv).not.toContain('Prev Day Lead');
    expect(csv).not.toContain('Next Day Lead');
  });

  it('returns identical inclusive single-day results for GET /audit-logs and GET /exports/audit-logs', async () => {
    const { admin, token } = await createAdminAuth();

    await AuditLog.insertMany([
      {
        userId: admin._id,
        action: 'create',
        resource: 'complaint',
        resourceId: 'audit-prev',
        timestamp: prevDayLate,
      },
      {
        userId: admin._id,
        action: 'create',
        resource: 'complaint',
        resourceId: 'audit-early',
        timestamp: targetEarly,
      },
      {
        userId: admin._id,
        action: 'update',
        resource: 'complaint',
        resourceId: 'audit-late',
        timestamp: targetLate,
      },
      {
        userId: admin._id,
        action: 'update',
        resource: 'complaint',
        resourceId: 'audit-next',
        timestamp: nextDayEarly,
      },
    ]);

    const qs = `fromDate=${targetDay}&toDate=${targetDay}`;
    const listRes = await app.request(`/api/v1/audit-logs?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      data: Array<{ resourceId: string }>;
      meta: { total: number };
    };
    expect(listJson.meta.total).toBe(2);
    expect(listJson.data.map((r) => r.resourceId).sort()).toEqual(['audit-early', 'audit-late']);

    const exportRes = await app.request(`/api/v1/exports/audit-logs?profile=summary&${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get('x-export-row-count')).toBe('2');
    const csv = await exportRes.text();
    expect(parseCsvLines(csv).length).toBe(3);
    expect(csv).toContain('audit-early');
    expect(csv).toContain('audit-late');
    expect(csv).not.toContain('audit-prev');
    expect(csv).not.toContain('audit-next');
  });

  it('returns identical inclusive single-day results for GET /payments and GET /exports/payments', async () => {
    const { token } = await createAdminAuth();
    const { tenant } = await createResidentFixture();

    const invoice = await invoiceCreate({
      tenantId: tenant._id,
      invoiceNumber: 'INV-202604-001',
      month: '2026-04',
      rentAmount: 8000,
      electricityAmount: 0,
      otherCharges: 0,
      discount: 0,
      totalAmount: 8000,
      status: 'sent',
      dueDate: new Date('2026-04-05T00:00:00.000Z'),
    });

    await Payment.insertMany([
      {
        tenantId: tenant._id,
        invoiceId: invoice._id,
        amount: 1000,
        type: 'rent',
        method: 'upi',
        status: 'paid',
        month: '2026-04',
        dueDate: new Date('2026-04-05T00:00:00.000Z'),
        utrNumber: 'UTRPREVDAY01',
        createdAt: prevDayLate,
      },
      {
        tenantId: tenant._id,
        invoiceId: invoice._id,
        amount: 2000,
        type: 'rent',
        method: 'upi',
        status: 'paid',
        month: '2026-04',
        dueDate: new Date('2026-04-05T00:00:00.000Z'),
        utrNumber: 'UTREARLYIST01',
        createdAt: targetEarly,
      },
      {
        tenantId: tenant._id,
        invoiceId: invoice._id,
        amount: 3000,
        type: 'rent',
        method: 'cash',
        status: 'paid',
        month: '2026-04',
        dueDate: new Date('2026-04-05T00:00:00.000Z'),
        utrNumber: 'UTRLATEIST01',
        createdAt: targetLate,
      },
      {
        tenantId: tenant._id,
        invoiceId: invoice._id,
        amount: 4000,
        type: 'rent',
        method: 'upi',
        status: 'paid',
        month: '2026-04',
        dueDate: new Date('2026-04-05T00:00:00.000Z'),
        utrNumber: 'UTRNEXTDAY01',
        createdAt: nextDayEarly,
      },
    ]);

    const qs = `fromDate=${targetDay}&toDate=${targetDay}`;
    const listRes = await app.request(`/api/v1/payments?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      data: Array<{ utrNumber: string }>;
      meta: { total: number };
    };
    expect(listJson.meta.total).toBe(2);
    expect(listJson.data.map((r) => r.utrNumber).sort()).toEqual(['UTREARLYIST01', 'UTRLATEIST01']);

    const exportRes = await app.request(`/api/v1/exports/payments?profile=summary&${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get('x-export-row-count')).toBe('2');
    const csv = await exportRes.text();
    expect(parseCsvLines(csv).length).toBe(3);
    expect(csv).toContain('UTREARLYIST01');
    expect(csv).toContain('UTRLATEIST01');
    expect(csv).not.toContain('UTRPREVDAY01');
    expect(csv).not.toContain('UTRNEXTDAY01');
  });

  it('matches dashboard complaint heatmap counts with single-day /complaints drilldown including 00:00-05:29 IST', async () => {
    const { token } = await createAdminAuth();
    const { room, tenant } = await createResidentFixture();

    // Pick the 15th of the current business month so it always falls inside
    // dashboard /stats' current-month aggregation window.
    const currentMonth = monthStringInTZ(new Date());
    const midMonthDay = `${currentMonth}-15`;
    const earlyMorningInTZ = makeDateInTZ(midMonthDay, '01:15:00')!;
    const lateEveningInTZ = makeDateInTZ(midMonthDay, '23:40:00')!;
    const prevDayInTZ = makeDateInTZ(`${currentMonth}-14`, '23:50:00')!;

    await Complaint.insertMany([
      {
        tenantId: tenant._id,
        roomId: room._id,
        category: 'electricity',
        title: 'Heatmap early morning complaint',
        description: 'Filed between 00:00 and 05:29 IST.',
        priority: 'medium',
        status: 'open',
        createdAt: earlyMorningInTZ,
      },
      {
        tenantId: tenant._id,
        roomId: room._id,
        category: 'electricity',
        title: 'Heatmap late evening complaint',
        description: 'Filed at 23:40 IST.',
        priority: 'medium',
        status: 'open',
        createdAt: lateEveningInTZ,
      },
      {
        tenantId: tenant._id,
        roomId: room._id,
        category: 'electricity',
        title: 'Heatmap previous day complaint',
        description: 'Filed on the previous calendar day in IST.',
        priority: 'low',
        status: 'open',
        createdAt: prevDayInTZ,
      },
    ]);

    const statsRes = await app.request('/api/v1/dashboard/stats', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(statsRes.status).toBe(200);
    const statsJson = (await statsRes.json()) as {
      data: { complaintHeatmap: Record<string, number> };
    };
    const heatmapCount = statsJson.data.complaintHeatmap[midMonthDay] ?? 0;
    expect(heatmapCount).toBe(2);

    const drilldownRes = await app.request(
      `/api/v1/complaints?fromDate=${midMonthDay}&toDate=${midMonthDay}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(drilldownRes.status).toBe(200);
    const drilldownJson = (await drilldownRes.json()) as { meta: { total: number } };
    expect(drilldownJson.meta.total).toBe(heatmapCount);
  });

  it('returns HTTP 400 VALIDATION_ERROR for malformed or inverted dates across list and export routes', async () => {
    const { token } = await createAdminAuth();
    const endpoints = [
      '/api/v1/complaints',
      '/api/v1/enquiries',
      '/api/v1/audit-logs',
      '/api/v1/payments',
      '/api/v1/exports/complaints',
      '/api/v1/exports/enquiries',
      '/api/v1/exports/audit-logs',
      '/api/v1/exports/payments',
    ];

    for (const endpoint of endpoints) {
      const malformedRes = await app.request(`${endpoint}?fromDate=not-a-date`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(malformedRes.status).toBe(400);
      const malformedBody = (await malformedRes.json()) as {
        success: boolean;
        error: { code: string };
      };
      expect(malformedBody.success).toBe(false);
      expect(malformedBody.error.code).toBe('VALIDATION_ERROR');

      const invertedRes = await app.request(`${endpoint}?fromDate=2026-04-20&toDate=2026-04-15`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(invertedRes.status).toBe(400);
      const invertedBody = (await invertedRes.json()) as {
        success: boolean;
        error: { code: string };
      };
      expect(invertedBody.success).toBe(false);
      expect(invertedBody.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('honors explicit ISO-8601 timestamps without altering their time component', async () => {
    const { admin, token } = await createAdminAuth();

    await AuditLog.insertMany([
      {
        userId: admin._id,
        action: 'create',
        resource: 'tenant',
        resourceId: new Types.ObjectId().toHexString(),
        timestamp: new Date('2026-04-15T10:00:00.000Z'),
      },
      {
        userId: admin._id,
        action: 'create',
        resource: 'tenant',
        resourceId: new Types.ObjectId().toHexString(),
        timestamp: new Date('2026-04-15T12:30:00.000Z'),
      },
      {
        userId: admin._id,
        action: 'create',
        resource: 'tenant',
        resourceId: new Types.ObjectId().toHexString(),
        timestamp: new Date('2026-04-15T15:00:00.000Z'),
      },
    ]);

    const res = await app.request(
      `/api/v1/audit-logs?fromDate=${encodeURIComponent('2026-04-15T11:00:00.000Z')}&toDate=${encodeURIComponent('2026-04-15T13:00:00.000Z')}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: Array<{ timestamp: string }>;
      meta: { total: number };
    };
    expect(body.meta.total).toBe(1);
    expect(body.data[0]?.timestamp).toBe('2026-04-15T12:30:00.000Z');
  });
});

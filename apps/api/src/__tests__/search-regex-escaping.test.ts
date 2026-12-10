/**
 * Unit and HTTP integration tests for shared MongoDB search regex escaping.
 * Verifies escapeRegex/safeRegexFilter behavior and confirms all search endpoints
 * return HTTP 200 with literal matching for regex metacharacters.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { escapeRegex, safeRegexFilter, MAX_SEARCH_LENGTH } from '../lib/routeUtils.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { User } from '../models/user.js';
import { AppConfig } from '../models/appConfig.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { Complaint } from '../models/complaint.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { NoticePost } from '../models/noticePost.js';
import { Visitor } from '../models/visitor.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { DailyMenu } from '../models/dailyMenu.js';
import { Asset } from '../models/asset.js';
import { Enquiry } from '../models/enquiry.js';

import roomRoutes from '../routes/rooms.js';
import tenantRoutes from '../routes/tenants.js';
import guardianRoutes from '../routes/guardians.js';
import complaintRoutes from '../routes/complaints.js';
import leaveRoutes from '../routes/leaves.js';
import mealRoutes from '../routes/meals.js';
import noticeRoutes from '../routes/notices.js';
import visitorRoutes from '../routes/visitors.js';
import attendanceRoutes from '../routes/attendance.js';
import paymentRoutes from '../routes/payments.js';
import invoiceRoutes from '../routes/invoices.js';
import menuRoutes from '../routes/menus.js';
import assetRoutes from '../routes/assets.js';
import enquiryRoutes from '../routes/enquiries.js';

type AnyDoc = Record<string, unknown>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/rooms', roomRoutes);
  api.route('/tenants', tenantRoutes);
  api.route('/guardians', guardianRoutes);
  api.route('/complaints', complaintRoutes);
  api.route('/leaves', leaveRoutes);
  api.route('/meals', mealRoutes);
  api.route('/notices', noticeRoutes);
  api.route('/visitors', visitorRoutes);
  api.route('/attendance', attendanceRoutes);
  api.route('/payments', paymentRoutes);
  api.route('/invoices', invoiceRoutes);
  api.route('/menus', menuRoutes);
  api.route('/assets', assetRoutes);
  api.route('/enquiries', enquiryRoutes);
  app.route('/', api);
  return app;
}

describe('escapeRegex and safeRegexFilter unit tests', () => {
  it('escapes all regex metacharacters', () => {
    const metacharacters = '.*+?^${}()|[]\\';
    const escaped = escapeRegex(metacharacters);
    expect(escaped).toBe('\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\');

    // Resulting pattern must compile cleanly and match only the literal string
    const re = new RegExp(escaped, 'i');
    expect(re.test(metacharacters)).toBe(true);
    expect(re.test('aaaaaaaaaaaaaa')).toBe(false);
  });

  it('trims leading and trailing whitespace', () => {
    expect(escapeRegex('  Room [101]  ')).toBe('Room \\[101\\]');
    expect(escapeRegex('   ')).toBe('');
  });

  it('enforces the default 100-character length cap before escaping', () => {
    const longInput = 'a'.repeat(99) + '[' + 'b'.repeat(50);
    const escaped = escapeRegex(longInput);
    // Truncated to 100 chars ("aaa...a[") before escaping -> 99 'a's + '\['
    expect(escaped).toBe('a'.repeat(99) + '\\[');
    expect(() => new RegExp(escaped, 'i')).not.toThrow();
  });

  it('supports custom maxLength and clamps negative values to 0', () => {
    expect(MAX_SEARCH_LENGTH).toBe(100);
    expect(escapeRegex('abcdef', 3)).toBe('abc');
    expect(escapeRegex('a+b+c', 2)).toBe('a\\+');
    expect(escapeRegex('hello', 0)).toBe('');
    expect(escapeRegex('hello', -5)).toBe('');
  });

  it('builds a case-insensitive MongoDB $regex filter via safeRegexFilter', () => {
    expect(safeRegexFilter('  +91 (987) [test]  ')).toEqual({
      $regex: '\\+91 \\(987\\) \\[test\\]',
      $options: 'i',
    });
  });
});

describe('MongoDB search endpoints regex escaping integration tests', () => {
  const app = buildApp();
  let adminToken = '';
  let tenantToken = '';
  let floorId = '';

  async function getJson(path: string, token: string): Promise<{ status: number; body: AnyDoc }> {
    const res = await app.request(path, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = (await res.json()) as AnyDoc;
    return { status: res.status, body };
  }

  beforeEach(async () => {
    await (AppConfig.create.bind(AppConfig) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      singletonKey: 'pg_config',
      pgName: 'Test PG',
      address: {
        line1: '123 Test St',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
      },
      phone: '+919000000000',
      email: 'pg@test.com',
      roomPricing: {
        sharing2: 8000,
        sharing3: 7000,
        sharing4: 6000,
      },
      features: {
        guardianPortalEnabled: true,
        visitorManagementEnabled: true,
        attendanceEnabled: true,
        messFeedbackEnabled: true,
        noticeBoardEnabled: true,
      },
    });

    const adminUser = (await (User.create.bind(User) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      name: 'Admin User',
      email: 'admin-regex@test.com',
      phone: '+919000000001',
      passwordHash: 'hashed-password-placeholder',
      role: 'admin',
      isActive: true,
    })) as AnyDoc;

    const matchingUser = (await (
      User.create.bind(User) as unknown as (d: AnyDoc) => Promise<AnyDoc>
    )({
      name: 'Alice [VIP]+Test',
      email: 'alice.vip@test.com',
      phone: '+919000000002',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
      isActive: true,
    })) as AnyDoc;

    const otherUser = (await (User.create.bind(User) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      name: 'Bob Regular',
      email: 'bob@test.com',
      phone: '+919000000003',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
      isActive: true,
    })) as AnyDoc;

    const guardianUser1 = (await (
      User.create.bind(User) as unknown as (d: AnyDoc) => Promise<AnyDoc>
    )({
      name: 'Guardian User 1',
      email: 'g1@test.com',
      phone: '+919000000004',
      passwordHash: 'hashed-password-placeholder',
      role: 'guardian',
      isActive: true,
    })) as AnyDoc;

    const guardianUser2 = (await (
      User.create.bind(User) as unknown as (d: AnyDoc) => Promise<AnyDoc>
    )({
      name: 'Guardian User 2',
      email: 'g2@test.com',
      phone: '+919000000005',
      passwordHash: 'hashed-password-placeholder',
      role: 'guardian',
      isActive: true,
    })) as AnyDoc;

    adminToken = await signAccessToken({
      sub: String(adminUser._id),
      role: 'admin',
      email: 'admin-regex@test.com',
    });

    tenantToken = await signAccessToken({
      sub: String(matchingUser._id),
      role: 'tenant',
      email: 'alice.vip@test.com',
    });

    const floor = (await (Floor.create.bind(Floor) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      floorNumber: 1,
      label: 'First Floor',
      totalRooms: 2,
    })) as AnyDoc;
    floorId = String(floor._id);

    const matchingRoom = (await (
      Room.create.bind(Room) as unknown as (d: AnyDoc) => Promise<AnyDoc>
    )({
      roomNumber: 'R[101]',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    })) as AnyDoc;

    const otherRoom = (await (Room.create.bind(Room) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      roomNumber: 'R202',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    })) as AnyDoc;

    const matchingTenant = (await (
      Tenant.create.bind(Tenant) as unknown as (d: AnyDoc) => Promise<AnyDoc>
    )({
      userId: matchingUser._id,
      roomId: matchingRoom._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8000,
      isActive: true,
    })) as AnyDoc;

    const otherTenant = (await (
      Tenant.create.bind(Tenant) as unknown as (d: AnyDoc) => Promise<AnyDoc>
    )({
      userId: otherUser._id,
      roomId: otherRoom._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8000,
      isActive: true,
    })) as AnyDoc;

    await (Guardian.create.bind(Guardian) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      userId: guardianUser1._id,
      tenantId: matchingTenant._id,
      name: 'Parent [Primary]',
      phone: '+919000000010',
      relation: 'father',
    });
    await (Guardian.create.bind(Guardian) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      userId: guardianUser2._id,
      tenantId: otherTenant._id,
      name: 'Parent Secondary',
      phone: '+919000000011',
      relation: 'mother',
    });

    await (Complaint.create.bind(Complaint) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: matchingTenant._id,
      roomId: matchingRoom._id,
      category: 'water',
      title: 'Pipe [Leak]',
      description: 'Water leaking near sink',
    });
    await (Complaint.create.bind(Complaint) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: otherTenant._id,
      roomId: otherRoom._id,
      category: 'lights',
      title: 'Bulb fused',
      description: 'Needs replacement',
    });

    await (
      LeaveApplication.create.bind(LeaveApplication) as unknown as (d: AnyDoc) => Promise<AnyDoc>
    )({
      tenantId: matchingTenant._id,
      fromDate: '2026-05-01',
      toDate: '2026-05-03',
      reason: 'Family visit',
    });
    await (
      LeaveApplication.create.bind(LeaveApplication) as unknown as (d: AnyDoc) => Promise<AnyDoc>
    )({
      tenantId: otherTenant._id,
      fromDate: '2026-05-01',
      toDate: '2026-05-03',
      reason: 'Work travel',
    });

    await (MealFeedback.create.bind(MealFeedback) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: matchingTenant._id,
      date: '2026-05-01',
      mealType: 'lunch',
      rating: 4,
    });
    await (MealFeedback.create.bind(MealFeedback) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: otherTenant._id,
      date: '2026-05-01',
      mealType: 'dinner',
      rating: 5,
    });

    await (NoticePost.create.bind(NoticePost) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      title: 'Maintenance [Notice]',
      content: 'Water tank cleaning',
      authorId: adminUser._id,
    });
    await (NoticePost.create.bind(NoticePost) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      title: 'General Update',
      content: 'Welcome to the building',
      authorId: adminUser._id,
    });

    await (Visitor.create.bind(Visitor) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: matchingTenant._id,
      visitorName: 'Guest [One]',
      visitorPhone: '+919000000020',
      purpose: 'Delivery',
      expectedArrival: new Date('2026-05-01T10:00:00Z'),
    });
    await (Visitor.create.bind(Visitor) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: otherTenant._id,
      visitorName: 'Guest Two',
      visitorPhone: '+919000000021',
      purpose: 'Meeting',
      expectedArrival: new Date('2026-05-01T11:00:00Z'),
    });

    await (
      AttendanceRecord.create.bind(AttendanceRecord) as unknown as (d: AnyDoc) => Promise<AnyDoc>
    )({
      tenantId: matchingTenant._id,
      date: '2026-05-01',
      status: 'present',
      method: 'manual',
    });
    await (
      AttendanceRecord.create.bind(AttendanceRecord) as unknown as (d: AnyDoc) => Promise<AnyDoc>
    )({
      tenantId: otherTenant._id,
      date: '2026-05-01',
      status: 'present',
      method: 'manual',
    });

    await (DailyMenu.create.bind(DailyMenu) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      date: '2026-05-01',
      meals: {
        breakfast: [{ name: 'Poha [Special]' }],
        lunch: [],
        dinner: [],
        snacks: [],
      },
    });

    await (Asset.create.bind(Asset) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      name: 'AC [Unit-1]',
      category: 'appliance',
      location: 'Floor 1',
      status: 'available',
    });

    await (Enquiry.create.bind(Enquiry) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      name: 'Lead [Web]',
      phone: '+919000000030',
      email: 'lead@test.com',
      source: 'landing_page',
      preferredSharing: 2,
    });
  });

  it('returns HTTP 200 and performs literal matching for "[" across all 9 affected endpoints', async () => {
    const cases: Array<{ name: string; path: string; role: 'tenant' | 'admin' }> = [
      { name: 'rooms', path: '/api/v1/rooms?roomNumber=%5B', role: 'tenant' },
      { name: 'tenants', path: '/api/v1/tenants?search=%5B', role: 'admin' },
      {
        name: 'tenants (with floorId)',
        path: `/api/v1/tenants?floorId=${floorId}&search=%5B`,
        role: 'admin',
      },
      { name: 'guardians', path: '/api/v1/guardians?search=%5B', role: 'admin' },
      { name: 'complaints', path: '/api/v1/complaints?search=%5B', role: 'admin' },
      { name: 'leaves', path: '/api/v1/leaves?search=%5B', role: 'admin' },
      { name: 'meals/feedback', path: '/api/v1/meals/feedback?search=%5B', role: 'admin' },
      { name: 'notices', path: '/api/v1/notices?search=%5B', role: 'admin' },
      { name: 'visitors', path: '/api/v1/visitors?search=%5B', role: 'admin' },
      { name: 'attendance', path: '/api/v1/attendance?search=%5B', role: 'admin' },
    ];

    for (const tc of cases) {
      const token = tc.role === 'tenant' ? tenantToken : adminToken;
      const { status, body } = await getJson(tc.path, token);
      expect(status, `${tc.name} should return HTTP 200`).toBe(200);
      expect(body.success, `${tc.name} should return success=true`).toBe(true);
      expect(
        Array.isArray(body.data) ? body.data.length : -1,
        `${tc.name} should match only the 1 literal "[" record`,
      ).toBe(1);
    }
  });

  it('returns HTTP 200 for refactored routes (payments, invoices, menus, assets, enquiries) with "["', async () => {
    const routes = [
      '/api/v1/payments?search=%5B',
      '/api/v1/invoices?search=%5B',
      '/api/v1/menus?search=%5B',
      '/api/v1/assets?search=%5B',
      '/api/v1/enquiries?search=%5B',
    ];

    for (const path of routes) {
      const { status, body } = await getJson(path, adminToken);
      expect(status, `${path} should return HTTP 200`).toBe(200);
      expect(body.success, `${path} should return success=true`).toBe(true);
    }
  });

  it('preserves case-insensitive alphanumeric substring matching and handles >100 char queries', async () => {
    const alphaRes = await getJson('/api/v1/rooms?roomNumber=r20', tenantToken);
    expect(alphaRes.status).toBe(200);
    expect(Array.isArray(alphaRes.body.data) ? alphaRes.body.data.length : -1).toBe(1);

    const longSearch = encodeURIComponent('('.repeat(150));
    const longRes = await getJson(`/api/v1/tenants?search=${longSearch}`, adminToken);
    expect(longRes.status).toBe(200);
    expect(longRes.body.success).toBe(true);
    expect(Array.isArray(longRes.body.data) ? longRes.body.data.length : -1).toBe(0);
  });
});

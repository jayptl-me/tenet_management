import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Complaint } from '../models/complaint.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { AppConfig } from '../models/appConfig.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import {
  MAX_SEARCH_CANDIDATES,
  buildAnchoredPrefixRegex,
  emptyPaginatedResponse,
  escapeRegex,
  findMatchingUserIds,
  resolveSearchTenantIds,
} from '../lib/search-helper.js';

import paymentRoutes from '../routes/payments.js';
import invoiceRoutes from '../routes/invoices.js';
import complaintRoutes from '../routes/complaints.js';
import attendanceRoutes from '../routes/attendance.js';
import mealRoutes from '../routes/meals.js';
import leaveRoutes from '../routes/leaves.js';
import tenantRoutes from '../routes/tenants.js';
import dashboardRoutes from '../routes/dashboard.js';

function collectWinningStages(explainResult: unknown): string[] {
  const root = explainResult as Record<string, unknown>;
  const planner = root.queryPlanner as Record<string, unknown> | undefined;
  const winningPlan = planner?.winningPlan ?? root;
  const stages: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const obj = node as Record<string, unknown>;
    if (typeof obj.stage === 'string') {
      stages.push(obj.stage);
    }
    for (const value of Object.values(obj)) {
      if (Array.isArray(value)) {
        for (const item of value) walk(item);
      } else if (value && typeof value === 'object') {
        walk(value);
      }
    }
  };
  walk(winningPlan);
  return stages;
}

function buildTestApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/payments', paymentRoutes);
  api.route('/invoices', invoiceRoutes);
  api.route('/complaints', complaintRoutes);
  api.route('/attendance', attendanceRoutes);
  api.route('/meals', mealRoutes);
  api.route('/leaves', leaveRoutes);
  api.route('/tenants', tenantRoutes);
  api.route('/dashboard', dashboardRoutes);
  app.route('/', api);
  return app;
}

describe('Shared search helper unit tests', () => {
  it('escapes all RegExp metacharacters safely', () => {
    const raw = 'a.b*c+d?e^f$g{1}h(i)|j[k]\\l';
    const escaped = escapeRegex(raw);
    const regex = buildAnchoredPrefixRegex(raw);
    expect(regex.source).toBe(`^${escaped}`);
    expect(regex.test(raw)).toBe(true);
    expect(regex.test('axbxc')).toBe(false);
  });

  it('builds anchored prefix regexes with case normalization', () => {
    const lower = buildAnchoredPrefixRegex('  Rahul  ', { caseMode: 'lower' });
    expect(lower.flags).toBe('');
    expect(lower.test('rahul sharma')).toBe(true);
    expect(lower.test('sharma rahul')).toBe(false);

    const upper = buildAnchoredPrefixRegex('inv-2026', { caseMode: 'upper' });
    expect(upper.flags).toBe('');
    expect(upper.test('INV-202603-001')).toBe(true);
    expect(upper.test('XINV-202603-001')).toBe(false);

    const insensitive = buildAnchoredPrefixRegex('Broken', { caseInsensitive: true });
    expect(insensitive.flags).toBe('i');
    expect(insensitive.test('broken pipe')).toBe(true);
    expect(insensitive.test('pipe broken')).toBe(false);
  });

  it('returns consistent empty paginated responses', () => {
    expect(emptyPaginatedResponse(2, 15)).toEqual({
      success: true,
      data: [],
      meta: { total: 0, page: 2, limit: 15, totalPages: 0 },
    });
  });

  it('bounds candidate IDs by limit and short-circuits empty searches', async () => {
    await User.create([
      {
        name: 'Alpha One',
        email: 'alpha1@example.com',
        phone: '+919800000001',
        passwordHash: 'TestPass123!',
        role: 'tenant',
      },
      {
        name: 'Alpha Two',
        email: 'alpha2@example.com',
        phone: '+919800000002',
        passwordHash: 'TestPass123!',
        role: 'tenant',
      },
      {
        name: 'Alpha Three',
        email: 'alpha3@example.com',
        phone: '+919800000003',
        passwordHash: 'TestPass123!',
        role: 'tenant',
      },
    ]);

    const bounded = await findMatchingUserIds('alpha', { limit: 2 });
    expect(bounded).toHaveLength(2);
    expect(MAX_SEARCH_CANDIDATES).toBe(200);

    const empty = await resolveSearchTenantIds('   ');
    expect(empty).toEqual({ userIds: [], roomIds: [], tenantIds: [] });

    const noMatch = await resolveSearchTenantIds('zzzz-does-not-exist', { includeRooms: true });
    expect(noMatch).toEqual({ userIds: [], roomIds: [], tenantIds: [] });
  });

  it('keeps User.nameLower synced on create and update without exposing it in JSON', async () => {
    const user = await User.create({
      name: 'Priya Verma',
      email: 'priya@example.com',
      phone: '+919800000010',
      passwordHash: 'TestPass123!',
      role: 'tenant',
    });

    const publicJson = user.toPublicJSON() as Record<string, unknown>;
    expect(publicJson.nameLower).toBeUndefined();
    expect((user.toJSON() as Record<string, unknown>).nameLower).toBeUndefined();

    const matchedBefore = await findMatchingUserIds('priya', { includeContactFields: false });
    expect(matchedBefore.map(String)).toContain(String(user._id));

    await User.findByIdAndUpdate(user._id, { name: 'Kavya Nair' });
    const matchedOld = await findMatchingUserIds('priya', { includeContactFields: false });
    expect(matchedOld.map(String)).not.toContain(String(user._id));
    const matchedNew = await findMatchingUserIds('kavya', { includeContactFields: false });
    expect(matchedNew.map(String)).toContain(String(user._id));
  });
});

describe('Schema indexes and MongoDB IXSCAN query plans', () => {
  beforeEach(async () => {
    await Promise.all([
      User.syncIndexes(),
      Room.syncIndexes(),
      Complaint.syncIndexes(),
      Payment.syncIndexes(),
      Invoice.syncIndexes(),
      MealFeedback.syncIndexes(),
      ServiceStatus.syncIndexes(),
    ]);
  });

  it('defines all required compound, sort, and prefix indexes on the six models', async () => {
    const [
      userIndexes,
      complaintIndexes,
      paymentIndexes,
      invoiceIndexes,
      mealIndexes,
      serviceIndexes,
    ] = await Promise.all([
      User.collection.indexes(),
      Complaint.collection.indexes(),
      Payment.collection.indexes(),
      Invoice.collection.indexes(),
      MealFeedback.collection.indexes(),
      ServiceStatus.collection.indexes(),
    ]);

    expect(userIndexes.some((idx) => idx.key.nameLower === 1)).toBe(true);
    expect(userIndexes.some((idx) => idx.key.name === 1)).toBe(true);

    expect(complaintIndexes.some((idx) => idx.key.createdAt === -1)).toBe(true);
    expect(complaintIndexes.some((idx) => idx.key.status === 1 && idx.key.createdAt === -1)).toBe(
      true,
    );

    expect(paymentIndexes.some((idx) => idx.key.status === 1 && idx.key.month === 1)).toBe(true);
    expect(paymentIndexes.some((idx) => idx.key.invoiceId === 1 && idx.key.status === 1)).toBe(
      true,
    );
    expect(paymentIndexes.some((idx) => idx.key.createdAt === -1)).toBe(true);

    expect(invoiceIndexes.some((idx) => idx.key.month === 1 && idx.key.status === 1)).toBe(true);
    expect(invoiceIndexes.some((idx) => idx.key.createdAt === -1)).toBe(true);

    expect(mealIndexes.some((idx) => idx.key.date === -1 && idx.key.mealType === 1)).toBe(true);
    expect(mealIndexes.some((idx) => idx.key.createdAt === -1)).toBe(true);

    expect(serviceIndexes.some((idx) => idx.key.status === 1)).toBe(true);
    expect(serviceIndexes.some((idx) => idx.key.lastUpdatedAt === -1)).toBe(true);
    expect(serviceIndexes.some((idx) => idx.key.serviceType === 1)).toBe(true);
  });

  it('executes IXSCAN without COLLSCAN or blocking SORT on hot queries', async () => {
    const admin = await User.create({
      name: 'Admin User',
      email: 'admin-plan@example.com',
      phone: '+919811111111',
      passwordHash: 'TestPass123!',
      role: 'admin',
    });
    const tenantUser = await User.create({
      name: 'Rahul Sharma',
      email: 'rahul-plan@example.com',
      phone: '+919822222222',
      passwordHash: 'TestPass123!',
      role: 'tenant',
    });
    const floor = await Floor.create({ floorNumber: 1, label: 'Floor 1', totalRooms: 1 });
    const room = await Room.create({
      roomNumber: 'R101',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    });
    const tenant = await Tenant.create({
      userId: tenantUser._id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8000,
      isActive: true,
    });
    const invoice = await Invoice.create({
      invoiceNumber: 'INV-202603-001',
      tenantId: tenant._id,
      month: '2026-03',
      rentAmount: 8000,
      totalAmount: 8000,
      status: 'sent',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: invoice._id,
      amount: 8000,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-03',
      dueDate: new Date('2026-03-05'),
      utrNumber: 'UTR2026030001',
    });
    await Complaint.create({
      tenantId: tenant._id,
      roomId: room._id,
      category: 'wifi',
      title: 'Broken router on floor 1',
      description: 'Wifi keeps disconnecting every evening',
      priority: 'high',
      status: 'open',
    });
    await MealFeedback.create({
      tenantId: tenant._id,
      date: '2026-03-15',
      mealType: 'lunch',
      rating: 4,
    });
    await ServiceStatus.create({
      floorId: floor._id,
      serviceType: 'wifi',
      status: 'operational',
      lastUpdatedBy: admin._id,
      lastUpdatedAt: new Date(),
    });

    const userExplain = await User.find({
      nameLower: buildAnchoredPrefixRegex('rah', { caseMode: 'lower' }),
    }).explain('executionStats');
    const userStages = collectWinningStages(userExplain);
    expect(userStages).toContain('IXSCAN');
    expect(userStages).not.toContain('COLLSCAN');

    const roomExplain = await Room.find({
      roomNumber: buildAnchoredPrefixRegex('r10', { caseMode: 'upper' }),
    }).explain('executionStats');
    const roomStages = collectWinningStages(roomExplain);
    expect(roomStages).toContain('IXSCAN');
    expect(roomStages).not.toContain('COLLSCAN');

    const complaintExplain = await Complaint.find({ status: 'open' })
      .sort({ createdAt: -1 })
      .limit(5)
      .explain('executionStats');
    const complaintStages = collectWinningStages(complaintExplain);
    expect(complaintStages).toContain('IXSCAN');
    expect(complaintStages).not.toContain('COLLSCAN');
    expect(complaintStages).not.toContain('SORT');

    const paymentExplain = await Payment.find({ status: 'paid', month: '2026-03' }).explain(
      'executionStats',
    );
    const paymentStages = collectWinningStages(paymentExplain);
    expect(paymentStages).toContain('IXSCAN');
    expect(paymentStages).not.toContain('COLLSCAN');

    const paymentBalanceExplain = await Payment.find({
      invoiceId: invoice._id,
      status: 'paid',
    }).explain('executionStats');
    const paymentBalanceStages = collectWinningStages(paymentBalanceExplain);
    expect(paymentBalanceStages).toContain('IXSCAN');
    expect(paymentBalanceStages).not.toContain('COLLSCAN');

    const invoiceExplain = await Invoice.find({ month: '2026-03', status: 'sent' }).explain(
      'executionStats',
    );
    const invoiceStages = collectWinningStages(invoiceExplain);
    expect(invoiceStages).toContain('IXSCAN');
    expect(invoiceStages).not.toContain('COLLSCAN');

    const mealExplain = await MealFeedback.find({
      date: { $gte: '2026-03-01', $lte: '2026-03-31' },
    }).explain('executionStats');
    const mealStages = collectWinningStages(mealExplain);
    expect(mealStages).toContain('IXSCAN');
    expect(mealStages).not.toContain('COLLSCAN');

    const serviceExplain = await ServiceStatus.find({
      lastUpdatedAt: { $gte: new Date('2026-01-01') },
    })
      .sort({ lastUpdatedAt: -1 })
      .limit(20)
      .explain('executionStats');
    const serviceStages = collectWinningStages(serviceExplain);
    expect(serviceStages).toContain('IXSCAN');
    expect(serviceStages).not.toContain('COLLSCAN');
    expect(serviceStages).not.toContain('SORT');
  });
});

describe('Admin list search routes HTTP integration', () => {
  it('supports anchored prefix search, regex safety, route-specific matches, and empty short-circuit across all 7 routes', async () => {
    const app = buildTestApp();
    await AppConfig.create({
      pgName: 'Test PG',
      tagline: 'Test',
      address: { line1: '1 Road', city: 'City', state: 'State', pincode: '560001' },
      phone: '+919876543210',
      email: 'pg@example.com',
      roomPricing: {
        sharing2: 10000,
        sharing3: 8000,
        sharing4: 6500,
      },
      features: {
        messFeedbackEnabled: true,
        attendanceEnabled: true,
        leaveApplicationsEnabled: true,
      },
    });

    const admin = await User.create({
      name: 'Admin Boss',
      email: 'admin-search@example.com',
      phone: '+919800000100',
      passwordHash: 'TestPass123!',
      role: 'admin',
    });
    const token = await signAccessToken({
      sub: String(admin._id),
      role: 'admin',
      email: admin.email,
    });
    const headers = { Authorization: `Bearer ${token}` };

    const floor = await Floor.create({ floorNumber: 2, label: 'Second Floor', totalRooms: 2 });
    const room1 = await Room.create({
      roomNumber: 'R201',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 9000,
      beds: Room.generateBeds(2),
    });
    const room2 = await Room.create({
      roomNumber: 'R202',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 9000,
      beds: Room.generateBeds(2),
    });

    const user1 = await User.create({
      name: 'Rahul Sharma',
      email: 'rahul.sharma@example.com',
      phone: '+919876500001',
      passwordHash: 'TestPass123!',
      role: 'tenant',
    });
    const user2 = await User.create({
      name: 'Sneha Patel',
      email: 'sneha.patel@example.com',
      phone: '+919876500002',
      passwordHash: 'TestPass123!',
      role: 'tenant',
    });

    const tenant1 = await Tenant.create({
      userId: user1._id,
      roomId: room1._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 9000,
      isActive: true,
    });
    const tenant2 = await Tenant.create({
      userId: user2._id,
      roomId: room2._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 9000,
      isActive: true,
    });

    const inv1 = await Invoice.create({
      invoiceNumber: 'INV-202604-001',
      tenantId: tenant1._id,
      month: '2026-04',
      rentAmount: 9000,
      totalAmount: 9000,
      status: 'sent',
    });
    const inv2 = await Invoice.create({
      invoiceNumber: 'INV-202604-002',
      tenantId: tenant2._id,
      month: '2026-04',
      rentAmount: 9000,
      totalAmount: 9000,
      status: 'paid',
    });

    await Payment.create([
      {
        tenantId: tenant1._id,
        invoiceId: inv1._id,
        amount: 9000,
        type: 'rent',
        method: 'upi',
        status: 'pending_verification',
        month: '2026-04',
        dueDate: new Date('2026-04-05'),
        utrNumber: 'UTR999888777',
      },
      {
        tenantId: tenant2._id,
        invoiceId: inv2._id,
        amount: 9000,
        type: 'rent',
        method: 'upi',
        status: 'paid',
        month: '2026-04',
        dueDate: new Date('2026-04-05'),
        utrNumber: 'UTR111222333',
      },
    ]);

    await Complaint.create([
      {
        tenantId: tenant1._id,
        roomId: room1._id,
        category: 'water',
        title: 'Broken tap in washroom',
        description: 'Leaking pipe continuously since morning',
        priority: 'high',
        status: 'open',
      },
      {
        tenantId: tenant2._id,
        roomId: room2._id,
        category: 'wifi',
        title: 'Slow router speed',
        description: 'Cannot join video calls from desk',
        priority: 'medium',
        status: 'open',
      },
    ]);

    await AttendanceRecord.create([
      {
        tenantId: tenant1._id,
        date: '2026-04-10',
        status: 'present',
        method: 'manual',
        recordedBy: admin._id,
      },
      {
        tenantId: tenant2._id,
        date: '2026-04-10',
        status: 'present',
        method: 'manual',
        recordedBy: admin._id,
      },
    ]);

    await MealFeedback.create([
      {
        tenantId: tenant1._id,
        date: '2026-04-10',
        mealType: 'lunch',
        rating: 5,
      },
      {
        tenantId: tenant2._id,
        date: '2026-04-10',
        mealType: 'lunch',
        rating: 3,
      },
    ]);

    await LeaveApplication.create([
      {
        tenantId: tenant1._id,
        fromDate: '2026-04-12',
        toDate: '2026-04-14',
        reason: 'Family wedding',
        status: 'pending',
      },
      {
        tenantId: tenant2._id,
        fromDate: '2026-04-15',
        toDate: '2026-04-16',
        reason: 'Work travel',
        status: 'pending',
      },
    ]);

    const getJson = async (path: string) => {
      const res = await app.request(path, { headers });
      expect(res.status).toBe(200);
      return (await res.json()) as {
        success: boolean;
        data: unknown[];
        meta: { total: number; page: number; limit: number; totalPages: number };
      };
    };

    const metachar = encodeURIComponent('.*+?^${}()|[]\\');

    // 1. Payments: name prefix, UTR prefix, invoice prefix, room prefix, regex safety, empty match
    expect((await getJson('/api/v1/payments?search=rah')).data).toHaveLength(1);
    expect((await getJson('/api/v1/payments?search=UTR999')).data).toHaveLength(1);
    expect((await getJson('/api/v1/payments?search=INV-202604-001')).data).toHaveLength(1);
    expect((await getJson('/api/v1/payments?search=r201')).data).toHaveLength(1);
    expect((await getJson('/api/v1/payments?search=hul')).data).toHaveLength(0);
    const payEmpty = await getJson(`/api/v1/payments?search=${metachar}&page=2&limit=5`);
    expect(payEmpty).toEqual({
      success: true,
      data: [],
      meta: { total: 0, page: 2, limit: 5, totalPages: 0 },
    });

    // 2. Invoices: name prefix, invoice prefix, room prefix, regex safety
    expect((await getJson('/api/v1/invoices?search=rah')).data).toHaveLength(1);
    expect((await getJson('/api/v1/invoices?search=inv-202604-002')).data).toHaveLength(1);
    expect((await getJson('/api/v1/invoices?search=R201')).data).toHaveLength(1);
    expect((await getJson(`/api/v1/invoices?search=${metachar}`)).data).toHaveLength(0);

    // 3. Complaints: title prefix, description prefix, tenant prefix, regex safety
    expect((await getJson('/api/v1/complaints?search=Broken')).data).toHaveLength(1);
    expect((await getJson('/api/v1/complaints?search=Leaking')).data).toHaveLength(1);
    expect((await getJson('/api/v1/complaints?search=sneha')).data).toHaveLength(1);
    expect((await getJson(`/api/v1/complaints?search=${metachar}`)).data).toHaveLength(0);

    // 4. Attendance: tenant prefix, mid-string non-match, regex safety, empty short-circuit
    expect((await getJson('/api/v1/attendance?search=rah')).data).toHaveLength(1);
    expect((await getJson('/api/v1/attendance?search=hul')).data).toHaveLength(0);
    expect((await getJson(`/api/v1/attendance?search=${metachar}&page=3&limit=10`)).meta).toEqual({
      total: 0,
      page: 3,
      limit: 10,
      totalPages: 0,
    });

    // 5. Meals feedback: tenant prefix, empty short-circuit preserves page/limit
    expect((await getJson('/api/v1/meals/feedback?search=sne')).data).toHaveLength(1);
    const mealsEmpty = await getJson(`/api/v1/meals/feedback?search=${metachar}&page=2&limit=12`);
    expect(mealsEmpty).toEqual({
      success: true,
      data: [],
      meta: { total: 0, page: 2, limit: 12, totalPages: 0 },
    });

    // 6. Leaves: tenant prefix, empty short-circuit
    expect((await getJson('/api/v1/leaves?search=rah')).data).toHaveLength(1);
    expect((await getJson(`/api/v1/leaves?search=${metachar}&page=2&limit=8`)).meta).toEqual({
      total: 0,
      page: 2,
      limit: 8,
      totalPages: 0,
    });

    // 7. Tenants: name prefix, room prefix, floorId + search, empty short-circuit
    expect((await getJson('/api/v1/tenants?search=rah')).data).toHaveLength(1);
    expect((await getJson('/api/v1/tenants?search=r202')).data).toHaveLength(1);
    expect(
      (await getJson(`/api/v1/tenants?floorId=${String(floor._id)}&search=rah`)).data,
    ).toHaveLength(1);
    expect(
      (await getJson(`/api/v1/tenants?floorId=${String(floor._id)}&search=nonexistent`)).data,
    ).toHaveLength(0);
    expect((await getJson(`/api/v1/tenants?search=${metachar}`)).data).toHaveLength(0);

    // 8. Dashboard stats smoke check
    const dashRes = await app.request('/api/v1/dashboard/stats', { headers });
    expect(dashRes.status).toBe(200);
    const dashJson = (await dashRes.json()) as { success: boolean; data: Record<string, unknown> };
    expect(dashJson.success).toBe(true);
    expect(dashJson.data).toBeTruthy();

    expect(mongoose.connection.readyState).toBe(1);
  });
});

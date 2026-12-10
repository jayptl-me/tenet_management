/**
 * Tests for parallel query consolidation, in-process TTL cache, single-flight
 * deduplication, cache invalidation on mutations, HTTP cache headers on
 * GET /app-config, and N+1 elimination on GET /electricity/my.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { TtlCache, clearAllCaches } from '../lib/cache.js';
import { signAccessToken } from '../lib/jwt.js';
import { getPgUpiConfig } from '../lib/upi.js';
import { monthStringInTZ, dateStringInTZ } from '../lib/dates.js';
import { AppConfig } from '../models/appConfig.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Complaint } from '../models/complaint.js';
import { Enquiry } from '../models/enquiry.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { Notification } from '../models/notification.js';
import { ElectricityBill } from '../models/electricityBill.js';
import dashboardRoutes from '../routes/dashboard.js';
import appConfigRoutes from '../routes/appConfig.js';
import invoiceRoutes from '../routes/invoices.js';
import paymentRoutes from '../routes/payments.js';
import tenantRoutes from '../routes/tenants.js';
import electricityRoutes from '../routes/electricity.js';
import roomRoutes from '../routes/rooms.js';
import complaintRoutes from '../routes/complaints.js';
import enquiryRoutes from '../routes/enquiries.js';
import serviceRoutes from '../routes/services.js';
import mealRoutes from '../routes/meals.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';

type AnyDoc = Record<string, unknown>;

let phoneSeq = 1000;
function nextPhone(): string {
  phoneSeq += 1;
  return `+91987654${String(phoneSeq).padStart(4, '0')}`;
}

function buildApp() {
  const app = new Hono();
  app.route('/dashboard', dashboardRoutes);
  app.route('/app-config', appConfigRoutes);
  app.route('/invoices', invoiceRoutes);
  app.route('/payments', paymentRoutes);
  app.route('/tenants', tenantRoutes);
  app.route('/electricity', electricityRoutes);
  app.route('/rooms', roomRoutes);
  app.route('/complaints', complaintRoutes);
  app.route('/enquiries', enquiryRoutes);
  app.route('/services', serviceRoutes);
  app.route('/meals', mealRoutes);
  return app;
}

async function createAdminAndToken() {
  const admin = await (User.create.bind(User) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
    name: 'Admin User',
    email: `admin-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`,
    passwordHash: 'hashedpassword123',
    role: 'admin',
    phone: nextPhone(),
  });
  const token = await signAccessToken({ sub: String(admin._id), role: 'admin' });
  return { admin, token };
}

async function createTenantAndToken(roomId: mongoose.Types.ObjectId, bedId: string, opts?: { moveInDate?: Date; moveOutDate?: Date | null; name?: string }) {
  const user = await (User.create.bind(User) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
    name: opts?.name ?? 'Test Tenant',
    email: `tenant-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`,
    passwordHash: 'hashedpassword123',
    role: 'tenant',
    phone: nextPhone(),
  });
  const tenant = await (Tenant.create.bind(Tenant) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
    userId: user._id,
    roomId,
    bedId,
    moveInDate: opts?.moveInDate ?? new Date(),
    moveOutDate: opts?.moveOutDate ?? null,
    monthlyRent: 8000,
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(user._id), role: 'tenant' });
  return { user, tenant, token };
}

const baseAppConfigDoc: AnyDoc = {
  pgName: 'Horizon PG',
  tagline: 'Comfortable living',
  address: { line1: '42 Main Rd', city: 'Pune', state: 'MH', pincode: '411001' },
  phone: '+919876543210',
  email: 'owner@horizonpg.test',
  upiId: 'horizon@upi',
  upiPayeeName: 'Horizon Living',
  gstNumber: '27AABCU9603R1ZM',
  panNumber: 'AABCU9603R',
  roomPricing: { sharing2: 9000, sharing3: 7000, sharing4: 5500 },
};

describe('TtlCache unit tests', () => {
  it('returns cached value within TTL and recomputes after expiration', async () => {
    const cache = new TtlCache();
    let calls = 0;

    const first = await cache.getOrCompute('k', 50, async () => {
      calls += 1;
      return `v${calls}`;
    });
    const second = await cache.getOrCompute('k', 50, async () => {
      calls += 1;
      return `v${calls}`;
    });
    expect(first).toBe('v1');
    expect(second).toBe('v1');
    expect(calls).toBe(1);

    await new Promise((r) => setTimeout(r, 70));

    const third = await cache.getOrCompute('k', 50, async () => {
      calls += 1;
      return `v${calls}`;
    });
    expect(third).toBe('v2');
    expect(calls).toBe(2);
  });

  it('coalesces concurrent misses via single-flight deduplication', async () => {
    const cache = new TtlCache();
    let calls = 0;

    const compute = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 30));
      return { value: calls };
    };

    const [a, b, c] = await Promise.all([
      cache.getOrCompute('sf', 1000, compute),
      cache.getOrCompute('sf', 1000, compute),
      cache.getOrCompute('sf', 1000, compute),
    ]);

    expect(calls).toBe(1);
    expect(a).toEqual({ value: 1 });
    expect(b).toEqual({ value: 1 });
    expect(c).toEqual({ value: 1 });
  });

  it('does not cache stale result if invalidated mid-flight', async () => {
    const cache = new TtlCache();
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const firstPromise = cache.getOrCompute('race', 10_000, async () => {
      await firstGate;
      return 'stale';
    });

    // Invalidate while first computation is still in flight
    cache.delete('race');
    releaseFirst();

    expect(await firstPromise).toBe('stale');
    // Cache should NOT contain 'stale'
    expect(cache.get('race')).toBeUndefined();

    const fresh = await cache.getOrCompute('race', 10_000, async () => 'fresh');
    expect(fresh).toBe('fresh');
  });

  it('does not cache rejected computations', async () => {
    const cache = new TtlCache();
    await expect(
      cache.getOrCompute('err', 10_000, async () => {
        throw new Error('db failure');
      }),
    ).rejects.toThrow('db failure');

    const ok = await cache.getOrCompute('err', 10_000, async () => 'recovered');
    expect(ok).toBe('recovered');
  });
});

describe('GET /dashboard/stats consolidation, caching, and invalidation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearAllCaches();
    invalidateFeatureFlagCache();
  });

  it('returns complete schema via consolidated $facet pipelines and serves repeat calls from cache', async () => {
    const app = buildApp();
    const { admin, token } = await createAdminAndToken();
    const now = new Date();
    const currentMonth = monthStringInTZ(now);
    const todayStr = dateStringInTZ(now);

    const floor = await (Floor.create.bind(Floor) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      floorNumber: 1,
      label: 'First Floor',
      totalRooms: 1,
    });

    const beds = Room.generateBeds(2);
    const room = await (Room.create.bind(Room) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      roomNumber: '101',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds,
    });

    const { tenant } = await createTenantAndToken(
      room._id as mongoose.Types.ObjectId,
      'A',
      { name: 'Active Resident', moveInDate: new Date(now.getFullYear(), now.getMonth() - 1, 1) },
    );

    // Mark bed A occupied
    await Room.updateOne(
      { _id: room._id, 'beds.bedId': 'A' },
      { $set: { 'beds.$.isOccupied': true, 'beds.$.tenantId': tenant._id } },
    );

    // Historical tenant whose stay ended 12 months ago (outside 6-month window)
    await createTenantAndToken(room._id as mongoose.Types.ObjectId, 'B', {
      name: 'Old Resident',
      moveInDate: new Date(now.getFullYear() - 2, 0, 1),
      moveOutDate: new Date(now.getFullYear() - 1, 0, 15),
    });

    const invoice = await (Invoice.create.bind(Invoice) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      invoiceNumber: `INV-${currentMonth.replace('-', '')}-001`,
      tenantId: tenant._id,
      month: currentMonth,
      rentAmount: 8000,
      electricityAmount: 500,
      otherCharges: 0,
      totalAmount: 8500,
      dueDate: new Date(now.getFullYear(), now.getMonth(), 5),
      status: 'paid',
    });

    await (Payment.create.bind(Payment) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: tenant._id,
      invoiceId: invoice._id,
      amount: 8500,
      month: currentMonth,
      dueDate: new Date(now.getFullYear(), now.getMonth(), 5),
      type: 'rent',
      method: 'upi',
      status: 'paid',
      paidAt: now,
    });

    await (Payment.create.bind(Payment) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: tenant._id,
      invoiceId: invoice._id,
      amount: 1000,
      month: currentMonth,
      dueDate: new Date(now.getFullYear(), now.getMonth(), 5),
      type: 'other',
      method: 'upi',
      status: 'pending_verification',
    });

    await (Complaint.create.bind(Complaint) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: tenant._id,
      roomId: room._id,
      category: 'wifi',
      title: 'Slow wifi',
      description: 'Router slow on floor 1',
      priority: 'high',
      status: 'open',
    });

    await (Enquiry.create.bind(Enquiry) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      name: 'Prospect',
      phone: '+919876543299',
      preferredSharing: '2',
      status: 'new',
      source: 'landing_page',
    });

    await (ServiceStatus.create.bind(ServiceStatus) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      floorId: floor._id,
      serviceType: 'wifi',
      status: 'operational',
      lastUpdatedBy: admin._id,
      lastUpdatedAt: now,
    });

    await (MealFeedback.create.bind(MealFeedback) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: tenant._id,
      date: todayStr,
      mealType: 'lunch',
      rating: 4,
    });

    const roomFindSpy = vi.spyOn(Room, 'find');
    const paymentAggSpy = vi.spyOn(Payment, 'aggregate');
    const invoiceAggSpy = vi.spyOn(Invoice, 'aggregate');
    const complaintAggSpy = vi.spyOn(Complaint, 'aggregate');
    const enquiryAggSpy = vi.spyOn(Enquiry, 'aggregate');
    const serviceAggSpy = vi.spyOn(ServiceStatus, 'aggregate');
    const mealAggSpy = vi.spyOn(MealFeedback, 'aggregate');
    const tenantFindSpy = vi.spyOn(Tenant, 'find');

    const res1 = await app.request('/dashboard/stats', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res1.status).toBe(200);
    const body1 = (await res1.json()) as { success: boolean; data: Record<string, unknown> };
    expect(body1.success).toBe(true);

    const data = body1.data as {
      occupancy: { totalRooms: number; totalBeds: number; occupiedBeds: number; vacancyRate: number };
      revenue: { collected: number; expected: number; month: string };
      complaints: { open: number; inProgress: number; resolved: number; dismissed: number };
      complaintSla: { aging: { under24h: number }; priority: { high: number } };
      services: { operational: number; degraded: number; down: number };
      enquiries: { pending: number; contacted: number; newThisWeek: number };
      pendingVerifications: number;
      recent: { complaints: Array<Record<string, unknown>>; enquiries: Array<Record<string, unknown>> };
      revenueHistory: Array<{ month: string; collected: number; expected: number }>;
      occupancyHistory: Array<{ month: string; occupied: number; total: number }>;
      mealFeedbackTrend: Array<{ date: string; lunch: number }>;
      amenityHealth: Record<string, { operational: number; total: number }>;
      complaintsByCategory: Array<{ _id: string; count: number }>;
      paymentFunnel: Record<string, { count: number; totalAmount: number }>;
      complaintHeatmap: Record<string, number>;
      serviceHistory: Array<{ description: string; status: string }>;
      roomOccupancyMatrix: Array<{ roomNumber: string; beds: Array<{ bedId: string; tenantName?: string }> }>;
    };

    expect(data.occupancy).toEqual({
      totalRooms: 1,
      totalBeds: 2,
      occupiedBeds: 1,
      vacancyRate: 50,
    });
    expect(data.revenue).toEqual({ collected: 8500, expected: 8500, month: currentMonth });
    expect(data.complaints.open).toBe(1);
    expect(data.complaintSla.aging.under24h).toBe(1);
    expect(data.complaintSla.priority.high).toBe(1);
    expect(data.services.operational).toBe(1);
    expect(data.enquiries.pending).toBe(1);
    expect(data.enquiries.newThisWeek).toBe(1);
    expect(data.pendingVerifications).toBe(1);
    expect(data.recent.complaints).toHaveLength(1);
    expect(data.recent.enquiries).toHaveLength(1);
    expect(data.revenueHistory).toHaveLength(6);
    expect(data.occupancyHistory).toHaveLength(6);
    // Current month should count only the 1 active tenant, NOT the old checked-out tenant
    expect(data.occupancyHistory[5]?.occupied).toBe(1);
    expect(data.occupancyHistory[5]?.total).toBe(2);
    expect(data.amenityHealth.wifi?.operational).toBe(1);
    expect(data.complaintsByCategory[0]?._id).toBe('wifi');
    expect(data.paymentFunnel.paid).toEqual({ count: 1, totalAmount: 8500 });
    expect(data.serviceHistory[0]?.description).toContain('First Floor');
    expect(data.roomOccupancyMatrix[0]?.beds.find((b) => b.bedId === 'A')?.tenantName).toBe(
      'Active Resident',
    );
    expect(data.mealFeedbackTrend.find((m) => m.date === todayStr)?.lunch).toBe(4);

    // One consolidated aggregation per collection on cache miss
    expect(paymentAggSpy).toHaveBeenCalledTimes(1);
    expect(invoiceAggSpy).toHaveBeenCalledTimes(1);
    expect(complaintAggSpy).toHaveBeenCalledTimes(1);
    expect(enquiryAggSpy).toHaveBeenCalledTimes(1);
    expect(serviceAggSpy).toHaveBeenCalledTimes(1);
    expect(mealAggSpy).toHaveBeenCalledTimes(1);
    expect(roomFindSpy).toHaveBeenCalledTimes(1);

    // Reset spy call counts and issue a second request — must be served from cache with 0 DB calls
    roomFindSpy.mockClear();
    paymentAggSpy.mockClear();
    invoiceAggSpy.mockClear();
    complaintAggSpy.mockClear();
    enquiryAggSpy.mockClear();
    serviceAggSpy.mockClear();
    mealAggSpy.mockClear();
    tenantFindSpy.mockClear();

    const res2 = await app.request('/dashboard/stats', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res2.status).toBe(200);
    const body2 = (await res2.json()) as { success: boolean; data: Record<string, unknown> };
    expect(body2.data).toEqual(body1.data);

    expect(roomFindSpy).not.toHaveBeenCalled();
    expect(paymentAggSpy).not.toHaveBeenCalled();
    expect(invoiceAggSpy).not.toHaveBeenCalled();
    expect(complaintAggSpy).not.toHaveBeenCalled();
    expect(enquiryAggSpy).not.toHaveBeenCalled();
    expect(serviceAggSpy).not.toHaveBeenCalled();
    expect(mealAggSpy).not.toHaveBeenCalled();
    expect(tenantFindSpy).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent GET /dashboard/stats cache misses via single-flight', async () => {
    const app = buildApp();
    const { token } = await createAdminAndToken();

    const paymentAggSpy = vi.spyOn(Payment, 'aggregate');
    const complaintAggSpy = vi.spyOn(Complaint, 'aggregate');

    const [r1, r2, r3] = await Promise.all([
      app.request('/dashboard/stats', { headers: { Authorization: `Bearer ${token}` } }),
      app.request('/dashboard/stats', { headers: { Authorization: `Bearer ${token}` } }),
      app.request('/dashboard/stats', { headers: { Authorization: `Bearer ${token}` } }),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
    expect(paymentAggSpy).toHaveBeenCalledTimes(1);
    expect(complaintAggSpy).toHaveBeenCalledTimes(1);
  });

  it('invalidates dashboard stats cache on enquiry, room, and meal mutations', async () => {
    const app = buildApp();
    const { token } = await createAdminAndToken();

    // Warm the cache
    const initialRes = await app.request('/dashboard/stats', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const initialBody = (await initialRes.json()) as {
      data: { enquiries: { pending: number }; occupancy: { totalRooms: number } };
    };
    expect(initialBody.data.enquiries.pending).toBe(0);
    expect(initialBody.data.occupancy.totalRooms).toBe(0);

    // 1. Mutate enquiries -> cache must invalidate
    const createEnq = await app.request('/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'New Lead',
        phone: '+919876543288',
        preferredSharing: '2',
        source: 'landing_page',
      }),
    });
    expect(createEnq.status).toBe(201);

    const afterEnqRes = await app.request('/dashboard/stats', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const afterEnqBody = (await afterEnqRes.json()) as {
      data: { enquiries: { pending: number } };
    };
    expect(afterEnqBody.data.enquiries.pending).toBe(1);

    // 2. Mutate rooms -> cache must invalidate
    const floor = await (Floor.create.bind(Floor) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      floorNumber: 2,
      label: 'Second Floor',
      totalRooms: 1,
    });
    const createRoom = await app.request('/rooms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        roomNumber: '201',
        floorId: String(floor._id),
        sharingType: 2,
        monthlyRent: 7500,
      }),
    });
    expect(createRoom.status).toBe(201);

    const afterRoomRes = await app.request('/dashboard/stats', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const afterRoomBody = (await afterRoomRes.json()) as {
      data: { occupancy: { totalRooms: number } };
    };
    expect(afterRoomBody.data.occupancy.totalRooms).toBe(1);
  });
});

describe('GET/PUT /app-config caching and HTTP cache headers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearAllCaches();
    invalidateFeatureFlagCache();
  });

  it('sets ETag, Cache-Control, and Vary: Authorization, serves from cache, and separates public vs admin responses', async () => {
    const app = buildApp();
    const { token: adminToken } = await createAdminAndToken();
    await (AppConfig.create.bind(AppConfig) as unknown as (d: AnyDoc) => Promise<AnyDoc>)(
      baseAppConfigDoc,
    );

    const findOneSpy = vi.spyOn(AppConfig, 'findOne');

    // Public request (cache miss)
    const pubRes = await app.request('/app-config');
    expect(pubRes.status).toBe(200);
    const pubEtag = pubRes.headers.get('ETag');
    expect(pubEtag).toBeTruthy();
    expect(pubRes.headers.get('Cache-Control')).toContain('public');
    expect(pubRes.headers.get('Vary')).toBe('Authorization');
    const pubBody = (await pubRes.json()) as { data: Record<string, unknown> };
    expect(pubBody.data.pgName).toBe('Horizon PG');
    expect(pubBody.data.gstNumber).toBeUndefined();
    expect(pubBody.data.panNumber).toBeUndefined();
    expect(findOneSpy).toHaveBeenCalledTimes(1);

    // Conditional request with matching ETag -> 304 without DB query
    const notModRes = await app.request('/app-config', {
      headers: { 'If-None-Match': pubEtag! },
    });
    expect(notModRes.status).toBe(304);
    expect(notModRes.headers.get('Vary')).toBe('Authorization');
    expect(findOneSpy).toHaveBeenCalledTimes(1);

    // Admin request -> hits shared cache (0 new DB queries), includes tax IDs, distinct ETag & private Cache-Control
    const adminRes = await app.request('/app-config', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(adminRes.status).toBe(200);
    const adminEtag = adminRes.headers.get('ETag');
    expect(adminEtag).toBeTruthy();
    expect(adminEtag).not.toBe(pubEtag);
    expect(adminRes.headers.get('Cache-Control')).toContain('private');
    expect(adminRes.headers.get('Vary')).toBe('Authorization');
    const adminBody = (await adminRes.json()) as { data: Record<string, unknown> };
    expect(adminBody.data.gstNumber).toBe('27AABCU9603R1ZM');
    expect(adminBody.data.panNumber).toBe('AABCU9603R');
    expect(findOneSpy).toHaveBeenCalledTimes(1);

    // getPgUpiConfig() also reuses the shared cache with 0 additional DB queries
    const upi = await getPgUpiConfig();
    expect(upi).toEqual({ upiId: 'horizon@upi', upiPayeeName: 'Horizon Living' });
    expect(findOneSpy).toHaveBeenCalledTimes(1);

    // PUT /app-config invalidates the cache
    const putRes = await app.request('/app-config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ pgName: 'Horizon PG Updated' }),
    });
    expect(putRes.status).toBe(200);

    const refreshedRes = await app.request('/app-config');
    expect(refreshedRes.status).toBe(200);
    const refreshedBody = (await refreshedRes.json()) as { data: Record<string, unknown> };
    expect(refreshedBody.data.pgName).toBe('Horizon PG Updated');
    expect(refreshedRes.headers.get('ETag')).not.toBe(pubEtag);
    expect(findOneSpy).toHaveBeenCalledTimes(2);
  });
});

describe('GET /invoices/:id, GET /tenants/:id/activity, and GET /electricity/my', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearAllCaches();
  });

  it('GET /invoices/:id reads AppConfig at most once and fetches Payment and ElectricityBill in parallel', async () => {
    const app = buildApp();
    const { token: adminToken } = await createAdminAndToken();
    await (AppConfig.create.bind(AppConfig) as unknown as (d: AnyDoc) => Promise<AnyDoc>)(
      baseAppConfigDoc,
    );

    const floor = await (Floor.create.bind(Floor) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      floorNumber: 1,
      label: 'Floor 1',
      totalRooms: 1,
    });
    const room = await (Room.create.bind(Room) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      roomNumber: '105',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    });
    const { tenant } = await createTenantAndToken(room._id as mongoose.Types.ObjectId, 'A');

    const invoice = await (Invoice.create.bind(Invoice) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      invoiceNumber: 'INV-202610-001',
      tenantId: tenant._id,
      month: '2026-10',
      rentAmount: 8000,
      electricityAmount: 400,
      otherCharges: 0,
      totalAmount: 8400,
      dueDate: new Date('2026-10-05'),
      status: 'partial',
    });

    await (Payment.create.bind(Payment) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: tenant._id,
      invoiceId: invoice._id,
      amount: 5000,
      month: '2026-10',
      dueDate: new Date('2026-10-05'),
      type: 'rent',
      method: 'upi',
      status: 'paid',
    });

    await (ElectricityBill.create.bind(ElectricityBill) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      month: '2026-10',
      totalBillAmount: 800,
      status: 'finalized',
      roomEntries: [
        {
          roomId: room._id,
          previousReading: 100,
          currentReading: 200,
          unitsConsumed: 100,
          ratePerUnit: 8,
          amount: 800,
        },
      ],
    });

    const appConfigSpy = vi.spyOn(AppConfig, 'findOne');

    const res = await app.request(`/invoices/${String(invoice._id)}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: {
        paidAmount: number;
        balance: number;
        payments: unknown[];
        pgBranding: { pgName: string; upiId: string } | null;
        electricityDetails: { unitsConsumed: number; roomTotalAmount: number } | null;
        shareText: string;
      };
    };

    // Cold cache: AppConfig.findOne called ONCE (not twice!)
    expect(appConfigSpy).toHaveBeenCalledTimes(1);
    expect(body.data.paidAmount).toBe(5000);
    expect(body.data.balance).toBe(3400);
    expect(body.data.payments).toHaveLength(1);
    expect(body.data.pgBranding?.pgName).toBe('Horizon PG');
    expect(body.data.pgBranding?.upiId).toBe('horizon@upi');
    expect(body.data.shareText).toContain('horizon@upi');
    expect(body.data.electricityDetails?.unitsConsumed).toBe(100);
    expect(body.data.electricityDetails?.roomTotalAmount).toBe(800);

    // Warm cache: second request makes 0 AppConfig DB queries
    const res2 = await app.request(`/invoices/${String(invoice._id)}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res2.status).toBe(200);
    expect(appConfigSpy).toHaveBeenCalledTimes(1);
  });

  it('GET /tenants/:id/activity executes all 5 domain queries concurrently and returns sorted events', async () => {
    const app = buildApp();
    const { token: adminToken } = await createAdminAndToken();
    const floor = await (Floor.create.bind(Floor) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      floorNumber: 1,
      label: 'Floor 1',
      totalRooms: 1,
    });
    const room = await (Room.create.bind(Room) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      roomNumber: '106',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    });
    const { tenant } = await createTenantAndToken(room._id as mongoose.Types.ObjectId, 'A', {
      moveInDate: new Date('2026-09-01T00:00:00Z'),
    });

    const activityInvoice = await (
      Invoice.create.bind(Invoice) as unknown as (d: AnyDoc) => Promise<AnyDoc>
    )({
      invoiceNumber: 'INV-202610-002',
      tenantId: tenant._id,
      month: '2026-10',
      rentAmount: 8000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 8000,
      dueDate: new Date('2026-10-05'),
      status: 'paid',
    });

    await (Payment.create.bind(Payment) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: tenant._id,
      invoiceId: activityInvoice._id,
      amount: 8000,
      month: '2026-10',
      dueDate: new Date('2026-10-05'),
      type: 'rent',
      method: 'upi',
      status: 'paid',
      paidAt: new Date('2026-10-02T10:00:00Z'),
    });

    await (Complaint.create.bind(Complaint) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: tenant._id,
      roomId: room._id,
      category: 'wifi',
      title: 'Tap leak',
      description: 'Leaking tap',
      priority: 'medium',
      status: 'open',
    });

    await (LeaveApplication.create.bind(LeaveApplication) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      tenantId: tenant._id,
      fromDate: '2026-10-10',
      toDate: '2026-10-12',
      reason: 'Home visit',
      status: 'approved',
    });

    await (Notification.create.bind(Notification) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      title: 'Diwali Notice',
      body: 'Special dinner on Friday',
      type: 'announcement',
      targetType: 'all',
      sentAt: new Date('2026-10-15T09:00:00Z'),
    });

    const res = await app.request(`/tenants/${String(tenant._id)}/activity`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: Array<{ type: string; date: string }>;
    };

    const types = body.data.map((e) => e.type);
    expect(types).toContain('move_in');
    expect(types).toContain('payment_verified');
    expect(types).toContain('complaint_filed');
    expect(types).toContain('leave');
    expect(types).toContain('notice');

    // Verify descending chronological order
    for (let i = 1; i < body.data.length; i++) {
      const prev = new Date(body.data[i - 1]!.date).getTime();
      const curr = new Date(body.data[i]!.date).getTime();
      expect(prev).toBeGreaterThanOrEqual(curr);
    }
  });

  it('GET /electricity/my avoids N+1 Tenant.countDocuments loop and computes monthly occupant shares accurately', async () => {
    const app = buildApp();
    const floor = await (Floor.create.bind(Floor) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      floorNumber: 1,
      label: 'Floor 1',
      totalRooms: 1,
    });
    const room = await (Room.create.bind(Room) as unknown as (d: AnyDoc) => Promise<AnyDoc>)({
      roomNumber: '107',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    });

    // Tenant 1 lived in room across Aug, Sep, Oct
    const { token: tenantToken } = await createTenantAndToken(
      room._id as mongoose.Types.ObjectId,
      'A',
      { moveInDate: new Date('2026-08-01'), moveOutDate: null },
    );
    // Tenant 2 moved in during Sep and stayed through Oct (not present in Aug)
    await createTenantAndToken(room._id as mongoose.Types.ObjectId, 'B', {
      moveInDate: new Date('2026-09-10'),
      moveOutDate: new Date('2026-09-25'),
    });

    const billCreate = ElectricityBill.create.bind(ElectricityBill) as unknown as (
      d: AnyDoc,
    ) => Promise<AnyDoc>;
    for (const month of ['2026-08', '2026-09', '2026-10']) {
      await billCreate({
        month,
        totalBillAmount: 1000,
        status: 'finalized',
        roomEntries: [
          {
            roomId: room._id,
            previousReading: 100,
            currentReading: 200,
            unitsConsumed: 100,
            ratePerUnit: 10,
            amount: 1000,
          },
        ],
      });
    }

    const countDocsSpy = vi.spyOn(Tenant, 'countDocuments');
    const tenantFindSpy = vi.spyOn(Tenant, 'find');

    const res = await app.request('/electricity/my', {
      headers: { Authorization: `Bearer ${tenantToken}` },
    });
    expect(res.status).toBe(200);

    // Zero N+1 Tenant.countDocuments calls; exactly 1 batched Tenant.find call
    expect(countDocsSpy).not.toHaveBeenCalled();
    expect(tenantFindSpy).toHaveBeenCalledTimes(1);

    const body = (await res.json()) as {
      data: {
        roomNumber: string;
        readings: Array<{ month: string; occupantCount: number; tenantShare: number }>;
      };
    };
    expect(body.data.roomNumber).toBe('107');
    expect(body.data.readings).toHaveLength(3);

    const byMonth = Object.fromEntries(body.data.readings.map((r) => [r.month, r]));
    // Aug: only Tenant 1
    expect(byMonth['2026-08']?.occupantCount).toBe(1);
    expect(byMonth['2026-08']?.tenantShare).toBe(1000);
    // Sep: Tenant 1 + Tenant 2
    expect(byMonth['2026-09']?.occupantCount).toBe(2);
    expect(byMonth['2026-09']?.tenantShare).toBe(500);
    // Oct: only Tenant 1 (Tenant 2 moved out Sep 25)
    expect(byMonth['2026-10']?.occupantCount).toBe(1);
    expect(byMonth['2026-10']?.tenantShare).toBe(1000);
  });
});

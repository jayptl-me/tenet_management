/**
 * Integration, response-equivalence, and query-count regression tests for
 * GET /api/v1/dashboard/stats.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import dashboardRoutes from '../routes/dashboard.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { signAccessToken } from '../lib/jwt.js';
import { monthStringInTZ, dateStringInTZ } from '../lib/dates.js';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Complaint } from '../models/complaint.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { Enquiry } from '../models/enquiry.js';
import { MealFeedback } from '../models/mealFeedback.js';

function buildTestApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/dashboard', dashboardRoutes);
  app.route('/', api);
  return app;
}

async function createAdminAndToken() {
  const admin = await User.create({
    name: 'Dashboard Admin',
    email: 'dashboard-admin@test.com',
    phone: '+919876543210',
    passwordHash: 'hashed-password-placeholder',
    role: 'admin',
    isActive: true,
  });
  const token = await signAccessToken({
    sub: String(admin._id),
    email: admin.email,
    role: 'admin',
  });
  return { admin, token };
}

async function seedRealisticDashboardData(now: Date) {
  const { admin, token } = await createAdminAndToken();

  const currentMonth = monthStringInTZ(now);
  const last6Months: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    last6Months.push(monthStringInTZ(d));
  }
  const prevMonth = last6Months[4]!;
  const twoMonthsAgo = last6Months[3]!;

  // Floors
  const [floor1, floor2] = await Floor.insertMany([
    { floorNumber: 1, label: 'First Floor', totalRooms: 2 },
    { floorNumber: 2, label: 'Second Floor', totalRooms: 1 },
  ]);

  // Users for tenants
  const [userA, userB, userC, userFormer] = await User.insertMany([
    {
      name: 'Aarav Sharma',
      email: 'aarav@test.com',
      phone: '+919811111111',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
      isActive: true,
    },
    {
      name: 'Diya Patel',
      email: 'diya@test.com',
      phone: '+919822222222',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
      isActive: true,
    },
    {
      name: 'Kabir Verma',
      email: 'kabir@test.com',
      phone: '+919833333333',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
      isActive: true,
    },
    {
      name: 'Meera Nair',
      email: 'meera@test.com',
      phone: '+919844444444',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
      isActive: true,
    },
  ]);

  // Rooms: 2 active rooms (5 total beds, 3 occupied) + 1 inactive room (must be excluded)
  const room101 = await Room.create({
    roomNumber: '101',
    floorId: floor1!._id,
    sharingType: 2,
    monthlyRent: 9000,
    isActive: true,
    beds: Room.generateBeds(2),
  });
  const room201 = await Room.create({
    roomNumber: '201',
    floorId: floor2!._id,
    sharingType: 3,
    monthlyRent: 7500,
    isActive: true,
    beds: Room.generateBeds(3),
  });
  await Room.create({
    roomNumber: '999',
    floorId: floor2!._id,
    sharingType: 2,
    monthlyRent: 8000,
    isActive: false,
    beds: Room.generateBeds(2),
  });

  // Tenants: 3 active + 1 checked out two months ago
  const threeMonthsAgoDate = new Date(now.getFullYear(), now.getMonth() - 3, 5);
  const twoMonthsAgoDate = new Date(now.getFullYear(), now.getMonth() - 2, 10);
  const twoMonthsAgoEnd = new Date(now.getFullYear(), now.getMonth() - 2, 25);
  const currentMonthStartDate = new Date(now.getFullYear(), now.getMonth(), 2);

  const tenantA = await Tenant.create({
    userId: userA!._id,
    roomId: room101._id,
    bedId: 'A',
    moveInDate: threeMonthsAgoDate,
    moveOutDate: null,
    depositPaid: 10000,
    monthlyRent: 9000,
    isActive: true,
  });
  const tenantB = await Tenant.create({
    userId: userB!._id,
    roomId: room101._id,
    bedId: 'B',
    moveInDate: twoMonthsAgoDate,
    moveOutDate: null,
    depositPaid: 10000,
    monthlyRent: 9000,
    isActive: true,
  });
  const tenantC = await Tenant.create({
    userId: userC!._id,
    roomId: room201._id,
    bedId: 'A',
    moveInDate: currentMonthStartDate,
    moveOutDate: null,
    depositPaid: 8000,
    monthlyRent: 7500,
    isActive: true,
  });
  const tenantFormer = await Tenant.create({
    userId: userFormer!._id,
    roomId: room201._id,
    bedId: 'B',
    moveInDate: threeMonthsAgoDate,
    moveOutDate: twoMonthsAgoEnd,
    depositPaid: 8000,
    monthlyRent: 7500,
    isActive: false,
  });

  room101.beds[0]!.isOccupied = true;
  room101.beds[0]!.tenantId = tenantA._id as unknown as mongoose.Schema.Types.ObjectId;
  room101.beds[1]!.isOccupied = true;
  room101.beds[1]!.tenantId = tenantB._id as unknown as mongoose.Schema.Types.ObjectId;
  await room101.save();

  room201.beds[0]!.isOccupied = true;
  room201.beds[0]!.tenantId = tenantC._id as unknown as mongoose.Schema.Types.ObjectId;
  await room201.save();

  // Invoices: current month covers all statuses (paid, sent, partial, overdue, draft, cancelled)
  // plus previous months for revenueHistory.
  const curYM = currentMonth.replace('-', '');
  const prevYM = prevMonth.replace('-', '');
  const twoYM = twoMonthsAgo.replace('-', '');

  const invPaid = await Invoice.create({
    invoiceNumber: `INV-${curYM}-001`,
    tenantId: tenantA._id,
    month: currentMonth,
    rentAmount: 9000,
    electricityAmount: 500,
    otherCharges: 0,
    totalAmount: 9500,
    status: 'paid',
  });
  const invPartial = await Invoice.create({
    invoiceNumber: `INV-${curYM}-002`,
    tenantId: tenantB._id,
    month: currentMonth,
    rentAmount: 9000,
    electricityAmount: 400,
    otherCharges: 0,
    totalAmount: 9400,
    status: 'partial',
  });
  const invSent = await Invoice.create({
    invoiceNumber: `INV-${curYM}-003`,
    tenantId: tenantC._id,
    month: currentMonth,
    rentAmount: 7500,
    electricityAmount: 300,
    otherCharges: 0,
    totalAmount: 7800,
    status: 'sent',
  });
  await Invoice.create({
    invoiceNumber: `INV-${curYM}-004`,
    tenantId: tenantFormer._id,
    month: currentMonth,
    rentAmount: 7500,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 7500,
    status: 'draft',
  });

  // Extra synthetic tenant IDs for overdue & cancelled invoices in current month
  const overdueTenantId = new mongoose.Types.ObjectId();
  const cancelledTenantId = new mongoose.Types.ObjectId();
  await Invoice.create({
    invoiceNumber: `INV-${curYM}-005`,
    tenantId: overdueTenantId,
    month: currentMonth,
    rentAmount: 6000,
    electricityAmount: 200,
    otherCharges: 0,
    totalAmount: 6200,
    status: 'overdue',
  });
  await Invoice.create({
    invoiceNumber: `INV-${curYM}-006`,
    tenantId: cancelledTenantId,
    month: currentMonth,
    rentAmount: 5000,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 5000,
    status: 'cancelled',
  });

  // Historical invoices
  const invPrevA = await Invoice.create({
    invoiceNumber: `INV-${prevYM}-001`,
    tenantId: tenantA._id,
    month: prevMonth,
    rentAmount: 9000,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 9000,
    status: 'paid',
  });
  await Invoice.create({
    invoiceNumber: `INV-${prevYM}-002`,
    tenantId: tenantB._id,
    month: prevMonth,
    rentAmount: 9000,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 9000,
    status: 'draft',
  });
  const invTwoA = await Invoice.create({
    invoiceNumber: `INV-${twoYM}-001`,
    tenantId: tenantA._id,
    month: twoMonthsAgo,
    rentAmount: 8500,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 8500,
    status: 'paid',
  });

  // Payments: current month paid (9500 + 4000 = 13500), pending_verification (1), prevMonth paid (9000), twoMonthsAgo paid (8500)
  await Payment.insertMany([
    {
      tenantId: tenantA._id,
      invoiceId: invPaid._id,
      amount: 9500,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: currentMonth,
      dueDate: now,
      paidAt: now,
    },
    {
      tenantId: tenantB._id,
      invoiceId: invPartial._id,
      amount: 4000,
      type: 'rent',
      method: 'cash',
      status: 'paid',
      month: currentMonth,
      dueDate: now,
      paidAt: now,
    },
    {
      tenantId: tenantC._id,
      invoiceId: invSent._id,
      amount: 7800,
      type: 'rent',
      method: 'upi',
      status: 'pending_verification',
      month: currentMonth,
      dueDate: now,
      paidAt: null,
    },
    {
      tenantId: tenantA._id,
      invoiceId: invPrevA._id,
      amount: 9000,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: prevMonth,
      dueDate: now,
      paidAt: now,
    },
    {
      tenantId: tenantA._id,
      invoiceId: invTwoA._id,
      amount: 8500,
      type: 'rent',
      method: 'bank_transfer',
      status: 'paid',
      month: twoMonthsAgo,
      dueDate: now,
      paidAt: now,
    },
  ]);

  // Complaints covering:
  // - statuses: 2 open, 1 in_progress, 3 resolved (2 within 30d, 1 older than 30d), 1 dismissed
  // - active aging: 1 under24h (open), 1 between24And48h (in_progress), 1 over48h (open)
  // - active priority: 1 urgent, 1 high, 1 low
  // - resolved SLA (last 30d): 1 resolved in 12h (<=48h), 1 resolved in 60h (>48h) -> avg 36.0h, 50% compliance
  // - categories: 7 distinct categories to verify top-6 limit
  const h = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3600 * 1000);
  const resolved12hCreated = h(20);
  const resolved60hCreated = h(96);
  const oldResolvedCreated = new Date(now.getTime() - 45 * 24 * 3600 * 1000);

  await Complaint.collection.insertMany([
    {
      tenantId: tenantA._id,
      roomId: room101._id,
      category: 'wifi',
      title: 'WiFi router down on floor 1',
      description: 'No internet connectivity',
      priority: 'urgent',
      status: 'open',
      resolvedAt: null,
      createdAt: h(6),
      updatedAt: h(6),
    },
    {
      tenantId: tenantB._id,
      roomId: room101._id,
      category: 'wifi',
      title: 'WiFi slow in room 101',
      description: 'High latency',
      priority: 'high',
      status: 'in_progress',
      resolvedAt: null,
      createdAt: h(30),
      updatedAt: h(28),
    },
    {
      tenantId: tenantC._id,
      roomId: room201._id,
      category: 'water',
      title: 'Low water pressure',
      description: 'Tap pressure low',
      priority: 'low',
      status: 'open',
      resolvedAt: null,
      createdAt: h(72),
      updatedAt: h(72),
    },
    {
      tenantId: tenantA._id,
      roomId: room101._id,
      category: 'electricity',
      title: 'Socket spark fixed',
      description: 'Replaced switch',
      priority: 'medium',
      status: 'resolved',
      resolvedAt: new Date(resolved12hCreated.getTime() + 12 * 3600 * 1000),
      createdAt: resolved12hCreated,
      updatedAt: new Date(resolved12hCreated.getTime() + 12 * 3600 * 1000),
    },
    {
      tenantId: tenantB._id,
      roomId: room101._id,
      category: 'food_quality',
      title: 'Dinner salt issue',
      description: 'Too salty',
      priority: 'medium',
      status: 'resolved',
      resolvedAt: new Date(resolved60hCreated.getTime() + 60 * 3600 * 1000),
      createdAt: resolved60hCreated,
      updatedAt: new Date(resolved60hCreated.getTime() + 60 * 3600 * 1000),
    },
    {
      tenantId: tenantC._id,
      roomId: room201._id,
      category: 'cleaning_room',
      title: 'Old resolved cleaning complaint',
      description: 'Resolved over 30 days ago',
      priority: 'low',
      status: 'resolved',
      resolvedAt: new Date(oldResolvedCreated.getTime() + 5 * 3600 * 1000),
      createdAt: oldResolvedCreated,
      updatedAt: new Date(oldResolvedCreated.getTime() + 5 * 3600 * 1000),
    },
    {
      tenantId: tenantA._id,
      roomId: room101._id,
      category: 'noise',
      title: 'Duplicate noise ticket',
      description: 'Dismissed as duplicate',
      priority: 'low',
      status: 'dismissed',
      resolvedAt: null,
      createdAt: h(10),
      updatedAt: h(9),
    },
    {
      tenantId: tenantB._id,
      roomId: room101._id,
      category: 'lights',
      title: 'Corridor light flicker',
      description: 'Dismissed already fixed',
      priority: 'low',
      status: 'dismissed',
      resolvedAt: null,
      createdAt: h(12),
      updatedAt: h(11),
    },
  ]);

  // Service statuses: 2 operational, 1 degraded, 1 down (1 older than 14 days for serviceHistory check)
  await ServiceStatus.insertMany([
    {
      floorId: floor1!._id,
      serviceType: 'wifi',
      status: 'operational',
      lastUpdatedBy: admin._id,
      lastUpdatedAt: h(4),
    },
    {
      floorId: floor2!._id,
      serviceType: 'wifi',
      status: 'degraded',
      lastUpdatedBy: admin._id,
      lastUpdatedAt: h(8),
    },
    {
      floorId: floor1!._id,
      serviceType: 'water',
      status: 'down',
      lastUpdatedBy: admin._id,
      lastUpdatedAt: h(2),
    },
    {
      floorId: floor2!._id,
      serviceType: 'electricity',
      status: 'operational',
      lastUpdatedBy: admin._id,
      lastUpdatedAt: new Date(now.getTime() - 20 * 24 * 3600 * 1000),
    },
  ]);

  // Enquiries: 2 new (1 within 7d, 1 older than 7d), 1 contacted, 1 converted
  await Enquiry.collection.insertMany([
    {
      name: 'Recent Enquirer',
      phone: '+919700000001',
      preferredSharing: '2',
      status: 'new',
      source: 'landing_page',
      createdAt: h(24),
      updatedAt: h(24),
    },
    {
      name: 'Older Enquirer',
      phone: '+919700000002',
      preferredSharing: '3',
      status: 'new',
      source: 'walk_in',
      createdAt: new Date(now.getTime() - 10 * 24 * 3600 * 1000),
      updatedAt: new Date(now.getTime() - 10 * 24 * 3600 * 1000),
    },
    {
      name: 'Contacted Enquirer',
      phone: '+919700000003',
      preferredSharing: '2',
      status: 'contacted',
      source: 'phone_call',
      createdAt: h(48),
      updatedAt: h(36),
    },
    {
      name: 'Converted Enquirer',
      phone: '+919700000004',
      preferredSharing: '4',
      status: 'converted',
      source: 'referral',
      createdAt: h(72),
      updatedAt: h(60),
    },
  ]);

  // Meal feedback: today breakfast avg (4 + 5) / 2 = 4.5, lunch 3.0, yesterday dinner 5.0
  const todayStr = dateStringInTZ(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = dateStringInTZ(yesterday);

  await MealFeedback.insertMany([
    { tenantId: tenantA._id, date: todayStr, mealType: 'breakfast', rating: 4 },
    { tenantId: tenantB._id, date: todayStr, mealType: 'breakfast', rating: 5 },
    { tenantId: tenantA._id, date: todayStr, mealType: 'lunch', rating: 3 },
    { tenantId: tenantC._id, date: yesterdayStr, mealType: 'dinner', rating: 5 },
  ]);

  return { token, currentMonth, prevMonth, twoMonthsAgo, last6Months, todayStr, yesterdayStr };
}

describe('GET /api/v1/dashboard/stats', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated and non-admin requests', async () => {
    const app = buildTestApp();
    const unauth = await app.request('/api/v1/dashboard/stats');
    expect(unauth.status).toBe(401);

    const tenantUser = await User.create({
      name: 'Regular Tenant',
      email: 'tenant-guard@test.com',
      phone: '+919876543219',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
      isActive: true,
    });
    const tenantToken = await signAccessToken({
      sub: String(tenantUser._id),
      email: tenantUser.email,
      role: 'tenant',
    });
    const forbidden = await app.request('/api/v1/dashboard/stats', {
      headers: { Authorization: `Bearer ${tenantToken}` },
    });
    expect(forbidden.status).toBe(403);
  });

  it('returns exact expected payload across every dashboard metric on realistic seeded data', async () => {
    const app = buildTestApp();
    const now = new Date();
    const seeded = await seedRealisticDashboardData(now);

    const res = await app.request('/api/v1/dashboard/stats', {
      headers: { Authorization: `Bearer ${seeded.token}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; data: Record<string, unknown> };
    expect(body.success).toBe(true);
    const data = body.data;

    // 1. Occupancy: 2 active rooms, 5 total beds, 3 occupied -> 40% vacancy
    expect(data.occupancy).toEqual({
      totalRooms: 2,
      totalBeds: 5,
      occupiedBeds: 3,
      vacancyRate: 40,
    });

    // 2. Revenue: collected = 9500 + 4000 = 13500; expected = 9500 + 9400 + 7800 + 6200 = 32900 (excludes draft & cancelled)
    expect(data.revenue).toEqual({
      collected: 13500,
      expected: 32900,
      month: seeded.currentMonth,
    });

    // 3. Complaints counts by status
    expect(data.complaints).toEqual({
      open: 2,
      inProgress: 1,
      resolved: 3,
      dismissed: 2,
    });

    // 4. Complaint SLA
    expect(data.complaintSla).toEqual({
      aging: {
        under24h: 1,
        between24And48h: 1,
        over48h: 1,
      },
      priority: {
        urgent: 1,
        high: 1,
        medium: 0,
        low: 1,
      },
      avgResolutionHours: 36,
      slaComplianceRate: 50,
    });

    // 5. Services totals derived from amenityBreakdownRaw
    expect(data.services).toEqual({
      operational: 2,
      degraded: 1,
      down: 1,
    });

    // 6. Enquiries
    expect(data.enquiries).toEqual({
      pending: 2,
      contacted: 1,
      newThisWeek: 1,
    });

    // 7. Pending verifications
    expect(data.pendingVerifications).toBe(1);

    // 8. Recent complaints (limit 5, populated tenant -> user) & enquiries (4 total)
    const recent = data.recent as {
      complaints: Array<{ title: string; tenantId?: { userId?: { name?: string } } }>;
      enquiries: Array<{ name: string }>;
    };
    expect(recent.complaints).toHaveLength(5);
    expect(recent.complaints[0]?.title).toBe('WiFi router down on floor 1');
    expect(recent.complaints[0]?.tenantId?.userId?.name).toBe('Aarav Sharma');
    expect(recent.enquiries).toHaveLength(4);
    expect(recent.enquiries[0]?.name).toBe('Recent Enquirer');

    // 9. Revenue history (6 months)
    const revenueHistory = data.revenueHistory as Array<{
      month: string;
      collected: number;
      expected: number;
    }>;
    expect(revenueHistory).toHaveLength(6);
    expect(revenueHistory.find((r) => r.month === seeded.currentMonth)).toEqual({
      month: seeded.currentMonth,
      collected: 13500,
      expected: 32900,
    });
    expect(revenueHistory.find((r) => r.month === seeded.prevMonth)).toEqual({
      month: seeded.prevMonth,
      collected: 9000,
      expected: 9000,
    });
    expect(revenueHistory.find((r) => r.month === seeded.twoMonthsAgo)).toEqual({
      month: seeded.twoMonthsAgo,
      collected: 8500,
      expected: 8500,
    });

    // 10. Occupancy history (6 months, honors moveOutDate)
    const occupancyHistory = data.occupancyHistory as Array<{
      month: string;
      occupied: number;
      total: number;
    }>;
    expect(occupancyHistory).toHaveLength(6);
    expect(occupancyHistory[5]).toEqual({
      month: seeded.last6Months[5],
      occupied: 3,
      total: 5,
    });
    expect(occupancyHistory[4]).toEqual({
      month: seeded.last6Months[4],
      occupied: 2,
      total: 5,
    });
    expect(occupancyHistory[3]).toEqual({
      month: seeded.last6Months[3],
      occupied: 3,
      total: 5,
    });

    // 11. Meal feedback trend (14 days)
    const mealTrend = data.mealFeedbackTrend as Array<{
      date: string;
      breakfast: number;
      lunch: number;
      dinner: number;
    }>;
    expect(mealTrend).toHaveLength(14);
    expect(mealTrend.find((m) => m.date === seeded.todayStr)).toEqual({
      date: seeded.todayStr,
      breakfast: 4.5,
      lunch: 3,
      dinner: 0,
    });
    expect(mealTrend.find((m) => m.date === seeded.yesterdayStr)).toEqual({
      date: seeded.yesterdayStr,
      breakfast: 0,
      lunch: 0,
      dinner: 5,
    });

    // 12. Amenity health (sorted by serviceType)
    expect(data.amenityHealth).toEqual({
      electricity: { operational: 1, degraded: 0, down: 0, total: 1 },
      water: { operational: 0, degraded: 0, down: 1, total: 1 },
      wifi: { operational: 1, degraded: 1, down: 0, total: 2 },
    });

    // 13. Complaints by category (top 6 sorted descending; wifi has 2)
    const byCategory = data.complaintsByCategory as Array<{ _id: string; count: number }>;
    expect(byCategory).toHaveLength(6);
    expect(byCategory[0]).toEqual({ _id: 'wifi', count: 2 });

    // 14. Payment funnel (current month, excludes cancelled)
    expect(data.paymentFunnel).toEqual({
      draft: { count: 1, totalAmount: 7500 },
      sent: { count: 1, totalAmount: 7800 },
      partial: { count: 1, totalAmount: 9400 },
      paid: { count: 1, totalAmount: 9500 },
      overdue: { count: 1, totalAmount: 6200 },
    });

    // 15. Complaint heatmap (current-month counts)
    const heatmap = data.complaintHeatmap as Record<string, number>;
    const heatmapTotal = Object.values(heatmap).reduce((sum, n) => sum + n, 0);
    expect(heatmapTotal).toBeGreaterThanOrEqual(1);

    // 16. Service history (only last 14 days -> 3 items, excludes 20-day-old electricity entry)
    const serviceHistory = data.serviceHistory as Array<{
      title: string;
      description: string;
      status: string;
    }>;
    expect(serviceHistory).toHaveLength(3);
    expect(serviceHistory[0]).toMatchObject({
      title: 'water — down',
      description: 'Unknown floor: Service status changed to down',
      status: 'danger',
    });

    // 17. Room occupancy matrix (sorted by roomNumber, bed tooltips populated)
    const matrix = data.roomOccupancyMatrix as Array<{
      roomNumber: string;
      floorLabel: string;
      floorNumber: number;
      totalBeds: number;
      occupiedBeds: number;
      beds: Array<{ bedId: string; isOccupied: boolean; tenantName?: string }>;
    }>;
    expect(matrix).toHaveLength(2);
    expect(matrix[0]).toMatchObject({
      roomNumber: '101',
      floorLabel: 'First Floor',
      floorNumber: 1,
      totalBeds: 2,
      occupiedBeds: 2,
      beds: [
        { bedId: 'A', isOccupied: true, tenantName: 'Aarav Sharma' },
        { bedId: 'B', isOccupied: true, tenantName: 'Diya Patel' },
      ],
    });
    expect(matrix[1]).toMatchObject({
      roomNumber: '201',
      floorLabel: 'Second Floor',
      floorNumber: 2,
      totalBeds: 3,
      occupiedBeds: 1,
      beds: [
        { bedId: 'A', isOccupied: true, tenantName: 'Kabir Verma' },
        { bedId: 'B', isOccupied: false },
        { bedId: 'C', isOccupied: false },
      ],
    });
  });

  it('handles empty collections with exact default values', async () => {
    const app = buildTestApp();
    const { token } = await createAdminAndToken();

    const res = await app.request('/api/v1/dashboard/stats', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; data: Record<string, unknown> };
    const data = body.data;

    expect(data.occupancy).toEqual({
      totalRooms: 0,
      totalBeds: 0,
      occupiedBeds: 0,
      vacancyRate: 0,
    });
    expect(data.revenue).toEqual({
      collected: 0,
      expected: 0,
      month: monthStringInTZ(new Date()),
    });
    expect(data.complaints).toEqual({
      open: 0,
      inProgress: 0,
      resolved: 0,
      dismissed: 0,
    });
    expect(data.complaintSla).toEqual({
      aging: { under24h: 0, between24And48h: 0, over48h: 0 },
      priority: { urgent: 0, high: 0, medium: 0, low: 0 },
      avgResolutionHours: null,
      slaComplianceRate: 100,
    });
    expect(data.services).toEqual({ operational: 0, degraded: 0, down: 0 });
    expect(data.enquiries).toEqual({ pending: 0, contacted: 0, newThisWeek: 0 });
    expect(data.pendingVerifications).toBe(0);
    expect(data.recent).toEqual({ complaints: [], enquiries: [] });
    expect(data.amenityHealth).toEqual({});
    expect(data.complaintsByCategory).toEqual([]);
    expect(data.paymentFunnel).toEqual({
      draft: { count: 0, totalAmount: 0 },
      sent: { count: 0, totalAmount: 0 },
      partial: { count: 0, totalAmount: 0 },
      paid: { count: 0, totalAmount: 0 },
      overdue: { count: 0, totalAmount: 0 },
    });
    expect(data.complaintHeatmap).toEqual({});
    expect(data.serviceHistory).toEqual([]);
    expect(data.roomOccupancyMatrix).toEqual([]);
  });

  it('executes consolidated aggregations (1 each for Complaint, Invoice, Payment, ServiceStatus) and stays well below the 28-query baseline', async () => {
    const app = buildTestApp();
    const seeded = await seedRealisticDashboardData(new Date());

    const complaintAggSpy = vi.spyOn(Complaint, 'aggregate');
    const invoiceAggSpy = vi.spyOn(Invoice, 'aggregate');
    const paymentAggSpy = vi.spyOn(Payment, 'aggregate');
    const serviceStatusAggSpy = vi.spyOn(ServiceStatus, 'aggregate');
    const mealFeedbackAggSpy = vi.spyOn(MealFeedback, 'aggregate');

    // Count every Mongoose query and aggregate execution (including populate sub-queries)
    const queryExecSpy = vi.spyOn(mongoose.Query.prototype, 'exec');
    const aggExecSpy = vi.spyOn(mongoose.Aggregate.prototype, 'exec');

    const res = await app.request('/api/v1/dashboard/stats', {
      headers: { Authorization: `Bearer ${seeded.token}` },
    });
    expect(res.status).toBe(200);

    // Consolidated aggregations: 12 -> 4 across these 4 models
    expect(complaintAggSpy).toHaveBeenCalledTimes(1);
    expect(invoiceAggSpy).toHaveBeenCalledTimes(1);
    expect(paymentAggSpy).toHaveBeenCalledTimes(1);
    expect(serviceStatusAggSpy).toHaveBeenCalledTimes(1);
    expect(mealFeedbackAggSpy).toHaveBeenCalledTimes(1);

    // Total executed DB operations must stay at or below 20 (down from 28 baseline)
    const totalExecutions = queryExecSpy.mock.calls.length + aggExecSpy.mock.calls.length;
    expect(totalExecutions).toBeLessThanOrEqual(20);
    expect(totalExecutions).toBeLessThan(28);
  });
});

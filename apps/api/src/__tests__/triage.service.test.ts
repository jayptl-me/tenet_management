/**
 * Unified operational triage service, dashboard stats, and live sidebar badge tests.
 * Validates:
 * 1. All-zero state returns totalAlerts === 0.
 * 2. Prior-month overdue invoices (status 'overdue' and unpaid past dueDate) appear in triage & badges.
 * 3. Aging complaints (>48h) match server-side complaintSla.aging.over48h even when 6 newer complaints exist.
 * 4. Feature flag attendanceEnabled gates pendingLeaves in both triage totals and /dashboard/badges.
 * 5. Asset alerts (damaged/under_maintenance/low stock/service due within 7d, excluding retired),
 *    unverified KYC, upcoming checkouts (within 7d), service issues, pending verifications, and new enquiries.
 * 6. SSE `badges-update` broadcasts updated counts with no tenant PII after UTR verify, leave approve,
 *    KYC verify, and asset resolution mutations.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { AppConfig } from '../models/appConfig.js';
import { Asset } from '../models/asset.js';
import { Complaint } from '../models/complaint.js';
import { Enquiry } from '../models/enquiry.js';
import { Floor } from '../models/floor.js';
import { Invoice } from '../models/invoice.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { Payment } from '../models/payment.js';
import { Room } from '../models/room.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { Tenant } from '../models/tenant.js';
import { User } from '../models/user.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import { clearAll, subscribe } from '../lib/eventBus.js';
import { getOperationalTriageSummary } from '../services/triage.service.js';
import { getBadgeCounts } from '../lib/broadcast-badges.js';
import dashboardRoutes from '../routes/dashboard.js';
import paymentsRoutes from '../routes/payments.js';
import leavesRoutes from '../routes/leaves.js';
import tenantsRoutes from '../routes/tenants.js';
import assetsRoutes from '../routes/assets.js';
import type { IOperationalTriageSummary, ISidebarBadges, SSEMessage } from '@pg/types';

type AnyDoc = Record<string, unknown>;
const createDoc = <T extends { create: (...args: unknown[]) => Promise<unknown> }>(
  model: T,
  doc: AnyDoc,
) => (model.create as (d: AnyDoc) => Promise<AnyDoc>)(doc);

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/dashboard', dashboardRoutes);
  api.route('/payments', paymentsRoutes);
  api.route('/leaves', leavesRoutes);
  api.route('/tenants', tenantsRoutes);
  api.route('/assets', assetsRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

async function seedAdmin() {
  const admin = await createDoc(User, {
    name: 'Admin User',
    email: `admin-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`,
    phone: `+9198${String(Math.floor(10000000 + Math.random() * 89999999))}`,
    passwordHash: 'hashed',
    role: 'admin',
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(admin._id), role: 'admin' });
  return { admin, token };
}

async function seedTenantFixture(overrides?: {
  isVerified?: boolean;
  isActive?: boolean;
  moveOutDate?: Date | null;
  bedId?: 'A' | 'B' | 'C' | 'D';
}) {
  const suffix = Math.random().toString(36).slice(2, 7);
  const floor = await createDoc(Floor, {
    floorNumber: Math.floor(1 + Math.random() * 9000),
    label: `Floor ${suffix}`,
    totalRooms: 1,
  });
  const room = await createDoc(Room, {
    roomNumber: `R-${suffix}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: [
      { bedId: 'A', isOccupied: true },
      { bedId: 'B', isOccupied: false },
    ],
    isActive: true,
  });
  const user = await createDoc(User, {
    name: `Tenant ${suffix}`,
    email: `tenant-${suffix}@test.com`,
    phone: `+9197${String(Math.floor(10000000 + Math.random() * 89999999))}`,
    passwordHash: 'hashed',
    role: 'tenant',
    isActive: overrides?.isActive ?? true,
  });
  const tenant = await createDoc(Tenant, {
    userId: user._id,
    roomId: room._id,
    bedId: overrides?.bedId ?? 'A',
    moveInDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    moveOutDate: overrides?.moveOutDate ?? null,
    monthlyRent: 8000,
    isActive: overrides?.isActive ?? true,
    documents: {
      isVerified: overrides?.isVerified ?? true,
    },
  });
  return { floor, room, user, tenant };
}

async function seedConfig(attendanceEnabled: boolean) {
  invalidateFeatureFlagCache();
  await createDoc(AppConfig, {
    pgName: `Test PG ${Math.random().toString(36).slice(2, 6)}`,
    address: { line1: '123 Main Rd', city: 'Bengaluru', state: 'KA', pincode: '560001' },
    phone: '+919876543210',
    email: 'ops@testpg.com',
    roomPricing: { sharing2: 8000, sharing3: 6500, sharing4: 5000 },
    features: {
      attendanceEnabled,
      laundryEnabled: true,
      messFeedbackEnabled: true,
      visitorManagementEnabled: true,
      guardianPortalEnabled: true,
      noticeBoardEnabled: true,
      emergencyAlertsEnabled: true,
    },
  });
}

describe('Unified Operational Triage Service & Badges', () => {
  beforeEach(() => {
    clearAll();
    invalidateFeatureFlagCache();
  });

  afterEach(() => {
    clearAll();
  });

  it('returns all-zero summary when no queues have active items', async () => {
    await seedConfig(true);
    const summary = await getOperationalTriageSummary();
    expect(summary).toEqual({
      pendingVerifications: 0,
      overdueInvoices: 0,
      agingComplaints: 0,
      serviceIssues: 0,
      pendingLeaves: 0,
      unverifiedKyc: 0,
      assetAlerts: 0,
      upcomingCheckouts: 0,
      newEnquiries: 0,
      totalAlerts: 0,
      criticalCount: 0,
      reviewCount: 0,
    });
  });

  it('counts overdue invoices across prior months even when legacy signals are zero', async () => {
    await seedConfig(false);
    const { token } = await seedAdmin();
    const { tenant } = await seedTenantFixture({ isVerified: true });

    // Explicit overdue invoice from a prior month
    await createDoc(Invoice, {
      invoiceNumber: 'INV-202501-001',
      tenantId: tenant._id,
      month: '2025-01',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date('2025-01-05T00:00:00.000Z'),
      status: 'overdue',
    });

    // Unpaid 'sent' invoice whose dueDate has passed
    await createDoc(Invoice, {
      invoiceNumber: 'INV-202502-001',
      tenantId: tenant._id,
      month: '2025-02',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      status: 'sent',
    });

    // Paid invoice should not count
    await createDoc(Invoice, {
      invoiceNumber: 'INV-202503-001',
      tenantId: tenant._id,
      month: '2025-03',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date('2025-03-05T00:00:00.000Z'),
      status: 'paid',
    });

    const res = await app.request('/api/v1/dashboard/stats', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      success: boolean;
      data: { triage: IOperationalTriageSummary };
    };
    expect(body.data.triage.overdueInvoices).toBe(2);
    expect(body.data.triage.pendingVerifications).toBe(0);
    expect(body.data.triage.agingComplaints).toBe(0);
    expect(body.data.triage.serviceIssues).toBe(0);
    expect(body.data.triage.newEnquiries).toBe(0);
    expect(body.data.triage.totalAlerts).toBe(2);
  });

  it('reports aging (>48h) complaints accurately even when 6 newer complaints are created', async () => {
    await seedConfig(false);
    const { token } = await seedAdmin();
    const { tenant, room } = await seedTenantFixture({ isVerified: true });

    const threeDaysAgo = new Date(Date.now() - 72 * 60 * 60 * 1000);
    const oldComplaint = await createDoc(Complaint, {
      tenantId: tenant._id,
      roomId: room._id,
      category: 'wifi',
      title: 'Old WiFi outage',
      description: 'WiFi down for 3 days',
      status: 'open',
      priority: 'high',
    });
    await Complaint.collection.updateOne(
      { _id: oldComplaint._id as mongoose.Types.ObjectId },
      { $set: { createdAt: threeDaysAgo } },
    );

    // Create 6 fresh complaints so the old one falls outside the 5-row recent list
    for (let i = 0; i < 6; i++) {
      await createDoc(Complaint, {
        tenantId: tenant._id,
        roomId: room._id,
        category: 'other',
        title: `Recent complaint ${i + 1}`,
        description: 'Just reported',
        status: 'open',
        priority: 'low',
      });
    }

    const res = await app.request('/api/v1/dashboard/stats', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      success: boolean;
      data: {
        triage: IOperationalTriageSummary;
        complaintSla: { aging: { over48h: number } };
        recent: { complaints: unknown[] };
      };
    };

    expect(body.data.recent.complaints).toHaveLength(5);
    expect(body.data.complaintSla.aging.over48h).toBe(1);
    expect(body.data.triage.agingComplaints).toBe(1);
  });

  it('gates pendingLeaves by attendanceEnabled feature flag in triage and badges', async () => {
    await seedConfig(false);
    const { tenant } = await seedTenantFixture({ isVerified: true });

    await createDoc(LeaveApplication, {
      tenantId: tenant._id,
      fromDate: '2026-12-15',
      toDate: '2026-12-18',
      reason: 'Family event',
      status: 'pending',
    });

    const disabledTriage = await getOperationalTriageSummary();
    const disabledBadges = await getBadgeCounts();
    expect(disabledTriage.pendingLeaves).toBe(0);
    expect(disabledTriage.totalAlerts).toBe(0);
    expect(disabledBadges.pendingLeaves).toBe(0);

    await AppConfig.updateOne({}, { $set: { 'features.attendanceEnabled': true } });

    const enabledTriage = await getOperationalTriageSummary();
    const enabledBadges = await getBadgeCounts();
    expect(enabledTriage.pendingLeaves).toBe(1);
    expect(enabledTriage.totalAlerts).toBe(1);
    expect(enabledBadges.pendingLeaves).toBe(1);
  });

  it('counts asset alerts, unverified KYC, upcoming checkouts, service issues, and enquiries without PII', async () => {
    await seedConfig(true);
    const { floor, user } = await seedTenantFixture({
      isVerified: false,
      moveOutDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
    });

    // Asset alerts: damaged, low stock, service due within 7 days (retired excluded)
    await createDoc(Asset, {
      name: 'Hallway AC',
      category: 'appliance',
      location: 'Floor 1',
      quantity: 1,
      status: 'damaged',
    });
    await createDoc(Asset, {
      name: 'Detergent',
      category: 'cleaning',
      location: 'Store',
      quantity: 2,
      lowStockThreshold: 5,
      status: 'available',
    });
    await createDoc(Asset, {
      name: 'RO Filter',
      category: 'appliance',
      location: 'Kitchen',
      quantity: 1,
      status: 'in_use',
      nextServiceDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    });
    await createDoc(Asset, {
      name: 'Old Fan',
      category: 'appliance',
      location: 'Scrap',
      quantity: 0,
      lowStockThreshold: 5,
      status: 'retired',
    });

    await createDoc(ServiceStatus, {
      floorId: floor._id,
      serviceType: 'wifi',
      status: 'degraded',
      lastUpdatedBy: user._id,
    });

    await createDoc(Enquiry, {
      name: 'Lead Person',
      phone: '+919988776655',
      preferredSharing: '2',
      status: 'new',
    });

    const summary = await getOperationalTriageSummary();
    expect(summary.unverifiedKyc).toBe(1);
    expect(summary.upcomingCheckouts).toBe(1);
    expect(summary.assetAlerts).toBe(3);
    expect(summary.serviceIssues).toBe(1);
    expect(summary.newEnquiries).toBe(1);

    const badges = await getBadgeCounts();
    const serialized = JSON.stringify(badges);
    expect(serialized).not.toContain('Lead Person');
    expect(serialized).not.toContain('+919988776655');
    expect(badges.unverifiedKyc).toBe(1);
    expect(badges.upcomingCheckouts).toBe(1);
    expect(badges.assetAlerts).toBe(3);
    expect(badges.pendingEnquiries).toBe(1);
  });

  it('broadcasts live SSE badges-update after UTR verify, leave approve, KYC verify, and asset resolution', async () => {
    await seedConfig(true);
    const { token } = await seedAdmin();
    const { tenant } = await seedTenantFixture({ isVerified: false });

    const invoice = await createDoc(Invoice, {
      invoiceNumber: 'INV-202612-001',
      tenantId: tenant._id,
      month: '2026-12',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      status: 'sent',
    });
    const payment = await createDoc(Payment, {
      tenantId: tenant._id,
      invoiceId: invoice._id,
      amount: 8000,
      type: 'rent',
      method: 'upi',
      status: 'pending_verification',
      month: '2026-12',
      dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      utrNumber: 'UTR123456789012',
    });
    const leave = await createDoc(LeaveApplication, {
      tenantId: tenant._id,
      fromDate: '2026-12-20',
      toDate: '2026-12-22',
      reason: 'Vacation',
      status: 'pending',
    });
    const asset = await createDoc(Asset, {
      name: 'Geyser 1',
      category: 'appliance',
      location: 'Floor 1',
      quantity: 1,
      status: 'under_maintenance',
    });

    const received: ISidebarBadges[] = [];
    let nextResolver: ((badges: ISidebarBadges) => void) | null = null;
    const unsubscribe = subscribe('test-admin-client', (msg: SSEMessage) => {
      if (msg.event === 'badges-update') {
        const data = msg.data as ISidebarBadges;
        received.push(data);
        if (nextResolver) {
          const resolve = nextResolver;
          nextResolver = null;
          resolve(data);
        }
      }
    });

    const waitForNextBadges = () =>
      new Promise<ISidebarBadges>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for badges-update')), 5000);
        nextResolver = (data) => {
          clearTimeout(timer);
          resolve(data);
        };
      });

    // 1. Verify UTR payment
    let nextBadges = waitForNextBadges();
    const verifyPayRes = await app.request(`/api/v1/payments/${String(payment._id)}/verify`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ approved: true }),
    });
    expect(verifyPayRes.status).toBe(200);
    expect((await nextBadges).pendingVerifications).toBe(0);

    // 2. Approve leave
    nextBadges = waitForNextBadges();
    const approveLeaveRes = await app.request(`/api/v1/leaves/${String(leave._id)}/approve`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(approveLeaveRes.status).toBe(200);
    expect((await nextBadges).pendingLeaves).toBe(0);

    // 3. Verify tenant KYC
    nextBadges = waitForNextBadges();
    const verifyKycRes = await app.request(`/api/v1/tenants/${String(tenant._id)}/verify-kyc`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(verifyKycRes.status).toBe(200);
    expect((await nextBadges).unverifiedKyc).toBe(0);

    // 4. Resolve asset alert
    nextBadges = waitForNextBadges();
    const resolveAssetRes = await app.request(`/api/v1/assets/${String(asset._id)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'available' }),
    });
    expect(resolveAssetRes.status).toBe(200);
    expect((await nextBadges).assetAlerts).toBe(0);

    expect(received).toHaveLength(4);
    unsubscribe();
  });
});

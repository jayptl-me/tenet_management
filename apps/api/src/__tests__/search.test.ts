/**
 * Unified global search endpoint integration tests (GET /api/v1/search).
 * Validates authentication/authorization (401/403), Zod query validation (400),
 * cross-entity search, scope filtering (`types`), per-entity `limit`,
 * regex metacharacter escaping, and AppConfig feature flag gating.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import searchRoutes from '../routes/search.js';
import { signAccessToken } from '../lib/jwt.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Complaint } from '../models/complaint.js';
import { Payment } from '../models/payment.js';
import { Enquiry } from '../models/enquiry.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Asset } from '../models/asset.js';
import { Visitor } from '../models/visitor.js';
import { Guardian } from '../models/guardian.js';
import { AppConfig } from '../models/appConfig.js';
import type { GlobalSearchResponse } from '@pg/types';

type AnyDoc = Record<string, unknown>;
const createDoc = <T extends { create: (...args: never[]) => unknown }>(
  model: T,
  doc: AnyDoc,
): Promise<AnyDoc> => (model.create as unknown as (d: AnyDoc) => Promise<AnyDoc>)(doc);

function buildApp() {
  const app = new Hono();
  app.route('/api/v1/search', searchRoutes);
  return app;
}

async function seedSearchFixtures() {
  const floor = await createDoc(Floor, {
    floorNumber: 1,
    label: 'Floor 1',
    totalRooms: 1,
    isActive: true,
  });

  const room = await createDoc(Room, {
    roomNumber: '101',
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8500,
    isActive: true,
    beds: [
      { bedId: 'A', isOccupied: true, tenantId: null },
      { bedId: 'B', isOccupied: false, tenantId: null },
    ],
    occupancyCount: 1,
  });

  const tenantUser = await createDoc(User, {
    name: 'Aarav Sharma',
    email: 'aarav.sharma@example.com',
    phone: '+919876543210',
    passwordHash: 'Password123!',
    role: 'tenant',
    isActive: true,
  });

  const tenant = await createDoc(Tenant, {
    userId: tenantUser._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 8500,
    depositPaid: 10000,
    isActive: true,
  });

  const invoice = await createDoc(Invoice, {
    invoiceNumber: 'INV-202603-101',
    tenantId: tenant._id,
    month: '2026-03',
    rentAmount: 8500,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 8500,
    status: 'overdue',
  });

  const complaint = await createDoc(Complaint, {
    tenantId: tenant._id,
    roomId: room._id,
    category: 'wifi',
    title: 'WiFi outage in Room 101',
    description: 'Router disconnects every evening',
    priority: 'high',
    status: 'open',
  });

  const payment = await createDoc(Payment, {
    tenantId: tenant._id,
    invoiceId: invoice._id,
    amount: 8500,
    type: 'rent',
    method: 'upi',
    status: 'paid',
    month: '2026-03',
    dueDate: new Date('2026-03-05'),
    utrNumber: 'UTR402918273645',
    notes: 'March rent payment',
  });

  const enquiry = await createDoc(Enquiry, {
    name: 'Priya Nair',
    phone: '+919811223344',
    email: 'priya.nair@example.com',
    preferredSharing: '2',
    status: 'new',
  });

  const electricity = await createDoc(ElectricityBill, {
    month: '2026-03',
    totalBillAmount: 14200,
    status: 'finalized',
    roomEntries: [
      {
        roomId: room._id,
        previousReading: 100,
        currentReading: 160,
        unitsConsumed: 60,
        ratePerUnit: 8,
        amount: 480,
      },
    ],
  });

  const asset = await createDoc(Asset, {
    name: 'Daikin AC Unit 101',
    category: 'appliance',
    location: 'Room 101',
    roomId: room._id,
    quantity: 1,
    status: 'in_use',
  });

  const visitor = await createDoc(Visitor, {
    tenantId: tenant._id,
    visitorName: 'Rohan Mehta',
    visitorPhone: '+919822334455',
    purpose: 'Family visit',
    expectedArrival: new Date('2026-03-20T10:00:00Z'),
    status: 'expected',
  });

  const guardianUser = await createDoc(User, {
    name: 'Rajesh Sharma',
    email: 'rajesh.sharma@example.com',
    phone: '+919833445566',
    passwordHash: 'Password123!',
    role: 'guardian',
    isActive: true,
  });

  const guardian = await createDoc(Guardian, {
    userId: guardianUser._id,
    tenantId: tenant._id,
    name: 'Rajesh Sharma',
    phone: '+919833445566',
    email: 'rajesh.sharma@example.com',
    relation: 'father',
    isActive: true,
  });

  return {
    floor,
    room,
    tenantUser,
    tenant,
    invoice,
    complaint,
    payment,
    enquiry,
    electricity,
    asset,
    visitor,
    guardian,
  };
}

describe('GET /api/v1/search', () => {
  let adminToken: string;
  let tenantToken: string;
  let guardianToken: string;

  beforeEach(async () => {
    invalidateFeatureFlagCache();
    adminToken = await signAccessToken({
      sub: '507f1f77bcf86cd799439011',
      email: 'admin@test.com',
      role: 'admin',
    });
    tenantToken = await signAccessToken({
      sub: '507f1f77bcf86cd799439012',
      email: 'tenant@test.com',
      role: 'tenant',
    });
    guardianToken = await signAccessToken({
      sub: '507f1f77bcf86cd799439013',
      email: 'guardian@test.com',
      role: 'guardian',
    });
  });

  it('returns 401 for unauthenticated requests', async () => {
    const app = buildApp();
    const res = await app.request('/api/v1/search?q=101');
    expect(res.status).toBe(401);
  });

  it('returns 403 for tenant and guardian tokens', async () => {
    const app = buildApp();

    const tenantRes = await app.request('/api/v1/search?q=101', {
      headers: { Authorization: `Bearer ${tenantToken}` },
    });
    expect(tenantRes.status).toBe(403);

    const guardianRes = await app.request('/api/v1/search?q=101', {
      headers: { Authorization: `Bearer ${guardianToken}` },
    });
    expect(guardianRes.status).toBe(403);
  });

  it('returns 400 for invalid query parameters', async () => {
    const app = buildApp();
    const authHeader = { Authorization: `Bearer ${adminToken}` };

    // Missing q
    expect((await app.request('/api/v1/search', { headers: authHeader })).status).toBe(400);
    // Too short q (< 2 chars)
    expect((await app.request('/api/v1/search?q=a', { headers: authHeader })).status).toBe(400);
    // Too long q (> 100 chars)
    const longQ = 'a'.repeat(101);
    expect((await app.request(`/api/v1/search?q=${longQ}`, { headers: authHeader })).status).toBe(
      400,
    );
    // Invalid entity type
    expect(
      (await app.request('/api/v1/search?q=101&types=unknown', { headers: authHeader })).status,
    ).toBe(400);
    // Limit out of bounds
    expect(
      (await app.request('/api/v1/search?q=101&limit=25', { headers: authHeader })).status,
    ).toBe(400);
    expect(
      (await app.request('/api/v1/search?q=101&limit=0', { headers: authHeader })).status,
    ).toBe(400);
  });

  it('finds cross-entity records matching room number 101', async () => {
    await seedSearchFixtures();
    const app = buildApp();

    const res = await app.request('/api/v1/search?q=101', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);

    const body = (await res.json()) as { success: boolean; data: GlobalSearchResponse };
    expect(body.success).toBe(true);
    expect(body.data.query).toBe('101');

    const groupTypes = body.data.groups.map((g) => g.type);
    expect(groupTypes).toContain('room');
    expect(groupTypes).toContain('tenant');
    expect(groupTypes).toContain('invoice');
    expect(groupTypes).toContain('complaint');
    expect(groupTypes).toContain('electricity');
    expect(groupTypes).toContain('asset');

    const roomGroup = body.data.groups.find((g) => g.type === 'room');
    expect(roomGroup?.items[0]?.title).toBe('Room 101');
    expect(roomGroup?.items[0]?.href).toMatch(/^\/rooms\/[a-f0-9]{24}$/);

    const tenantGroup = body.data.groups.find((g) => g.type === 'tenant');
    expect(tenantGroup?.items[0]?.title).toBe('Aarav Sharma');
    expect(tenantGroup?.items[0]?.href).toMatch(/^\/tenants\/[a-f0-9]{24}$/);
  });

  it('supports narrowing results by types parameter', async () => {
    await seedSearchFixtures();
    const app = buildApp();

    const res = await app.request('/api/v1/search?q=101&types=complaint', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);

    const body = (await res.json()) as { success: boolean; data: GlobalSearchResponse };
    expect(body.data.groups).toHaveLength(1);
    expect(body.data.groups[0]?.type).toBe('complaint');
    expect(body.data.groups[0]?.items[0]?.title).toBe('WiFi outage in Room 101');
  });

  it('finds payments by UTR, enquiries by name, and visitors/guardians when enabled', async () => {
    await seedSearchFixtures();
    const app = buildApp();
    const headers = { Authorization: `Bearer ${adminToken}` };

    const payRes = await app.request('/api/v1/search?q=UTR402918&types=payment', { headers });
    const payBody = (await payRes.json()) as { data: GlobalSearchResponse };
    expect(payBody.data.groups[0]?.items[0]?.title).toContain('UTR402918273645');

    const enqRes = await app.request('/api/v1/search?q=Priya&types=enquiry', { headers });
    const enqBody = (await enqRes.json()) as { data: GlobalSearchResponse };
    expect(enqBody.data.groups[0]?.items[0]?.title).toBe('Priya Nair');

    const visRes = await app.request('/api/v1/search?q=Rohan&types=visitor', { headers });
    const visBody = (await visRes.json()) as { data: GlobalSearchResponse };
    expect(visBody.data.groups[0]?.items[0]?.title).toBe('Rohan Mehta');

    const guardRes = await app.request('/api/v1/search?q=Rajesh&types=guardian', { headers });
    const guardBody = (await guardRes.json()) as { data: GlobalSearchResponse };
    expect(guardBody.data.groups[0]?.items[0]?.title).toBe('Rajesh Sharma');
  });

  it('escapes regex metacharacters safely without crashing or over-matching', async () => {
    await seedSearchFixtures();
    const app = buildApp();

    const res = await app.request(`/api/v1/search?q=${encodeURIComponent('.*+?(101)[a-z]')}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);

    const body = (await res.json()) as { success: boolean; data: GlobalSearchResponse };
    expect(body.success).toBe(true);
    expect(body.data.totalCount).toBe(0);
  });

  it('omits disabled modules when AppConfig feature flags are off', async () => {
    await seedSearchFixtures();
    await createDoc(AppConfig, {
      pgName: 'Test PG',
      address: { line1: '123 St', city: 'City', state: 'State', pincode: '123456' },
      phone: '+919876543210',
      email: 'pg@test.com',
      roomPricing: { sharing2: 8000, sharing3: 6500, sharing4: 5000 },
      features: {
        attendanceEnabled: false,
        laundryEnabled: true,
        messFeedbackEnabled: true,
        visitorManagementEnabled: false,
        guardianPortalEnabled: false,
        noticeBoardEnabled: true,
        emergencyAlertsEnabled: true,
      },
    });
    invalidateFeatureFlagCache();

    const app = buildApp();
    const headers = { Authorization: `Bearer ${adminToken}` };

    const visRes = await app.request('/api/v1/search?q=Rohan', { headers });
    const visBody = (await visRes.json()) as { data: GlobalSearchResponse };
    expect(visBody.data.enabledTypes).not.toContain('visitor');
    expect(visBody.data.enabledTypes).not.toContain('guardian');
    expect(visBody.data.groups.find((g) => g.type === 'visitor')).toBeUndefined();

    const guardRes = await app.request('/api/v1/search?q=Rajesh&types=guardian', { headers });
    const guardBody = (await guardRes.json()) as { data: GlobalSearchResponse };
    expect(guardBody.data.groups).toHaveLength(0);
  });

  it('respects the per-entity limit parameter', async () => {
    const floor = await createDoc(Floor, {
      floorNumber: 2,
      label: 'Floor 2',
      totalRooms: 4,
      isActive: true,
    });
    for (let i = 1; i <= 4; i++) {
      await createDoc(Room, {
        roomNumber: `20${i}`,
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 8000,
        isActive: true,
        beds: [
          { bedId: 'A', isOccupied: false, tenantId: null },
          { bedId: 'B', isOccupied: false, tenantId: null },
        ],
      });
    }

    const app = buildApp();
    const res = await app.request('/api/v1/search?q=20&types=room&limit=2', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);

    const body = (await res.json()) as { data: GlobalSearchResponse };
    expect(body.data.groups[0]?.items).toHaveLength(2);
  });
});

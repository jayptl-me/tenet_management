/**
 * Unified Search API tests — covers GET /api/v1/search:
 * - Auth & role guards (401 unauthenticated, 403 tenant/guardian, 200 admin)
 * - Query validation (q >= 2 chars, limit 1..10, types allowlist)
 * - Parallel search across all 7 operational models (User+Tenant, Room, Invoice,
 *   Payment, Complaint, Enquiry, Guardian)
 * - AppConfig feature flag gating (guardianPortalEnabled)
 * - ReDoS regex escaping
 * - Sensitive field exclusion (passwordHash, ntfyTopic, documents, screenshotUrl, photos)
 * - Mongoose index creation across all 7 models
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import type { ISearchResponseData } from '@pg/types';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import { signAccessToken } from '../lib/jwt.js';
import searchRoutes from '../routes/search.js';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Complaint } from '../models/complaint.js';
import { Enquiry } from '../models/enquiry.js';
import { Guardian } from '../models/guardian.js';
import { AppConfig } from '../models/appConfig.js';

function createTestApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/search', searchRoutes);
  app.route('/', api);
  return app;
}

const app = createTestApp();

interface SearchApiBody {
  success: boolean;
  data?: ISearchResponseData;
  error?: { code: string; message: string };
}

async function searchReq(
  queryString: string,
  token?: string,
): Promise<{ status: number; body: SearchApiBody }> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await app.request(`/api/v1/search${queryString}`, { headers });
  const body = (await res.json()) as SearchApiBody;
  return { status: res.status, body };
}

describe('GET /api/v1/search', () => {
  let adminToken: string;
  let tenantToken: string;
  let guardianToken: string;
  let tenantId: string;
  let roomId: string;
  let invoiceId: string;
  let paymentId: string;
  let complaintId: string;
  let enquiryId: string;
  let guardianId: string;

  beforeEach(async () => {
    invalidateFeatureFlagCache();

    const adminUser = await User.create({
      name: 'Admin Owner',
      email: 'admin@sunrisepg.in',
      phone: '+919000000001',
      passwordHash: 'AdminPass123!',
      role: 'admin',
    });

    const tenantUser = await User.create({
      name: 'Aarav Patel',
      email: 'aarav.patel@example.com',
      phone: '+919876543210',
      passwordHash: 'TenantPass123!',
      role: 'tenant',
    });

    const guardianUser = await User.create({
      name: 'Suresh Patel',
      email: 'suresh.patel@example.com',
      phone: '+919811122233',
      passwordHash: 'GuardianPass123!',
      role: 'guardian',
    });

    adminToken = await signAccessToken({
      sub: String(adminUser._id),
      email: adminUser.email,
      role: 'admin',
    });
    tenantToken = await signAccessToken({
      sub: String(tenantUser._id),
      email: tenantUser.email,
      role: 'tenant',
    });
    guardianToken = await signAccessToken({
      sub: String(guardianUser._id),
      email: guardianUser.email,
      role: 'guardian',
    });

    const floor = await Floor.create({
      floorNumber: 2,
      label: 'Floor 2',
      totalRooms: 1,
    });

    const room = await Room.create({
      roomNumber: '204',
      floorId: floor._id,
      sharingType: 3,
      monthlyRent: 8500,
      beds: Room.generateBeds(3),
    });
    roomId = String(room._id);

    const tenant = await Tenant.create({
      userId: tenantUser._id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      depositPaid: 10000,
      monthlyRent: 8500,
      documents: {
        idType: 'aadhaar',
        idUrl: 'https://secret.example.com/kyc-aadhaar.pdf',
      },
    });
    tenantId = String(tenant._id);

    const invoice = await Invoice.create({
      invoiceNumber: 'INV-202612-014',
      tenantId: tenant._id,
      month: '2026-12',
      rentAmount: 8500,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 8500,
      status: 'overdue',
    });
    invoiceId = String(invoice._id);

    const payment = await Payment.create({
      tenantId: tenant._id,
      invoiceId: invoice._id,
      amount: 8500,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-12',
      dueDate: new Date('2026-12-05'),
      utrNumber: 'UTR9988776655',
      screenshotUrl: 'https://secret.example.com/upi-proof.png',
    });
    paymentId = String(payment._id);

    const complaint = await Complaint.create({
      tenantId: tenant._id,
      roomId: room._id,
      category: 'wifi',
      title: 'Wi-Fi router slow in Room 204',
      description: 'Connection drops during video calls every evening.',
      priority: 'high',
      status: 'open',
      photos: ['https://secret.example.com/complaint-photo.png'],
    });
    complaintId = String(complaint._id);

    const enquiry = await Enquiry.create({
      name: 'Vikram Desai',
      phone: '+919700112233',
      preferredSharing: '2',
      status: 'new',
      source: 'phone_call',
    });
    enquiryId = String(enquiry._id);

    const guardian = await Guardian.create({
      userId: guardianUser._id,
      tenantId: tenant._id,
      name: 'Suresh Patel',
      phone: '+919811122233',
      relation: 'father',
      isActive: true,
    });
    guardianId = String(guardian._id);
  });

  it('rejects unauthenticated requests with 401 and non-admin roles with 403', async () => {
    const unauth = await searchReq('?q=Aarav');
    expect(unauth.status).toBe(401);

    const asTenant = await searchReq('?q=Aarav', tenantToken);
    expect(asTenant.status).toBe(403);

    const asGuardian = await searchReq('?q=Aarav', guardianToken);
    expect(asGuardian.status).toBe(403);
  });

  it('validates query length, limit bounds, and types allowlist', async () => {
    const missing = await searchReq('', adminToken);
    expect(missing.status).toBe(400);

    const tooShort = await searchReq('?q=a', adminToken);
    expect(tooShort.status).toBe(400);

    const whitespaceShort = await searchReq('?q=%20a%20', adminToken);
    expect(whitespaceShort.status).toBe(400);

    const badLimit = await searchReq('?q=Aarav&limit=25', adminToken);
    expect(badLimit.status).toBe(400);

    const badType = await searchReq('?q=Aarav&types=unknown_entity', adminToken);
    expect(badType.status).toBe(400);
  });

  it('finds tenants by name, email, and phone (with or without spaces)', async () => {
    const byName = await searchReq('?q=Aarav', adminToken);
    expect(byName.status).toBe(200);
    const tenantGroup = byName.body.data?.groups.find((g) => g.type === 'tenants');
    expect(tenantGroup?.items).toHaveLength(1);
    expect(tenantGroup?.items[0]).toMatchObject({
      id: tenantId,
      type: 'tenants',
      title: 'Aarav Patel',
      badge: 'active',
      href: `/tenants/${tenantId}`,
    });

    const byPhone = await searchReq('?q=98765%2043210', adminToken);
    expect(byPhone.status).toBe(200);
    expect(byPhone.body.data?.groups.find((g) => g.type === 'tenants')?.items[0]?.id).toBe(
      tenantId,
    );

    const byEmail = await searchReq('?q=aarav.patel@example', adminToken);
    expect(byEmail.status).toBe(200);
    expect(byEmail.body.data?.groups.find((g) => g.type === 'tenants')?.items[0]?.id).toBe(
      tenantId,
    );
  });

  it('finds rooms, invoices, payments, complaints, enquiries, and guardians with correct hrefs', async () => {
    const roomRes = await searchReq('?q=204', adminToken);
    expect(roomRes.status).toBe(200);
    expect(roomRes.body.data?.groups.find((g) => g.type === 'rooms')?.items[0]).toMatchObject({
      id: roomId,
      type: 'rooms',
      title: 'Room 204',
      href: `/rooms/${roomId}`,
    });
    expect(roomRes.body.data?.groups.find((g) => g.type === 'complaints')?.items[0]).toMatchObject({
      id: complaintId,
      type: 'complaints',
      title: 'Wi-Fi router slow in Room 204',
      href: `/complaints/${complaintId}`,
    });

    const invRes = await searchReq('?q=INV-202612', adminToken);
    expect(invRes.status).toBe(200);
    expect(invRes.body.data?.groups.find((g) => g.type === 'invoices')?.items[0]).toMatchObject({
      id: invoiceId,
      type: 'invoices',
      title: 'INV-202612-014',
      badge: 'overdue',
      href: `/invoices/${invoiceId}`,
    });

    const payRes = await searchReq('?q=UTR9988', adminToken);
    expect(payRes.status).toBe(200);
    expect(payRes.body.data?.groups.find((g) => g.type === 'payments')?.items[0]).toMatchObject({
      id: paymentId,
      type: 'payments',
      title: 'UTR9988776655',
      badge: 'paid',
      href: `/payments/${paymentId}`,
    });

    const enqRes = await searchReq('?q=Vikram', adminToken);
    expect(enqRes.status).toBe(200);
    expect(enqRes.body.data?.groups.find((g) => g.type === 'enquiries')?.items[0]).toMatchObject({
      id: enquiryId,
      type: 'enquiries',
      title: 'Vikram Desai',
      badge: 'new',
      href: `/enquiries/${enquiryId}`,
    });

    const guardRes = await searchReq('?q=9811122233', adminToken);
    expect(guardRes.status).toBe(200);
    expect(guardRes.body.data?.groups.find((g) => g.type === 'guardians')?.items[0]).toMatchObject({
      id: guardianId,
      type: 'guardians',
      title: 'Suresh Patel',
      href: `/guardians/${guardianId}`,
    });
  });

  it('respects the types filter parameter', async () => {
    const res = await searchReq('?q=204&types=rooms', adminToken);
    expect(res.status).toBe(200);
    expect(res.body.data?.groups.map((g) => g.type)).toEqual(['rooms']);
  });

  it('excludes guardians when guardianPortalEnabled is false in AppConfig', async () => {
    await AppConfig.create({
      pgName: 'Sunrise PG',
      address: { line1: '42 MG Road', city: 'Bangalore', state: 'KA', pincode: '560001' },
      phone: '+919876543210',
      email: 'hello@sunrisepg.in',
      roomPricing: { sharing2: 9000, sharing3: 8500, sharing4: 7000 },
      features: {
        attendanceEnabled: false,
        laundryEnabled: true,
        messFeedbackEnabled: true,
        visitorManagementEnabled: true,
        guardianPortalEnabled: false,
        noticeBoardEnabled: true,
        emergencyAlertsEnabled: true,
      },
    });
    invalidateFeatureFlagCache();

    const res = await searchReq('?q=Suresh', adminToken);
    expect(res.status).toBe(200);
    expect(res.body.data?.groups.find((g) => g.type === 'guardians')).toBeUndefined();
    expect(res.body.data?.total).toBe(0);
  });

  it('escapes regex metacharacters safely without throwing or ReDoS', async () => {
    const res = await searchReq(`?q=${encodeURIComponent('([a+]+)+$*?.')}`, adminToken);
    expect(res.status).toBe(200);
    expect(res.body.data?.total).toBe(0);
  });

  it('never leaks sensitive fields in search payloads', async () => {
    const res = await searchReq('?q=Patel', adminToken);
    expect(res.status).toBe(200);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('ntfyTopic');
    expect(serialized).not.toContain('kyc-aadhaar.pdf');
    expect(serialized).not.toContain('upi-proof.png');
    expect(serialized).not.toContain('complaint-photo.png');
  });

  it('builds all Mongoose search indexes cleanly without conflicts', async () => {
    await expect(
      Promise.all([
        User.createIndexes(),
        Room.createIndexes(),
        Invoice.createIndexes(),
        Payment.createIndexes(),
        Complaint.createIndexes(),
        Enquiry.createIndexes(),
        Guardian.createIndexes(),
      ]),
    ).resolves.toBeDefined();
  });
});

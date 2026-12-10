/**
 * Leave cancel + complaint photos against shipped Hono routes.
 * Global setup afterEach wipes all collections, so fixtures seed per test.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { AppConfig } from '../models/appConfig.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { Complaint } from '../models/complaint.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import leaveRoutes from '../routes/leaves.js';
import complaintRoutes from '../routes/complaints.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<{ _id: unknown }>;
const floorCreate = Floor.create.bind(Floor) as unknown as (
  doc: AnyDoc,
) => Promise<{ _id: unknown }>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<{ _id: unknown }>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (
  doc: AnyDoc,
) => Promise<{ _id: unknown }>;
const guardianCreate = Guardian.create.bind(Guardian) as unknown as (
  doc: AnyDoc,
) => Promise<{ _id: unknown }>;
const leaveCreate = LeaveApplication.create.bind(LeaveApplication) as unknown as (
  doc: AnyDoc,
) => Promise<{ _id: unknown; status: string }>;

let app: Hono;
let tenantToken: string;
let adminToken: string;
let tenantId: string;
let roomId: string;

async function jsonReq(
  method: string,
  path: string,
  token: string,
  body?: unknown,
): Promise<{ status: number; body: Json }> {
  const res = await app.request(path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed: Json;
  try {
    parsed = text ? (JSON.parse(text) as Json) : {};
  } catch {
    parsed = { raw: text.slice(0, 200) };
  }
  return { status: res.status, body: parsed };
}

async function seedFixtures(): Promise<void> {
  await AppConfig.findOneAndUpdate(
    {},
    {
      $set: {
        features: {
          attendanceEnabled: true,
          laundryEnabled: true,
          messFeedbackEnabled: true,
          visitorManagementEnabled: true,
          guardianPortalEnabled: true,
          noticeBoardEnabled: true,
          emergencyAlertsEnabled: true,
        },
      },
    },
    { upsert: true },
  );

  const stamp = Date.now();
  const adminUser = await userCreate({
    name: 'Admin LP',
    email: `admin-lp-${stamp}@test.local`,
    phone: `+9197${String(stamp).slice(-8)}`,
    role: 'admin',
    passwordHash: 'password12345',
    isActive: true,
  });
  const tenantUser = await userCreate({
    name: 'Tenant LP',
    email: `tenant-lp-${stamp}@test.local`,
    phone: `+9198${String(stamp).slice(-8)}`,
    role: 'tenant',
    passwordHash: 'password12345',
    isActive: true,
  });

  const floor = await floorCreate({
    floorNumber: 1 + (stamp % 90),
    label: `LP Floor ${stamp}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    roomNumber: `LP${String(stamp).slice(-5)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
    isActive: true,
  });
  roomId = String(room._id);

  const tenant = await tenantCreate({
    userId: tenantUser._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date(),
    monthlyRent: 8000,
    depositPaid: 8000,
    isActive: true,
  });
  tenantId = String(tenant._id);

  adminToken = await signAccessToken({
    sub: String(adminUser._id),
    role: 'admin',
    email: `admin-lp-${stamp}@test.local`,
  });
  tenantToken = await signAccessToken({
    sub: String(tenantUser._id),
    role: 'tenant',
    email: `tenant-lp-${stamp}@test.local`,
    tenantId,
  });
}

describe('Leave cancel + complaint photos (shipped routes)', () => {
  beforeAll(() => {
    app = new Hono();
    app.onError(globalErrorHandler);
    const api = new Hono().basePath('/api/v1');
    api.route('/leaves', leaveRoutes);
    api.route('/complaints', complaintRoutes);
    app.route('/', api);
  });

  beforeEach(async () => {
    await seedFixtures();
  });

  it('tenant cancels own pending leave via POST /leaves/:id/cancel', async () => {
    const leave = await leaveCreate({
      tenantId,
      fromDate: '2026-08-01',
      toDate: '2026-08-03',
      reason: 'Family visit',
      status: 'pending',
    });

    const res = await jsonReq(
      'POST',
      `/api/v1/leaves/${String(leave._id)}/cancel`,
      tenantToken,
      {},
    );
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const data = res.body.data as Json;
    expect(data.status).toBe('cancelled');

    const doc = await LeaveApplication.findById(leave._id).lean();
    expect(doc?.status).toBe('cancelled');
  });

  it('rejects cancel of non-pending leave with LEAVE_NOT_PENDING', async () => {
    const leave = await leaveCreate({
      tenantId,
      fromDate: '2026-08-10',
      toDate: '2026-08-12',
      reason: 'Already approved',
      status: 'approved',
    });

    const res = await jsonReq(
      'POST',
      `/api/v1/leaves/${String(leave._id)}/cancel`,
      tenantToken,
      {},
    );
    expect(res.status).toBe(400);
    expect((res.body.error as Json)?.code).toBe('LEAVE_NOT_PENDING');
  });

  it('rejects tenant POST /leaves for another tenant with 403 without disclosing overlapping leave dates', async () => {
    const stamp = Date.now() + 1;
    const otherUser = await userCreate({
      name: 'Other Tenant',
      email: `other-tenant-${stamp}@test.local`,
      phone: `+9196${String(stamp).slice(-8)}`,
      role: 'tenant',
      passwordHash: 'password12345',
      isActive: true,
    });
    const otherTenant = await tenantCreate({
      userId: otherUser._id,
      roomId,
      bedId: 'B',
      moveInDate: new Date(),
      monthlyRent: 8000,
      depositPaid: 8000,
      isActive: true,
    });
    const otherTenantId = String(otherTenant._id);

    await leaveCreate({
      tenantId: otherTenantId,
      fromDate: '2026-09-05',
      toDate: '2026-09-10',
      reason: 'Private trip',
      status: 'approved',
    });

    const res = await jsonReq('POST', '/api/v1/leaves', tenantToken, {
      tenantId: otherTenantId,
      fromDate: '2026-09-06',
      toDate: '2026-09-08',
      reason: 'Attempting cross-tenant overlap probe',
    });
    expect(res.status).toBe(403);
    const error = res.body.error as Json;
    expect(error?.code).toBe('FORBIDDEN');
    expect(String(error?.message ?? '')).not.toContain('2026-09-05');
    expect(String(error?.message ?? '')).not.toContain('2026-09-10');
    expect(String(error?.message ?? '')).not.toContain('approved');
  });

  it('handles inactive tenant POST /leaves cleanly (403 for other tenantId, 400 TENANT_INACTIVE for own)', async () => {
    const stamp = Date.now() + 2;
    const inactiveUser = await userCreate({
      name: 'Inactive Tenant',
      email: `inactive-tenant-${stamp}@test.local`,
      phone: `+9195${String(stamp).slice(-8)}`,
      role: 'tenant',
      passwordHash: 'password12345',
      isActive: true,
    });
    const inactiveTenant = await tenantCreate({
      userId: inactiveUser._id,
      roomId,
      bedId: 'B',
      moveInDate: new Date(),
      monthlyRent: 8000,
      depositPaid: 8000,
      isActive: false,
    });
    const inactiveTenantId = String(inactiveTenant._id);
    const inactiveToken = await signAccessToken({
      sub: String(inactiveUser._id),
      role: 'tenant',
      email: `inactive-tenant-${stamp}@test.local`,
      tenantId: inactiveTenantId,
    });

    const crossRes = await jsonReq('POST', '/api/v1/leaves', inactiveToken, {
      tenantId,
      fromDate: '2026-09-12',
      toDate: '2026-09-14',
      reason: 'Cross-tenant request',
    });
    expect(crossRes.status).toBe(403);
    expect((crossRes.body.error as Json)?.code).toBe('FORBIDDEN');

    const ownRes = await jsonReq('POST', '/api/v1/leaves', inactiveToken, {
      tenantId: inactiveTenantId,
      fromDate: '2026-09-12',
      toDate: '2026-09-14',
      reason: 'Own inactive request',
    });
    expect(ownRes.status).toBe(400);
    expect((ownRes.body.error as Json)?.message).toBe('Tenant is not active');
  });

  it('rejects deactivated guardian on GET /leaves/:id with 403 while allowing active guardian', async () => {
    const leave = await leaveCreate({
      tenantId,
      fromDate: '2026-09-15',
      toDate: '2026-09-17',
      reason: 'Medical appointment',
      status: 'pending',
    });

    const stamp = Date.now() + 3;
    const inactiveGuardianUser = await userCreate({
      name: 'Former Guardian',
      email: `inactive-guardian-${stamp}@test.local`,
      phone: `+9194${String(stamp).slice(-8)}`,
      role: 'guardian',
      passwordHash: 'password12345',
      isActive: true,
    });
    await guardianCreate({
      userId: inactiveGuardianUser._id,
      tenantId,
      name: 'Former Guardian',
      phone: `+9194${String(stamp).slice(-8)}`,
      relation: 'father',
      isActive: false,
    });
    const inactiveGuardianToken = await signAccessToken({
      sub: String(inactiveGuardianUser._id),
      role: 'guardian',
      email: `inactive-guardian-${stamp}@test.local`,
    });

    const denied = await jsonReq(
      'GET',
      `/api/v1/leaves/${String(leave._id)}`,
      inactiveGuardianToken,
    );
    expect(denied.status).toBe(403);
    expect((denied.body.error as Json)?.code).toBe('FORBIDDEN');

    const activeStamp = stamp + 1;
    const activeGuardianUser = await userCreate({
      name: 'Active Guardian',
      email: `active-guardian-${activeStamp}@test.local`,
      phone: `+9193${String(activeStamp).slice(-8)}`,
      role: 'guardian',
      passwordHash: 'password12345',
      isActive: true,
    });
    await guardianCreate({
      userId: activeGuardianUser._id,
      tenantId,
      name: 'Active Guardian',
      phone: `+9193${String(activeStamp).slice(-8)}`,
      relation: 'mother',
      isActive: true,
    });
    const activeGuardianToken = await signAccessToken({
      sub: String(activeGuardianUser._id),
      role: 'guardian',
      email: `active-guardian-${activeStamp}@test.local`,
    });

    const allowed = await jsonReq(
      'GET',
      `/api/v1/leaves/${String(leave._id)}`,
      activeGuardianToken,
    );
    expect(allowed.status).toBe(200);
    expect(allowed.body.success).toBe(true);
  });

  it('rejects non-owner POST /leaves/:id/cancel on non-pending leave with 403 instead of 400', async () => {
    const leave = await leaveCreate({
      tenantId,
      fromDate: '2026-09-20',
      toDate: '2026-09-22',
      reason: 'Approved leave',
      status: 'approved',
    });

    const stamp = Date.now() + 5;
    const otherUser = await userCreate({
      name: 'Non Owner Tenant',
      email: `non-owner-${stamp}@test.local`,
      phone: `+9192${String(stamp).slice(-8)}`,
      role: 'tenant',
      passwordHash: 'password12345',
      isActive: true,
    });
    const otherTenant = await tenantCreate({
      userId: otherUser._id,
      roomId,
      bedId: 'B',
      moveInDate: new Date(),
      monthlyRent: 8000,
      depositPaid: 8000,
      isActive: true,
    });
    const otherTenantToken = await signAccessToken({
      sub: String(otherUser._id),
      role: 'tenant',
      email: `non-owner-${stamp}@test.local`,
      tenantId: String(otherTenant._id),
    });

    const tenantRes = await jsonReq(
      'POST',
      `/api/v1/leaves/${String(leave._id)}/cancel`,
      otherTenantToken,
      {},
    );
    expect(tenantRes.status).toBe(403);
    expect((tenantRes.body.error as Json)?.code).toBe('FORBIDDEN');

    const guardianUser = await userCreate({
      name: 'Guardian Cancel Attempt',
      email: `guardian-cancel-${stamp}@test.local`,
      phone: `+9191${String(stamp).slice(-8)}`,
      role: 'guardian',
      passwordHash: 'password12345',
      isActive: true,
    });
    const guardianToken = await signAccessToken({
      sub: String(guardianUser._id),
      role: 'guardian',
      email: `guardian-cancel-${stamp}@test.local`,
    });

    const guardianRes = await jsonReq(
      'POST',
      `/api/v1/leaves/${String(leave._id)}/cancel`,
      guardianToken,
      {},
    );
    expect(guardianRes.status).toBe(403);
    expect((guardianRes.body.error as Json)?.code).toBe('FORBIDDEN');
  });

  it('creates complaint with photo URLs and appends more via POST /photos', async () => {
    const create = await jsonReq('POST', '/api/v1/complaints', tenantToken, {
      roomId,
      category: 'wifi',
      title: 'Router offline in room',
      description: 'No connectivity since morning hours today.',
      priority: 'high',
      photos: ['https://cdn.example.com/c1.jpg'],
    });
    expect(create.status).toBe(201);
    const created = create.body.data as Json;
    expect(Array.isArray(created.photos)).toBe(true);
    expect((created.photos as string[])[0]).toBe('https://cdn.example.com/c1.jpg');

    const id = String(created._id ?? created.id);
    const append = await jsonReq('POST', `/api/v1/complaints/${id}/photos`, tenantToken, {
      photos: ['https://cdn.example.com/c2.jpg'],
    });
    expect(append.status).toBe(200);
    const updated = append.body.data as Json;
    expect((updated.photos as string[]).length).toBe(2);
  });

  it('rejects invalid photo URL on create', async () => {
    const create = await jsonReq('POST', '/api/v1/complaints', tenantToken, {
      roomId,
      category: 'wifi',
      title: 'Bad photo url case',
      description: 'Should fail validation for photos field.',
      priority: 'low',
      photos: ['not-a-url'],
    });
    expect(create.status).toBe(400);
  });

  /**
   * Client path: admin kanban uses PUT /complaints/:id/status (complaints/page.tsx).
   * Resolve then reopen must clear resolvedAt (shared complaintStatusPatch).
   */
  it('kanban PUT /:id/status resolve then reopen clears resolvedAt', async () => {
    const create = await jsonReq('POST', '/api/v1/complaints', tenantToken, {
      roomId,
      category: 'water',
      title: 'Low water pressure test',
      description: 'Pressure dropped during morning hours for testing.',
      priority: 'medium',
    });
    expect(create.status).toBe(201);
    const id = String((create.body.data as Json)._id ?? (create.body.data as Json).id);

    const resolve = await jsonReq('PUT', `/api/v1/complaints/${id}/status`, adminToken, {
      status: 'resolved',
      adminNotes: 'Fixed valve',
    });
    expect(resolve.status).toBe(200);
    const resolved = resolve.body.data as Json;
    expect(resolved.status).toBe('resolved');
    expect(resolved.resolvedAt).toBeTruthy();

    const reopen = await jsonReq('PUT', `/api/v1/complaints/${id}/status`, adminToken, {
      status: 'open',
    });
    expect(reopen.status).toBe(200);
    const reopened = reopen.body.data as Json;
    expect(reopened.status).toBe('open');
    expect(reopened.resolvedAt).toBeNull();

    const db = await Complaint.findById(id).lean();
    expect(db?.status).toBe('open');
    expect(db?.resolvedAt ?? null).toBeNull();
  });
});

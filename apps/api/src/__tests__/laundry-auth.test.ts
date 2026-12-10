/**
 * Laundry slots authorization regression tests.
 * Validates:
 * 1. Tenant A can read their own slot via GET /api/v1/laundry-slots/:id and list only their own slots.
 * 2. Tenant B receives 403 FORBIDDEN when trying to read Tenant A's slot (IDOR blocked).
 * 3. Tenant user without a Tenant profile receives 403 FORBIDDEN on GET /:id (no null dereference).
 * 4. Admin can read any slot, list all slots, and book a slot for a tenant.
 * 5. Tenant can book their own slot and cannot spoof another tenant's ID.
 * 6. Guardian receives 403 FORBIDDEN on GET /, GET /:id, and POST /.
 */
import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { AppConfig } from '../models/appConfig.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { LaundrySlot } from '../models/laundrySlot.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import laundryRoutes from '../routes/laundry.js';

type AnyDoc = Record<string, unknown>;
type Json = Record<string, unknown>;

const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const configCreate = AppConfig.create.bind(AppConfig) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const slotCreate = LaundrySlot.create.bind(LaundrySlot) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/laundry-slots', laundryRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

describe('Laundry Slots Authorization Checks', () => {
  let phoneCounter = 10000000;
  function nextPhone() {
    phoneCounter += 1;
    return `+9198${phoneCounter}`;
  }

  async function setupEnvironment() {
    invalidateFeatureFlagCache();
    await AppConfig.deleteMany({});
    await configCreate({
      pgName: 'Test PG Laundry Auth',
      address: { line1: '1 Test Rd', city: 'Bangalore', state: 'KA', pincode: '560001' },
      phone: '+919876543210',
      email: 'test@example.com',
      roomPricing: { sharing2: 8000, sharing3: 6500, sharing4: 5000 },
      features: { laundryEnabled: true },
    });

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const admin = await userCreate({
      name: 'Admin User',
      email: `admin-${suffix}@test.com`,
      phone: nextPhone(),
      passwordHash: 'hash',
      role: 'admin',
      isActive: true,
    });
    const adminToken = await signAccessToken({ sub: String(admin._id), role: 'admin' });

    const floor = await floorCreate({
      floorNumber: 1,
      label: '1st Floor',
      totalRooms: 10,
    });

    const room = await roomCreate({
      floorId: floor._id,
      roomNumber: `L${Date.now().toString().slice(-4)}`,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    });

    const fullRoom = await Room.findById(room._id as string);
    if (!fullRoom) throw new Error('Room seed failed');

    const tenantAUser = await userCreate({
      name: 'Tenant Alpha',
      email: `tenant-a-${suffix}@test.com`,
      phone: nextPhone(),
      passwordHash: 'hash',
      role: 'tenant',
      isActive: true,
    });
    const tenantA = await tenantCreate({
      userId: tenantAUser._id,
      roomId: fullRoom._id,
      bedId: fullRoom.beds[0].bedId,
      moveInDate: new Date(),
      status: 'active',
      monthlyRent: 8000,
      depositAmount: 16000,
    });
    const tokenA = await signAccessToken({ sub: String(tenantAUser._id), role: 'tenant' });

    const tenantBUser = await userCreate({
      name: 'Tenant Beta',
      email: `tenant-b-${suffix}@test.com`,
      phone: nextPhone(),
      passwordHash: 'hash',
      role: 'tenant',
      isActive: true,
    });
    const tenantB = await tenantCreate({
      userId: tenantBUser._id,
      roomId: fullRoom._id,
      bedId: fullRoom.beds[1].bedId,
      moveInDate: new Date(),
      status: 'active',
      monthlyRent: 8000,
      depositAmount: 16000,
    });
    const tokenB = await signAccessToken({ sub: String(tenantBUser._id), role: 'tenant' });

    const orphanTenantUser = await userCreate({
      name: 'Orphan Tenant',
      email: `tenant-orphan-${suffix}@test.com`,
      phone: nextPhone(),
      passwordHash: 'hash',
      role: 'tenant',
      isActive: true,
    });
    const orphanTenantToken = await signAccessToken({
      sub: String(orphanTenantUser._id),
      role: 'tenant',
    });

    const guardianUser = await userCreate({
      name: 'Guardian User',
      email: `guardian-${suffix}@test.com`,
      phone: nextPhone(),
      passwordHash: 'hash',
      role: 'guardian',
      isActive: true,
    });
    const guardianToken = await signAccessToken({
      sub: String(guardianUser._id),
      role: 'guardian',
    });

    const slotA = await slotCreate({
      tenantId: tenantA._id,
      slotDate: '2099-05-01',
      slotTime: '09:00-10:00',
      items: 4,
      status: 'booked',
    });

    const slotB = await slotCreate({
      tenantId: tenantB._id,
      slotDate: '2099-05-01',
      slotTime: '10:00-11:00',
      items: 3,
      status: 'booked',
    });

    return {
      adminToken,
      tenantA,
      tokenA,
      tenantB,
      tokenB,
      orphanTenantToken,
      guardianToken,
      slotA,
      slotB,
    };
  }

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
    const parsed = (await res.json()) as Json;
    return { status: res.status, body: parsed };
  }

  it('allows Tenant A to read own slot via GET /:id and blocks Tenant B with 403', async () => {
    const { tokenA, tokenB, slotA } = await setupEnvironment();
    const slotAId = String(slotA._id);

    const ownRes = await jsonReq('GET', `/api/v1/laundry-slots/${slotAId}`, tokenA);
    expect(ownRes.status).toBe(200);
    expect(ownRes.body.success).toBe(true);
    expect((ownRes.body.data as Json)._id).toBe(slotAId);

    const idorRes = await jsonReq('GET', `/api/v1/laundry-slots/${slotAId}`, tokenB);
    expect(idorRes.status).toBe(403);
    expect(idorRes.body.success).toBe(false);
    expect((idorRes.body.error as Json)?.code).toBe('FORBIDDEN');
  });

  it('returns 403 FORBIDDEN on GET /:id for a tenant user with no Tenant profile', async () => {
    const { orphanTenantToken, slotA } = await setupEnvironment();
    const slotAId = String(slotA._id);

    const res = await jsonReq('GET', `/api/v1/laundry-slots/${slotAId}`, orphanTenantToken);
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect((res.body.error as Json)?.code).toBe('FORBIDDEN');
  });

  it('allows Admin to read any slot and list all slots, while Tenant lists only own slots', async () => {
    const { adminToken, tokenA, slotA, slotB } = await setupEnvironment();

    const adminDetail = await jsonReq(
      'GET',
      `/api/v1/laundry-slots/${String(slotA._id)}`,
      adminToken,
    );
    expect(adminDetail.status).toBe(200);
    expect((adminDetail.body.data as Json)._id).toBe(String(slotA._id));

    const adminList = await jsonReq('GET', '/api/v1/laundry-slots', adminToken);
    expect(adminList.status).toBe(200);
    const adminSlots = adminList.body.data as Json[];
    expect(adminSlots.map((s) => s._id)).toEqual(
      expect.arrayContaining([String(slotA._id), String(slotB._id)]),
    );

    const tenantList = await jsonReq('GET', '/api/v1/laundry-slots', tokenA);
    expect(tenantList.status).toBe(200);
    const tenantSlots = tenantList.body.data as Json[];
    expect(tenantSlots).toHaveLength(1);
    expect(tenantSlots[0]?._id).toBe(String(slotA._id));
  });

  it('blocks Guardian with 403 FORBIDDEN on GET /, GET /:id, and POST /', async () => {
    const { guardianToken, tenantA, slotA } = await setupEnvironment();
    const slotAId = String(slotA._id);

    const listRes = await jsonReq('GET', '/api/v1/laundry-slots', guardianToken);
    expect(listRes.status).toBe(403);
    expect((listRes.body.error as Json)?.code).toBe('FORBIDDEN');

    const detailRes = await jsonReq('GET', `/api/v1/laundry-slots/${slotAId}`, guardianToken);
    expect(detailRes.status).toBe(403);
    expect((detailRes.body.error as Json)?.code).toBe('FORBIDDEN');

    const createRes = await jsonReq('POST', '/api/v1/laundry-slots', guardianToken, {
      tenantId: String(tenantA._id),
      slotDate: '2099-05-02',
      slotTime: '10:00-11:00',
    });
    expect(createRes.status).toBe(403);
    expect((createRes.body.error as Json)?.code).toBe('FORBIDDEN');
  });

  it('allows Tenant to book own slot (forcing own tenantId) and Admin to book for a tenant', async () => {
    const { adminToken, tokenA, tenantA, tenantB } = await setupEnvironment();

    const tenantBook = await jsonReq('POST', '/api/v1/laundry-slots', tokenA, {
      tenantId: String(tenantB._id),
      slotDate: '2099-05-03',
      slotTime: '11:00-12:00',
      items: 2,
    });
    expect(tenantBook.status).toBe(201);
    const tenantBookedData = tenantBook.body.data as Json;
    expect((tenantBookedData.tenant as Json)?._id).toBe(String(tenantA._id));

    const adminBook = await jsonReq('POST', '/api/v1/laundry-slots', adminToken, {
      tenantId: String(tenantB._id),
      slotDate: '2099-05-03',
      slotTime: '12:00-13:00',
      items: 5,
    });
    expect(adminBook.status).toBe(201);
    const adminBookedData = adminBook.body.data as Json;
    expect((adminBookedData.tenant as Json)?._id).toBe(String(tenantB._id));
  });
});

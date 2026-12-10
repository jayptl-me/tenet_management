/**
 * Access-control tests for room and floor read endpoints.
 *
 * Verifies that:
 * - Building-wide endpoints (GET /rooms, GET /rooms/available,
 *   GET /floors/overview, GET /floors/:id/rooms) require admin role.
 * - GET /rooms/:id allows admin (full access), tenant (own active room only),
 *   and guardian (linked active ward's room only), returning 403 otherwise.
 * - Non-admin responses from GET /rooms/:id omit other residents' tenantId
 *   values from the beds array while preserving room details and tenantName.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { Complaint } from '../models/complaint.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import floorRoutes from '../routes/floors.js';
import roomRoutes from '../routes/rooms.js';

type Json = Record<string, unknown>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/floors', floorRoutes);
  api.route('/rooms', roomRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

async function getReq(
  path: string,
  token: string,
): Promise<{ status: number; json: Json; text: string }> {
  const res = await app.request(path, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const text = await res.text();
  let json: Json = {};
  try {
    json = JSON.parse(text) as Json;
  } catch {
    json = { parseError: true };
  }
  return { status: res.status, json, text };
}

describe('Room and Floor Read Access Control', () => {
  let adminToken: string;
  let tenantAToken: string;
  let guardianAToken: string;
  let inactiveTenantToken: string;
  let guardianOfInactiveToken: string;

  let floorId: string;
  let room1Id: string;
  let room2Id: string;
  let tenantAId: string;
  let tenantBId: string;
  let roommateCId: string;

  const CANARY_OTHER_TENANT_NAME = 'CANARY_OTHER_TENANT_NAME';

  beforeEach(async () => {
    const adminUser = await User.create({
      name: 'Admin User',
      email: 'admin@example.com',
      phone: '+919876543210',
      passwordHash: 'hashed-password-placeholder',
      role: 'admin',
      isActive: true,
    });
    const tenantAUser = await User.create({
      name: 'Tenant Alpha',
      email: 'tenant-a@example.com',
      phone: '+919876543211',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
      isActive: true,
    });
    const tenantBUser = await User.create({
      name: CANARY_OTHER_TENANT_NAME,
      email: 'tenant-b@example.com',
      phone: '+919876543212',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
      isActive: true,
    });
    const roommateCUser = await User.create({
      name: 'Roommate Charlie',
      email: 'roommate-c@example.com',
      phone: '+919876543213',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
      isActive: true,
    });
    const guardianAUser = await User.create({
      name: 'Guardian Alpha',
      email: 'guardian-a@example.com',
      phone: '+919876543214',
      passwordHash: 'hashed-password-placeholder',
      role: 'guardian',
      isActive: true,
    });
    const inactiveTenantUser = await User.create({
      name: 'Former Tenant',
      email: 'former@example.com',
      phone: '+919876543215',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
      isActive: true,
    });
    const guardianOfInactiveUser = await User.create({
      name: 'Former Guardian',
      email: 'former-guardian@example.com',
      phone: '+919876543216',
      passwordHash: 'hashed-password-placeholder',
      role: 'guardian',
      isActive: true,
    });

    const floor = await Floor.create({
      floorNumber: 1,
      label: 'First Floor',
      totalRooms: 2,
    });
    floorId = String(floor._id);

    const roomCreate = Room.create.bind(Room) as unknown as (
      doc: Record<string, unknown>,
    ) => Promise<{ _id: unknown }>;

    const room1 = await roomCreate({
      roomNumber: '101',
      floorId: floor._id,
      sharingType: 3,
      monthlyRent: 10000,
      isActive: true,
      beds: Room.generateBeds(3),
      roomAmenities: [{ amenityKey: 'ac', status: 'operational' }],
    });
    room1Id = String(room1._id);

    const room2 = await roomCreate({
      roomNumber: '102',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 12000,
      isActive: true,
      beds: Room.generateBeds(2),
    });
    room2Id = String(room2._id);

    const tenantA = await Tenant.create({
      userId: tenantAUser._id,
      roomId: room1._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 10000,
      isActive: true,
    });
    tenantAId = String(tenantA._id);

    const roommateC = await Tenant.create({
      userId: roommateCUser._id,
      roomId: room1._id,
      bedId: 'B',
      moveInDate: new Date('2026-01-02'),
      monthlyRent: 10000,
      isActive: true,
    });
    roommateCId = String(roommateC._id);

    const tenantB = await Tenant.create({
      userId: tenantBUser._id,
      roomId: room2._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-03'),
      monthlyRent: 12000,
      isActive: true,
    });
    tenantBId = String(tenantB._id);

    const inactiveTenant = await Tenant.create({
      userId: inactiveTenantUser._id,
      roomId: room1._id,
      bedId: 'C',
      moveInDate: new Date('2025-01-01'),
      moveOutDate: new Date('2025-12-31'),
      monthlyRent: 10000,
      isActive: false,
    });

    await Room.findByIdAndUpdate(room1._id, {
      beds: [
        { bedId: 'A', isOccupied: true, tenantId: tenantA._id },
        { bedId: 'B', isOccupied: true, tenantId: roommateC._id },
        { bedId: 'C', isOccupied: false, tenantId: null },
      ],
      occupancyCount: 2,
    });

    await Room.findByIdAndUpdate(room2._id, {
      beds: [
        { bedId: 'A', isOccupied: true, tenantId: tenantB._id },
        { bedId: 'B', isOccupied: false, tenantId: null },
      ],
      occupancyCount: 1,
    });

    await Guardian.create({
      userId: guardianAUser._id,
      tenantId: tenantA._id,
      name: 'Guardian Alpha',
      phone: '+919876543214',
      relation: 'father',
      isActive: true,
    });

    await Guardian.create({
      userId: guardianOfInactiveUser._id,
      tenantId: inactiveTenant._id,
      name: 'Former Guardian',
      phone: '+919876543216',
      relation: 'mother',
      isActive: true,
    });

    await Complaint.create({
      tenantId: tenantB._id,
      roomId: room2._id,
      category: 'electricity',
      title: 'Fan issue',
      description: 'Ceiling fan not working',
      status: 'open',
      priority: 'medium',
    });

    adminToken = await signAccessToken({
      sub: String(adminUser._id),
      role: 'admin',
      email: adminUser.email,
    });
    tenantAToken = await signAccessToken({
      sub: String(tenantAUser._id),
      role: 'tenant',
      email: tenantAUser.email,
    });
    guardianAToken = await signAccessToken({
      sub: String(guardianAUser._id),
      role: 'guardian',
      email: guardianAUser.email,
    });
    inactiveTenantToken = await signAccessToken({
      sub: String(inactiveTenantUser._id),
      role: 'tenant',
      email: inactiveTenantUser.email,
    });
    guardianOfInactiveToken = await signAccessToken({
      sub: String(guardianOfInactiveUser._id),
      role: 'guardian',
      email: guardianOfInactiveUser.email,
    });
  });

  it('allows admin full access to all five room and floor read endpoints', async () => {
    const roomsRes = await getReq('/api/v1/rooms', adminToken);
    expect(roomsRes.status).toBe(200);
    expect(roomsRes.text).toContain(CANARY_OTHER_TENANT_NAME);
    expect(roomsRes.text).toContain(tenantBId);
    expect((roomsRes.json.meta as { stats: { potentialRent: number } }).stats.potentialRent).toBe(
      22000,
    );

    const availableRes = await getReq('/api/v1/rooms/available', adminToken);
    expect(availableRes.status).toBe(200);
    expect(Array.isArray(availableRes.json.data)).toBe(true);
    expect((availableRes.json.data as unknown[]).length).toBe(2);

    const overviewRes = await getReq('/api/v1/floors/overview', adminToken);
    expect(overviewRes.status).toBe(200);
    const overviewFloors = overviewRes.json.data as Array<{
      stats: { potentialRent: number; services: { openComplaints: number } };
    }>;
    expect(overviewFloors[0]?.stats.potentialRent).toBe(22000);
    expect(overviewFloors[0]?.stats.services.openComplaints).toBe(1);

    const floorRoomsRes = await getReq(`/api/v1/floors/${floorId}/rooms`, adminToken);
    expect(floorRoomsRes.status).toBe(200);
    expect(floorRoomsRes.text).toContain(CANARY_OTHER_TENANT_NAME);

    const room1Res = await getReq(`/api/v1/rooms/${room1Id}`, adminToken);
    expect(room1Res.status).toBe(200);
    const adminBeds = (room1Res.json.data as { beds: Array<Record<string, unknown>> }).beds;
    expect(adminBeds.find((b) => b.bedId === 'A')?.tenantId).toBe(tenantAId);
    expect(adminBeds.find((b) => b.bedId === 'B')?.tenantId).toBe(roommateCId);
    expect(adminBeds.find((b) => b.bedId === 'B')?.tenantName).toBe('Roommate Charlie');
  });

  it('returns HTTP 403 for tenant on all building-wide endpoints and other rooms', async () => {
    const checks = [
      '/api/v1/rooms',
      `/api/v1/rooms/${room2Id}`,
      '/api/v1/rooms/available',
      '/api/v1/floors/overview',
      `/api/v1/floors/${floorId}/rooms`,
    ];

    for (const path of checks) {
      const res = await getReq(path, tenantAToken);
      expect(res.status, `Expected 403 for tenant on ${path}`).toBe(403);
      expect((res.json.error as { code?: string })?.code).toBe('FORBIDDEN');
      expect(res.text).not.toContain(CANARY_OTHER_TENANT_NAME);
      expect(res.text).not.toContain(tenantBId);
      expect(res.text).not.toContain('potentialRent');
      expect(res.text).not.toContain('openComplaints');
    }
  });

  it('returns HTTP 403 for guardian on all building-wide endpoints and unlinked rooms', async () => {
    const checks = [
      '/api/v1/rooms',
      `/api/v1/rooms/${room2Id}`,
      '/api/v1/rooms/available',
      '/api/v1/floors/overview',
      `/api/v1/floors/${floorId}/rooms`,
    ];

    for (const path of checks) {
      const res = await getReq(path, guardianAToken);
      expect(res.status, `Expected 403 for guardian on ${path}`).toBe(403);
      expect((res.json.error as { code?: string })?.code).toBe('FORBIDDEN');
      expect(res.text).not.toContain(CANARY_OTHER_TENANT_NAME);
      expect(res.text).not.toContain(tenantBId);
      expect(res.text).not.toContain('potentialRent');
      expect(res.text).not.toContain('openComplaints');
    }
  });

  it('allows tenant to read own room while omitting other residents tenantId values', async () => {
    const res = await getReq(`/api/v1/rooms/${room1Id}`, tenantAToken);
    expect(res.status).toBe(200);
    expect(res.text).not.toContain(roommateCId);
    expect(res.text).not.toContain(tenantBId);
    expect(res.text).not.toContain(CANARY_OTHER_TENANT_NAME);

    const room = res.json.data as {
      floorId: string;
      roomNumber: string;
      roomAmenities: Array<{ amenityKey: string; status: string }>;
      beds: Array<Record<string, unknown>>;
    };
    expect(room.roomNumber).toBe('101');
    expect(String(room.floorId)).toBe(floorId);
    expect(room.roomAmenities).toEqual([{ amenityKey: 'ac', status: 'operational' }]);

    const bedA = room.beds.find((b) => b.bedId === 'A');
    const bedB = room.beds.find((b) => b.bedId === 'B');
    const bedC = room.beds.find((b) => b.bedId === 'C');

    expect(bedA?.tenantId).toBe(tenantAId);
    expect(bedA?.tenantName).toBe('Tenant Alpha');
    expect(bedB?.tenantId).toBeUndefined();
    expect('tenantId' in (bedB ?? {})).toBe(false);
    expect(bedB?.tenantName).toBe('Roommate Charlie');
    expect(bedC?.isOccupied).toBe(false);
    expect('tenantId' in (bedC ?? {})).toBe(false);
  });

  it('allows guardian to read linked ward room while omitting other residents tenantId values', async () => {
    const res = await getReq(`/api/v1/rooms/${room1Id}`, guardianAToken);
    expect(res.status).toBe(200);
    expect(res.text).not.toContain(roommateCId);

    const room = res.json.data as { beds: Array<Record<string, unknown>> };
    const bedA = room.beds.find((b) => b.bedId === 'A');
    const bedB = room.beds.find((b) => b.bedId === 'B');

    expect(bedA?.tenantId).toBe(tenantAId);
    expect(bedB?.tenantId).toBeUndefined();
    expect('tenantId' in (bedB ?? {})).toBe(false);
    expect(bedB?.tenantName).toBe('Roommate Charlie');
  });

  it('denies inactive tenants and guardians of inactive tenants from reading former room', async () => {
    const inactiveRes = await getReq(`/api/v1/rooms/${room1Id}`, inactiveTenantToken);
    expect(inactiveRes.status).toBe(403);
    expect((inactiveRes.json.error as { code?: string })?.code).toBe('FORBIDDEN');

    const formerGuardianRes = await getReq(`/api/v1/rooms/${room1Id}`, guardianOfInactiveToken);
    expect(formerGuardianRes.status).toBe(403);
    expect((formerGuardianRes.json.error as { code?: string })?.code).toBe('FORBIDDEN');
  });
});

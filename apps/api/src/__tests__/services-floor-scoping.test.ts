import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { Complaint } from '../models/complaint.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import serviceRoutes from '../routes/services.js';

type Json = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/services', serviceRoutes);
app.route('/', api);

async function req(method: string, path: string, token: string) {
  const res = await app.request(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  return { status: res.status, json: (await res.json()) as Json };
}

async function tokenFor(
  user: { _id: unknown; email?: string },
  role: 'admin' | 'tenant' | 'guardian',
) {
  return signAccessToken({
    sub: String(user._id),
    role,
    email: user.email ?? `${role}@example.invalid`,
  });
}

async function seedServicesScenario() {
  const n = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const adminEmail = `admin-marker-${n}@example.invalid`;

  const [floor1, floor2] = await Promise.all([
    Floor.create({ floorNumber: 101 + Number(n.slice(-3)), label: `Floor 1 ${n}`, totalRooms: 1 }),
    Floor.create({ floorNumber: 201 + Number(n.slice(-3)), label: `Floor 2 ${n}`, totalRooms: 1 }),
  ]);

  const [room1, room2] = await Promise.all([
    Room.create({
      roomNumber: `S1-${n.slice(-4)}`,
      floorId: floor1._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    }),
    Room.create({
      roomNumber: `S2-${n.slice(-4)}`,
      floorId: floor2._id,
      sharingType: 2,
      monthlyRent: 8500,
      beds: Room.generateBeds(2),
    }),
  ]);

  const [adminUser, tenant1User, tenantUnassignedUser, guardianUser] = await Promise.all([
    User.create({
      name: 'PG Admin',
      email: adminEmail,
      phone: `+9100${'10'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'x',
      role: 'admin',
    }),
    User.create({
      name: 'Floor One Resident',
      email: `t1-${n}@example.invalid`,
      phone: `+9100${'11'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'x',
      role: 'tenant',
    }),
    User.create({
      name: 'Unassigned Resident',
      email: `tu-${n}@example.invalid`,
      phone: `+9100${'12'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'x',
      role: 'tenant',
    }),
    User.create({
      name: 'Guardian One',
      email: `g1-${n}@example.invalid`,
      phone: `+9100${'13'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'x',
      role: 'guardian',
    }),
  ]);

  const tenant1 = await Tenant.create({
    userId: tenant1User._id,
    roomId: room1._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 8000,
    isActive: true,
  });

  // Active tenant pointing to a non-existent roomId (edge case: no valid room/floor)
  await Tenant.create({
    userId: tenantUnassignedUser._id,
    roomId: new mongoose.Types.ObjectId(),
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 8000,
    isActive: true,
  });

  await Guardian.create({
    userId: guardianUser._id,
    tenantId: tenant1._id,
    name: 'Guardian One',
    phone: guardianUser.phone,
    email: guardianUser.email,
    relation: 'father',
    isActive: true,
  });

  const [svcFloor1, svcFloor2, archivedSvcFloor2] = await Promise.all([
    ServiceStatus.create({
      floorId: floor1._id,
      serviceType: 'wifi',
      status: 'operational',
      note: 'Floor 1 router healthy',
      lastUpdatedBy: adminUser._id,
      lastUpdatedAt: new Date(),
    }),
    ServiceStatus.create({
      floorId: floor2._id,
      serviceType: 'wifi',
      status: 'degraded',
      note: 'Floor 2 confidential maintenance note',
      lastUpdatedBy: adminUser._id,
      lastUpdatedAt: new Date(),
    }),
    ServiceStatus.create({
      floorId: floor2._id,
      serviceType: 'water',
      status: 'down',
      note: 'Floor 2 archived water note',
      lastUpdatedBy: adminUser._id,
      lastUpdatedAt: new Date(),
      archivedAt: new Date(),
    }),
  ]);

  await Complaint.create({
    tenantId: tenant1._id,
    roomId: room2._id,
    category: 'wifi',
    title: 'Floor 2 Wi-Fi slow',
    description: 'Intermittent drops on Floor 2',
    priority: 'medium',
    status: 'open',
  });

  const [adminToken, tenant1Token, tenantUnassignedToken, guardian1Token] = await Promise.all([
    tokenFor(adminUser, 'admin'),
    tokenFor(tenant1User, 'tenant'),
    tokenFor(tenantUnassignedUser, 'tenant'),
    tokenFor(guardianUser, 'guardian'),
  ]);

  return {
    adminEmail,
    floor1Id: String(floor1._id),
    floor2Id: String(floor2._id),
    svcFloor1Id: String(svcFloor1._id),
    svcFloor2Id: String(svcFloor2._id),
    archivedSvcFloor2Id: String(archivedSvcFloor2._id),
    adminToken,
    tenant1Token,
    tenantUnassignedToken,
    guardian1Token,
  };
}

describe('services read endpoints — floor scoping and email omission', () => {
  it('allows admins full cross-floor read access with lastUpdatedBy.email', async () => {
    const s = await seedServicesScenario();

    const listRes = await req('GET', '/api/v1/services', s.adminToken);
    expect(listRes.status).toBe(200);
    const listData = listRes.json.data as Array<{
      _id: string;
      lastUpdatedBy?: { name?: string; email?: string };
    }>;
    const ids = listData.map((item) => String(item._id));
    expect(ids).toContain(s.svcFloor1Id);
    expect(ids).toContain(s.svcFloor2Id);
    const f2Row = listData.find((item) => String(item._id) === s.svcFloor2Id);
    expect(f2Row?.lastUpdatedBy?.email).toBe(s.adminEmail);

    const floor2Res = await req(
      'GET',
      `/api/v1/services/floor/${s.floor2Id}/with-complaints`,
      s.adminToken,
    );
    expect(floor2Res.status).toBe(200);
    const floor2Payload = floor2Res.json.data as {
      services: Array<{
        _id: string;
        openComplaintCount: number;
        lastUpdatedBy?: { name?: string; email?: string };
      }>;
      totalRooms: number;
    };
    expect(floor2Payload.services).toHaveLength(1);
    expect(floor2Payload.services[0]?.openComplaintCount).toBe(1);
    expect(floor2Payload.services[0]?.lastUpdatedBy?.email).toBe(s.adminEmail);

    const singleRes = await req('GET', `/api/v1/services/${s.svcFloor2Id}`, s.adminToken);
    expect(singleRes.status).toBe(200);
    const singleData = singleRes.json.data as {
      lastUpdatedBy?: { name?: string; email?: string };
    };
    expect(singleData.lastUpdatedBy?.email).toBe(s.adminEmail);
  });

  it('scopes tenant reads to their own floor and omits lastUpdatedBy.email', async () => {
    const s = await seedServicesScenario();

    // Unfiltered GET /services only returns the tenant's own floor and never exposes emails
    const listRes = await req('GET', '/api/v1/services', s.tenant1Token);
    expect(listRes.status).toBe(200);
    const listData = listRes.json.data as Array<{
      _id: string;
      floorId: string;
      lastUpdatedBy?: Record<string, unknown>;
    }>;
    expect(listData).toHaveLength(1);
    expect(String(listData[0]?._id)).toBe(s.svcFloor1Id);
    expect(listData[0]?.lastUpdatedBy?.name).toBe('PG Admin');
    expect(listData[0]?.lastUpdatedBy).not.toHaveProperty('email');
    expect(JSON.stringify(listRes.json)).not.toContain(s.adminEmail);
    expect(JSON.stringify(listRes.json)).not.toContain('Floor 2 confidential maintenance note');

    // Explicit own floorId query succeeds without email
    const ownQueryRes = await req('GET', `/api/v1/services?floorId=${s.floor1Id}`, s.tenant1Token);
    expect(ownQueryRes.status).toBe(200);
    expect(JSON.stringify(ownQueryRes.json)).not.toContain(s.adminEmail);

    // Own floor with-complaints succeeds without email
    const ownFloorRes = await req(
      'GET',
      `/api/v1/services/floor/${s.floor1Id}/with-complaints`,
      s.tenant1Token,
    );
    expect(ownFloorRes.status).toBe(200);
    const ownFloorPayload = ownFloorRes.json.data as {
      services: Array<{ lastUpdatedBy?: Record<string, unknown> }>;
    };
    expect(ownFloorPayload.services).toHaveLength(1);
    expect(ownFloorPayload.services[0]?.lastUpdatedBy?.name).toBe('PG Admin');
    expect(ownFloorPayload.services[0]?.lastUpdatedBy).not.toHaveProperty('email');
    expect(JSON.stringify(ownFloorRes.json)).not.toContain(s.adminEmail);

    // Own single service succeeds without email
    const ownSingleRes = await req('GET', `/api/v1/services/${s.svcFloor1Id}`, s.tenant1Token);
    expect(ownSingleRes.status).toBe(200);
    const ownSingleData = ownSingleRes.json.data as {
      lastUpdatedBy?: Record<string, unknown>;
    };
    expect(ownSingleData.lastUpdatedBy?.name).toBe('PG Admin');
    expect(ownSingleData.lastUpdatedBy).not.toHaveProperty('email');
    expect(JSON.stringify(ownSingleRes.json)).not.toContain(s.adminEmail);
  });

  it('rejects cross-floor tenant reads (including archived services) with HTTP 403', async () => {
    const s = await seedServicesScenario();

    const listCrossFloor = await req(
      'GET',
      `/api/v1/services?floorId=${s.floor2Id}`,
      s.tenant1Token,
    );
    expect(listCrossFloor.status).toBe(403);

    const floor2WithComplaints = await req(
      'GET',
      `/api/v1/services/floor/${s.floor2Id}/with-complaints`,
      s.tenant1Token,
    );
    expect(floor2WithComplaints.status).toBe(403);

    const singleFloor2 = await req('GET', `/api/v1/services/${s.svcFloor2Id}`, s.tenant1Token);
    expect(singleFloor2.status).toBe(403);

    const archivedFloor2 = await req(
      'GET',
      `/api/v1/services/${s.archivedSvcFloor2Id}`,
      s.tenant1Token,
    );
    expect(archivedFloor2.status).toBe(403);
  });

  it('rejects guardian reads across all services read endpoints with HTTP 403', async () => {
    const s = await seedServicesScenario();

    expect((await req('GET', '/api/v1/services', s.guardian1Token)).status).toBe(403);
    expect(
      (await req('GET', `/api/v1/services/floor/${s.floor1Id}/with-complaints`, s.guardian1Token))
        .status,
    ).toBe(403);
    expect(
      (await req('GET', `/api/v1/services/floor/${s.floor2Id}/with-complaints`, s.guardian1Token))
        .status,
    ).toBe(403);
    expect((await req('GET', `/api/v1/services/${s.svcFloor2Id}`, s.guardian1Token)).status).toBe(
      403,
    );
  });

  it('rejects active tenants without a valid room or floor assignment with HTTP 403', async () => {
    const s = await seedServicesScenario();

    expect((await req('GET', '/api/v1/services', s.tenantUnassignedToken)).status).toBe(403);
    expect(
      (
        await req(
          'GET',
          `/api/v1/services/floor/${s.floor1Id}/with-complaints`,
          s.tenantUnassignedToken,
        )
      ).status,
    ).toBe(403);
    expect(
      (await req('GET', `/api/v1/services/${s.svcFloor1Id}`, s.tenantUnassignedToken)).status,
    ).toBe(403);
  });
});

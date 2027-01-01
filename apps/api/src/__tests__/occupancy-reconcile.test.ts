import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { AuditLog } from '../models/auditLog.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { User } from '../models/user.js';
import roomRoutes from '../routes/rooms.js';
import { reconcileOccupancy } from '../services/occupancy-reconcile.service.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;
const createUser = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/rooms', roomRoutes);
app.route('/', api);

async function req(method: string, path: string, token: string) {
  const res = await app.request(path, { method, headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, json: (await res.json()) as Json };
}

let seq = 0;

async function createTestUser(role: 'admin' | 'tenant', name?: string) {
  seq += 1;
  const doc = await createUser({
    name: name ?? `Reconcile ${role} ${seq}`,
    email: `reconcile-${role}-${seq}@example.com`,
    phone: `+9100${'10'}${String(String(10000000 + seq).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role,
    isActive: true,
  });
  return {
    id: String(doc._id),
    _id: doc._id,
    token: await signAccessToken({ sub: String(doc._id), role }),
  };
}

async function createTestFloor() {
  seq += 1;
  return Floor.create({
    floorNumber: seq,
    label: `Floor ${seq}`,
    totalRooms: 1,
  });
}

describe('reconcileOccupancy', () => {
  it('reports zero fixes for clean rooms whose beds[] and occupancyCount match active tenants', async () => {
    const floor = await createTestFloor();
    const resident = await createTestUser('tenant', 'Clean Resident');

    const room = await Room.create({
      roomNumber: 'C101',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      isActive: true,
      beds: Room.generateBeds(2),
    });

    const tenant = await Tenant.create({
      userId: resident._id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-10T00:00:00.000Z'),
      monthlyRent: 8000,
      isActive: true,
    });

    await Room.collection.updateOne(
      { _id: room._id },
      {
        $set: {
          beds: [
            { bedId: 'A', isOccupied: true, tenantId: tenant._id },
            { bedId: 'B', isOccupied: false, tenantId: null },
          ],
          occupancyCount: 1,
        },
      },
    );

    const dryReport = await reconcileOccupancy(true);
    expect(dryReport).toMatchObject({
      dryRun: true,
      scannedRooms: 1,
      scannedTenants: 1,
      fixedRooms: 0,
      occupiedBeds: 1,
      freedBeds: 0,
      conflicts: [],
      orphans: [],
      invalidRooms: [],
    });

    const liveReport = await reconcileOccupancy(false);
    expect(liveReport.fixedRooms).toBe(0);
  });

  it('detects and repairs standalone stale-low occupancyCount drift when beds[] already match active tenants', async () => {
    const floor = await createTestFloor();
    const resident = await createTestUser('tenant', 'Low Drift Resident');

    const room = await Room.create({
      roomNumber: 'R101',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      isActive: true,
      beds: Room.generateBeds(2),
    });

    const tenant = await Tenant.create({
      userId: resident._id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-10T00:00:00.000Z'),
      monthlyRent: 8000,
      isActive: true,
    });

    await Room.collection.updateOne(
      { _id: room._id },
      {
        $set: {
          beds: [
            { bedId: 'A', isOccupied: true, tenantId: tenant._id },
            { bedId: 'B', isOccupied: false, tenantId: null },
          ],
          occupancyCount: 0,
        },
      },
    );

    const dryReport = await reconcileOccupancy(true);
    expect(dryReport.dryRun).toBe(true);
    expect(dryReport.fixedRooms).toBe(1);
    expect(dryReport.occupiedBeds).toBe(1);
    expect(dryReport.freedBeds).toBe(0);

    const afterDryRun = await Room.collection.findOne({ _id: room._id });
    expect(afterDryRun?.occupancyCount).toBe(0);

    const liveReport = await reconcileOccupancy(false);
    expect(liveReport.dryRun).toBe(false);
    expect(liveReport.fixedRooms).toBe(1);
    expect(liveReport.occupiedBeds).toBe(1);
    expect(liveReport.freedBeds).toBe(0);

    const afterLiveRun = await Room.collection.findOne({ _id: room._id });
    expect(afterLiveRun?.occupancyCount).toBe(1);
  });

  it('detects and repairs standalone stale-high occupancyCount drift when beds[] already match active tenants', async () => {
    const floor = await createTestFloor();
    const resident = await createTestUser('tenant', 'High Drift Resident');

    const room = await Room.create({
      roomNumber: 'R102',
      floorId: floor._id,
      sharingType: 3,
      monthlyRent: 7500,
      isActive: true,
      beds: Room.generateBeds(3),
    });

    const tenant = await Tenant.create({
      userId: resident._id,
      roomId: room._id,
      bedId: 'B',
      moveInDate: new Date('2026-01-12T00:00:00.000Z'),
      monthlyRent: 7500,
      isActive: true,
    });

    await Room.collection.updateOne(
      { _id: room._id },
      {
        $set: {
          beds: [
            { bedId: 'A', isOccupied: false, tenantId: null },
            { bedId: 'B', isOccupied: true, tenantId: tenant._id },
            { bedId: 'C', isOccupied: false, tenantId: null },
          ],
          occupancyCount: 3,
        },
      },
    );

    const dryReport = await reconcileOccupancy(true);
    expect(dryReport.fixedRooms).toBe(1);
    expect(dryReport.occupiedBeds).toBe(1);
    expect(dryReport.freedBeds).toBe(0);

    const afterDryRun = await Room.collection.findOne({ _id: room._id });
    expect(afterDryRun?.occupancyCount).toBe(3);

    const liveReport = await reconcileOccupancy(false);
    expect(liveReport.fixedRooms).toBe(1);

    const afterLiveRun = await Room.collection.findOne({ _id: room._id });
    expect(afterLiveRun?.occupancyCount).toBe(1);
  });

  it('frees stale occupied beds that have no active tenant claim and updates occupancyCount', async () => {
    const floor = await createTestFloor();
    const staleTenantId = new mongoose.Types.ObjectId();

    const room = await Room.create({
      roomNumber: 'R103',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      isActive: true,
      beds: Room.generateBeds(2),
    });

    await Room.collection.updateOne(
      { _id: room._id },
      {
        $set: {
          beds: [
            { bedId: 'A', isOccupied: true, tenantId: staleTenantId },
            { bedId: 'B', isOccupied: false, tenantId: null },
          ],
          occupancyCount: 1,
        },
      },
    );

    const dryReport = await reconcileOccupancy(true);
    expect(dryReport.fixedRooms).toBe(1);
    expect(dryReport.freedBeds).toBe(1);
    expect(dryReport.occupiedBeds).toBe(0);

    const afterDryRun = await Room.collection.findOne({ _id: room._id });
    expect(afterDryRun?.beds[0]?.isOccupied).toBe(true);
    expect(afterDryRun?.occupancyCount).toBe(1);

    const liveReport = await reconcileOccupancy(false);
    expect(liveReport.fixedRooms).toBe(1);
    expect(liveReport.freedBeds).toBe(1);
    expect(liveReport.occupiedBeds).toBe(0);

    const afterLiveRun = await Room.collection.findOne({ _id: room._id });
    expect(afterLiveRun?.beds[0]?.isOccupied).toBe(false);
    expect(afterLiveRun?.beds[0]?.tenantId).toBeNull();
    expect(afterLiveRun?.occupancyCount).toBe(0);
  });

  it('reports bed conflicts and keeps the earliest move-in tenant', async () => {
    const floor = await createTestFloor();
    const earlierUser = await createTestUser('tenant', 'Asha Earlier');
    const laterUser = await createTestUser('tenant', 'Bina Later');

    const room = await Room.create({
      roomNumber: 'R104',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      isActive: true,
      beds: Room.generateBeds(2),
    });

    await Tenant.syncIndexes();
    await Tenant.collection.dropIndex('roomId_1_bedId_1').catch(() => {});

    try {
      const laterTenant = await Tenant.create({
        userId: laterUser._id,
        roomId: room._id,
        bedId: 'A',
        moveInDate: new Date('2026-02-01T00:00:00.000Z'),
        monthlyRent: 8000,
        isActive: true,
      });

      const earlierTenant = await Tenant.create({
        userId: earlierUser._id,
        roomId: room._id,
        bedId: 'A',
        moveInDate: new Date('2026-01-01T00:00:00.000Z'),
        monthlyRent: 8000,
        isActive: true,
      });

      const liveReport = await reconcileOccupancy(false);
      expect(liveReport.fixedRooms).toBe(1);
      expect(liveReport.occupiedBeds).toBe(1);
      expect(liveReport.conflicts).toHaveLength(1);
      expect(liveReport.conflicts[0]).toEqual({
        roomId: String(room._id),
        roomNumber: 'R104',
        bedId: 'A',
        tenantIds: [String(earlierTenant._id), String(laterTenant._id)],
        tenantNames: ['Asha Earlier', 'Bina Later'],
        keptTenantId: String(earlierTenant._id),
      });

      const stored = await Room.collection.findOne({ _id: room._id });
      expect(stored?.occupancyCount).toBe(1);
      expect(stored?.beds[0]?.isOccupied).toBe(true);
      expect(String(stored?.beds[0]?.tenantId)).toBe(String(earlierTenant._id));
    } finally {
      await Tenant.collection.deleteMany({});
      await Tenant.syncIndexes();
    }
  });

  it('reports orphans for missing rooms, inactive rooms, and missing bed slots', async () => {
    const floor = await createTestFloor();
    const missingRoomUser = await createTestUser('tenant', 'Missing Room Tenant');
    const inactiveRoomUser = await createTestUser('tenant', 'Inactive Room Tenant');
    const missingBedUser = await createTestUser('tenant', 'Missing Bed Tenant');

    const inactiveRoom = await Room.create({
      roomNumber: 'R105',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      isActive: false,
      beds: Room.generateBeds(2),
    });

    const activeRoom = await Room.create({
      roomNumber: 'R106',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      isActive: true,
      beds: Room.generateBeds(2),
    });

    const missingRoomId = new mongoose.Types.ObjectId();

    const orphanMissingRoom = await Tenant.create({
      userId: missingRoomUser._id,
      roomId: missingRoomId,
      bedId: 'A',
      moveInDate: new Date('2026-01-05T00:00:00.000Z'),
      monthlyRent: 8000,
      isActive: true,
    });

    const orphanInactiveRoom = await Tenant.create({
      userId: inactiveRoomUser._id,
      roomId: inactiveRoom._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-06T00:00:00.000Z'),
      monthlyRent: 8000,
      isActive: true,
    });

    const orphanMissingBed = await Tenant.create({
      userId: missingBedUser._id,
      roomId: activeRoom._id,
      bedId: 'D',
      moveInDate: new Date('2026-01-07T00:00:00.000Z'),
      monthlyRent: 8000,
      isActive: true,
    });

    const report = await reconcileOccupancy(true);
    expect(report.occupiedBeds).toBe(0);
    expect(report.orphans).toHaveLength(3);
    expect(report.orphans).toEqual(
      expect.arrayContaining([
        {
          tenantId: String(orphanMissingRoom._id),
          tenantName: 'Missing Room Tenant',
          roomId: String(missingRoomId),
          bedId: 'A',
          reason: 'room_missing',
        },
        {
          tenantId: String(orphanInactiveRoom._id),
          tenantName: 'Inactive Room Tenant',
          roomId: String(inactiveRoom._id),
          bedId: 'A',
          reason: 'room_inactive',
        },
        {
          tenantId: String(orphanMissingBed._id),
          tenantName: 'Missing Bed Tenant',
          roomId: String(activeRoom._id),
          bedId: 'D',
          reason: 'bed_missing',
        },
      ]),
    );
  });

  it('reports and resets stale non-zero occupancyCount on inactive rooms', async () => {
    const floor = await createTestFloor();

    const inactiveRoom = await Room.create({
      roomNumber: 'R107',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      isActive: false,
      beds: Room.generateBeds(2),
    });

    await Room.collection.updateOne({ _id: inactiveRoom._id }, { $set: { occupancyCount: 2 } });

    const dryReport = await reconcileOccupancy(true);
    expect(dryReport.fixedRooms).toBe(1);
    expect(dryReport.occupiedBeds).toBe(0);

    const afterDryRun = await Room.collection.findOne({ _id: inactiveRoom._id });
    expect(afterDryRun?.occupancyCount).toBe(2);

    const liveReport = await reconcileOccupancy(false);
    expect(liveReport.fixedRooms).toBe(1);
    expect(liveReport.occupiedBeds).toBe(0);

    const afterLiveRun = await Room.collection.findOne({ _id: inactiveRoom._id });
    expect(afterLiveRun?.occupancyCount).toBe(0);
  });
});

describe('reconcile-occupancy routes', () => {
  it('allows admin GET dry-run reporting without persisting and POST live repair with AuditLog creation', async () => {
    const admin = await createTestUser('admin', 'Office Admin');
    const resident = await createTestUser('tenant', 'Route Resident');
    const floor = await createTestFloor();

    const room = await Room.create({
      roomNumber: 'RT201',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 9000,
      isActive: true,
      beds: Room.generateBeds(2),
    });

    const tenant = await Tenant.create({
      userId: resident._id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-15T00:00:00.000Z'),
      monthlyRent: 9000,
      isActive: true,
    });

    await Room.collection.updateOne(
      { _id: room._id },
      {
        $set: {
          beds: [
            { bedId: 'A', isOccupied: true, tenantId: tenant._id },
            { bedId: 'B', isOccupied: false, tenantId: null },
          ],
          occupancyCount: 0,
        },
      },
    );

    const getRes = await req('GET', '/api/v1/rooms/reconcile-occupancy', admin.token);
    expect(getRes.status).toBe(200);
    expect(getRes.json.success).toBe(true);
    expect(getRes.json.data).toMatchObject({
      dryRun: true,
      scannedRooms: 1,
      scannedTenants: 1,
      fixedRooms: 1,
      occupiedBeds: 1,
      freedBeds: 0,
    });

    const afterGet = await Room.collection.findOne({ _id: room._id });
    expect(afterGet?.occupancyCount).toBe(0);
    expect(await AuditLog.countDocuments({ action: 'reconcile', resource: 'room' })).toBe(0);

    const postRes = await req('POST', '/api/v1/rooms/reconcile-occupancy', admin.token);
    expect(postRes.status).toBe(200);
    expect(postRes.json.success).toBe(true);
    expect(postRes.json.data).toMatchObject({
      dryRun: false,
      scannedRooms: 1,
      scannedTenants: 1,
      fixedRooms: 1,
      occupiedBeds: 1,
      freedBeds: 0,
    });

    const afterPost = await Room.collection.findOne({ _id: room._id });
    expect(afterPost?.occupancyCount).toBe(1);

    const audit = await AuditLog.collection.findOne({
      action: 'reconcile',
      resource: 'room',
      resourceId: 'all',
    });
    expect(audit).not.toBeNull();
    expect(String(audit?.userId)).toBe(admin.id);
    expect(audit?.details).toMatchObject({
      fixedRooms: 1,
      freedBeds: 0,
      occupiedBeds: 1,
      conflicts: 0,
      orphans: 0,
      invalidRooms: 0,
    });
  });

  it('rejects non-admin callers with 403 on both GET and POST', async () => {
    const resident = await createTestUser('tenant', 'Non Admin');
    const floor = await createTestFloor();

    const room = await Room.create({
      roomNumber: 'RT202',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 9000,
      isActive: true,
      beds: Room.generateBeds(2),
    });

    await Room.collection.updateOne({ _id: room._id }, { $set: { occupancyCount: 2 } });

    const getRes = await req('GET', '/api/v1/rooms/reconcile-occupancy', resident.token);
    expect(getRes.status).toBe(403);

    const postRes = await req('POST', '/api/v1/rooms/reconcile-occupancy', resident.token);
    expect(postRes.status).toBe(403);

    const stored = await Room.collection.findOne({ _id: room._id });
    expect(stored?.occupancyCount).toBe(2);
    expect(await AuditLog.countDocuments({ action: 'reconcile', resource: 'room' })).toBe(0);
  });
});

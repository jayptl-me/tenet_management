import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { signAccessToken } from '../lib/jwt.js';
import { parseIdList } from '../lib/routeUtils.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import roomRoutes from '../routes/rooms.js';
import tenantRoutes from '../routes/tenants.js';

type Json = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/rooms', roomRoutes);
api.route('/tenants', tenantRoutes);
app.route('/', api);

async function getJson(path: string, token: string) {
  const res = await app.request(path, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: res.status, json: (await res.json()) as Json };
}

async function seedAdmin() {
  const admin = await User.create({
    name: 'Picker Admin',
    email: `picker-admin-${Date.now()}@example.com`,
    phone: '+919876543210',
    passwordHash: 'hashed-password-placeholder',
    role: 'admin',
  });
  const token = await signAccessToken({
    sub: String(admin._id),
    role: 'admin',
    email: admin.email,
  });
  return { admin, token };
}

describe('parseIdList helper', () => {
  it('returns provided=false when undefined', () => {
    expect(parseIdList(undefined)).toEqual({ provided: false, ids: [] });
  });

  it('deduplicates valid ObjectIds, ignores invalid entries, and caps at max', () => {
    const id1 = new mongoose.Types.ObjectId().toString();
    const id2 = new mongoose.Types.ObjectId().toString();
    const id3 = new mongoose.Types.ObjectId().toString();
    expect(parseIdList(`${id1}, not-an-id, ${id2}, ${id1}, ${id3}`, 2)).toEqual({
      provided: true,
      ids: [id1, id2],
    });
    expect(parseIdList('invalid,still-invalid')).toEqual({ provided: true, ids: [] });
  });
});

describe('GET /rooms picker search, compact mode, and batch ?ids= filter', () => {
  it('matches ?search= against both roomNumber and floor label', async () => {
    const { token } = await seedAdmin();
    const floorA = await Floor.create({ floorNumber: 1, label: 'Mezzanine Wing', totalRooms: 1 });
    const floorB = await Floor.create({ floorNumber: 2, label: 'Terrace Wing', totalRooms: 1 });

    await Room.create([
      {
        roomNumber: 'M-101',
        floorId: floorA._id,
        sharingType: 2,
        monthlyRent: 8000,
        beds: Room.generateBeds(2),
      },
      {
        roomNumber: 'T-205',
        floorId: floorB._id,
        sharingType: 2,
        monthlyRent: 8500,
        beds: Room.generateBeds(2),
      },
    ]);

    const byNumber = await getJson('/api/v1/rooms?search=205', token);
    expect(byNumber.status).toBe(200);
    const numRows = byNumber.json.data as Array<{ roomNumber: string }>;
    expect(numRows.map((r) => r.roomNumber)).toEqual(['T-205']);

    const byFloor = await getJson('/api/v1/rooms?search=Mezzanine', token);
    expect(byFloor.status).toBe(200);
    const floorRows = byFloor.json.data as Array<{ roomNumber: string }>;
    expect(floorRows.map((r) => r.roomNumber)).toEqual(['M-101']);
  });

  it('supports ?compact=true skipping KPI stats and bed tenant enrichment while keeping meta.total', async () => {
    const { token } = await seedAdmin();
    const floor = await Floor.create({ floorNumber: 1, label: 'First Floor', totalRooms: 1 });
    await Room.create({
      roomNumber: 'C-101',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    });

    const compactRes = await getJson('/api/v1/rooms?compact=true', token);
    expect(compactRes.status).toBe(200);
    const compactMeta = compactRes.json.meta as Record<string, unknown>;
    expect(compactMeta.total).toBe(1);
    expect(compactMeta.stats).toBeUndefined();

    const fullRes = await getJson('/api/v1/rooms', token);
    expect(fullRes.status).toBe(200);
    const fullMeta = fullRes.json.meta as Record<string, unknown>;
    expect(fullMeta.stats).toBeDefined();
  });

  it('supports ?ids= batch lookup and returns empty list for invalid IDs', async () => {
    const { token } = await seedAdmin();
    const floor = await Floor.create({ floorNumber: 1, label: 'First Floor', totalRooms: 3 });
    const [r1, r2, r3] = await Room.create([
      {
        roomNumber: 'B-101',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 8000,
        beds: Room.generateBeds(2),
      },
      {
        roomNumber: 'B-102',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 8000,
        beds: Room.generateBeds(2),
      },
      {
        roomNumber: 'B-103',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 8000,
        beds: Room.generateBeds(2),
      },
    ]);

    const batchRes = await getJson(`/api/v1/rooms?ids=${r1!._id},${r3!._id}&compact=true`, token);
    expect(batchRes.status).toBe(200);
    const batchRows = batchRes.json.data as Array<{ roomNumber: string }>;
    expect(batchRows.map((r) => r.roomNumber).sort()).toEqual(['B-101', 'B-103']);
    expect(r2).toBeDefined();

    const invalidRes = await getJson('/api/v1/rooms?ids=not-valid-id&compact=true', token);
    expect(invalidRes.status).toBe(200);
    expect(invalidRes.json.data).toEqual([]);
    expect((invalidRes.json.meta as Record<string, unknown>).total).toBe(0);
  });
});

describe('GET /tenants picker room-number search and ?ids= / ?userIds= batch filters', () => {
  it('matches ?search= against both resident user name and room number', async () => {
    const { token } = await seedAdmin();
    const floor = await Floor.create({ floorNumber: 3, label: 'Third Floor', totalRooms: 2 });
    const [roomA, roomB] = await Room.create([
      {
        roomNumber: '304',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 8000,
        beds: Room.generateBeds(2),
      },
      {
        roomNumber: '309',
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 8500,
        beds: Room.generateBeds(2),
      },
    ]);

    const [userA, userB] = await User.create([
      {
        name: 'Aarav Sharma',
        email: 'aarav-picker@example.com',
        phone: '+919800000001',
        passwordHash: 'hash',
        role: 'tenant',
      },
      {
        name: 'Devika Menon',
        email: 'devika-picker@example.com',
        phone: '+919800000002',
        passwordHash: 'hash',
        role: 'tenant',
      },
    ]);

    const [tenantA, tenantB] = await Tenant.create([
      {
        userId: userA!._id,
        roomId: roomA!._id,
        bedId: 'A',
        moveInDate: new Date('2026-01-01'),
        monthlyRent: 8000,
        isActive: true,
      },
      {
        userId: userB!._id,
        roomId: roomB!._id,
        bedId: 'A',
        moveInDate: new Date('2026-01-01'),
        monthlyRent: 8500,
        isActive: true,
      },
    ]);

    const byName = await getJson('/api/v1/tenants?isActive=true&search=Devika', token);
    expect(byName.status).toBe(200);
    expect((byName.json.data as Array<{ _id: string }>).map((t) => String(t._id))).toEqual([
      String(tenantB!._id),
    ]);

    const byRoom = await getJson('/api/v1/tenants?isActive=true&search=304', token);
    expect(byRoom.status).toBe(200);
    expect((byRoom.json.data as Array<{ _id: string }>).map((t) => String(t._id))).toEqual([
      String(tenantA!._id),
    ]);

    const byIds = await getJson(`/api/v1/tenants?ids=${tenantA!._id}`, token);
    expect(byIds.status).toBe(200);
    expect((byIds.json.data as Array<{ _id: string }>).map((t) => String(t._id))).toEqual([
      String(tenantA!._id),
    ]);

    const byUserIds = await getJson(`/api/v1/tenants?userIds=${userB!._id}`, token);
    expect(byUserIds.status).toBe(200);
    expect((byUserIds.json.data as Array<{ _id: string }>).map((t) => String(t._id))).toEqual([
      String(tenantB!._id),
    ]);

    const invalidUserIds = await getJson('/api/v1/tenants?userIds=bad-id', token);
    expect(invalidUserIds.status).toBe(200);
    expect(invalidUserIds.json.data).toEqual([]);
  });

  it('finds active residents and rooms past record 100 via search and pagination', async () => {
    const { token } = await seedAdmin();
    const floor = await Floor.create({ floorNumber: 1, label: 'Large Block', totalRooms: 50 });

    const roomDocs = Array.from({ length: 105 }, (_, idx) => ({
      roomNumber: `BLK-${String(idx + 1).padStart(3, '0')}`,
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    }));
    const insertedRooms = await Room.insertMany(roomDocs);

    const userDocs = Array.from({ length: 105 }, (_, idx) => ({
      name: idx === 104 ? 'Zara Needle Resident' : `Resident Number ${idx + 1}`,
      email: `res-${idx + 1}-${Date.now()}@example.com`,
      phone: `+9198100${String(idx).padStart(5, '0')}`,
      passwordHash: 'hash',
      role: 'tenant' as const,
    }));
    const insertedUsers = await User.insertMany(userDocs);

    const tenantDocs = insertedUsers.map((u, idx) => ({
      userId: u._id,
      roomId: insertedRooms[idx]!._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8000,
      isActive: true,
    }));
    await Tenant.insertMany(tenantDocs);

    // 1. Rooms pagination past 100
    const page1 = await getJson('/api/v1/rooms?page=1&limit=100&isActive=true&compact=true', token);
    const page2 = await getJson('/api/v1/rooms?page=2&limit=100&isActive=true&compact=true', token);
    expect((page1.json.data as unknown[]).length).toBe(100);
    expect((page2.json.data as unknown[]).length).toBe(5);
    expect((page1.json.meta as Record<string, unknown>).totalPages).toBe(2);

    // 2. Tenant search past record 100 by name and by room number
    const byName = await getJson('/api/v1/tenants?isActive=true&search=Zara+Needle', token);
    expect((byName.json.data as unknown[]).length).toBe(1);

    const byRoom = await getJson('/api/v1/tenants?isActive=true&search=BLK-105', token);
    expect((byRoom.json.data as unknown[]).length).toBe(1);

    // 3. Batch userIds lookup for target past record 100
    const targetUserId = String(insertedUsers[104]!._id);
    const byUserId = await getJson(`/api/v1/tenants?userIds=${targetUserId}`, token);
    expect((byUserId.json.data as unknown[]).length).toBe(1);
  }, 30_000);
});

/**
 * Room model tests — validates bed generation, sharing type, and occupancy.
 * Mongoose 9 compatibility: after create(), re-fetch via findById() for typed access.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { Room } from '../models/room.js';
import type { IBedSubdoc } from '../models/room.js';
import { User } from '../models/user.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import roomRoutes from '../routes/rooms.js';

type AnyDoc = Record<string, unknown>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

describe('Room Model', () => {
  const validRoomData: AnyDoc = {
    roomNumber: 'TEST-101',
    floorId: '000000000000000000000001',
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  };

  it('should create a room with 2-sharing type', async () => {
    const raw = await roomCreate({ ...validRoomData, roomNumber: `T101-${Date.now()}` });
    const room = await Room.findById(raw._id as string);
    expect(room).not.toBeNull();
    expect(room?.beds).toHaveLength(2);
    const beds = room!.beds as IBedSubdoc[];
    expect(beds[0]?.bedId).toBe('A');
    expect(beds[1]?.bedId).toBe('B');
    expect(beds[0]?.isOccupied).toBe(false);
  });

  it('should create a room with 4-sharing type', async () => {
    const raw = await roomCreate({
      ...validRoomData,
      roomNumber: `T102-${Date.now()}`,
      sharingType: 4,
      beds: Room.generateBeds(4),
    });
    const room = await Room.findById(raw._id as string);
    expect(room).not.toBeNull();
    expect(room?.beds).toHaveLength(4);
    const beds = room!.beds as IBedSubdoc[];
    expect(beds[3]?.bedId).toBe('D');
  });

  it('should reject room number duplicates', async () => {
    const rn = `DUP-${Date.now()}`;
    await roomCreate({ ...validRoomData, roomNumber: rn });
    await expect(roomCreate({ ...validRoomData, roomNumber: rn })).rejects.toThrow();
  });

  it('should reject invalid sharing type', async () => {
    await expect(
      roomCreate({ ...validRoomData, roomNumber: `T103-${Date.now()}`, sharingType: 5 }),
    ).rejects.toThrow();
  });

  it('should derive occupancyCount on save', async () => {
    const raw = await roomCreate({ ...validRoomData, roomNumber: `T104-${Date.now()}` });
    const room = await Room.findById(raw._id as string);
    expect(room?.occupancyCount).toBe(0);
  });

  it('should generate correct beds via static method', () => {
    const beds = Room.generateBeds(3);
    expect(beds).toHaveLength(3);
    expect(beds.map((b) => b.bedId)).toEqual(['A', 'B', 'C']);
  });
});

describe('GET /rooms search filter', () => {
  const app = new Hono();
  app.onError(globalErrorHandler);
  app.route('/rooms', roomRoutes);

  let adminToken = '';
  const prefix = `S${String(Date.now()).slice(-5)}`;

  beforeEach(async () => {
    const admin = await User.create({
      name: 'Rooms Search Admin',
      email: `rooms-search-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@test.com`,
      phone: '+919876543210',
      passwordHash: 'hashed-password-placeholder',
      role: 'admin',
      isActive: true,
    });
    adminToken = await signAccessToken({
      sub: admin._id.toString(),
      email: admin.email,
      role: 'admin',
      tokenVersion: 0,
    });

    const floorId = '000000000000000000000001';
    await roomCreate({
      roomNumber: `${prefix}-101`,
      floorId,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    });
    await roomCreate({
      roomNumber: `${prefix}-202(A)+`,
      floorId,
      sharingType: 2,
      monthlyRent: 8500,
      beds: Room.generateBeds(2),
    });
    await roomCreate({
      roomNumber: `${prefix}-303`,
      floorId,
      sharingType: 3,
      monthlyRent: 7000,
      beds: Room.generateBeds(3),
    });
  });

  it('matches roomNumber case-insensitively via search query param', async () => {
    const res = await app.request(
      `/rooms?search=${encodeURIComponent(`${prefix.toLowerCase()}-101`)}`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
      },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; data: Array<{ roomNumber: string }> };
    expect(body.success).toBe(true);
    expect(body.data.map((r) => r.roomNumber)).toEqual([`${prefix}-101`]);
  });

  it('escapes regex metacharacters in search query param', async () => {
    const res = await app.request(`/rooms?search=${encodeURIComponent(`${prefix}-202(A)+`)}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; data: Array<{ roomNumber: string }> };
    expect(body.success).toBe(true);
    expect(body.data.map((r) => r.roomNumber)).toEqual([`${prefix}-202(A)+`]);
  });

  it('prefers roomNumber over search when both are provided', async () => {
    const res = await app.request(
      `/rooms?roomNumber=${encodeURIComponent(`${prefix}-303`)}&search=${encodeURIComponent(`${prefix}-101`)}`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
      },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; data: Array<{ roomNumber: string }> };
    expect(body.success).toBe(true);
    expect(body.data.map((r) => r.roomNumber)).toEqual([`${prefix}-303`]);
  });
});

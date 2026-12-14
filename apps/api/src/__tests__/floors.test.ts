import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import floorRoutes from '../routes/floors.js';

type AnyDoc = Record<string, unknown>;
type Json = Record<string, unknown>;

const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/floors', floorRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

describe('Floors API Routes', () => {
  async function setupAdmin() {
    const admin = await userCreate({
      name: 'Admin Floors',
      email: `admin-floors-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`,
      phone: `+9198${String(Math.floor(10000000 + Math.random() * 89999999))}`,
      passwordHash: 'hash',
      role: 'admin',
      isActive: true,
    });
    const token = await signAccessToken({ sub: String(admin._id), role: 'admin' });
    return { admin, token };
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
    const text = await res.text();
    const parsed = text ? (JSON.parse(text) as Json) : {};
    return { status: res.status, body: parsed };
  }

  it('GET /floors/overview excludes archived rooms from room counts, beds, and rent totals', async () => {
    const { token: adminToken } = await setupAdmin();

    const floor = await floorCreate({
      floorNumber: 1,
      label: '1st Floor',
      totalRooms: 2,
    });

    await roomCreate({
      floorId: floor._id,
      roomNumber: 'F101',
      sharingType: 2,
      monthlyRent: 8000,
      isActive: true,
      beds: Room.generateBeds(2),
      archivedAt: null,
    });

    // Archived room (e.g. previously deactivated and archived)
    await roomCreate({
      floorId: floor._id,
      roomNumber: 'F102',
      sharingType: 3,
      monthlyRent: 6000,
      isActive: false,
      beds: Room.generateBeds(3),
      archivedAt: new Date(),
      archivedBy: new mongoose.Types.ObjectId(),
    });

    // Also an archived room that still had isActive: true
    await roomCreate({
      floorId: floor._id,
      roomNumber: 'F103',
      sharingType: 2,
      monthlyRent: 9000,
      isActive: true,
      beds: Room.generateBeds(2),
      archivedAt: new Date(),
      archivedBy: new mongoose.Types.ObjectId(),
    });

    const res = await jsonReq('GET', '/api/v1/floors/overview', adminToken);
    expect(res.status).toBe(200);
    const floorsList = res.body.data as Array<{
      _id: string;
      stats: {
        activeRooms: number;
        totalBeds: number;
        potentialRent: number;
        rentRoomCount: number;
        rentBedCount: number;
      };
      beds: unknown[];
    }>;

    const entry = floorsList.find((f) => String(f._id) === String(floor._id));
    expect(entry).toBeDefined();
    expect(entry?.stats.activeRooms).toBe(1);
    expect(entry?.stats.totalBeds).toBe(2);
    expect(entry?.stats.potentialRent).toBe(16000);
    expect(entry?.stats.rentRoomCount).toBe(1);
    expect(entry?.stats.rentBedCount).toBe(2);
    expect(entry?.beds.length).toBe(2);
  });

  it('GET /floors/:id/rooms excludes archived rooms from returned array and all stats', async () => {
    const { token: adminToken } = await setupAdmin();

    const floor = await floorCreate({
      floorNumber: 2,
      label: '2nd Floor',
      totalRooms: 2,
    });

    const activeRoom = await roomCreate({
      floorId: floor._id,
      roomNumber: 'F201',
      sharingType: 2,
      monthlyRent: 7500,
      isActive: true,
      beds: Room.generateBeds(2),
      archivedAt: null,
    });

    const inactiveNonArchivedRoom = await roomCreate({
      floorId: floor._id,
      roomNumber: 'F202',
      sharingType: 2,
      monthlyRent: 7000,
      isActive: false,
      beds: Room.generateBeds(2),
      archivedAt: null,
    });

    const archivedRoom = await roomCreate({
      floorId: floor._id,
      roomNumber: 'F203',
      sharingType: 4,
      monthlyRent: 5000,
      isActive: false,
      beds: Room.generateBeds(4),
      archivedAt: new Date(),
      archivedBy: new mongoose.Types.ObjectId(),
    });

    const res = await jsonReq('GET', `/api/v1/floors/${String(floor._id)}/rooms`, adminToken);
    expect(res.status).toBe(200);

    const data = res.body.data as {
      rooms: Array<{ _id: string }>;
      stats: {
        activeRooms: number;
        inactiveRooms: number;
        totalBeds: number;
        potentialRent: number;
        rentRoomCount: number;
        rentBedCount: number;
      };
    };

    const returnedIds = data.rooms.map((r) => String(r._id));
    expect(returnedIds).toContain(String(activeRoom._id));
    expect(returnedIds).toContain(String(inactiveNonArchivedRoom._id));
    expect(returnedIds).not.toContain(String(archivedRoom._id));

    expect(data.stats.activeRooms).toBe(1);
    expect(data.stats.inactiveRooms).toBe(1);
    expect(data.stats.totalBeds).toBe(2);
    expect(data.stats.potentialRent).toBe(7500 * 2 + 7000 * 2);
    expect(data.stats.rentRoomCount).toBe(2);
    expect(data.stats.rentBedCount).toBe(4);
  });

  it('supports basic floor CRUD lifecycle', async () => {
    const { token: adminToken } = await setupAdmin();

    const createRes = await jsonReq('POST', '/api/v1/floors', adminToken, {
      floorNumber: 3,
      label: '3rd Floor',
      totalRooms: 4,
    });
    expect(createRes.status).toBe(201);
    const created = createRes.body.data as Json;
    const floorId = String(created._id ?? created.id);

    const updateRes = await jsonReq('PUT', `/api/v1/floors/${floorId}`, adminToken, {
      label: 'Third Floor',
    });
    expect(updateRes.status).toBe(200);
    expect((updateRes.body.data as Json).label).toBe('Third Floor');

    const deleteRes = await jsonReq('DELETE', `/api/v1/floors/${floorId}`, adminToken);
    expect(deleteRes.status).toBe(200);

    const listRes = await jsonReq('GET', '/api/v1/floors', adminToken);
    expect(listRes.status).toBe(200);
    expect((listRes.body.data as Json[]).some((f) => String(f._id ?? f.id) === floorId)).toBe(
      false,
    );
  });
});

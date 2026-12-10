/**
 * Rooms HTTP Route Tests — validates CRUD, bed generation, sharingType validation,
 * duplicate rejection, availability listing, occupancy reconciliation, and RBAC.
 */
import { describe, it, expect } from 'vitest';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import type { IBedSubdoc } from '../models/room.js';
import {
  apiRequest,
  seedAdmin,
  seedFloorAndRoom,
  createTenantViaApi,
  nextSeq,
} from './helpers.js';

async function createFloor(adminToken: string): Promise<string> {
  const n = nextSeq();
  const floor = await Floor.create({
    floorNumber: 200 + n,
    label: `Rooms Test Floor ${n}`,
    totalRooms: 10,
  });
  expect(adminToken).toBeTruthy();
  return String(floor._id);
}

describe('Rooms HTTP Routes (/api/v1/rooms)', () => {
  it('POST /rooms creates a 2-sharing room with beds A and B', async () => {
    const { token } = await seedAdmin();
    const floorId = await createFloor(token);

    const res = await apiRequest('POST', '/api/v1/rooms', {
      token,
      body: {
        roomNumber: `RM-${nextSeq()}`,
        floorId,
        sharingType: 2,
        monthlyRent: 8000,
      },
    });

    expect(res.status).toBe(201);
    const room = res.json.data as { beds: IBedSubdoc[]; occupancyCount: number };
    expect(room.beds).toHaveLength(2);
    expect(room.beds.map((b) => b.bedId)).toEqual(['A', 'B']);
    expect(room.beds[0]?.isOccupied).toBe(false);
    expect(room.occupancyCount).toBe(0);
  });

  it('POST /rooms creates a 4-sharing room with beds A..D', async () => {
    const { token } = await seedAdmin();
    const floorId = await createFloor(token);

    const res = await apiRequest('POST', '/api/v1/rooms', {
      token,
      body: {
        roomNumber: `RM4-${nextSeq()}`,
        floorId,
        sharingType: 4,
        monthlyRent: 5500,
      },
    });

    expect(res.status).toBe(201);
    const room = res.json.data as { beds: IBedSubdoc[] };
    expect(room.beds).toHaveLength(4);
    expect(room.beds[3]?.bedId).toBe('D');
  });

  it('POST /rooms rejects duplicate roomNumber with 409', async () => {
    const { token } = await seedAdmin();
    const floorId = await createFloor(token);
    const roomNumber = `DUP-${nextSeq()}`;

    const first = await apiRequest('POST', '/api/v1/rooms', {
      token,
      body: { roomNumber, floorId, sharingType: 2, monthlyRent: 8000 },
    });
    expect(first.status).toBe(201);

    const dup = await apiRequest('POST', '/api/v1/rooms', {
      token,
      body: { roomNumber, floorId, sharingType: 2, monthlyRent: 8000 },
    });
    expect(dup.status).toBe(409);
  });

  it('POST /rooms rejects invalid sharingType with 400', async () => {
    const { token } = await seedAdmin();
    const floorId = await createFloor(token);

    const res = await apiRequest('POST', '/api/v1/rooms', {
      token,
      body: { roomNumber: `BAD-${nextSeq()}`, floorId, sharingType: 5, monthlyRent: 8000 },
    });
    expect(res.status).toBe(400);
  });

  it('GET /rooms and GET /rooms/available list rooms and exclude full rooms', async () => {
    const { token } = await seedAdmin();
    const { roomId: openRoomId } = await seedFloorAndRoom(2);
    const { roomId: fullRoomId } = await seedFloorAndRoom(2);
    await createTenantViaApi(token, fullRoomId, 'A');
    await createTenantViaApi(token, fullRoomId, 'B');

    const listRes = await apiRequest('GET', '/api/v1/rooms', { token });
    expect(listRes.status).toBe(200);
    expect((listRes.json.data as unknown[]).length).toBeGreaterThanOrEqual(2);

    const availRes = await apiRequest('GET', '/api/v1/rooms/available', { token });
    expect(availRes.status).toBe(200);
    const availIds = (availRes.json.data as Array<{ _id: string }>).map((r) => String(r._id));
    expect(availIds).toContain(openRoomId);
    expect(availIds).not.toContain(fullRoomId);
  });

  it('DELETE /rooms/:id deletes an empty room and rejects deleting an occupied room', async () => {
    const { token } = await seedAdmin();
    const { roomId: emptyRoomId } = await seedFloorAndRoom(2);
    const { roomId: occupiedRoomId } = await seedFloorAndRoom(2);
    await createTenantViaApi(token, occupiedRoomId, 'A');

    const blocked = await apiRequest('DELETE', `/api/v1/rooms/${occupiedRoomId}`, { token });
    expect(blocked.status).toBe(409);

    const deleted = await apiRequest('DELETE', `/api/v1/rooms/${emptyRoomId}`, { token });
    expect(deleted.status).toBe(200);
  });

  it('GET & POST /rooms/reconcile-occupancy detects and fixes drifted bed state', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    // Simulate drifted bed occupancy with no active tenant
    await Room.findByIdAndUpdate(roomId, {
      $set: { 'beds.0.isOccupied': true, occupancyCount: 1 },
    });

    const preview = await apiRequest('GET', '/api/v1/rooms/reconcile-occupancy', { token });
    expect(preview.status).toBe(200);

    const apply = await apiRequest('POST', '/api/v1/rooms/reconcile-occupancy', { token });
    expect(apply.status).toBe(200);

    const fixed = await Room.findById(roomId).lean();
    expect(fixed?.occupancyCount).toBe(0);
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await apiRequest('GET', '/api/v1/rooms');
    expect(res.status).toBe(401);
  });
});

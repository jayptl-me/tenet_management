/**
 * Bed Consistency Tests — all 7 critical paths verified through real HTTP routes.
 * Drives createApp().request() across tenant onboarding, checkout, deletion,
 * room transfer, bed swap, room sharingType resize, and tenant reinstatement.
 */
import { describe, it, expect } from 'vitest';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { User } from '../models/user.js';
import type { IBedSubdoc } from '../models/room.js';
import { apiRequest, seedAdmin, seedFloorAndRoom, createTenantViaApi } from './helpers.js';

function findBed(room: { beds?: IBedSubdoc[] } | null, bedId: string): IBedSubdoc | undefined {
  return room?.beds?.find((b) => b.bedId === bedId);
}

describe('Bed Consistency -- 7 Critical Paths (HTTP Integration)', () => {
  it('Path 1: POST /tenants marks bed occupied and sets occupancyCount', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(3);

    const { status, tenantId } = await createTenantViaApi(token, roomId, 'B');
    expect(status).toBe(201);
    expect(tenantId).toBeTruthy();

    const reloaded = await Room.findById(roomId).lean();
    expect(findBed(reloaded as { beds?: IBedSubdoc[] } | null, 'B')?.isOccupied).toBe(true);
    expect(reloaded?.occupancyCount).toBe(1);
  });

  it('Path 2: POST /tenants/:id/checkout frees bed, recalculates occupancy, deactivates tenant', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    const res = await apiRequest('POST', `/api/v1/tenants/${tenantId}/checkout`, {
      token,
      body: { moveOutDate: '2026-07-01T00:00:00.000Z', settlementNotes: 'All clear' },
    });
    expect(res.status).toBe(200);

    const finalRoom = await Room.findById(roomId).lean();
    expect(findBed(finalRoom as { beds?: IBedSubdoc[] } | null, 'A')?.isOccupied).toBe(false);
    expect(finalRoom?.occupancyCount).toBe(0);

    const finalTenant = await Tenant.findById(tenantId).lean();
    expect(finalTenant?.isActive).toBe(false);
    expect(finalTenant?.moveOutDate).not.toBeNull();
  });

  it('Path 3: DELETE /tenants/:id frees bed, removes tenant, deactivates user', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(4);
    const { tenantId, userId } = await createTenantViaApi(token, roomId, 'C');

    const res = await apiRequest('DELETE', `/api/v1/tenants/${tenantId}`, { token });
    expect(res.status).toBe(200);

    const finalRoom = await Room.findById(roomId).lean();
    expect(findBed(finalRoom as { beds?: IBedSubdoc[] } | null, 'C')?.isOccupied).toBe(false);
    expect(finalRoom?.occupancyCount).toBe(0);

    const deletedTenant = await Tenant.findById(tenantId).lean();
    expect(deletedTenant).toBeNull();

    const deactivatedUser = await User.findById(userId).lean();
    expect(deactivatedUser?.isActive).toBe(false);
  });

  it('Path 4: PUT /tenants/:id room transfer frees old bed, occupies new bed, updates both rooms', async () => {
    const { token } = await seedAdmin();
    const { roomId: oldRoomId } = await seedFloorAndRoom(3);
    const { roomId: newRoomId } = await seedFloorAndRoom(4);
    const { tenantId } = await createTenantViaApi(token, oldRoomId, 'A');

    const res = await apiRequest('PUT', `/api/v1/tenants/${tenantId}`, {
      token,
      body: { roomId: newRoomId, bedId: 'B' },
    });
    expect(res.status).toBe(200);

    const finalOld = await Room.findById(oldRoomId).lean();
    expect(findBed(finalOld as { beds?: IBedSubdoc[] } | null, 'A')?.isOccupied).toBe(false);
    expect(finalOld?.occupancyCount).toBe(0);

    const finalNew = await Room.findById(newRoomId).lean();
    expect(findBed(finalNew as { beds?: IBedSubdoc[] } | null, 'B')?.isOccupied).toBe(true);
    expect(finalNew?.occupancyCount).toBe(1);

    const ft = await Tenant.findById(tenantId).lean();
    expect(String(ft?.roomId)).toBe(newRoomId);
    expect(ft?.bedId).toBe('B');
  });

  it('Path 5: PUT /tenants/:id bed swap frees old bed and occupies new bed in same room', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(4);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    const res = await apiRequest('PUT', `/api/v1/tenants/${tenantId}`, {
      token,
      body: { bedId: 'D' },
    });
    expect(res.status).toBe(200);

    const finalRoom = await Room.findById(roomId).lean();
    expect(findBed(finalRoom as { beds?: IBedSubdoc[] } | null, 'A')?.isOccupied).toBe(false);
    expect(findBed(finalRoom as { beds?: IBedSubdoc[] } | null, 'D')?.isOccupied).toBe(true);
    expect(finalRoom?.occupancyCount).toBe(1);

    const ft = await Tenant.findById(tenantId).lean();
    expect(ft?.bedId).toBe('D');
  });

  it('Path 6: PUT /rooms/:id sharingType upsize rebuilds beds and preserves occupants', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    await createTenantViaApi(token, roomId, 'A');

    const res = await apiRequest('PUT', `/api/v1/rooms/${roomId}`, {
      token,
      body: { sharingType: 3 },
    });
    expect(res.status).toBe(200);

    const finalRoom = await Room.findById(roomId).lean();
    expect(finalRoom?.beds).toHaveLength(3);
    expect(finalRoom?.sharingType).toBe(3);
    expect(findBed(finalRoom as { beds?: IBedSubdoc[] } | null, 'A')?.isOccupied).toBe(true);
    expect(finalRoom?.occupancyCount).toBe(1);
  });

  it('Path 6b: PUT /rooms/:id downsize rejected with 409 when occupied beds exceed new sharingType', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(4);
    await createTenantViaApi(token, roomId, 'A');
    await createTenantViaApi(token, roomId, 'B');
    await createTenantViaApi(token, roomId, 'C');

    const res = await apiRequest('PUT', `/api/v1/rooms/${roomId}`, {
      token,
      body: { sharingType: 2 },
    });
    expect(res.status).toBe(409);

    const finalRoom = await Room.findById(roomId).lean();
    expect(finalRoom?.sharingType).toBe(4);
    expect(finalRoom?.occupancyCount).toBe(3);
  });

  it('Path 7: POST /tenants/:id/reinstate reactivates tenant, re-occupies bed, resets moveOutDate', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(3);
    const { tenantId } = await createTenantViaApi(token, roomId, 'B');

    const checkout = await apiRequest('POST', `/api/v1/tenants/${tenantId}/checkout`, {
      token,
      body: { moveOutDate: '2026-07-01T00:00:00.000Z' },
    });
    expect(checkout.status).toBe(200);

    const reinstate = await apiRequest('POST', `/api/v1/tenants/${tenantId}/reinstate`, {
      token,
      body: { roomId, bedId: 'B' },
    });
    expect(reinstate.status).toBe(200);

    const finalRoom = await Room.findById(roomId).lean();
    expect(findBed(finalRoom as { beds?: IBedSubdoc[] } | null, 'B')?.isOccupied).toBe(true);
    expect(finalRoom?.occupancyCount).toBe(1);

    const finalTenant = await Tenant.findById(tenantId).lean();
    expect(finalTenant?.isActive).toBe(true);
    expect(finalTenant?.moveOutDate).toBeNull();
  });

  it('GET /rooms/:id reports occupancyCount matching occupied beds', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(4);
    await createTenantViaApi(token, roomId, 'A');
    await createTenantViaApi(token, roomId, 'C');

    const res = await apiRequest('GET', `/api/v1/rooms/${roomId}`, { token });
    expect(res.status).toBe(200);
    const roomData = res.json.data as { occupancyCount: number; beds: IBedSubdoc[] };
    const occCount = roomData.beds.filter((b) => b.isOccupied).length;
    expect(roomData.occupancyCount).toBe(occCount);
    expect(occCount).toBe(2);
  });
});

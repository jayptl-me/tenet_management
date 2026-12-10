/**
 * Tenant Transfer Atomicity Tests (P0-T1) — HTTP Route Integration.
 *
 * Drives the real PUT /api/v1/tenants/:id handler via createApp().request()
 * backed by MongoMemoryReplSet so MongoDB transactions execute end-to-end.
 * Verifies that when the target bed is occupied, the endpoint returns 409
 * BED_OCCUPIED and leaves the tenant's original bed intact (rolled back).
 */
import { describe, it, expect } from 'vitest';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import type { IBedSubdoc } from '../models/room.js';
import { apiRequest, seedAdmin, seedFloorAndRoom, createTenantViaApi } from './helpers.js';

function getBed(room: { beds?: IBedSubdoc[] } | null, bedId: string): IBedSubdoc | undefined {
  return room?.beds?.find((b) => b.bedId === bedId);
}

describe('Tenant Transfer Atomicity (P0-T1) — HTTP PUT /api/v1/tenants/:id', () => {
  it('cross-room transfer to occupied bed returns 409 and leaves old bed occupied', async () => {
    const { token } = await seedAdmin();
    const { roomId: room1Id } = await seedFloorAndRoom(2);
    const { roomId: room2Id } = await seedFloorAndRoom(2);

    const { tenantId: tenant1Id } = await createTenantViaApi(token, room1Id, 'A');
    const { tenantId: tenant2Id } = await createTenantViaApi(token, room2Id, 'A');
    expect(tenant1Id).toBeTruthy();
    expect(tenant2Id).toBeTruthy();

    const res = await apiRequest('PUT', `/api/v1/tenants/${tenant1Id}`, {
      token,
      body: { roomId: room2Id, bedId: 'A' },
    });

    expect(res.status).toBe(409);
    expect((res.json.error as { code?: string })?.code).toBe('BED_OCCUPIED');

    // Old bed in room 1 must STILL be occupied
    const finalRoom1 = await Room.findById(room1Id).lean();
    expect(getBed(finalRoom1 as { beds?: IBedSubdoc[] } | null, 'A')?.isOccupied).toBe(true);
    expect(finalRoom1?.occupancyCount).toBe(1);

    // Target bed in room 2 must still be occupied by tenant2
    const finalRoom2 = await Room.findById(room2Id).lean();
    const targetBed = getBed(finalRoom2 as { beds?: IBedSubdoc[] } | null, 'A');
    expect(targetBed?.isOccupied).toBe(true);
    expect(String(targetBed?.tenantId)).toBe(tenant2Id);
    expect(finalRoom2?.occupancyCount).toBe(1);
  });

  it('same-room bed swap to occupied bed returns 409 and leaves old bed occupied', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(3);

    const { tenantId: tenant1Id } = await createTenantViaApi(token, roomId, 'A');
    const { tenantId: tenant2Id } = await createTenantViaApi(token, roomId, 'B');
    expect(tenant1Id).toBeTruthy();
    expect(tenant2Id).toBeTruthy();

    const res = await apiRequest('PUT', `/api/v1/tenants/${tenant1Id}`, {
      token,
      body: { bedId: 'B' },
    });

    expect(res.status).toBe(409);
    expect((res.json.error as { code?: string })?.code).toBe('BED_OCCUPIED');

    const finalRoom = await Room.findById(roomId).lean();
    expect(getBed(finalRoom as { beds?: IBedSubdoc[] } | null, 'A')?.isOccupied).toBe(true);
    expect(getBed(finalRoom as { beds?: IBedSubdoc[] } | null, 'B')?.isOccupied).toBe(true);
    expect(finalRoom?.occupancyCount).toBe(2);
  });

  it('successful cross-room transfer frees old bed and occupies new bed atomically', async () => {
    const { token } = await seedAdmin();
    const { roomId: room1Id } = await seedFloorAndRoom(2);
    const { roomId: room2Id } = await seedFloorAndRoom(3);
    const { tenantId } = await createTenantViaApi(token, room1Id, 'A');

    const res = await apiRequest('PUT', `/api/v1/tenants/${tenantId}`, {
      token,
      body: { roomId: room2Id, bedId: 'C' },
    });

    expect(res.status).toBe(200);

    const finalRoom1 = await Room.findById(room1Id).lean();
    expect(getBed(finalRoom1 as { beds?: IBedSubdoc[] } | null, 'A')?.isOccupied).toBe(false);
    expect(finalRoom1?.occupancyCount).toBe(0);

    const finalRoom2 = await Room.findById(room2Id).lean();
    expect(getBed(finalRoom2 as { beds?: IBedSubdoc[] } | null, 'C')?.isOccupied).toBe(true);
    expect(finalRoom2?.occupancyCount).toBe(1);

    const finalTenant = await Tenant.findById(tenantId).lean();
    expect(String(finalTenant?.roomId)).toBe(room2Id);
    expect(finalTenant?.bedId).toBe('C');
  });

  it('successful same-room bed swap frees old bed and occupies new bed atomically', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(3);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    const res = await apiRequest('PUT', `/api/v1/tenants/${tenantId}`, {
      token,
      body: { bedId: 'C' },
    });

    expect(res.status).toBe(200);

    const finalRoom = await Room.findById(roomId).lean();
    expect(getBed(finalRoom as { beds?: IBedSubdoc[] } | null, 'A')?.isOccupied).toBe(false);
    expect(getBed(finalRoom as { beds?: IBedSubdoc[] } | null, 'C')?.isOccupied).toBe(true);
    expect(finalRoom?.occupancyCount).toBe(1);

    const finalTenant = await Tenant.findById(tenantId).lean();
    expect(finalTenant?.bedId).toBe('C');
  });
});

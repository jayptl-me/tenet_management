/**
 * Guardians HTTP Route Tests (/api/v1/guardians/*).
 * Covers admin CRUD, temporaryPassword provisioning, guardian /me/ward access,
 * and RBAC enforcement.
 */
import { describe, it, expect } from 'vitest';
import { signAccessToken } from '../lib/jwt.js';
import { Guardian } from '../models/guardian.js';
import {
  apiRequest,
  seedAdmin,
  seedFloorAndRoom,
  createTenantViaApi,
  uniquePhone,
} from './helpers.js';

describe('Guardians HTTP Routes (/api/v1/guardians)', () => {
  it('admin CRUD lifecycle + guardian GET /guardians/me/ward', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId, tenantToken } = await createTenantViaApi(token, roomId, 'A');

    const createRes = await apiRequest('POST', '/api/v1/guardians', {
      token,
      body: {
        name: 'Rajesh Sharma',
        email: `guardian-${Date.now()}@example.com`,
        phone: uniquePhone(),
        tenantId,
        relation: 'father',
      },
    });
    expect(createRes.status).toBe(201);
    const created = createRes.json.data as {
      _id?: string;
      id?: string;
      temporaryPassword?: string;
    };
    const guardianId = String(created._id ?? created.id ?? '');
    expect(guardianId).toBeTruthy();
    expect(created.temporaryPassword).toBeTruthy();

    // Admin list & detail
    const listRes = await apiRequest('GET', '/api/v1/guardians', { token });
    expect(listRes.status).toBe(200);
    expect((listRes.json.data as unknown[]).length).toBe(1);

    const detailRes = await apiRequest('GET', `/api/v1/guardians/${guardianId}`, { token });
    expect(detailRes.status).toBe(200);

    // Guardian /me/ward access
    const guardianDoc = await Guardian.findById(guardianId).lean();
    expect(guardianDoc).not.toBeNull();
    const guardianToken = await signAccessToken({
      sub: String(guardianDoc!.userId),
      role: 'guardian',
    });

    const wardRes = await apiRequest('GET', '/api/v1/guardians/me/ward', {
      token: guardianToken,
    });
    expect(wardRes.status).toBe(200);

    // Tenant cannot list guardians (adminOnly)
    const forbidden = await apiRequest('GET', '/api/v1/guardians', { token: tenantToken });
    expect(forbidden.status).toBe(403);

    // Update & delete
    const updateRes = await apiRequest('PUT', `/api/v1/guardians/${guardianId}`, {
      token,
      body: { relation: 'guardian' },
    });
    expect(updateRes.status).toBe(200);

    const delRes = await apiRequest('DELETE', `/api/v1/guardians/${guardianId}`, { token });
    expect(delRes.status).toBe(200);
  });
});

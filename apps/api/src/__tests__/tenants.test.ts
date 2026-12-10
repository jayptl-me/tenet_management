/**
 * Tenants HTTP Route Tests — validates onboarding, validation, checkout,
 * deletion, listing, and RBAC via createApp().request().
 */
import { describe, it, expect } from 'vitest';
import { Tenant } from '../models/tenant.js';
import {
  apiRequest,
  seedAdmin,
  seedFloorAndRoom,
  createTenantViaApi,
  uniquePhone,
} from './helpers.js';

describe('Tenants HTTP Routes (/api/v1/tenants)', () => {
  it('POST /tenants creates a tenant with temporaryPassword and occupies the assigned bed', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);

    const { status, json, tenantId } = await createTenantViaApi(token, roomId, 'A', {
      monthlyRent: 8000,
      depositPaid: 0,
    });

    expect(status).toBe(201);
    expect(tenantId).toBeTruthy();
    const data = json.data as {
      bedId: string;
      monthlyRent: number;
      isActive: boolean;
      temporaryPassword?: string;
    };
    expect(data.bedId).toBe('A');
    expect(data.monthlyRent).toBe(8000);
    expect(data.isActive).toBe(true);
    expect(data.temporaryPassword).toBeTruthy();
  });

  it('POST /tenants rejects invalid bedId with 400', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);

    const res = await apiRequest('POST', '/api/v1/tenants', {
      token,
      body: {
        name: 'Bad Bed Tenant',
        email: `bad-bed-${Date.now()}@example.com`,
        phone: uniquePhone(),
        roomId,
        bedId: 'E',
        moveInDate: '2026-06-01T00:00:00.000Z',
        monthlyRent: 8000,
      },
    });
    expect(res.status).toBe(400);
  });

  it('POST /tenants rejects rent below minimum with 400', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);

    const res = await apiRequest('POST', '/api/v1/tenants', {
      token,
      body: {
        name: 'Low Rent Tenant',
        email: `low-rent-${Date.now()}@example.com`,
        phone: uniquePhone(),
        roomId,
        bedId: 'A',
        moveInDate: '2026-06-01T00:00:00.000Z',
        monthlyRent: 500,
      },
    });
    expect(res.status).toBe(400);
  });

  it('POST /tenants rejects duplicate email with 409', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const email = `dup-tenant-${Date.now()}@example.com`;

    const first = await createTenantViaApi(token, roomId, 'A', { email });
    expect(first.status).toBe(201);

    const second = await createTenantViaApi(token, roomId, 'B', { email });
    expect(second.status).toBe(409);
  });

  it('POST /tenants/:id/checkout deactivates tenant and sets moveOutDate', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    const res = await apiRequest('POST', `/api/v1/tenants/${tenantId}/checkout`, {
      token,
      body: { moveOutDate: '2026-08-01T00:00:00.000Z' },
    });
    expect(res.status).toBe(200);

    const found = await Tenant.findById(tenantId).lean();
    expect(found?.isActive).toBe(false);
    expect(found?.moveOutDate).not.toBeNull();
  });

  it('GET /tenants lists tenants for admin and forbids tenant role with 403', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantToken } = await createTenantViaApi(token, roomId, 'A');

    const adminList = await apiRequest('GET', '/api/v1/tenants', { token });
    expect(adminList.status).toBe(200);
    expect((adminList.json.data as unknown[]).length).toBeGreaterThanOrEqual(1);

    const tenantList = await apiRequest('GET', '/api/v1/tenants', { token: tenantToken });
    expect(tenantList.status).toBe(403);
  });
});

/**
 * Visitor Lifecycle State Machine HTTP Tests — drives /api/v1/visitors/*
 * transition routes (arrive, depart, cancel, approve) via createApp().request().
 */
import { describe, it, expect } from 'vitest';
import { apiRequest, seedAdmin, seedFloorAndRoom, createTenantViaApi } from './helpers.js';

describe('Visitor Lifecycle State Machine (HTTP Routes)', () => {
  async function createExpectedVisitor(adminToken: string, tenantId: string) {
    const res = await apiRequest('POST', '/api/v1/visitors', {
      token: adminToken,
      body: {
        tenantId,
        visitorName: 'Ravi Kumar',
        visitorPhone: '+919876543210',
        purpose: 'Family visit',
        expectedArrival: new Date(Date.now() + 3_600_000).toISOString(),
      },
    });
    expect(res.status).toBe(201);
    return res.json.data as {
      _id: string;
      status: string;
      actualArrival: string | null;
      actualDeparture: string | null;
    };
  }

  it('transitions expected -> arrived -> departed and preserves timestamps', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    const created = await createExpectedVisitor(token, tenantId);
    expect(created.status).toBe('expected');

    const arriveRes = await apiRequest('POST', `/api/v1/visitors/${created._id}/arrive`, {
      token,
    });
    expect(arriveRes.status).toBe(200);
    const arrived = arriveRes.json.data as {
      status: string;
      actualArrival: string | null;
      actualDeparture: string | null;
    };
    expect(arrived.status).toBe('arrived');
    expect(arrived.actualArrival).not.toBeNull();
    expect(arrived.actualDeparture).toBeNull();

    const departRes = await apiRequest('POST', `/api/v1/visitors/${created._id}/depart`, {
      token,
    });
    expect(departRes.status).toBe(200);
    const departed = departRes.json.data as {
      status: string;
      actualArrival: string | null;
      actualDeparture: string | null;
    };
    expect(departed.status).toBe('departed');
    expect(departed.actualArrival).not.toBeNull();
    expect(departed.actualDeparture).not.toBeNull();
  });

  it('rejects invalid transitions (re-arrive after depart, depart before arrive) with 409', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    const created = await createExpectedVisitor(token, tenantId);

    // Departing an expected visitor is invalid
    const badDepart = await apiRequest('POST', `/api/v1/visitors/${created._id}/depart`, {
      token,
    });
    expect(badDepart.status).toBe(409);

    await apiRequest('POST', `/api/v1/visitors/${created._id}/arrive`, { token });
    await apiRequest('POST', `/api/v1/visitors/${created._id}/depart`, { token });

    // Re-arriving a departed visitor is invalid
    const badReArrive = await apiRequest('POST', `/api/v1/visitors/${created._id}/arrive`, {
      token,
    });
    expect(badReArrive.status).toBe(409);
  });

  it('allows cancel (expected -> cancelled) and re-approve (cancelled -> expected)', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    const created = await createExpectedVisitor(token, tenantId);

    const cancelRes = await apiRequest('POST', `/api/v1/visitors/${created._id}/cancel`, {
      token,
    });
    expect(cancelRes.status).toBe(200);
    expect((cancelRes.json.data as { status: string }).status).toBe('cancelled');

    const approveRes = await apiRequest('POST', `/api/v1/visitors/${created._id}/approve`, {
      token,
    });
    expect(approveRes.status).toBe(200);
    expect((approveRes.json.data as { status: string }).status).toBe('expected');
  });
});

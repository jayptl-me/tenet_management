/**
 * Visitor CRUD HTTP Route Tests — validates creation, validation, field aliasing,
 * listing, detail, update, delete, and tenant self-service via createApp().request().
 */
import { describe, it, expect } from 'vitest';
import { apiRequest, seedAdmin, seedFloorAndRoom, createTenantViaApi } from './helpers.js';

describe('Visitor HTTP Routes (/api/v1/visitors)', () => {
  it('POST /visitors creates a visitor and aliases visitorName -> name in response', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    const res = await apiRequest('POST', '/api/v1/visitors', {
      token,
      body: {
        tenantId,
        visitorName: 'Ravi Kumar',
        visitorPhone: '+919876543210',
        purpose: 'Family visit',
        expectedArrival: new Date(Date.now() + 3_600_000).toISOString(),
      },
    });

    expect(res.status).toBe(201);
    const data = res.json.data as Record<string, unknown>;
    expect(data.name).toBe('Ravi Kumar');
    expect(data.phone).toBe('+919876543210');
    expect(data.status).toBe('expected');
    expect(data.actualArrival).toBeNull();
    expect(data.actualDeparture).toBeNull();
  });

  it('POST /visitors rejects invalid phone number with 400', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    const res = await apiRequest('POST', '/api/v1/visitors', {
      token,
      body: {
        tenantId,
        visitorName: 'Bad Phone',
        visitorPhone: '12345',
        purpose: 'Delivery',
        expectedArrival: new Date(Date.now() + 3_600_000).toISOString(),
      },
    });
    expect(res.status).toBe(400);
  });

  it('tenant can register visitor and view via GET /visitors/my', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantToken } = await createTenantViaApi(token, roomId, 'A');

    const createRes = await apiRequest('POST', '/api/v1/visitors', {
      token: tenantToken,
      body: {
        visitorName: 'Priya Singh',
        visitorPhone: '+919876543211',
        purpose: 'Friend visit',
        expectedArrival: new Date(Date.now() + 3_600_000).toISOString(),
      },
    });
    expect(createRes.status).toBe(201);

    const myRes = await apiRequest('GET', '/api/v1/visitors/my', { token: tenantToken });
    expect(myRes.status).toBe(200);
    const list = myRes.json.data as Array<{ name: string }>;
    expect(list).toHaveLength(1);
    expect(list[0]?.name).toBe('Priya Singh');
  });

  it('PUT /visitors/:id updates and DELETE /visitors/:id deletes a visitor', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    const created = await apiRequest('POST', '/api/v1/visitors', {
      token,
      body: {
        tenantId,
        visitorName: 'Initial Name',
        visitorPhone: '+919876543212',
        purpose: 'Initial purpose',
        expectedArrival: new Date(Date.now() + 3_600_000).toISOString(),
      },
    });
    const visitorId = String((created.json.data as { _id: string })._id);

    const updated = await apiRequest('PUT', `/api/v1/visitors/${visitorId}`, {
      token,
      body: { purpose: 'Updated purpose' },
    });
    expect(updated.status).toBe(200);
    expect((updated.json.data as { purpose: string }).purpose).toBe('Updated purpose');

    const deleted = await apiRequest('DELETE', `/api/v1/visitors/${visitorId}`, { token });
    expect(deleted.status).toBe(200);

    const afterDelete = await apiRequest('GET', `/api/v1/visitors/${visitorId}`, { token });
    expect(afterDelete.status).toBe(404);
  });
});

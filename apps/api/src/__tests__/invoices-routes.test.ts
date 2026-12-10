/**
 * Invoices HTTP Route Tests (/api/v1/invoices/*).
 * Covers single & bulk generation, preview-bulk, tenant /my, status-counts,
 * aging, payment-status, update, and delete.
 */
import { describe, it, expect } from 'vitest';
import { apiRequest, seedAdmin, seedFloorAndRoom, createTenantViaApi } from './helpers.js';

describe('Invoices HTTP Routes (/api/v1/invoices)', () => {
  it('supports preview-bulk, generate-bulk, list, status-counts, and aging', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2, 9000);
    await createTenantViaApi(token, roomId, 'A', { monthlyRent: 9000 });
    await createTenantViaApi(token, roomId, 'B', { monthlyRent: 9000 });
    const month = '2026-08';

    const preview = await apiRequest('GET', `/api/v1/invoices/preview-bulk?month=${month}`, {
      token,
    });
    expect(preview.status).toBe(200);

    const bulk = await apiRequest('POST', '/api/v1/invoices/generate-bulk', {
      token,
      body: { month },
    });
    expect(bulk.status).toBe(200);

    const list = await apiRequest('GET', `/api/v1/invoices?month=${month}`, { token });
    expect(list.status).toBe(200);
    expect((list.json.data as unknown[]).length).toBe(2);

    const counts = await apiRequest('GET', '/api/v1/invoices/status-counts', { token });
    expect(counts.status).toBe(200);

    const aging = await apiRequest('GET', '/api/v1/invoices/aging', { token });
    expect(aging.status).toBe(200);
  });

  it('tenant GET /invoices/my returns only own invoices and admin can update/delete', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2, 8500);
    const { tenantId, tenantToken } = await createTenantViaApi(token, roomId, 'A', {
      monthlyRent: 8500,
    });
    const month = '2026-09';

    const created = await apiRequest('POST', '/api/v1/invoices/generate-single', {
      token,
      body: { tenantId, month },
    });
    expect(created.status).toBe(201);
    const inv = created.json.data as { id?: string; _id?: string };
    const invoiceId = String(inv._id ?? inv.id ?? '');

    const myRes = await apiRequest('GET', '/api/v1/invoices/my', { token: tenantToken });
    expect(myRes.status).toBe(200);
    expect((myRes.json.data as unknown[]).length).toBe(1);

    const statusRes = await apiRequest('GET', `/api/v1/invoices/${invoiceId}/payment-status`, {
      token: tenantToken,
    });
    expect(statusRes.status).toBe(200);

    const updated = await apiRequest('PUT', `/api/v1/invoices/${invoiceId}`, {
      token,
      body: { otherCharges: 250 },
    });
    expect(updated.status).toBe(200);

    const deleted = await apiRequest('DELETE', `/api/v1/invoices/${invoiceId}`, { token });
    expect(deleted.status).toBe(200);
  });
});

/**
 * Invoice + Payment HTTP Integration Tests (finance critical flow).
 *
 * Drives the real /api/v1/invoices/generate-single, /api/v1/payments/offline,
 * /api/v1/invoices/:id, and /api/v1/payments/summary HTTP endpoints via
 * createApp().request().
 */
import { describe, it, expect } from 'vitest';
import { apiRequest, seedAdmin, seedFloorAndRoom, createTenantViaApi } from './helpers.js';

describe('Invoice-Payment HTTP Happy Path', () => {
  it('POST /invoices/generate-single + full POST /payments/offline marks invoice paid', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2, 9500);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A', { monthlyRent: 9500 });
    const month = '2026-03';

    const invRes = await apiRequest('POST', '/api/v1/invoices/generate-single', {
      token,
      body: { tenantId, month },
    });
    expect(invRes.status).toBe(201);
    const inv = invRes.json.data as {
      id?: string;
      _id?: string;
      status: string;
      month: string;
      rentAmount: number;
      totalAmount: number;
    };
    const invoiceId = String(inv._id ?? inv.id ?? '');
    expect(invoiceId).toBeTruthy();
    expect(inv.status).toBe('sent');
    expect(inv.month).toBe(month);
    expect(inv.rentAmount).toBe(9500);
    expect(inv.totalAmount).toBeGreaterThanOrEqual(9500);

    const payRes = await apiRequest('POST', '/api/v1/payments/offline', {
      token,
      body: {
        tenantId,
        invoiceId,
        amount: inv.totalAmount,
        method: 'cash',
        paidAt: new Date().toISOString(),
      },
    });
    expect(payRes.status).toBe(201);
    const payment = payRes.json.data as { status: string; paidAt?: string };
    expect(payment.status).toBe('paid');
    expect(payment.paidAt).toBeTruthy();

    const detailRes = await apiRequest('GET', `/api/v1/invoices/${invoiceId}`, { token });
    expect(detailRes.status).toBe(200);
    const updatedInv = detailRes.json.data as { status: string };
    expect(updatedInv.status).toBe('paid');
  });

  it('partial offline payment leaves invoice in partial status', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2, 10000);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A', { monthlyRent: 10000 });
    const month = '2026-04';

    const invRes = await apiRequest('POST', '/api/v1/invoices/generate-single', {
      token,
      body: { tenantId, month },
    });
    expect(invRes.status).toBe(201);
    const inv = invRes.json.data as { id?: string; _id?: string; totalAmount: number };
    const invoiceId = String(inv._id ?? inv.id ?? '');
    expect(inv.totalAmount).toBe(10000);

    const payRes = await apiRequest('POST', '/api/v1/payments/offline', {
      token,
      body: {
        tenantId,
        invoiceId,
        amount: 5000,
        method: 'cash',
        paidAt: new Date().toISOString(),
      },
    });
    expect(payRes.status).toBe(201);

    const detailRes = await apiRequest('GET', `/api/v1/invoices/${invoiceId}`, { token });
    expect(detailRes.status).toBe(200);
    expect((detailRes.json.data as { status: string }).status).toBe('partial');
  });

  it('GET /payments/summary reflects expected and collected totals before and after payment', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2, 8000);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A', { monthlyRent: 8000 });
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const invRes = await apiRequest('POST', '/api/v1/invoices/generate-single', {
      token,
      body: { tenantId, month },
    });
    expect(invRes.status).toBe(201);
    const inv = invRes.json.data as { id?: string; _id?: string; totalAmount: number };
    const invoiceId = String(inv._id ?? inv.id ?? '');
    expect(inv.totalAmount).toBe(8000);

    const beforeRes = await apiRequest('GET', `/api/v1/payments/summary?month=${month}`, { token });
    expect(beforeRes.status).toBe(200);
    const before = beforeRes.json.data as { month: string; expected: number; collected: number };
    expect(before.month).toBe(month);
    expect(before.expected).toBeGreaterThanOrEqual(8000);
    expect(before.collected).toBe(0);

    const payRes = await apiRequest('POST', '/api/v1/payments/offline', {
      token,
      body: {
        tenantId,
        invoiceId,
        amount: 8000,
        method: 'upi',
        paidAt: new Date().toISOString(),
      },
    });
    expect(payRes.status).toBe(201);

    const afterRes = await apiRequest('GET', `/api/v1/payments/summary?month=${month}`, { token });
    expect(afterRes.status).toBe(200);
    const after = afterRes.json.data as { expected: number; collected: number; pending: number };
    expect(after.collected).toBeGreaterThanOrEqual(8000);
    expect(after.expected).toBeGreaterThanOrEqual(after.collected);
    expect(after.pending).toBe(after.expected - after.collected);
  });
});

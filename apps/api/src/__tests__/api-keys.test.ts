import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { ApiKey } from '../models/apiKey.js';
import { Payment } from '../models/payment.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { Floor } from '../models/floor.js';
import { Invoice } from '../models/invoice.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import {
  checkApiKeyRateLimit,
  generalMutationLimiter,
  resetRateLimitStore,
} from '../middleware/rateLimiter.js';
import apiKeyRoutes from '../routes/apiKeys.js';
import { createExportsRouter } from '../routes/exports.js';
import paymentRoutes from '../routes/payments.js';

function buildTestApp() {
  const app = new Hono();
  app.use('/api/v1/*', generalMutationLimiter);
  app.route('/api/v1/api-keys', apiKeyRoutes);
  app.route('/api/v1/exports', createExportsRouter());
  app.route('/api/v1/payments', paymentRoutes);
  app.onError(globalErrorHandler);
  return app;
}

describe('Scoped API keys, authGuard, requireScope, and per-key rate limiting', () => {
  let app: Hono;
  let adminToken: string;
  let tenantToken: string;
  let adminUserId: string;

  beforeEach(async () => {
    resetRateLimitStore();
    app = buildTestApp();

    const admin = await User.create({
      name: 'API Key Admin',
      email: 'apikey-admin@test.com',
      phone: '+919900000001',
      passwordHash: 'hashed-password-value',
      role: 'admin',
      isActive: true,
    });
    adminUserId = String(admin._id);
    adminToken = await signAccessToken({ sub: adminUserId, role: 'admin' });

    const tenantUser = await User.create({
      name: 'Tenant User',
      email: 'apikey-tenant@test.com',
      phone: '+919900000002',
      passwordHash: 'hashed-password-value',
      role: 'tenant',
      isActive: true,
    });
    tenantToken = await signAccessToken({ sub: String(tenantUser._id), role: 'tenant' });

    const floor = await Floor.create({
      floorNumber: 1,
      label: 'First Floor',
      totalRooms: 10,
    });
    const room = await Room.create({
      roomNumber: '101',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 10000,
      beds: [
        { bedId: 'A', isOccupied: true },
        { bedId: 'B', isOccupied: false },
      ],
    });
    const tenant = await Tenant.create({
      userId: tenantUser._id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 10000,
      depositAmount: 10000,
      isActive: true,
    });
    const invoice = await Invoice.create({
      invoiceNumber: 'INV-202612-001',
      tenantId: tenant._id,
      month: '2026-12',
      rentAmount: 10000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 10000,
      dueDate: new Date('2026-12-05'),
      status: 'paid',
    });
    await Payment.create({
      tenantId: tenant._id,
      invoiceId: invoice._id,
      amount: 10000,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-12',
      dueDate: new Date('2026-12-05'),
      paidAt: new Date('2026-12-02'),
    });
  });

  it('creates a scoped API key, returns secret once, and stores only SHA-256 hash + prefix', async () => {
    const createRes = await app.request('/api/v1/api-keys', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Accounting Sync',
        description: 'Monthly CSV exports and payment reads',
        scopes: ['exports:read', 'payments:read'],
      }),
    });

    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      success: boolean;
      data: { id: string; prefix: string; secret: string; scopes: string[]; keyHash?: string };
    };
    expect(created.success).toBe(true);
    expect(created.data.secret).toMatch(/^tnt_sk_[a-f0-9]{48}$/);
    expect(created.data.prefix).toBe(created.data.secret.slice(0, 15));
    expect(created.data.scopes).toEqual(['exports:read', 'payments:read']);
    expect(created.data.keyHash).toBeUndefined();

    // Verify MongoDB stores SHA-256 hash and not the raw secret
    const dbDoc = await ApiKey.findById(created.data.id).select('+keyHash').lean();
    expect(dbDoc).toBeTruthy();
    expect(dbDoc?.keyHash).toMatch(/^[a-f0-9]{64}$/);
    expect(dbDoc?.keyHash).not.toBe(created.data.secret);

    // Listing and fetching never expose secret or keyHash
    const listRes = await app.request('/api/v1/api-keys', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(listRes.status).toBe(200);
    const listed = (await listRes.json()) as {
      data: Array<{ id: string; prefix: string; secret?: string; keyHash?: string }>;
    };
    expect(listed.data).toHaveLength(1);
    expect(listed.data[0]?.secret).toBeUndefined();
    expect(listed.data[0]?.keyHash).toBeUndefined();
  });

  it('authenticates GET /api/v1/exports/payments via X-API-Key and Authorization: ApiKey, and enforces scopes', async () => {
    const createExportKey = await app.request('/api/v1/api-keys', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Exports Only',
        scopes: ['exports:read'],
      }),
    });
    const exportKey = ((await createExportKey.json()) as { data: { secret: string } }).data.secret;

    // 1. X-API-Key header succeeds with 200 CSV
    const csvRes1 = await app.request('/api/v1/exports/payments', {
      headers: { 'X-API-Key': exportKey },
    });
    expect(csvRes1.status).toBe(200);
    expect(csvRes1.headers.get('content-type')).toContain('text/csv');
    const csvText = await csvRes1.text();
    expect(csvText.length).toBeGreaterThan(0);

    // 2. Authorization: ApiKey <key> succeeds with 200 CSV
    const csvRes2 = await app.request('/api/v1/exports/payments', {
      headers: { Authorization: `ApiKey ${exportKey}` },
    });
    expect(csvRes2.status).toBe(200);

    // 3. Missing scope (payments:read) -> 403 FORBIDDEN
    const paymentsRes = await app.request('/api/v1/payments', {
      headers: { 'X-API-Key': exportKey },
    });
    expect(paymentsRes.status).toBe(403);
    const forbiddenBody = (await paymentsRes.json()) as { error: { code: string } };
    expect(forbiddenBody.error.code).toBe('FORBIDDEN');

    // 4. API key cannot manage other API keys (adminOnly rejects api_key role)
    const manageRes = await app.request('/api/v1/api-keys', {
      headers: { 'X-API-Key': exportKey },
    });
    expect(manageRes.status).toBe(403);

    // 5. Key with only payments:read fails exports with 403 but succeeds on GET /payments
    const createPayKey = await app.request('/api/v1/api-keys', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Payments Only',
        scopes: ['payments:read'],
      }),
    });
    const payKey = ((await createPayKey.json()) as { data: { secret: string } }).data.secret;

    const deniedExport = await app.request('/api/v1/exports/payments', {
      headers: { 'X-API-Key': payKey },
    });
    expect(deniedExport.status).toBe(403);

    const allowedPayments = await app.request('/api/v1/payments', {
      headers: { 'X-API-Key': payKey },
    });
    expect(allowedPayments.status).toBe(200);

    // 6. Existing human admin JWT continues to work on exports & tenant JWT stays forbidden
    const adminExport = await app.request('/api/v1/exports/payments', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(adminExport.status).toBe(200);

    const tenantExport = await app.request('/api/v1/exports/payments', {
      headers: { Authorization: `Bearer ${tenantToken}` },
    });
    expect(tenantExport.status).toBe(403);
  });

  it('soft-revokes and rotates API keys while retaining audit records and rejecting revoked keys with 401', async () => {
    const createRes = await app.request('/api/v1/api-keys', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'ERP Key',
        scopes: ['exports:read'],
      }),
    });
    const created = (await createRes.json()) as { data: { id: string; secret: string } };

    // Rotate key -> old key revoked, new key issued
    const rotateRes = await app.request(`/api/v1/api-keys/${created.data.id}/rotate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(rotateRes.status).toBe(201);
    const rotated = (await rotateRes.json()) as {
      data: { id: string; secret: string; rotatedFromId: string; revokedKeyId: string };
    };
    expect(rotated.data.revokedKeyId).toBe(created.data.id);
    expect(rotated.data.rotatedFromId).toBe(created.data.id);

    // Old key is immediately rejected with 401 UNAUTHORIZED
    const oldKeyRes = await app.request('/api/v1/exports/payments', {
      headers: { 'X-API-Key': created.data.secret },
    });
    expect(oldKeyRes.status).toBe(401);

    // Old key record is still retained in MongoDB with revokedAt set (never hard-deleted)
    const oldDoc = await ApiKey.findById(created.data.id).lean();
    expect(oldDoc).toBeTruthy();
    expect(oldDoc?.revokedAt).toBeInstanceOf(Date);

    // New rotated key works
    const newKeyRes = await app.request('/api/v1/exports/payments', {
      headers: { 'X-API-Key': rotated.data.secret },
    });
    expect(newKeyRes.status).toBe(200);

    // Soft-revoke the new key
    const revokeRes = await app.request(`/api/v1/api-keys/${rotated.data.id}/revoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(revokeRes.status).toBe(200);

    const revokedUse = await app.request('/api/v1/exports/payments', {
      headers: { 'X-API-Key': rotated.data.secret },
    });
    expect(revokedUse.status).toBe(401);
  });

  it('handles concurrent requests with the same API key without refresh reuse errors and isolates per-key rate limits', async () => {
    const createRes = await app.request('/api/v1/api-keys', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Concurrent Worker',
        scopes: ['exports:read', 'payments:read'],
      }),
    });
    const created = (await createRes.json()) as { data: { id: string; secret: string } };

    // Fire 10 concurrent requests with the same API key
    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        app.request('/api/v1/payments', {
          headers: { 'X-API-Key': created.data.secret },
        }),
      ),
    );
    for (const res of responses) {
      expect(res.status).toBe(200);
    }

    // Per-key rate limiter isolates key A from key B
    const keyAId = new mongoose.Types.ObjectId().toString();
    const keyBId = new mongoose.Types.ObjectId().toString();
    expect(checkApiKeyRateLimit(keyAId, 2, 60_000, { enforceInDevOrTest: true }).allowed).toBe(
      true,
    );
    expect(checkApiKeyRateLimit(keyAId, 2, 60_000, { enforceInDevOrTest: true }).allowed).toBe(
      true,
    );
    const limited = checkApiKeyRateLimit(keyAId, 2, 60_000, { enforceInDevOrTest: true });
    expect(limited.allowed).toBe(false);
    expect(limited.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    // Key B is completely unaffected by key A hitting its limit
    expect(checkApiKeyRateLimit(keyBId, 2, 60_000, { enforceInDevOrTest: true }).allowed).toBe(
      true,
    );
  });
});

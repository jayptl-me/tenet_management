import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { Types } from 'mongoose';
import { User } from '../models/user.js';
import { AuditLog } from '../models/auditLog.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import auditRoutes from '../routes/audit.js';

type AnyDoc = Record<string, unknown>;

function buildTestApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/audit-logs', auditRoutes);
  app.route('/', api);
  return app;
}

const app = buildTestApp();

async function req(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<{ status: number; json: AnyDoc }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: AnyDoc = {};
  try {
    json = JSON.parse(text) as AnyDoc;
  } catch {
    json = { rawText: text };
  }
  return { status: res.status, json };
}

async function createAdminToken() {
  const admin = await new User({
    name: 'Audit Test Admin',
    email: `audit-admin-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`,
    phone: `+9100${'10'}${String(String(Math.floor(10000000 + Math.random() * 89999999)))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'hashed-password',
    role: 'admin',
    status: 'active',
  }).save();
  const token = await signAccessToken({
    sub: String(admin._id),
    role: 'admin',
    email: admin.email,
  });
  return { admin, token };
}

describe('GET /api/v1/audit-logs & POST /api/v1/audit-logs/log-export', () => {
  it('matches audit entries when pasting a resourceId into search', async () => {
    const { admin, token } = await createAdminToken();
    const targetFloorId = new Types.ObjectId().toHexString();
    const otherFloorId = new Types.ObjectId().toHexString();

    await new AuditLog({
      userId: admin._id,
      action: 'update',
      resource: 'floor',
      resourceId: targetFloorId,
      details: { floorId: targetFloorId, label: 'Floor 2' },
    }).save();

    await new AuditLog({
      userId: admin._id,
      action: 'update',
      resource: 'floor',
      resourceId: otherFloorId,
      details: { floorId: otherFloorId, label: 'Floor 3' },
    }).save();

    const res = await req('GET', `/api/v1/audit-logs?search=${targetFloorId}`, { token });
    expect(res.status).toBe(200);
    expect(res.json.success).toBe(true);
    const rows = res.json.data as Array<{ resourceId: string; resource: string }>;
    expect(rows.length).toBe(1);
    expect(rows[0].resourceId).toBe(targetFloorId);
    expect(rows[0].resource).toBe('floor');
  });

  it('filters strictly by resource and resourceId query parameters', async () => {
    const { admin, token } = await createAdminToken();
    const floorId = new Types.ObjectId().toHexString();
    const paymentId = new Types.ObjectId().toHexString();

    await new AuditLog({
      userId: admin._id,
      action: 'create',
      resource: 'floor',
      resourceId: floorId,
      details: { name: 'Ground Floor' },
    }).save();

    await new AuditLog({
      userId: admin._id,
      action: 'payment_verify',
      resource: 'payment',
      resourceId: paymentId,
      details: { amount: 8500 },
    }).save();

    const res = await req('GET', `/api/v1/audit-logs?resource=floor&resourceId=${floorId}`, {
      token,
    });
    expect(res.status).toBe(200);
    expect(res.json.success).toBe(true);
    const rows = res.json.data as Array<{ resourceId: string; resource: string }>;
    expect(rows.length).toBe(1);
    expect(rows[0].resource).toBe('floor');
    expect(rows[0].resourceId).toBe(floorId);
  });

  it('logs recordCount and format on POST /api/v1/audit-logs/log-export', async () => {
    const { token } = await createAdminToken();

    const exportRes = await req('POST', '/api/v1/audit-logs/log-export', {
      token,
      body: { resource: 'audit_logs', recordCount: 450, format: 'csv' },
    });
    expect(exportRes.status).toBe(200);
    expect(exportRes.json.success).toBe(true);

    const listRes = await req('GET', '/api/v1/audit-logs?action=export&resource=audit_logs', {
      token,
    });
    expect(listRes.status).toBe(200);
    const rows = listRes.json.data as Array<{
      action: string;
      resource: string;
      details: { resource: string; recordCount: number; format: string };
    }>;
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows[0].details.recordCount).toBe(450);
    expect(rows[0].details.format).toBe('csv');
  });
});

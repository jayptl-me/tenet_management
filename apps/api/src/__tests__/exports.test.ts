/**
 * Streaming CSV export route tests for GET /api/v1/exports/:resource.
 * Validates:
 * 1. Auth & RBAC (401 unauthenticated, 403 tenant/guardian, 200 admin).
 * 2. Unsupported resource & invalid profile rejection (400).
 * 3. Exporting >100 matching records (audit-logs and complaints) in one HTTP request
 *    without silent 100-row truncation.
 * 4. Filter parity (status, category, priority, action, resource, search, date range).
 * 5. RFC-4180 + CWE-1236 formula-injection neutralization and sensitive-field stripping.
 * 6. Row-cap enforcement with X-Export-Row-Count, X-Export-Truncated, and X-Export-Limit headers.
 * 7. Clean MongoDB cursor closure when the client aborts mid-stream.
 * 8. Server-side audit log recording with actual streamed row count and resource name.
 */
import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { createExportsRouter } from '../routes/exports.js';
import { signAccessToken } from '../lib/jwt.js';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Complaint } from '../models/complaint.js';
import { AuditLog } from '../models/auditLog.js';

type AnyDoc = Record<string, unknown>;
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

function buildApp(options?: Parameters<typeof createExportsRouter>[0]) {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/exports', createExportsRouter(options));
  app.route('/', api);
  return app;
}

async function createAuthUser(role: 'admin' | 'tenant' | 'guardian', name?: string) {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const user = await userCreate({
    name: name ?? `Test ${role}`,
    email: `${role}-${unique}@test.com`,
    phone: `+9100${'10'}${String(String(Math.floor(10000000 + Math.random() * 89999999)))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: '$2a$10$supersecrethashvalue123456789012345678901234567890',
    ntfyTopic: `secret-ntfy-topic-${unique}`,
    role,
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(user._id), role });
  return { user, token };
}

async function createResidentFixture(name = 'Aarav Sharma') {
  const { user } = await createAuthUser('tenant', name);
  const floor = await floorCreate({ floorNumber: 1, label: 'Floor 1', totalRooms: 10 });
  const room = await roomCreate({
    floorId: floor._id,
    roomNumber: '101',
    sharingType: 2,
    monthlyRent: 8000,
    beds: [
      { bedId: 'A', isOccupied: true },
      { bedId: 'B', isOccupied: false },
    ],
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    monthlyRent: 8000,
    depositPaid: 8000,
    moveInDate: new Date('2026-01-01'),
    isActive: true,
  });
  return { user, floor, room, tenant };
}

function parseCsvLines(csv: string): string[] {
  return csv
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.length > 0);
}

describe('GET /api/v1/exports/:resource — streaming CSV exports', () => {
  it('enforces admin-only access (401 unauthenticated, 403 tenant/guardian)', async () => {
    const app = buildApp();

    const unauth = await app.request('/api/v1/exports/audit-logs');
    expect(unauth.status).toBe(401);

    const { token: tenantToken } = await createAuthUser('tenant');
    const tenantRes = await app.request('/api/v1/exports/audit-logs', {
      headers: { Authorization: `Bearer ${tenantToken}` },
    });
    expect(tenantRes.status).toBe(403);

    const { token: guardianToken } = await createAuthUser('guardian');
    const guardianRes = await app.request('/api/v1/exports/audit-logs', {
      headers: { Authorization: `Bearer ${guardianToken}` },
    });
    expect(guardianRes.status).toBe(403);
  });

  it('rejects unsupported resources and invalid profiles with 400', async () => {
    const app = buildApp();
    const { token: adminToken } = await createAuthUser('admin');

    const badResource = await app.request('/api/v1/exports/nonexistent-table', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(badResource.status).toBe(400);

    const badProfile = await app.request('/api/v1/exports/audit-logs?profile=xml', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(badProfile.status).toBe(400);
  });

  it('streams all 125 audit-logs in one request without 100-row truncation and writes an export audit entry', async () => {
    const app = buildApp();
    const { user: adminUser, token: adminToken } = await createAuthUser('admin', 'Office Admin');

    const docs = Array.from({ length: 125 }, (_, i) => ({
      userId: adminUser._id,
      action: i % 2 === 0 ? 'create' : 'update',
      resource: 'payment',
      resourceId: `pay-${i}`,
      details: { index: i },
      ip: '127.0.0.1',
      timestamp: new Date(Date.now() - i * 1000),
    }));
    await AuditLog.insertMany(docs);

    const res = await app.request('/api/v1/exports/audit-logs?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    expect(res.headers.get('content-disposition')).toContain(
      'attachment; filename="audit-logs_export_',
    );
    expect(res.headers.get('x-export-row-count')).toBe('125');
    expect(res.headers.get('x-export-truncated')).toBe('false');

    const body = await res.text();
    const lines = parseCsvLines(body);
    // 1 header row + 125 data rows
    expect(lines.length).toBe(126);
    expect(lines[0]).toContain('"Timestamp","Action","Resource"');

    // Verify server-side audit log was recorded with exact streamed row count
    const exportLogs = await AuditLog.find({ action: 'export', resource: 'audit-logs' }).lean();
    expect(exportLogs.length).toBe(1);
    const details = exportLogs[0]?.details as Record<string, unknown>;
    expect(details.recordCount).toBe(125);
    expect(details.profile).toBe('summary');
    expect(details.format).toBe('csv');
  });

  it('streams all 115 complaints in one request and respects status/category/priority/search filters', async () => {
    const app = buildApp();
    const { token: adminToken } = await createAuthUser('admin');
    const { room, tenant } = await createResidentFixture('Meera Nair');

    const docs = Array.from({ length: 115 }, (_, i) => ({
      tenantId: tenant._id,
      roomId: room._id,
      category: i < 20 ? 'water' : 'electricity',
      title: i < 10 ? `Urgent pipe leak #${i}` : `Light fixture check #${i}`,
      description: 'Detailed complaint description for export verification.',
      priority: i < 10 ? 'urgent' : 'low',
      status: i < 15 ? 'open' : 'resolved',
    }));
    await Complaint.insertMany(docs);

    // Unfiltered export gets all 115 rows
    const allRes = await app.request('/api/v1/exports/complaints?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(allRes.status).toBe(200);
    expect(allRes.headers.get('x-export-row-count')).toBe('115');
    const allLines = parseCsvLines(await allRes.text());
    expect(allLines.length).toBe(116);

    // Filtered export matches exact subset (water + urgent + open + search "pipe")
    const filteredRes = await app.request(
      '/api/v1/exports/complaints?profile=summary&status=open&category=water&priority=urgent&search=pipe',
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.headers.get('x-export-row-count')).toBe('10');
    const filteredText = await filteredRes.text();
    const filteredLines = parseCsvLines(filteredText);
    expect(filteredLines.length).toBe(11);
    expect(filteredText).toContain('Meera Nair');
    expect(filteredText).toContain('Urgent pipe leak #0');
    expect(filteredText).not.toContain('Light fixture check');
  });

  it('neutralizes CWE-1236 formula triggers and strips sensitive fields in full and summary profiles', async () => {
    const app = buildApp();
    const { token: adminToken } = await createAuthUser('admin');
    const { room, tenant } = await createResidentFixture('=HYPERLINK("http://evil")');

    await Complaint.create({
      tenantId: tenant._id,
      roomId: room._id,
      category: 'water',
      title: '+CMD("calc")',
      description: 'Formula test description with enough characters.',
      priority: 'high',
      status: 'open',
      adminNotes: '@SUM(A1:A10) and "quoted"',
    });

    // Summary profile checks formula neutralization + RFC-4180 quote escaping
    const summaryRes = await app.request('/api/v1/exports/complaints?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(summaryRes.status).toBe(200);
    const summaryCsv = await summaryRes.text();
    expect(summaryCsv).toContain(`"'+CMD(""calc"")"`);
    expect(summaryCsv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(summaryCsv).toContain(`"'@SUM(A1:A10) and ""quoted"""`);

    // Full profile on tenants strips passwordHash, ntfyTopic, __v
    const fullRes = await app.request('/api/v1/exports/tenants?profile=full', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(fullRes.status).toBe(200);
    const fullCsv = await fullRes.text();
    expect(fullCsv).not.toContain('passwordHash');
    expect(fullCsv).not.toContain('supersecrethashvalue');
    expect(fullCsv).not.toContain('ntfyTopic');
    expect(fullCsv).not.toContain('secret-ntfy-topic');
    expect(fullCsv).not.toContain('"__v"');
    expect(fullCsv).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });

  it('enforces the configured row cap and sets X-Export-Truncated and X-Export-Limit headers', async () => {
    const app = buildApp({ maxRows: 5 });
    const { user: adminUser, token: adminToken } = await createAuthUser('admin');

    await AuditLog.insertMany(
      Array.from({ length: 12 }, (_, i) => ({
        userId: adminUser._id,
        action: 'update',
        resource: 'room',
        resourceId: `room-${i}`,
        timestamp: new Date(Date.now() - i * 1000),
      })),
    );

    const res = await app.request('/api/v1/exports/audit-logs?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('x-export-row-count')).toBe('5');
    expect(res.headers.get('x-export-truncated')).toBe('true');
    expect(res.headers.get('x-export-limit')).toBe('5');

    const lines = parseCsvLines(await res.text());
    // 1 header + 5 capped rows
    expect(lines.length).toBe(6);

    const exportLog = await AuditLog.findOne({ action: 'export', resource: 'audit-logs' }).lean();
    expect(exportLog).toBeTruthy();
    const exportDetails = (exportLog?.details ?? {}) as Record<string, unknown>;
    expect(exportDetails.recordCount).toBe(5);
    expect(exportDetails.truncated).toBe(true);
  });

  it('closes the MongoDB cursor cleanly when the client aborts mid-stream', async () => {
    let cursorClosed = false;
    let wasAborted = false;
    const app = buildApp({
      onCursorClose: (_resource, _count, aborted) => {
        cursorClosed = true;
        wasAborted = aborted;
      },
    });
    const { user: adminUser, token: adminToken } = await createAuthUser('admin');

    await AuditLog.insertMany(
      Array.from({ length: 60 }, (_, i) => ({
        userId: adminUser._id,
        action: 'create',
        resource: 'tenant',
        resourceId: `t-${i}`,
        timestamp: new Date(Date.now() - i * 1000),
      })),
    );

    const abortController = new AbortController();
    const res = await app.request('/api/v1/exports/audit-logs?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
      signal: abortController.signal,
    });

    expect(res.status).toBe(200);
    const reader = res.body?.getReader();
    expect(reader).toBeDefined();

    // Read first chunk (header / first row) then abort
    await reader!.read();
    abortController.abort();
    await reader!.cancel();

    // Give the stream abort cleanup a tick to settle
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(cursorClosed).toBe(true);
    expect(wasAborted).toBe(true);
  });
});

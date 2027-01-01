/**
 * Tenant lifecycle alerts, rent audit logs, guardian statement PDF access,
 * and 30-day signed statement download links.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import pino from 'pino';
import { Writable } from 'node:stream';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { Notification } from '../models/notification.js';
import { AuditLog } from '../models/auditLog.js';
import { env, parseEnv } from '../lib/env.js';
import { signAccessToken, signStatementToken } from '../lib/jwt.js';
import { logger, LOGGER_REDACT_PATHS } from '../lib/logger.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import tenantRoutes from '../routes/tenants.js';
import * as emailService from '../services/email.service.js';
import * as notificationService from '../services/notification.service.js';
import { resolveRequestOrigin } from '../services/tenant-lifecycle-alerts.service.js';

type AnyDoc = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/tenants', tenantRoutes);
app.route('/', api);

let seq = 0;

async function seedFixture() {
  seq += 1;
  const tag = `${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 6)}`;

  const floor = await Floor.create({
    floorNumber: 700000 + seq,
    label: `Lifecycle Floor ${seq}`,
    totalRooms: 2,
  });

  const room1 = await Room.create({
    roomNumber: `L${seq}A`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });

  const room2 = await Room.create({
    roomNumber: `L${seq}B`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 9500,
    beds: Room.generateBeds(2),
  });

  const adminUser = await User.create({
    name: 'Office Admin',
    email: `admin-${tag}@example.com`,
    phone: `+9100${'10'}${String(String(10000000 + seq).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });

  const residentUser = await User.create({
    name: 'Aarav Resident',
    email: `resident-${tag}@example.com`,
    phone: `+9100${'11'}${String(String(10000000 + seq).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: true,
  });

  const tenant = await Tenant.create({
    userId: residentUser._id,
    roomId: room1._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-15T00:00:00.000Z'),
    monthlyRent: 8000,
    depositPaid: 16000,
    isActive: true,
  });

  // Mark bed A occupied
  const bedA = room1.beds.find((b) => b.bedId === 'A');
  if (bedA) {
    bedA.isOccupied = true;
    bedA.tenantId = tenant._id as unknown as mongoose.Schema.Types.ObjectId;
    room1.occupancyCount = 1;
    await room1.save();
  }

  const guardianUser = await User.create({
    name: 'Meera Guardian',
    email: `guardian-${tag}@example.com`,
    phone: `+9100${'12'}${String(String(10000000 + seq).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'guardian',
    isActive: true,
  });

  const guardian = await Guardian.create({
    userId: guardianUser._id,
    tenantId: tenant._id,
    name: 'Meera Guardian',
    phone: guardianUser.phone,
    email: guardianUser.email,
    relation: 'mother',
    isActive: true,
  });

  const otherGuardianUser = await User.create({
    name: 'Unrelated Guardian',
    email: `other-guardian-${tag}@example.com`,
    phone: `+9100${'13'}${String(String(10000000 + seq).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'guardian',
    isActive: true,
  });

  const otherResidentUser = await User.create({
    name: 'Other Resident',
    email: `other-resident-${tag}@example.com`,
    phone: `+9100${'14'}${String(String(10000000 + seq).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: true,
  });

  const otherTenant = await Tenant.create({
    userId: otherResidentUser._id,
    roomId: room2._id,
    bedId: 'A',
    moveInDate: new Date('2026-02-01T00:00:00.000Z'),
    monthlyRent: 9500,
    isActive: true,
  });

  await Guardian.create({
    userId: otherGuardianUser._id,
    tenantId: otherTenant._id,
    name: 'Unrelated Guardian',
    phone: otherGuardianUser.phone,
    email: otherGuardianUser.email,
    relation: 'father',
    isActive: true,
  });

  const adminToken = await signAccessToken({
    sub: String(adminUser._id),
    role: 'admin',
  });
  const residentToken = await signAccessToken({
    sub: String(residentUser._id),
    role: 'tenant',
  });
  const guardianToken = await signAccessToken({
    sub: String(guardianUser._id),
    role: 'guardian',
  });
  const otherGuardianToken = await signAccessToken({
    sub: String(otherGuardianUser._id),
    role: 'guardian',
  });

  return {
    room1,
    room2,
    adminUser,
    residentUser,
    tenant,
    guardianUser,
    guardian,
    otherGuardianUser,
    adminToken,
    residentToken,
    guardianToken,
    otherGuardianToken,
  };
}

async function reqJson(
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
  return { status: res.status, json: (await res.json()) as AnyDoc };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Tenant lifecycle alerts, rent audit logs, and signed statement links', () => {
  it('PUT /:id sends alerts to resident + active guardians and writes audit logs on rent edit and room transfer', async () => {
    const f = await seedFixture();

    // 1. Monthly rent edit
    const rentRes = await reqJson('PUT', `/api/v1/tenants/${String(f.tenant._id)}`, {
      token: f.adminToken,
      body: { monthlyRent: 9200 },
    });
    expect(rentRes.status).toBe(200);

    const rentAudits = await AuditLog.find({
      resource: 'tenant',
      resourceId: String(f.tenant._id),
      action: 'update',
    }).lean();
    expect(rentAudits.length).toBe(1);
    expect(rentAudits[0]?.details).toMatchObject({
      rentChange: true,
      fromMonthlyRent: 8000,
      toMonthlyRent: 9200,
    });

    const rentNotifs = await Notification.find({ type: 'service_update' }).lean();
    expect(rentNotifs.length).toBe(1);
    const rentRecipients = (rentNotifs[0]?.recipientUserIds ?? []).map(String);
    expect(rentRecipients).toContain(String(f.residentUser._id));
    expect(rentRecipients).toContain(String(f.guardianUser._id));
    expect(rentRecipients).not.toContain(String(f.otherGuardianUser._id));
    expect(rentNotifs[0]?.body).toContain('8000');
    expect(rentNotifs[0]?.body).toContain('9200');

    // 2. Room + bed transfer
    const transferRes = await reqJson('PUT', `/api/v1/tenants/${String(f.tenant._id)}`, {
      token: f.adminToken,
      body: { roomId: String(f.room2._id), bedId: 'B' },
    });
    expect(transferRes.status).toBe(200);

    const transferAudits = await AuditLog.find({
      resource: 'tenant',
      resourceId: String(f.tenant._id),
      action: 'tenant_transfer',
    }).lean();
    expect(transferAudits.length).toBe(1);

    const allNotifs = await Notification.find({ type: 'service_update' })
      .sort({ sentAt: 1 })
      .lean();
    expect(allNotifs.length).toBe(2);
    const transferRecipients = (allNotifs[1]?.recipientUserIds ?? []).map(String);
    expect(transferRecipients).toContain(String(f.residentUser._id));
    expect(transferRecipients).toContain(String(f.guardianUser._id));
    expect(allNotifs[1]?.body).toContain(f.room2.roomNumber);
    expect(allNotifs[1]?.body).toContain('Bed B');

    // 3. Unrelated edit (depositPaid only) does not send another lifecycle alert
    const depositRes = await reqJson('PUT', `/api/v1/tenants/${String(f.tenant._id)}`, {
      token: f.adminToken,
      body: { depositPaid: 20000 },
    });
    expect(depositRes.status).toBe(200);
    const afterDepositCount = await Notification.countDocuments({ type: 'service_update' });
    expect(afterDepositCount).toBe(2);
  });

  it('POST /:id/checkout deactivates accounts, notifies resident + guardians, and emails a working 30-day signed statement link', async () => {
    const f = await seedFixture();
    const infoSpy = vi.spyOn(logger, 'info');
    const emailSpy = vi.spyOn(emailService, 'sendCheckoutStatementEmail');

    const checkoutRes = await reqJson('POST', `/api/v1/tenants/${String(f.tenant._id)}/checkout`, {
      token: f.adminToken,
    });
    expect(checkoutRes.status).toBe(200);

    // Accounts remain immediately deactivated
    const [updatedTenant, updatedResident, updatedGuardian, updatedGuardianUser] =
      await Promise.all([
        Tenant.findById(f.tenant._id).lean(),
        User.findById(f.residentUser._id).lean(),
        Guardian.findById(f.guardian._id).lean(),
        User.findById(f.guardianUser._id).lean(),
      ]);
    expect(updatedTenant?.isActive).toBe(false);
    expect(updatedResident?.isActive).toBe(false);
    expect(updatedGuardian?.isActive).toBe(false);
    expect(updatedGuardianUser?.isActive).toBe(false);

    // Checkout notification persisted with both resident and guardian despite deactivation
    const notifs = await Notification.find({ type: 'service_update' }).lean();
    expect(notifs.length).toBe(1);
    const recipients = (notifs[0]?.recipientUserIds ?? []).map(String);
    expect(recipients).toContain(String(f.residentUser._id));
    expect(recipients).toContain(String(f.guardianUser._id));

    // Checkout dispatched email with a signed statement URL, without logging the token
    expect(emailSpy).toHaveBeenCalled();
    const statementUrl = emailSpy.mock.calls[0]?.[0]?.statementUrl ?? '';
    expect(statementUrl).toContain('/api/v1/tenants/statement.pdf?token=');

    const serializedInfoLogs = JSON.stringify(infoSpy.mock.calls);
    expect(serializedInfoLogs).not.toContain('?token=');
    expect(serializedInfoLogs).not.toContain(statementUrl);

    // Opening the signed statement link works WITHOUT Bearer auth and returns a PDF
    const parsed = new URL(statementUrl);
    const pdfRes = await app.request(`${parsed.pathname}${parsed.search}`, { method: 'GET' });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get('content-type')).toBe('application/pdf');
    const bytes = new Uint8Array(await pdfRes.arrayBuffer());
    expect(Buffer.from(bytes.slice(0, 5)).toString('ascii')).toBe('%PDF-');
  });

  it('rejects missing, tampered, expired, or wrong-purpose statement tokens with 401 and blocks cross-use with authGuard', async () => {
    const f = await seedFixture();

    const missing = await reqJson('GET', '/api/v1/tenants/statement.pdf');
    expect(missing.status).toBe(401);

    const tampered = await reqJson('GET', '/api/v1/tenants/statement.pdf?token=not-a-valid-jwt');
    expect(tampered.status).toBe(401);
    expect(JSON.stringify(tampered.json)).not.toContain(f.residentUser.name);

    const expiredToken = await signStatementToken(String(f.tenant._id), '-1s');
    const expired = await reqJson(
      'GET',
      `/api/v1/tenants/statement.pdf?token=${encodeURIComponent(expiredToken)}`,
    );
    expect(expired.status).toBe(401);

    // Access token cannot be used as statement token
    const accessAsStatement = await reqJson(
      'GET',
      `/api/v1/tenants/statement.pdf?token=${encodeURIComponent(f.residentToken)}`,
    );
    expect(accessAsStatement.status).toBe(401);

    // Statement token cannot be used as Bearer token on authGuard routes
    const validStatementToken = await signStatementToken(String(f.tenant._id));
    const statementAsBearer = await reqJson('GET', `/api/v1/tenants/${String(f.tenant._id)}`, {
      token: validStatementToken,
    });
    expect(statementAsBearer.status).toBe(401);
  });

  it('allows active linked guardians on GET /:id/statement.pdf, rejects unrelated guardians with 403 and deactivated guardians with 401 (G9)', async () => {
    const f = await seedFixture();

    // Linked active guardian -> 200 PDF
    const allowedRes = await app.request(`/api/v1/tenants/${String(f.tenant._id)}/statement.pdf`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${f.guardianToken}` },
    });
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers.get('content-type')).toBe('application/pdf');

    // Unrelated active guardian -> 403
    const unrelatedRes = await reqJson(
      'GET',
      `/api/v1/tenants/${String(f.tenant._id)}/statement.pdf`,
      { token: f.otherGuardianToken },
    );
    expect(unrelatedRes.status).toBe(403);

    // Linked guardian still blocked from general tenant profile endpoint -> 403
    const profileRes = await reqJson('GET', `/api/v1/tenants/${String(f.tenant._id)}`, {
      token: f.guardianToken,
    });
    expect(profileRes.status).toBe(403);

    // After checkout, deactivated guardian -> 401 (G9 guard)
    const checkoutRes = await reqJson('POST', `/api/v1/tenants/${String(f.tenant._id)}/checkout`, {
      token: f.adminToken,
    });
    expect(checkoutRes.status).toBe(200);

    const postCheckoutRes = await reqJson(
      'GET',
      `/api/v1/tenants/${String(f.tenant._id)}/statement.pdf`,
      { token: f.guardianToken },
    );
    expect(postCheckoutRes.status).toBe(401);
  });

  it('POST /:id/reinstate reactivates resident + guardians and notifies both with room and bed', async () => {
    const f = await seedFixture();

    const checkoutRes = await reqJson('POST', `/api/v1/tenants/${String(f.tenant._id)}/checkout`, {
      token: f.adminToken,
    });
    expect(checkoutRes.status).toBe(200);
    await Notification.deleteMany({});

    const reinstateRes = await reqJson(
      'POST',
      `/api/v1/tenants/${String(f.tenant._id)}/reinstate`,
      {
        token: f.adminToken,
        body: { roomId: String(f.room2._id), bedId: 'B' },
      },
    );
    expect(reinstateRes.status).toBe(200);

    const notifs = await Notification.find({ type: 'service_update' }).lean();
    expect(notifs.length).toBe(1);
    const recipients = (notifs[0]?.recipientUserIds ?? []).map(String);
    expect(recipients).toContain(String(f.residentUser._id));
    expect(recipients).toContain(String(f.guardianUser._id));
    expect(notifs[0]?.body).toContain(f.room2.roomNumber);
    expect(notifs[0]?.body).toContain('Bed B');
  });

  it('POST /:id/statement-link is admin-only and reissues a working 30-day signed link for checked-out residents', async () => {
    const f = await seedFixture();

    await reqJson('POST', `/api/v1/tenants/${String(f.tenant._id)}/checkout`, {
      token: f.adminToken,
    });

    // Non-admin blocked (deactivated guardian: G9 guard 401)
    const forbidden = await reqJson(
      'POST',
      `/api/v1/tenants/${String(f.tenant._id)}/statement-link`,
      { token: f.guardianToken },
    );
    expect(forbidden.status).toBe(401);

    // Admin succeeds
    const reissue = await reqJson(
      'POST',
      `/api/v1/tenants/${String(f.tenant._id)}/statement-link`,
      { token: f.adminToken },
    );
    expect(reissue.status).toBe(200);
    const data = reissue.json.data as {
      statementUrl: string;
      expiresInDays: number;
      recipientsFallback: number;
    };
    expect(data.expiresInDays).toBe(30);
    expect(data.statementUrl).toContain('/api/v1/tenants/statement.pdf?token=');
    // Both resident and checked-out guardian were included in fallback logging
    expect(data.recipientsFallback).toBe(2);

    const parsed = new URL(data.statementUrl);
    const pdfRes = await app.request(`${parsed.pathname}${parsed.search}`, { method: 'GET' });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get('content-type')).toBe('application/pdf');
  });

  it('keeps lifecycle mutations succeeding when notification delivery throws', async () => {
    const f = await seedFixture();
    vi.spyOn(notificationService, 'createNotification').mockRejectedValue(
      new Error('Simulated notification outage'),
    );

    const rentRes = await reqJson('PUT', `/api/v1/tenants/${String(f.tenant._id)}`, {
      token: f.adminToken,
      body: { monthlyRent: 8800 },
    });
    expect(rentRes.status).toBe(200);
    const afterRent = await Tenant.findById(f.tenant._id).lean();
    expect(afterRent?.monthlyRent).toBe(8800);

    const checkoutRes = await reqJson('POST', `/api/v1/tenants/${String(f.tenant._id)}/checkout`, {
      token: f.adminToken,
    });
    expect(checkoutRes.status).toBe(200);
    const afterCheckout = await Tenant.findById(f.tenant._id).lean();
    expect(afterCheckout?.isActive).toBe(false);

    const reinstateRes = await reqJson(
      'POST',
      `/api/v1/tenants/${String(f.tenant._id)}/reinstate`,
      { token: f.adminToken, body: {} },
    );
    expect(reinstateRes.status).toBe(200);
    const afterReinstate = await Tenant.findById(f.tenant._id).lean();
    expect(afterReinstate?.isActive).toBe(true);
  });

  it('POST /:id/statement-link ignores forged X-Forwarded-Host and X-Forwarded-Proto headers', async () => {
    const f = await seedFixture();

    const res = await app.request(
      `http://127.0.0.1:8000/api/v1/tenants/${String(f.tenant._id)}/statement-link`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${f.adminToken}`,
          'Content-Type': 'application/json',
          'X-Forwarded-Host': 'canary.invalid',
          'X-Forwarded-Proto': 'https',
        },
      },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { statementUrl: string } };
    const parsed = new URL(body.data.statementUrl);
    expect(parsed.hostname).not.toBe('canary.invalid');
    expect(parsed.origin).toBe(new URL(env.PUBLIC_API_URL).origin);
  });

  it('POST /:id/checkout ignores forged X-Forwarded-Host and X-Forwarded-Proto headers', async () => {
    const f = await seedFixture();
    const infoSpy = vi.spyOn(logger, 'info');
    const emailSpy = vi.spyOn(emailService, 'sendCheckoutStatementEmail');

    const res = await app.request(
      `http://127.0.0.1:8000/api/v1/tenants/${String(f.tenant._id)}/checkout`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${f.adminToken}`,
          'Content-Type': 'application/json',
          'X-Forwarded-Host': 'canary.invalid',
          'X-Forwarded-Proto': 'https',
        },
      },
    );
    expect(res.status).toBe(200);
    expect(emailSpy).toHaveBeenCalled();
    const statementUrl = emailSpy.mock.calls[0]?.[0]?.statementUrl ?? '';
    const parsed = new URL(statementUrl);
    expect(parsed.hostname).not.toBe('canary.invalid');
    expect(parsed.origin).toBe(new URL(env.PUBLIC_API_URL).origin);
    expect(JSON.stringify(infoSpy.mock.calls)).not.toContain('?token=');
  });

  it('resolveRequestOrigin normalizes PUBLIC_API_URL and rejects non-local fallback hosts', () => {
    const originalPublicApiUrl = env.PUBLIC_API_URL;
    try {
      env.PUBLIC_API_URL = 'https://api.example.com/v1/prefix/';
      expect(resolveRequestOrigin('https://evil.example.com/api/v1/tenants/1/statement-link')).toBe(
        'https://api.example.com',
      );

      env.PUBLIC_API_URL = '';
      expect(resolveRequestOrigin('https://canary.invalid/api/v1/tenants/1/statement-link')).toBe(
        `http://localhost:${env.PORT}`,
      );
      expect(resolveRequestOrigin('http://127.0.0.1:8000/api/v1/tenants/1/statement-link')).toBe(
        'http://127.0.0.1:8000',
      );
    } finally {
      env.PUBLIC_API_URL = originalPublicApiUrl;
    }
  });

  it('parseEnv validates PUBLIC_API_URL scheme, normalizes origin, and enforces production requirement', () => {
    const baseEnv: NodeJS.ProcessEnv = {
      PORT: '8000',
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/pg_test',
      JWT_ACCESS_SECRET: 'test-access-secret-min-32-characters-long',
      JWT_REFRESH_SECRET: 'test-refresh-secret-min-32-characters-long',
      ADMIN_PASSWORD: 'StrongPassword123!',
      CRON_SECRET: 'test-cron-secret-min-16-chars',
    };

    // Defaults to http://localhost:<PORT> in test/development
    expect(parseEnv(baseEnv).PUBLIC_API_URL).toBe('http://localhost:8000');

    // Normalizes trailing slashes and path segments
    expect(
      parseEnv({ ...baseEnv, PUBLIC_API_URL: 'https://api.tenet.example/api/v1/' }).PUBLIC_API_URL,
    ).toBe('https://api.tenet.example');

    // Rejects non-HTTP(S) schemes and malformed URLs
    expect(() => parseEnv({ ...baseEnv, PUBLIC_API_URL: 'javascript:alert(1)' })).toThrow();
    expect(() => parseEnv({ ...baseEnv, PUBLIC_API_URL: 'ftp://api.tenet.example' })).toThrow();
    expect(() => parseEnv({ ...baseEnv, PUBLIC_API_URL: 'not-a-valid-url' })).toThrow();

    // Requires PUBLIC_API_URL in production
    expect(() => parseEnv({ ...baseEnv, NODE_ENV: 'production' })).toThrow(
      /PUBLIC_API_URL is required in production/,
    );
    expect(
      parseEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        PUBLIC_API_URL: 'https://api.tenet.example/',
      }).PUBLIC_API_URL,
    ).toBe('https://api.tenet.example');
  });

  it('omits signed statement tokens from production fallback logs and handles malformed URLs safely', async () => {
    const infoSpy = vi.spyOn(logger, 'info');
    const debugSpy = vi.spyOn(logger, 'debug');
    const prevNodeEnv = env.NODE_ENV;
    env.NODE_ENV = 'production';

    const checkoutToken = 'CANARY_CHECKOUT_STATEMENT_TOKEN_532';
    const reissueToken = 'CANARY_REISSUE_STATEMENT_TOKEN_532';
    const malformedToken = 'CANARY_MALFORMED_STATEMENT_TOKEN_532';

    try {
      const checkoutUrl = `https://api.example.test/api/v1/tenants/statement.pdf?token=${checkoutToken}`;
      const reissueUrl = `https://api.example.test/api/v1/tenants/statement.pdf?token=${reissueToken}`;
      const malformedUrl = `not-a-valid-url?token=${malformedToken}`;

      const r1 = await emailService.sendCheckoutStatementEmail({
        email: 'resident@example.com',
        recipientName: 'Test Resident',
        residentName: 'Test Resident',
        statementUrl: checkoutUrl,
      });
      const r2 = await emailService.sendStatementLinkEmail({
        email: 'resident@example.com',
        recipientName: 'Test Resident',
        residentName: 'Test Resident',
        statementUrl: reissueUrl,
      });
      const r3 = await emailService.sendStatementLinkEmail({
        email: 'resident@example.com',
        recipientName: 'Test Resident',
        residentName: 'Test Resident',
        statementUrl: malformedUrl,
      });

      expect(r1).toEqual({ sent: false, statementUrl: checkoutUrl });
      expect(r2).toEqual({ sent: false, statementUrl: reissueUrl });
      expect(r3).toEqual({ sent: false, statementUrl: malformedUrl });

      const infoPayload = JSON.stringify(infoSpy.mock.calls);
      expect(infoPayload).not.toContain('?token=');
      expect(infoPayload).not.toContain(checkoutToken);
      expect(infoPayload).not.toContain(reissueToken);
      expect(infoPayload).not.toContain(malformedToken);
      expect(infoPayload).not.toContain('not-a-valid-url');
      expect(infoPayload).toContain('https://api.example.test/api/v1/tenants/statement.pdf');
      expect(debugSpy).not.toHaveBeenCalled();
    } finally {
      env.NODE_ENV = prevNodeEnv;
    }
  });

  it('redacts statementUrl and resetUrl fields in Pino output as defense in depth', () => {
    const chunks: string[] = [];
    const sink = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(String(chunk));
        callback();
      },
    });
    const testLogger = pino({ level: 'info', redact: LOGGER_REDACT_PATHS }, sink);

    testLogger.info(
      {
        statementUrl: 'https://api.example.test/statement.pdf?token=TOP_LEVEL_STMT_TOKEN',
        resetUrl: 'https://app.example.test/reset-password?token=TOP_LEVEL_RESET_TOKEN',
        nested: {
          statementUrl: 'https://api.example.test/statement.pdf?token=NESTED_STMT_TOKEN',
          resetUrl: 'https://app.example.test/reset-password?token=NESTED_RESET_TOKEN',
        },
      },
      'defense-in-depth check',
    );

    const output = chunks.join('');
    expect(output).not.toContain('TOP_LEVEL_STMT_TOKEN');
    expect(output).not.toContain('TOP_LEVEL_RESET_TOKEN');
    expect(output).not.toContain('NESTED_STMT_TOKEN');
    expect(output).not.toContain('NESTED_RESET_TOKEN');
    expect(output).toContain('[Redacted]');
  });
});

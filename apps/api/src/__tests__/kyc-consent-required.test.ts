/**
 * Server-side identity-verification consent gate for KYC document uploads.
 *
 * Jay's approval (ASK A-018, 5 Dec 2026): the server refuses an identity-document
 * upload that has no stored consent record. A client-supplied `consentGiven=true`
 * is NOT the record; the record is the tenant's stored consent, stamped by the
 * server with its own timestamp and the version of the text agreed to.
 *
 * Re-consent (Jay, 6 Dec 2026): a stamp only counts when it names the current
 * notice version. The old body-flag stamps never named a text, so they no longer
 * open the gate; the resident (or the office at the desk) records consent once
 * more under today's notice.
 *
 * Negative controls live here on purpose:
 *  - posting `consentGiven=true` with no stored record must still be refused:
 *    red the moment the handler starts trusting the body flag;
 *  - the stored record must carry the server's timestamp and version: red the
 *    moment the consent endpoint stops writing them;
 *  - a pre-version or retired-version stamp must be refused: red the moment the
 *    gate starts accepting an old consent as today's consent.
 *
 * Cloudinary is mocked: this suite proves the consent gate, not storage.
 */
import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';

vi.mock('../lib/serviceAvailability.js', () => ({
  isServiceAvailable: () => true,
  serviceUnavailableError: () => null,
  checkServiceAvailability: () => [],
  getServiceAvailability: () => [],
}));
vi.mock('../services/storage.service.js', () => ({
  uploadKycDocument: vi.fn(async () => ({
    secure_url: 'https://cdn.example.com/tenet/kyc.jpg',
    public_id: 'tenet/kyc',
    format: 'jpg',
  })),
  deleteKycDocument: vi.fn(async () => undefined),
  generatePrivateDocumentUrl: vi.fn(() => 'https://signed.example.com/tenet/kyc.jpg'),
  uploadEvidenceImage: vi.fn(),
}));

import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import tenantRoutes from '../routes/tenants.js';

type Json = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/tenants', tenantRoutes);
app.route('/', api);

interface Seeded {
  tenantId: string;
  adminToken: string;
  tenantToken: string;
}

async function seedTenant(): Promise<Seeded> {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const admin = await User.create({
    name: 'Office Admin',
    email: `admin${stamp}@example.com`,
    phone: `+9100${'10'}${String(stamp.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'admin',
  });
  const resident = await User.create({
    name: 'Resident',
    email: `resident${stamp}@example.com`,
    phone: `+9100${'11'}${String(stamp.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'tenant',
  });
  const tenant = await Tenant.create({
    userId: resident._id,
    roomId: new mongoose.Types.ObjectId(),
    bedId: 'A',
    moveInDate: new Date('2026-06-01'),
    monthlyRent: 8000,
    isActive: true,
  });
  const [adminToken, tenantToken] = await Promise.all([
    signAccessToken({ sub: String(admin._id), role: 'admin', email: admin.email }),
    signAccessToken({ sub: String(resident._id), role: 'tenant', email: resident.email }),
  ]);
  return { tenantId: String(tenant._id), adminToken, tenantToken };
}

/** Multipart upload of a tiny valid JPEG through the real route handler. */
async function uploadDocument(
  token: string,
  path: string,
  opts: { docType: string; consentGiven?: boolean },
): Promise<{ status: number; json: Json }> {
  const form = new FormData();
  form.append('docType', opts.docType);
  form.append('file', new File([new Uint8Array([1, 2, 3])], 'doc.jpg', { type: 'image/jpeg' }));
  if (opts.consentGiven !== undefined) {
    form.append('consentGiven', opts.consentGiven ? 'true' : 'false');
  }
  const res = await app.request(path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  return { status: res.status, json: (await res.json()) as Json };
}

async function recordConsentAsAdmin(
  token: string,
  tenantId: string,
): Promise<{ status: number; json: Json }> {
  const res = await app.request(`/api/v1/tenants/${tenantId}/documents/consent`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: res.status, json: (await res.json()) as Json };
}

function errorOf(json: Json): { code?: string; message?: string } {
  return (json.error ?? {}) as { code?: string; message?: string };
}

describe('Identity-verification consent gate (server-side)', () => {
  it('refuses an identity-document upload when no consent record is stored', async () => {
    const h = await seedTenant();
    const res = await uploadDocument(h.adminToken, `/api/v1/tenants/${h.tenantId}/documents`, {
      docType: 'aadhaar',
    });
    expect(res.status).toBe(409);
    expect(errorOf(res.json).code).toBe('IDENTITY_CONSENT_REQUIRED');
    expect(typeof errorOf(res.json).message).toBe('string');
  });

  it('does not accept a client-supplied consentGiven=true as the record', async () => {
    const h = await seedTenant();
    const res = await uploadDocument(h.adminToken, `/api/v1/tenants/${h.tenantId}/documents`, {
      docType: 'aadhaar',
      consentGiven: true,
    });
    // Negative control: if the handler trusted the body flag this would be 200.
    expect(res.status).toBe(409);
    expect(errorOf(res.json).code).toBe('IDENTITY_CONSENT_REQUIRED');

    const tenant = await Tenant.findById(h.tenantId);
    expect(tenant?.documents?.consentGiven ?? false).toBe(false);
    expect(tenant?.documents?.consentTimestamp ?? null).toBeNull();
  });

  it('records consent once with a timestamp and version, then accepts the upload', async () => {
    const h = await seedTenant();

    const recorded = await recordConsentAsAdmin(h.adminToken, h.tenantId);
    expect(recorded.status).toBe(200);
    const data = (recorded.json.data ?? {}) as {
      consentVersion?: string;
      consentTimestamp?: string;
    };
    expect(data.consentVersion).toBe('identity-verification-v2');

    // Negative control: the timestamp must be written by the server, or the
    // record is not a record and the upload stays refused below.
    const tenant = await Tenant.findById(h.tenantId);
    expect(tenant?.documents?.consentGiven).toBe(true);
    expect(tenant?.documents?.consentTimestamp).toBeInstanceOf(Date);
    expect(tenant?.documents?.consentVersion).toBe('identity-verification-v2');

    const res = await uploadDocument(h.adminToken, `/api/v1/tenants/${h.tenantId}/documents`, {
      docType: 'aadhaar',
    });
    expect(res.status).toBe(200);
    expect(res.json.success).toBe(true);
  });

  it('keeps the first timestamp when the same notice is accepted again', async () => {
    const h = await seedTenant();
    await recordConsentAsAdmin(h.adminToken, h.tenantId);

    const fixed = new Date('2020-01-01T00:00:00.000Z');
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: { 'documents.consentTimestamp': fixed },
    });

    await recordConsentAsAdmin(h.adminToken, h.tenantId);
    const tenant = await Tenant.findById(h.tenantId);
    const consentTimestamp = tenant?.documents?.consentTimestamp;
    expect(consentTimestamp).toBeInstanceOf(Date);
    expect((consentTimestamp as Date).toISOString()).toBe(fixed.toISOString());
  });

  it('refuses an identity upload on a pre-version consent stamp (old stamps do not count)', async () => {
    const h = await seedTenant();
    // The old upload path stamped consentGiven and a timestamp, and no version.
    // Those stamps were the client boolean this unit removed - they never named a
    // consent text, so they cannot stand for consent under today's notice.
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.consentGiven': true,
        'documents.consentTimestamp': new Date('2026-01-15T09:00:00.000Z'),
      },
    });

    const res = await uploadDocument(h.adminToken, `/api/v1/tenants/${h.tenantId}/documents`, {
      docType: 'aadhaar',
    });
    // Negative control: if the gate ignored the version this would be 200.
    expect(res.status).toBe(409);
    expect(errorOf(res.json).code).toBe('IDENTITY_CONSENT_REQUIRED');
  });

  it('refuses a stamp recorded under a retired notice version', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.consentGiven': true,
        'documents.consentTimestamp': new Date('2026-11-01T09:00:00.000Z'),
        'documents.consentVersion': 'identity-verification-v1',
      },
    });

    const res = await uploadDocument(h.adminToken, `/api/v1/tenants/${h.tenantId}/documents`, {
      docType: 'passport',
    });
    expect(res.status).toBe(409);
    expect(errorOf(res.json).code).toBe('IDENTITY_CONSENT_REQUIRED');
  });

  it('re-records consent under the current notice and keeps the retired stamp', async () => {
    const h = await seedTenant();
    const retiredAt = new Date('2026-11-01T09:00:00.000Z');
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.consentGiven': true,
        'documents.consentTimestamp': retiredAt,
        'documents.consentVersion': 'identity-verification-v1',
        'documents.consentRecordedBy': 'old-office-account',
        'documents.consentRecordedVia': 'office',
      },
    });

    const recorded = await recordConsentAsAdmin(h.adminToken, h.tenantId);
    expect(recorded.status).toBe(200);
    const data = (recorded.json.data ?? {}) as { consentTimestamp?: string };
    // Today's consent must carry today's date, never the retired stamp's date.
    expect(new Date(String(data.consentTimestamp)).getTime()).toBeGreaterThan(retiredAt.getTime());

    const tenant = await Tenant.findById(h.tenantId);
    expect(tenant?.documents?.consentVersion).toBe('identity-verification-v2');
    const consentTimestamp = tenant?.documents?.consentTimestamp;
    expect(consentTimestamp).toBeInstanceOf(Date);
    expect((consentTimestamp as Date).getTime()).toBeGreaterThan(retiredAt.getTime());
    const history = tenant?.documents?.consentHistory ?? [];
    expect(history).toHaveLength(1);
    expect(history[0]?.version).toBe('identity-verification-v1');

    const res = await uploadDocument(h.adminToken, `/api/v1/tenants/${h.tenantId}/documents`, {
      docType: 'aadhaar',
    });
    expect(res.status).toBe(200);
  });

  it('refuses a checked-out resident their token would otherwise still allow', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, { $set: { isActive: false } });

    // Negative control: without the active-tenancy filter both calls would reach
    // the closed record and stamp consent / replace KYC on it.
    const consent = await app.request('/api/v1/tenants/me/documents/consent', {
      method: 'POST',
      headers: { Authorization: `Bearer ${h.tenantToken}` },
    });
    expect(consent.status).toBe(404);

    const upload = await uploadDocument(h.tenantToken, '/api/v1/tenants/me/documents', {
      docType: 'aadhaar',
    });
    expect(upload.status).toBe(404);
  });

  it('exposes the current notice and this resident state to the portal', async () => {
    const h = await seedTenant();
    const before = await app.request('/api/v1/tenants/me/documents/consent', {
      method: 'GET',
      headers: { Authorization: `Bearer ${h.tenantToken}` },
    });
    expect(before.status).toBe(200);
    const beforeBody = (await before.json()) as Json;
    const beforeData = (beforeBody.data ?? {}) as {
      notice?: { version?: string; text?: string };
      needsConsent?: boolean;
    };
    expect(beforeData.notice?.version).toBe('identity-verification-v2');
    expect((beforeData.notice?.text ?? '').length).toBeGreaterThan(20);
    expect(beforeData.needsConsent).toBe(true);

    await recordConsentAsAdmin(h.adminToken, h.tenantId);
    const after = await app.request('/api/v1/tenants/me/documents/consent', {
      method: 'GET',
      headers: { Authorization: `Bearer ${h.tenantToken}` },
    });
    const afterData = (((await after.json()) as Json).data ?? {}) as {
      needsConsent?: boolean;
    };
    expect(afterData.needsConsent).toBe(false);
  });

  it('lets a resident record their own consent, then upload from the portal', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, { $set: { 'documents.isVerified': true } });

    const before = await uploadDocument(h.tenantToken, '/api/v1/tenants/me/documents', {
      docType: 'passport',
    });
    expect(before.status).toBe(409);
    expect(errorOf(before.json).code).toBe('IDENTITY_CONSENT_REQUIRED');

    // A refusal writes nothing - not even the re-review flag.
    const refused = await Tenant.findById(h.tenantId);
    expect(refused?.documents?.isVerified).toBe(true);
    expect(refused?.documents?.idUrl ?? null).toBeNull();

    const consent = await app.request('/api/v1/tenants/me/documents/consent', {
      method: 'POST',
      headers: { Authorization: `Bearer ${h.tenantToken}` },
    });
    expect(consent.status).toBe(200);

    const after = await uploadDocument(h.tenantToken, '/api/v1/tenants/me/documents', {
      docType: 'passport',
    });
    expect(after.status).toBe(200);
    expect(after.json.success).toBe(true);
  });

  it('leaves a profile-photo upload free of the identity-consent gate', async () => {
    const h = await seedTenant();
    const res = await uploadDocument(h.adminToken, `/api/v1/tenants/${h.tenantId}/documents`, {
      docType: 'photo',
    });
    // A profile photo is not an identity document, so it is not gated here.
    expect(res.status).toBe(200);
    expect(res.json.success).toBe(true);
  });

  it('gates a missing docType, which defaults to aadhaar', async () => {
    const h = await seedTenant();
    const form = new FormData();
    form.append('file', new File([new Uint8Array([1, 2, 3])], 'doc.jpg', { type: 'image/jpeg' }));
    const res = await app.request(`/api/v1/tenants/${h.tenantId}/documents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${h.adminToken}` },
      body: form,
    });
    // Omitting the type must not be a way around the gate.
    expect(res.status).toBe(409);
    expect(errorOf((await res.json()) as Json).code).toBe('IDENTITY_CONSENT_REQUIRED');
  });

  it('gates every identity document type, not just aadhaar', async () => {
    const h = await seedTenant();
    for (const docType of ['passport', 'voter_id', 'driving_license']) {
      const res = await uploadDocument(h.adminToken, `/api/v1/tenants/${h.tenantId}/documents`, {
        docType,
      });
      expect(res.status).toBe(409);
      expect(errorOf(res.json).code).toBe('IDENTITY_CONSENT_REQUIRED');
    }
  });

  it('does not let a resident record consent through the office route', async () => {
    const h = await seedTenant();
    const res = await app.request(`/api/v1/tenants/${h.tenantId}/documents/consent`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${h.tenantToken}` },
    });
    // Negative control: losing `adminOnly` here would let a resident write any
    // tenant's consent record.
    expect(res.status).toBe(403);
    const tenant = await Tenant.findById(h.tenantId);
    expect(tenant?.documents?.consentGiven ?? false).toBe(false);
  });

  it('names who recorded the consent and how', async () => {
    const h = await seedTenant();
    await recordConsentAsAdmin(h.adminToken, h.tenantId);
    const officeRecord = await Tenant.findById(h.tenantId);
    expect(officeRecord?.documents?.consentRecordedVia).toBe('office');
    expect(typeof officeRecord?.documents?.consentRecordedBy).toBe('string');

    const h2 = await seedTenant();
    const resident = await app.request('/api/v1/tenants/me/documents/consent', {
      method: 'POST',
      headers: { Authorization: `Bearer ${h2.tenantToken}` },
    });
    expect(resident.status).toBe(200);
    const residentRecord = await Tenant.findById(h2.tenantId);
    expect(residentRecord?.documents?.consentRecordedVia).toBe('resident');
    expect(typeof residentRecord?.documents?.consentRecordedBy).toBe('string');
  });

  it('refuses a tenant created with a raw identity-document URL', async () => {
    const h = await seedTenant();
    const res = await app.request('/api/v1/tenants', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${h.adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'New Resident',
        email: `new${Date.now()}@example.com`,
        phone: `+9100${'12'}${String(String(Date.now()).slice(-8)).slice(-6).padStart(6, '0')}`,
        roomId: String(new mongoose.Types.ObjectId()),
        bedId: 'A',
        moveInDate: new Date('2026-07-01').toISOString(),
        monthlyRent: 9000,
        // Creation used to write this straight into documents with no consent
        // record, no upload review and no audit. The schema no longer has it.
        aadhaarUrl: 'https://example.com/not-reviewed.jpg',
      }),
    });
    // Negative control: with the field back in the schema the request passes
    // validation, reaches the handler and fails later with ROOM_NOT_FOUND, whose
    // body says nothing about aadhaarUrl. So it is the message that bites, not
    // the bare status.
    expect([400, 422]).toContain(res.status);
    expect(JSON.stringify(await res.json())).toContain('aadhaarUrl');
  });
});

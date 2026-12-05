/**
 * Server-side identity-verification consent gate for KYC document uploads.
 *
 * Jay's approval (ASK A-018, 5 Dec 2026): the server refuses an identity-document
 * upload that has no stored consent record. A client-supplied `consentGiven=true`
 * is NOT the record; the record is the tenant's stored consent, stamped by the
 * server with its own timestamp and the version of the text agreed to.
 *
 * Two negative controls live here on purpose:
 *  - posting `consentGiven=true` with no stored record must still be refused:
 *    red the moment the handler starts trusting the body flag;
 *  - the stored record must carry the server's timestamp and version: red the
 *    moment the consent endpoint stops writing them.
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
    phone: `+9191${stamp.slice(-8)}`,
    passwordHash: 'x',
    role: 'admin',
  });
  const resident = await User.create({
    name: 'Resident',
    email: `resident${stamp}@example.com`,
    phone: `+9193${stamp.slice(-8)}`,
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
    expect(data.consentVersion).toBe('identity-verification-v1');

    // Negative control: the timestamp must be written by the server, or the
    // record is not a record and the upload stays refused below.
    const tenant = await Tenant.findById(h.tenantId);
    expect(tenant?.documents?.consentGiven).toBe(true);
    expect(tenant?.documents?.consentTimestamp).toBeInstanceOf(Date);
    expect(tenant?.documents?.consentVersion).toBe('identity-verification-v1');

    const res = await uploadDocument(h.adminToken, `/api/v1/tenants/${h.tenantId}/documents`, {
      docType: 'aadhaar',
    });
    expect(res.status).toBe(200);
    expect(res.json.success).toBe(true);
  });

  it('keeps the first timestamp when consent is recorded again (recorded once)', async () => {
    const h = await seedTenant();
    await recordConsentAsAdmin(h.adminToken, h.tenantId);

    const fixed = new Date('2020-01-01T00:00:00.000Z');
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: { 'documents.consentTimestamp': fixed },
    });

    await recordConsentAsAdmin(h.adminToken, h.tenantId);
    const tenant = await Tenant.findById(h.tenantId);
    expect((tenant?.documents?.consentTimestamp as Date).toISOString()).toBe(fixed.toISOString());
  });

  it('still accepts a pre-version consent sheet written by the old body flag (policy pending)', async () => {
    const h = await seedTenant();
    // The old upload path stamped consentGiven and a timestamp, and no version.
    // Those stamps were the client boolean this unit removed - they never named a
    // consent text. Accepting them is the current behaviour, and whether they
    // should keep counting is the owner's ruling (ASK A-026). This test pins the
    // behaviour so a change to it is deliberate either way.
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.consentGiven': true,
        'documents.consentTimestamp': new Date('2026-01-15T09:00:00.000Z'),
      },
    });

    const res = await uploadDocument(h.adminToken, `/api/v1/tenants/${h.tenantId}/documents`, {
      docType: 'aadhaar',
    });
    expect(res.status).toBe(200);
    expect(res.json.success).toBe(true);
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
        phone: `+9194${String(Date.now()).slice(-8)}`,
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

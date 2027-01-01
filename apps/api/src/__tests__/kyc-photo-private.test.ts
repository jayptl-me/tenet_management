/**
 * Profile photos are private like identity documents (Jay, 6 Dec 2026).
 *
 * Before this unit a profile photo was uploaded with Cloudinary `type: 'upload'`
 * and its public `secure_url` was stored and served, so a resident who sent an ID
 * document as their photo published it to anyone with the link.
 *
 * Negative controls in this suite:
 *  - a photo upload must pass `isPrivate = true`; red the moment it goes public
 *    again;
 *  - no public URL may be stored or returned: the legacy public URL is planted in
 *    each response-shaped test and must never appear in the body.
 *
 * Cloudinary is mocked: this suite proves the access model, not storage.
 * The identity-document route follows the same rule and is covered at the bottom.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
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
    secure_url: 'https://res.cloudinary.com/demo/image/authenticated/kyc.jpg',
    public_id: 'tenet/kyc',
    format: 'jpg',
  })),
  deleteKycDocument: vi.fn(async () => undefined),
  generatePrivateDocumentUrl: vi.fn(
    () => 'https://res.cloudinary.com/demo/image/authenticated/signed.jpg',
  ),
  uploadEvidenceImage: vi.fn(),
}));

import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { uploadKycDocument, deleteKycDocument } from '../services/storage.service.js';
import tenantRoutes from '../routes/tenants.js';

type Json = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/tenants', tenantRoutes);
app.route('/', api);

const LEGACY_PUBLIC_URL = 'https://res.cloudinary.com/demo/image/upload/legacy-public-photo.jpg';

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

async function uploadPhoto(
  token: string,
  tenantId: string,
): Promise<{ status: number; json: Json }> {
  const form = new FormData();
  form.append('docType', 'photo');
  form.append('file', new File([new Uint8Array([1, 2, 3])], 'photo.jpg', { type: 'image/jpeg' }));
  const res = await app.request(`/api/v1/tenants/${tenantId}/documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  return { status: res.status, json: (await res.json()) as Json };
}

async function getPhoto(
  token: string,
  tenantId: string,
  query = '',
): Promise<{ status: number; json: Json; location?: string | null }> {
  const res = await app.request(`/api/v1/tenants/${tenantId}/documents/photo${query}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await res.text();
  let json: Json = {};
  try {
    json = JSON.parse(text) as Json;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, location: res.headers.get('location') };
}

async function getDocument(
  token: string,
  tenantId: string,
  docType: string,
  query = '',
): Promise<{ status: number; json: Json; location?: string | null }> {
  const res = await app.request(`/api/v1/tenants/${tenantId}/documents/${docType}${query}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await res.text();
  let json: Json = {};
  try {
    json = JSON.parse(text) as Json;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, location: res.headers.get('location') };
}

beforeEach(() => {
  vi.mocked(uploadKycDocument).mockClear();
  vi.mocked(deleteKycDocument).mockClear();
});

describe('Profile photos are private like identity documents', () => {
  it('uploads a new photo to private authenticated storage and stores no URL', async () => {
    const h = await seedTenant();
    const res = await uploadPhoto(h.adminToken, h.tenantId);
    expect(res.status).toBe(200);

    // Negative control: red the moment a photo is uploaded as a public asset.
    expect(uploadKycDocument).toHaveBeenCalledTimes(1);
    const args = vi.mocked(uploadKycDocument).mock.calls[0];
    expect(args?.[1]).toBe('photo');
    expect(args?.[3]).toBe(true);

    const tenant = await Tenant.findById(h.tenantId);
    expect(tenant?.documents?.photoPrivate).toBe(true);
    expect(tenant?.documents?.photoPublicId).toBe('tenet/kyc');
    // Negative control: no URL is stored, public or otherwise.
    expect(tenant?.documents?.photoUrl ?? null).toBeNull();
  });

  it('deletes the replaced asset using its real storage class', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.photoPublicId': 'legacy/photo',
        'documents.photoUrl': LEGACY_PUBLIC_URL,
      },
    });
    await uploadPhoto(h.adminToken, h.tenantId);
    // The legacy asset lived under type: 'upload'; deleting it as authenticated
    // would leave it public and the replacement would leak storage.
    expect(deleteKycDocument).toHaveBeenCalledWith('legacy/photo', false, false);
  });

  it('destroys a legacy public photo that has a URL but no storage id', async () => {
    const h = await seedTenant();
    // The normal pre-unit shape: a public URL and no private id at all.
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: { 'documents.photoUrl': LEGACY_PUBLIC_URL },
    });
    await uploadPhoto(h.adminToken, h.tenantId);

    // Negative control: deleting nothing would leave the public image live at the
    // exact URL the unit stops serving.
    expect(deleteKycDocument).toHaveBeenCalledWith('legacy-public-photo', false, false);
    const tenant = await Tenant.findById(h.tenantId).lean();
    expect(tenant?.documents?.photoUrl ?? null).toBeNull();
    expect(tenant?.documents?.photoPrivate).toBe(true);
  });

  it('drops the stored photo URL and storage handles from a tenant read', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.photoUrl': LEGACY_PUBLIC_URL,
        'documents.idUrl': `${LEGACY_PUBLIC_URL}?id`,
        'documents.idPublicId': 'tenet/legacy-id',
      },
    });

    const res = await app.request(`/api/v1/tenants/${h.tenantId}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${h.adminToken}` },
    });
    expect(res.status).toBe(200);
    const body = await res.text();
    // The handle is enough to rebuild the public URL on a public cloud name.
    expect(body).not.toContain('legacy-public-photo');
    expect(body).not.toContain('legacy-id');
    expect(body).not.toContain('photoPublicId');
  });

  it('redacts the photo from a tenant update response', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: { 'documents.photoUrl': LEGACY_PUBLIC_URL },
    });

    const res = await app.request(`/api/v1/tenants/${h.tenantId}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${h.adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthlyRent: 8100 }),
    });
    expect(res.status).toBe(200);
    const body = await res.text();
    // Negative control: this handler returned the whole lean tenant, so the stored
    // public URL left the server here even though GET /:id redacted it.
    expect(body).not.toContain('legacy-public-photo');
    expect(body).toContain('photoReuploadRequired');
  });

  it('serves a private photo only through a short-lived signed link', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.photoPublicId': 'tenet/private-photo',
        'documents.photoFormat': 'jpg',
        'documents.photoPrivate': true,
      },
    });

    const res = await getPhoto(h.adminToken, h.tenantId);
    expect(res.status).toBe(200);
    const data = (res.json.data ?? {}) as { url?: string; expiresInSeconds?: number };
    expect(data.url).toBe('https://res.cloudinary.com/demo/image/authenticated/signed.jpg');
    expect(data.expiresInSeconds).toBe(600);
    expect(JSON.stringify(res.json)).not.toContain('private-photo');
  });

  it('refuses a legacy public photo and never returns its public URL', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.photoPublicId': 'legacy/photo',
        'documents.photoUrl': LEGACY_PUBLIC_URL,
      },
    });

    const res = await getPhoto(h.adminToken, h.tenantId);
    // Negative control: serving the stored URL would be 200 with the public link.
    expect(res.status).toBe(409);
    const error = (res.json.error ?? {}) as { code?: string };
    expect(error.code).toBe('PHOTO_REUPLOAD_REQUIRED');
    expect(JSON.stringify(res.json)).not.toContain('res.cloudinary.com/demo/image/upload');
  });

  it('never redirects to a legacy public photo', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.photoPublicId': 'legacy/photo',
        'documents.photoUrl': LEGACY_PUBLIC_URL,
      },
    });

    const res = await getPhoto(h.adminToken, h.tenantId, '?redirect=true');
    expect(res.status).toBe(409);
    expect(res.location ?? '').not.toContain('res.cloudinary.com/demo/image/upload');
  });

  it('redacts the legacy public URL from the tenant record', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.photoPublicId': 'legacy/photo',
        'documents.photoUrl': LEGACY_PUBLIC_URL,
      },
    });

    const res = await app.request(`/api/v1/tenants/${h.tenantId}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${h.adminToken}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Json;
    const documents = ((body.data ?? {}) as Json).documents as Json;
    expect(documents.photoUrl ?? null).toBeNull();
    expect(documents.photoAvailable).toBe(true);
    expect(documents.photoReuploadRequired).toBe(true);
    // This is the "an old public photo URL no longer opens" check at the API:
    // the stored public URL must not travel to a client.
    expect(JSON.stringify(body)).not.toContain('res.cloudinary.com/demo/image/upload');
  });

  it('redacts the legacy public URL from the tenant list', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.photoPublicId': 'legacy/photo',
        'documents.photoUrl': LEGACY_PUBLIC_URL,
      },
    });

    const res = await app.request('/api/v1/tenants', {
      method: 'GET',
      headers: { Authorization: `Bearer ${h.adminToken}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Json;
    expect(JSON.stringify(body)).not.toContain('res.cloudinary.com/demo/image/upload');
    const rows = (body.data ?? []) as Json[];
    const docs = rows[0]?.documents as Json | undefined;
    expect(docs).toBeTruthy();
    expect(docs?.photoAvailable).toBe(true);
  });

  it('hands the portal a fresh signed link in the tenant record', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.photoPublicId': 'tenet/private-photo',
        'documents.photoFormat': 'jpg',
        'documents.photoPrivate': true,
      },
    });

    const res = await app.request(`/api/v1/tenants/${h.tenantId}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${h.adminToken}` },
    });
    const body = (await res.json()) as Json;
    const documents = ((body.data ?? {}) as Json).documents as Json;
    expect(documents.photoUrl).toBe(
      'https://res.cloudinary.com/demo/image/authenticated/signed.jpg',
    );
    expect(documents.photoAvailable).toBe(true);
    expect(documents.photoReuploadRequired).toBe(false);
  });

  it('refuses a tenant created with a raw photo URL', async () => {
    const h = await seedTenant();
    const res = await app.request('/api/v1/tenants', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${h.adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'New Resident',
        email: `newphoto${Date.now()}@example.com`,
        phone: `+9100${'12'}${String(String(Date.now()).slice(-8)).slice(-6).padStart(6, '0')}`,
        roomId: String(new mongoose.Types.ObjectId()),
        bedId: 'A',
        moveInDate: new Date('2026-07-01').toISOString(),
        monthlyRent: 9000,
        photoUrl: LEGACY_PUBLIC_URL,
      }),
    });
    // Creation used to write any public URL straight into documents.photoUrl.
    expect([400, 422]).toContain(res.status);
    expect(JSON.stringify(await res.json())).toContain('photoUrl');
  });

  it('gives a citizen their own private photo by signed link', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.photoPublicId': 'tenet/private-photo',
        'documents.photoFormat': 'jpg',
        'documents.photoPrivate': true,
      },
    });
    const res = await getPhoto(h.tenantToken, h.tenantId);
    expect(res.status).toBe(200);
    expect(((res.json.data ?? {}) as Json).url).toBe(
      'https://res.cloudinary.com/demo/image/authenticated/signed.jpg',
    );
  });

  it('does not let another resident read the photo', async () => {
    const h = await seedTenant();
    const other = await User.create({
      name: 'Other',
      email: `other${Date.now()}@example.com`,
      phone: `+9100${'13'}${String(String(Date.now()).slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'x',
      role: 'tenant',
    });
    const otherToken = await signAccessToken({
      sub: String(other._id),
      role: 'tenant',
      email: other.email,
    });
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: { 'documents.photoPublicId': 'tenet/private-photo', 'documents.photoPrivate': true },
    });
    const res = await getPhoto(otherToken, h.tenantId);
    // U4 G4: a neighbour's tenant id answers like a missing one.
    expect(res.status).toBe(404);
  });
});

/**
 * The identity-document retrieval route follows the same rule as the photo: only
 * a public id can mint a signed link. A legacy row that kept just `idUrl` (no
 * public id) used to be handed back as a permanent unsigned URL on a route that
 * promises a private signed one.
 */
describe('Identity documents use the same private-link contract', () => {
  it('refuses a legacy identity document and never returns its public URL', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: { 'documents.idUrl': LEGACY_PUBLIC_URL, 'documents.idType': 'aadhaar' },
    });

    const res = await getDocument(h.adminToken, h.tenantId, 'aadhaar');
    // Negative control: serving the stored URL would be 200 with the public link.
    expect(res.status).toBe(409);
    expect(((res.json.error ?? {}) as Json).code).toBe('DOCUMENT_REUPLOAD_REQUIRED');
    expect(JSON.stringify(res.json)).not.toContain('res.cloudinary.com/demo/image/upload');
  });

  it('never redirects to a legacy identity document', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: { 'documents.aadhaarUrl': LEGACY_PUBLIC_URL, 'documents.idType': 'aadhaar' },
    });

    const res = await getDocument(h.adminToken, h.tenantId, 'aadhaar', '?redirect=true');
    expect(res.status).toBe(409);
    expect(res.location ?? '').not.toContain('res.cloudinary.com/demo/image/upload');
  });

  it('serves an identity document stored with a public id by signed link only', async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: { 'documents.idPublicId': 'tenet/private-id', 'documents.idType': 'aadhaar' },
    });

    const res = await getDocument(h.adminToken, h.tenantId, 'aadhaar');
    expect(res.status).toBe(200);
    const data = (res.json.data ?? {}) as { url?: string; expiresInSeconds?: number };
    expect(data.url).toBe('https://res.cloudinary.com/demo/image/authenticated/signed.jpg');
    expect(data.expiresInSeconds).toBe(600);
    expect(JSON.stringify(res.json)).not.toContain('private-id');
  });

  it("does not report an old consent stamp as today's consent", async () => {
    const h = await seedTenant();
    await Tenant.findByIdAndUpdate(h.tenantId, {
      $set: {
        'documents.idPublicId': 'tenet/private-id',
        'documents.idType': 'aadhaar',
        'documents.consentGiven': true,
        'documents.consentTimestamp': new Date('2025-01-04'),
        // Deliberately no consentVersion: that is the shape of every stamp written
        // before the notice was versioned, and it is not today's consent.
      },
    });

    const res = await getDocument(h.adminToken, h.tenantId, 'aadhaar');
    expect(res.status).toBe(200);
    const data = (res.json.data ?? {}) as { consentGiven?: boolean };
    // Negative control: reading the raw stored flag would report `true` here.
    expect(data.consentGiven).toBe(false);
  });
});

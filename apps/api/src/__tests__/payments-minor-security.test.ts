/**
 * Payments minor security unit (L-76): three round-1 audit findings.
 *
 * 1. The duplicate-UTR check was not tenant-scoped, so any resident typing a
 *    reference that another resident had already used learned that the other
 *    resident's bank reference existed. Integrity must still refuse the reuse;
 *    the response must stop confirming it and the detail goes to the server log.
 * 2. `screenshotUrl` accepted any host, so an admin opening the receipt fetched
 *    an image from a host the resident chose (tracking pixel, admin IP leak, LAN
 *    target). It must only accept our own storage origin.
 * 3. Tenant `photoUrl` accepted any external URL, and the documents/photo
 *    redirect then 302'd an authenticated admin to that origin.
 *
 * Each guard is paired with a control that keeps the legitimate path working,
 * so a green run shows the guard fired and did not simply refuse every value.
 */
import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';

// The upload endpoint is the supported way to obtain an accepted receipt URL;
// mock the storage call so the suite proves the route, not Cloudinary.
vi.mock('../services/storage.service.js', () => ({
  uploadEvidenceImage: vi.fn(async () => ({
    secure_url:
      'https://res.cloudinary.com/demo/image/upload/v1700000000/tenet_pg/payments/proof.jpg',
    public_id: 'tenet_pg/payments/proof',
    format: 'jpg',
  })),
  uploadKycDocument: vi.fn(),
  deleteKycDocument: vi.fn(),
  generatePrivateDocumentUrl: vi.fn(() => ''),
}));

import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Room } from '../models/room.js';
import { Floor } from '../models/floor.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import paymentRoutes from '../routes/payments.js';
import tenantRoutes from '../routes/tenants.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/payments', paymentRoutes);
api.route('/tenants', tenantRoutes);
app.route('/', api);

async function req(
  method: string,
  path: string,
  token: string,
  body?: unknown,
): Promise<{ status: number; json: Json; location: string | null }> {
  const res = await app.request(path, {
    method,
    redirect: 'manual',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json: Json;
  try {
    json = (await res.json()) as Json;
  } catch {
    json = { parseError: true };
  }
  return { status: res.status, json, location: res.headers.get('location') };
}

function fields(json: Json): Record<string, unknown> {
  const error = json.error as Json | undefined;
  if (error?.name === 'ZodError') {
    const issues = JSON.parse(String(error.message)) as Array<{ path: string[]; message: string }>;
    const out: Record<string, unknown> = {};
    for (const issue of issues) out[issue.path[0] ?? '_'] = issue.message;
    return out;
  }
  const details = error?.details as Json | undefined;
  return (details?.fields ?? {}) as Record<string, unknown>;
}

const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const paymentCreate = Payment.create.bind(Payment) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

let counter = 0;
let invoiceSeq = 0;
function stamp(): string {
  counter += 1;
  return `${Date.now()}${counter}`;
}

async function seedAdmin(): Promise<string> {
  const n = stamp();
  const admin = await userCreate({
    name: 'Payments Admin',
    email: `pay-admin-${n}@example.com`,
    phone: `+9100${'10'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'admin',
    isActive: true,
  });
  return signAccessToken({ sub: String(admin._id), role: 'admin' });
}

/** A resident with one issued invoice for the given month. */
async function seedResident(
  label: string,
  month = '2026-12',
): Promise<{ token: string; tenantId: string; invoiceId: string }> {
  const n = stamp();
  const user = await userCreate({
    name: `Resident ${label}`,
    email: `pay-${label}-${n}@example.com`,
    phone: `+9100${'11'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: new mongoose.Types.ObjectId().toHexString(),
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 9000,
    isActive: true,
  });
  const invoice = await invoiceCreate({
    invoiceNumber: `INV-${month.replace('-', '')}-${String((invoiceSeq += 1)).padStart(3, '0')}`,
    tenantId: String(tenant._id),
    month,
    lineItems: [{ description: 'Room Rent', amount: 9000, type: 'rent' }],
    rentAmount: 9000,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 9000,
    status: 'sent',
    dueDate: new Date('2026-12-05T00:00:00.000Z'),
  });
  const token = await signAccessToken({ sub: String(user._id), role: 'tenant' });
  return { token, tenantId: String(tenant._id), invoiceId: String(invoice._id) };
}

/** An active payment already holding a UTR for that resident. */
async function seedPaymentWithUtr(
  tenantId: string,
  invoiceId: string,
  utrNumber: string,
  month = '2026-12',
): Promise<void> {
  await paymentCreate({
    tenantId,
    invoiceId,
    amount: 9000,
    type: 'rent',
    method: 'upi',
    status: 'pending_verification',
    month,
    dueDate: new Date(`${month}-05T00:00:00.000Z`),
    utrNumber,
  });
}

const OWN_SCREENSHOT =
  'https://res.cloudinary.com/demo/image/upload/v1700000000/tenet_pg/payments/proof.jpg';
const OWN_PHOTO =
  'https://res.cloudinary.com/demo/image/upload/v1700000000/tenet_pg/tenants/photo.jpg';

/** A floor + room with a free bed, as POST /tenants needs. */
async function seedRoomBed(): Promise<{ roomId: string; bedId: string }> {
  const n = stamp();
  const floor = await floorCreate({
    floorNumber: Number(n.slice(-2)),
    label: `F-${n}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    floorId: floor._id,
    roomNumber: `R-${n}`,
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  return { roomId: String(room._id), bedId: 'A' };
}

function tenantBody(roomId: string, bedId: string, extra: Json = {}): Json {
  const n = stamp();
  return {
    name: `New Resident ${n}`,
    email: `new-resident-${n}@example.com`,
    phone: `+9100${'12'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    roomId,
    bedId,
    moveInDate: '2026-12-01T00:00:00.000Z',
    monthlyRent: 9000,
    ...extra,
  };
}

describe('L-76 payments minor security', () => {
  it('refuses another resident’s UTR without confirming that it exists', async () => {
    const first = await seedResident('utr-owner');
    await seedPaymentWithUtr(first.tenantId, first.invoiceId, 'UTRORACLE001');

    const second = await seedResident('utr-prober');
    const res = await req('POST', '/api/v1/payments/submit-utr', second.token, {
      invoiceId: second.invoiceId,
      utrNumber: 'UTRORACLE001',
    });

    // Integrity stays: the reuse is still refused.
    expect(res.status).toBe(409);
    const error = res.json.error as Json;
    // The response must not name the other resident's reference as a known one.
    expect(error.code).not.toBe('DUPLICATE_UTR');
    expect(String(error.message)).not.toMatch(/already been submitted/i);
    expect(String(error.message)).not.toMatch(/another|someone else|other resident/i);
  });

  it('keeps the specific duplicate message when the resident repeats their own UTR', async () => {
    // Control for the case above: a resident repeating their own reference is
    // told plainly, because that is their own record and leaks nothing.
    const resident = await seedResident('utr-self');
    await seedPaymentWithUtr(resident.tenantId, resident.invoiceId, 'UTRSELF001');

    const res = await req('POST', '/api/v1/payments/submit-utr', resident.token, {
      invoiceId: resident.invoiceId,
      utrNumber: 'UTRSELF001',
    });

    expect(res.status).toBe(409);
    const error = res.json.error as Json;
    expect(error.code).toBe('DUPLICATE_UTR');
    expect(String(error.message)).toMatch(/already been submitted/i);
  });

  it('refuses a receipt screenshot hosted anywhere but our own storage', async () => {
    const resident = await seedResident('shot-foreign');
    const res = await req('POST', '/api/v1/payments/submit-utr', resident.token, {
      invoiceId: resident.invoiceId,
      utrNumber: 'UTRSCREEN001',
      screenshotUrl: 'https://evil.example/tracking-pixel.png',
    });

    expect(res.status).toBe(400);
    expect(fields(res.json)).toHaveProperty('screenshotUrl');
  });

  it('still accepts a receipt screenshot on our own storage', async () => {
    // Control: the host guard must refuse foreign origins, not every URL.
    const resident = await seedResident('shot-own');
    const res = await req('POST', '/api/v1/payments/submit-utr', resident.token, {
      invoiceId: resident.invoiceId,
      utrNumber: 'UTRSCREEN002',
      screenshotUrl: OWN_SCREENSHOT,
    });

    expect(res.status).toBe(201);
    const data = res.json.data as Json;
    expect(data.screenshotUrl).toBe(OWN_SCREENSHOT);
  });

  it('offers a server upload that hands back our own storage URL', async () => {
    const resident = await seedResident('shot-upload');
    const form = new FormData();
    form.append(
      'file',
      new File([new Uint8Array([1, 2, 3])], 'receipt.jpg', { type: 'image/jpeg' }),
    );
    const res = await app.request('/api/v1/payments/upload-screenshot', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resident.token}` },
      body: form,
    });
    expect(res.status).toBe(201);
    const json = (await res.json()) as Json;
    expect((json.data as Json).url).toBe(OWN_SCREENSHOT);
  });

  it('refuses a non-image receipt upload', async () => {
    const resident = await seedResident('shot-upload-bad');
    const form = new FormData();
    form.append('file', new File(['not an image'], 'note.txt', { type: 'text/plain' }));
    const res = await app.request('/api/v1/payments/upload-screenshot', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resident.token}` },
      body: form,
    });
    expect(res.status).toBe(400);
  });

  it('rejects tenant creation with a foreign-host photoUrl (create accepts no photoUrl)', async () => {
    const adminToken = await seedAdmin();
    const { roomId, bedId } = await seedRoomBed();
    const body = tenantBody(roomId, bedId, { photoUrl: 'https://evil.example/profile.jpg' });
    const res = await req('POST', '/api/v1/tenants', adminToken, body);

    // Reconsent contract: createTenantSchema has no photoUrl field at all, so
    // the key is rejected as unrecognised regardless of host. Photos enter
    // only through the consent-gated document routes and are served signed.
    expect(res.status).toBe(400);
    expect(fields(res.json)).not.toHaveProperty('photoUrl');
    expect(JSON.stringify(res.json)).toContain('photoUrl');
    expect(JSON.stringify(res.json)).toContain('Unrecognized key');
    expect(res.json.data).toBeUndefined();
    expect(
      await Tenant.findOne({ 'documents.photoUrl': 'https://evil.example/profile.jpg' }).lean(),
    ).toBeNull();
    expect(await User.findOne({ email: String(body.email) }).lean()).toBeNull();
  });

  it('rejects tenant creation with an own-storage photoUrl (create accepts no photoUrl)', async () => {
    const adminToken = await seedAdmin();
    const { roomId, bedId } = await seedRoomBed();
    const body = tenantBody(roomId, bedId, { photoUrl: OWN_PHOTO });
    const res = await req('POST', '/api/v1/tenants', adminToken, body);

    // Even our own storage host is rejected at create: there is no field to
    // accept it into, so no photo URL can be stored by creation.
    expect(res.status).toBe(400);
    expect(fields(res.json)).not.toHaveProperty('photoUrl');
    expect(JSON.stringify(res.json)).toContain('photoUrl');
    expect(JSON.stringify(res.json)).toContain('Unrecognized key');
    expect(res.json.data).toBeUndefined();
    expect(await Tenant.findOne({ 'documents.photoUrl': OWN_PHOTO }).lean()).toBeNull();
    expect(await User.findOne({ email: String(body.email) }).lean()).toBeNull();
  });

  it('does not redirect an admin to a stored photo on a foreign origin', async () => {
    // Rows written before the guard existed still point anywhere; the redirect
    // endpoint must refuse to hand an authenticated browser to that origin.
    const adminToken = await seedAdmin();
    const n = stamp();
    const resident = await userCreate({
      name: 'Legacy Photo Resident',
      email: `legacy-photo-${n}@example.com`,
      phone: `+9100${'13'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'x',
      role: 'tenant',
      isActive: true,
    });
    const tenant = await tenantCreate({
      userId: resident._id,
      roomId: new mongoose.Types.ObjectId().toHexString(),
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 9000,
      isActive: true,
      documents: { photoUrl: 'https://evil.example/legacy.jpg' },
    });

    const res = await req(
      'GET',
      `/api/v1/tenants/${String(tenant._id)}/documents/photo?redirect=true`,
      adminToken,
    );

    expect(res.status).not.toBe(302);
    expect(res.location).toBeNull();
  });
});

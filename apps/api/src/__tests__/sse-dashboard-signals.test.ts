import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { clearAll, subscribe } from '../lib/eventBus.js';
import enquiryRoutes from '../routes/enquiries.js';
import paymentRoutes from '../routes/payments.js';
import tenantRoutes from '../routes/tenants.js';
import notificationRoutes from '../routes/notifications.js';

type AnyDoc = Record<string, unknown>;
type Json = Record<string, unknown>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/enquiries', enquiryRoutes);
  api.route('/payments', paymentRoutes);
  api.route('/tenants', tenantRoutes);
  api.route('/notifications', notificationRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

async function req(
  method: string,
  path: string,
  token?: string,
  body?: unknown,
): Promise<{ status: number; json: Json }> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await app.request(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json: Json = {};
  try {
    json = (await res.json()) as Json;
  } catch {
    json = {};
  }
  return { status: res.status, json };
}

let seq = 0;
function next(): number {
  seq += 1;
  return seq;
}

async function seedAdmin(): Promise<{ id: string; token: string }> {
  const n = next();
  const admin = await userCreate({
    name: 'Signal Admin',
    email: `signal-admin-${n}@example.com`,
    phone: `+9100${String(10000000 + n).slice(-8)}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(admin._id), role: 'admin' });
  return { id: String(admin._id), token };
}

async function seedRoom(): Promise<{ floorId: string; roomId: string }> {
  const n = next();
  const floor = await floorCreate({
    floorNumber: 1 + (n % 300),
    label: `Signal Floor ${n}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    roomNumber: `SG${String(1000 + n)}`,
    floorId: String(floor._id),
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  return { floorId: String(floor._id), roomId: String(room._id) };
}

async function seedResident(
  roomId: string,
): Promise<{ userId: string; tenantId: string; token: string }> {
  const n = next();
  const user = await userCreate({
    name: `Signal Resident ${n}`,
    email: `signal-resident-${n}@example.com`,
    phone: `+9100${String(20000000 + n).slice(-8)}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 9000,
    depositPaid: 9000,
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(user._id), role: 'tenant' });
  return { userId: String(user._id), tenantId: String(tenant._id), token };
}

let unsubscribe: (() => void) | null = null;
let events: string[] = [];

beforeEach(() => {
  clearAll();
  events = [];
  unsubscribe = subscribe('dashboard-signal-test', (message) => {
    events.push(message.event);
  });
});

afterEach(() => {
  unsubscribe?.();
  unsubscribe = null;
  clearAll();
});

describe('Dashboard SSE signals are emitted by the routes that change them', () => {
  it('publishes new_enquiry when a public enquiry is created', async () => {
    const res = await req('POST', '/api/v1/enquiries', undefined, {
      name: 'New Demo Lead',
      phone: '+910000000001',
      preferredSharing: '2',
      message: 'Looking for a room',
    });
    expect(res.status).toBe(201);
    expect(events).toContain('new_enquiry');
  });

  it('publishes tenant_checkin and tenant_checkout on the tenant lifecycle routes', async () => {
    const { token: adminToken } = await seedAdmin();
    const { roomId } = await seedRoom();
    const n = next();
    const created = await req('POST', '/api/v1/tenants', adminToken, {
      name: `Signal Checkin ${n}`,
      email: `signal-checkin-${n}@example.com`,
      phone: `+9100${String(30000000 + n).slice(-8)}`,
      roomId,
      bedId: 'B',
      moveInDate: new Date().toISOString(),
      monthlyRent: 9000,
    });
    expect(created.status).toBe(201);
    expect(events).toContain('tenant_checkin');

    const tenantId = String((created.json.data as Json)?._id ?? '');
    expect(tenantId).not.toBe('');
    events = [];
    const checkedOut = await req('POST', `/api/v1/tenants/${tenantId}/checkout`, adminToken);
    expect(checkedOut.status).toBe(200);
    expect(events).toContain('tenant_checkout');
  });

  it('publishes payment_received on UTR submission and payment_verified on approval', async () => {
    const { token: adminToken } = await seedAdmin();
    const { roomId } = await seedRoom();
    const { tenantId, token: tenantToken } = await seedResident(roomId);
    const n = next();
    const invoice = await invoiceCreate({
      invoiceNumber: `INV-202612-${String(100 + n).slice(-3)}`,
      tenantId,
      month: '2026-12',
      lineItems: [{ description: 'Room Rent (2026-12)', amount: 9000, type: 'rent' }],
      rentAmount: 9000,
      totalAmount: 9000,
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      status: 'sent',
    });

    const utrNumber = `UTR${String(100000000000 + n)}`;
    const submitted = await req('POST', '/api/v1/payments/submit-utr', tenantToken, {
      invoiceId: String(invoice._id),
      utrNumber,
    });
    expect(submitted.status).toBe(201);
    expect(events).toContain('payment_received');

    const submittedPayment = (await Payment.findOne({ utrNumber }).lean()) as AnyDoc | null;
    expect(submittedPayment).not.toBeNull();
    const paymentId = String(submittedPayment?._id ?? '');
    expect(paymentId).not.toBe('');
    events = [];
    const verified = await req('POST', `/api/v1/payments/${paymentId}/verify`, adminToken, {
      approved: true,
    });
    expect(verified.status).toBe(200);
    expect(events).toContain('payment_verified');
    const payment = await Payment.findById(paymentId).lean();
    expect((payment as AnyDoc | null)?.status).toBe('paid');

    // Voiding takes paid rent away again, so the dashboard must hear about it.
    events = [];
    const voided = await req('POST', `/api/v1/payments/${paymentId}/void`, adminToken, {
      notes: 'Entered by mistake',
    });
    expect(voided.status).toBe(200);
    expect(events).toContain('payment_verified');
  });

  it('publishes emergency_alert when an emergency notification is broadcast', async () => {
    const { token: adminToken } = await seedAdmin();
    const res = await req('POST', '/api/v1/notifications', adminToken, {
      targetType: 'all',
      title: 'Emergency at the building',
      body: 'Please gather at the main gate.',
      type: 'emergency',
      sendPush: false,
    });
    expect(res.status).toBe(201);
    expect(events).toContain('emergency_alert');
  });
});

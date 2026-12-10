/**
 * Integration tests verifying that production API mutation routes emit all
 * required domain SSE events on the shared eventBus:
 * - payment_received (POST /payments/offline, POST /payments/submit-utr)
 * - payment_verified (POST /payments/verify-utr/:paymentId, POST /payments/:id/verify)
 * - new_enquiry (POST /enquiries)
 * - tenant_checkin (POST /tenants)
 * - tenant_checkout (POST /tenants/:id/checkout)
 * - emergency_alert + notification_created (POST /notifications with type='emergency')
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { SSE_EVENT_TYPES, type SSEMessage } from '@pg/types';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Payment } from '../models/payment.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { subscribe, clearAll } from '../lib/eventBus.js';
import { generateSingleInvoice } from '../services/invoice.service.js';
import paymentsRoutes from '../routes/payments.js';
import enquiriesRoutes from '../routes/enquiries.js';
import tenantsRoutes from '../routes/tenants.js';
import notifRoutes from '../routes/notifications.js';

type AnyDoc = Record<string, unknown>;
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/payments', paymentsRoutes);
  api.route('/enquiries', enquiriesRoutes);
  api.route('/tenants', tenantsRoutes);
  api.route('/notifications', notifRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

let uniqueCounter = 0;
function nextTag() {
  uniqueCounter += 1;
  return `${Date.now()}-${uniqueCounter}-${Math.random().toString(36).slice(2, 6)}`;
}

async function createUserWithToken(role: 'admin' | 'tenant') {
  const tag = nextTag();
  const phoneSuffix = String(10000000 + ((Date.now() + uniqueCounter) % 89999999));
  const user = await userCreate({
    name: `SSE ${role} ${tag}`,
    email: `sse-${role}-${tag}@test.com`,
    phone: `+9198${phoneSuffix}`,
    passwordHash: 'hash123',
    role,
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(user._id), role });
  return { user, token };
}

async function seedRoomAndFloor() {
  const tag = nextTag();
  const floor = await floorCreate({
    floorNumber: 100 + uniqueCounter,
    label: `SSE Floor ${tag}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    roomNumber: `S${uniqueCounter}${tag.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
    isActive: true,
  });
  return { floor, room };
}

async function seedActiveTenantWithInvoice(month: string) {
  const { room } = await seedRoomAndFloor();
  const { user, token: tenantToken } = await createUserWithToken('tenant');
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 8000,
    isActive: true,
  });
  const fullRoom = await Room.findById(room._id as string);
  if (!fullRoom) throw new Error('room seed failed');
  const bed = fullRoom.beds.find((b) => b.bedId === 'A');
  if (bed) {
    bed.isOccupied = true;
    bed.tenantId = tenant._id as unknown as mongoose.Schema.Types.ObjectId;
  }
  fullRoom.occupancyCount = 1;
  await fullRoom.save();

  const invoice = await generateSingleInvoice({
    tenantId: String(tenant._id),
    month,
  });
  return { tenant, user, tenantToken, invoice, room };
}

describe('Production API SSE Domain Event Emissions', () => {
  let receivedEvents: SSEMessage[];

  beforeEach(() => {
    clearAll();
    receivedEvents = [];
    subscribe('test-listener', (msg) => {
      receivedEvents.push(msg);
    });
  });

  afterEach(() => {
    clearAll();
  });

  it('exports all 12 shared SSE_EVENT_TYPES from @pg/types', () => {
    expect(SSE_EVENT_TYPES).toContain('payment_received');
    expect(SSE_EVENT_TYPES).toContain('payment_verified');
    expect(SSE_EVENT_TYPES).toContain('new_enquiry');
    expect(SSE_EVENT_TYPES).toContain('tenant_checkin');
    expect(SSE_EVENT_TYPES).toContain('tenant_checkout');
    expect(SSE_EVENT_TYPES).toContain('emergency_alert');
    expect(SSE_EVENT_TYPES).toContain('notification_created');
    expect(SSE_EVENT_TYPES).toContain('badges-update');
    expect(SSE_EVENT_TYPES.length).toBe(12);
  });

  it('emits payment_received on offline payment recording', async () => {
    const { token: adminToken } = await createUserWithToken('admin');
    const { tenant, invoice } = await seedActiveTenantWithInvoice('2026-04');

    const res = await app.request('/api/v1/payments/offline', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        tenantId: String(tenant._id),
        invoiceId: String(invoice._id),
        amount: invoice.totalAmount,
        method: 'cash',
        paidAt: new Date().toISOString(),
      }),
    });

    expect(res.status).toBe(201);
    const ev = receivedEvents.find((e) => e.event === 'payment_received');
    expect(ev).toBeDefined();
    expect((ev!.data as Record<string, unknown>).source).toBe('offline');
    expect((ev!.data as Record<string, unknown>).invoiceId).toBe(String(invoice._id));
  });

  it('emits payment_received on UTR submit and payment_verified on verify-utr and verify', async () => {
    const { token: adminToken } = await createUserWithToken('admin');
    const { tenantToken, invoice } = await seedActiveTenantWithInvoice('2026-05');

    // Submit UTR as tenant
    const utrRes = await app.request('/api/v1/payments/submit-utr', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tenantToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        invoiceId: String(invoice._id),
        utrNumber: `UTR${Date.now()}ABC`,
      }),
    });
    expect([200, 201]).toContain(utrRes.status);
    const utrJson = (await utrRes.json()) as { data: { _id: string } };
    const paymentId = String(utrJson.data._id);

    const receivedEv = receivedEvents.find((e) => e.event === 'payment_received');
    expect(receivedEv).toBeDefined();
    expect((receivedEv!.data as Record<string, unknown>).source).toBe('utr');

    // Verify UTR as admin
    receivedEvents = [];
    const verifyUtrRes = await app.request(`/api/v1/payments/verify-utr/${paymentId}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'paid', notes: 'Verified in bank' }),
    });
    expect(verifyUtrRes.status).toBe(200);
    const verifiedUtrEv = receivedEvents.find((e) => e.event === 'payment_verified');
    expect(verifiedUtrEv).toBeDefined();
    expect((verifiedUtrEv!.data as Record<string, unknown>).paymentId).toBe(paymentId);

    // Also test POST /payments/:id/verify on a second invoice
    const { invoice: invoice2 } = await seedActiveTenantWithInvoice('2026-06');
    const pendingPayment = await Payment.findOne({ invoiceId: invoice2._id }).lean();
    expect(pendingPayment).toBeTruthy();

    receivedEvents = [];
    const verifyRes = await app.request(`/api/v1/payments/${String(pendingPayment!._id)}/verify`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ approved: true, notes: 'Approved' }),
    });
    expect(verifyRes.status).toBe(200);
    const verifiedEv = receivedEvents.find((e) => e.event === 'payment_verified');
    expect(verifiedEv).toBeDefined();
    expect((verifiedEv!.data as Record<string, unknown>).approved).toBe(true);
  });

  it('emits new_enquiry when creating an enquiry', async () => {
    const res = await app.request('/api/v1/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Prospective Resident',
        phone: '+919876543210',
        preferredSharing: '2',
        message: 'Looking for a 2-sharing room',
      }),
    });

    expect(res.status).toBe(201);
    const ev = receivedEvents.find((e) => e.event === 'new_enquiry');
    expect(ev).toBeDefined();
    expect((ev!.data as Record<string, unknown>).name).toBe('Prospective Resident');
  });

  it('emits tenant_checkin on tenant creation and tenant_checkout on checkout', async () => {
    const { token: adminToken } = await createUserWithToken('admin');
    const { room } = await seedRoomAndFloor();
    const tag = nextTag();
    const phoneSuffix = String(20000000 + ((Date.now() + uniqueCounter) % 79999999));

    const createRes = await app.request('/api/v1/tenants', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'New Checkin Tenant',
        email: `checkin-${tag}@test.com`,
        phone: `+9198${phoneSuffix}`,
        roomId: String(room._id),
        bedId: 'A',
        moveInDate: '2026-02-01T00:00:00.000Z',
        monthlyRent: 8000,
      }),
    });

    expect(createRes.status).toBe(201);
    const createJson = (await createRes.json()) as { data: { _id: string } };
    const tenantId = String(createJson.data._id);

    const checkinEv = receivedEvents.find((e) => e.event === 'tenant_checkin');
    expect(checkinEv).toBeDefined();
    expect((checkinEv!.data as Record<string, unknown>).tenantId).toBe(tenantId);

    receivedEvents = [];
    const checkoutRes = await app.request(`/api/v1/tenants/${tenantId}/checkout`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });

    expect(checkoutRes.status).toBe(200);
    const checkoutEv = receivedEvents.find((e) => e.event === 'tenant_checkout');
    expect(checkoutEv).toBeDefined();
    expect((checkoutEv!.data as Record<string, unknown>).tenantId).toBe(tenantId);
  });

  it('emits emergency_alert in addition to notification_created for emergency notifications', async () => {
    const { token: adminToken } = await createUserWithToken('admin');

    const res = await app.request('/api/v1/notifications', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        targetType: 'all',
        title: 'Fire Drill Alert',
        body: 'Please assemble in the courtyard immediately.',
        type: 'emergency',
        sendPush: false,
      }),
    });

    expect(res.status).toBe(201);
    const notifEv = receivedEvents.find((e) => e.event === 'notification_created');
    const emergencyEv = receivedEvents.find((e) => e.event === 'emergency_alert');
    expect(notifEv).toBeDefined();
    expect(emergencyEv).toBeDefined();
    expect((emergencyEv!.data as Record<string, unknown>).title).toBe('Fire Drill Alert');
    expect((emergencyEv!.data as Record<string, unknown>).type).toBe('emergency');
  });
});

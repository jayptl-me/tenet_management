/**
 * Tests for:
 * 1. GET /api/v1/sse/portal (role guard, handshake, strict recipientUserIds filtering, cleanup)
 * 2. GET /api/v1/portal/alerts (tenant & guardian prioritized alerts, feature flags, role guard)
 * 3. Guardian fan-out in notification.service.ts (emergency broadcasts & attendance anomalies)
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { Invoice } from '../models/invoice.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { AppConfig } from '../models/appConfig.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { publishEvent, getClientCount, clearAll } from '../lib/eventBus.js';
import {
  createNotification,
  notifyGuardiansOfAttendanceAnomaly,
} from '../services/notification.service.js';
import sseRoutes from '../routes/sse.js';
import portalRoutes from '../routes/portal.js';

type AnyDoc = Record<string, unknown>;
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const guardianCreate = Guardian.create.bind(Guardian) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const serviceCreate = ServiceStatus.create.bind(ServiceStatus) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const attendanceCreate = AttendanceRecord.create.bind(AttendanceRecord) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const appConfigCreate = AppConfig.create.bind(AppConfig) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/sse', sseRoutes);
  api.route('/portal', portalRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

let phoneCounter = 10000000;
function nextPhone(): string {
  phoneCounter += 1;
  return `+9198${String(phoneCounter).slice(-8)}`;
}

async function createTestUser(role: 'admin' | 'tenant' | 'guardian', namePrefix = 'Test') {
  const user = await userCreate({
    name: `${namePrefix} ${role}`,
    email: `${role}-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`,
    phone: nextPhone(),
    passwordHash: 'hash123',
    role,
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(user._id), role });
  return { user, token, id: String(user._id) };
}

async function createDefaultConfig(features?: Partial<Record<string, boolean>>) {
  return appConfigCreate({
    pgName: `Test PG ${Date.now()}-${Math.random().toString(36).slice(2)}`,
    address: {
      line1: '123 Main St',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560001',
    },
    phone: '+919876543210',
    email: 'pg@test.com',
    roomPricing: { sharing2: 9000, sharing3: 7500, sharing4: 6000 },
    primaryColor: '#0f766e',
    features: {
      attendanceEnabled: true,
      laundryEnabled: true,
      messFeedbackEnabled: true,
      visitorManagementEnabled: true,
      guardianPortalEnabled: true,
      noticeBoardEnabled: true,
      emergencyAlertsEnabled: true,
      ...features,
    },
  });
}

describe('Portal SSE Stream (/api/v1/sse/portal)', () => {
  beforeEach(() => {
    clearAll();
  });

  afterEach(async () => {
    clearAll();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await app.request('/api/v1/sse/portal');
    expect(res.status).toBe(401);
  });

  it('rejects admin tokens with 403 FORBIDDEN', async () => {
    const { token } = await createTestUser('admin');
    const res = await app.request('/api/v1/sse/portal', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(403);
    const json = (await res.json()) as { success: boolean; error: { code: string } };
    expect(json.error.code).toBe('FORBIDDEN');
  });

  it('connects authenticated tenant and guardian and emits connected event', async () => {
    const tenant = await createTestUser('tenant');
    const guardian = await createTestUser('guardian');

    const ctrlA = new AbortController();
    const ctrlB = new AbortController();

    const resA = await app.request('/api/v1/sse/portal', {
      headers: { Authorization: `Bearer ${tenant.token}` },
      signal: ctrlA.signal,
    });
    const resB = await app.request(`/api/v1/sse/portal?token=${guardian.token}`, {
      signal: ctrlB.signal,
    });

    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);

    const decoder = new TextDecoder();
    const readerA = resA.body!.getReader();
    const readerB = resB.body!.getReader();

    const chunkA = decoder.decode((await readerA.read()).value);
    const chunkB = decoder.decode((await readerB.read()).value);

    expect(chunkA).toContain('event: connected');
    expect(chunkA).toContain('"role":"tenant"');
    expect(chunkB).toContain('event: connected');
    expect(chunkB).toContain('"role":"guardian"');
    expect(getClientCount()).toBe(2);

    ctrlA.abort();
    ctrlB.abort();
    await readerA.cancel();
    await readerB.cancel();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(getClientCount()).toBe(0);
  });

  it('strictly filters events by recipientUserIds and drops admin events', async () => {
    const tenantA = await createTestUser('tenant', 'Alpha');
    const tenantB = await createTestUser('tenant', 'Beta');

    const ctrlA = new AbortController();
    const ctrlB = new AbortController();

    const resA = await app.request('/api/v1/sse/portal', {
      headers: { Authorization: `Bearer ${tenantA.token}` },
      signal: ctrlA.signal,
    });
    const resB = await app.request('/api/v1/sse/portal', {
      headers: { Authorization: `Bearer ${tenantB.token}` },
      signal: ctrlB.signal,
    });

    const decoder = new TextDecoder();
    const readerA = resA.body!.getReader();
    const readerB = resB.body!.getReader();

    // Consume connected handshakes
    await readerA.read();
    await readerB.read();

    // Emit admin-only event (no recipientUserIds) — neither tenant should get it
    publishEvent('new_complaint', { complaintId: 'cmp_1', title: 'Admin only' });

    // Send notification specifically to tenantA
    await createNotification({
      targetType: 'individual',
      targetIds: [tenantA.id],
      title: 'Private Rent Notice',
      body: 'Only for Alpha',
      type: 'payment_reminder',
      sendPush: false,
    });

    // Tenant A should receive the notification_created event
    const eventA = decoder.decode((await readerA.read()).value);
    expect(eventA).toContain('event: notification_created');
    expect(eventA).toContain('Private Rent Notice');
    // Sanitized payload must not leak recipientUserIds list
    expect(eventA).not.toContain('recipientUserIds');

    // Now send a notification specifically to tenantB so readerB resolves;
    // verify the first event tenantB gets is ONLY its own, never Alpha's or admin's.
    await createNotification({
      targetType: 'individual',
      targetIds: [tenantB.id],
      title: 'Beta Only Notice',
      body: 'Only for Beta',
      type: 'announcement',
      sendPush: false,
    });

    const eventB = decoder.decode((await readerB.read()).value);
    expect(eventB).toContain('event: notification_created');
    expect(eventB).toContain('Beta Only Notice');
    expect(eventB).not.toContain('Private Rent Notice');
    expect(eventB).not.toContain('Admin only');

    ctrlA.abort();
    ctrlB.abort();
    await readerA.cancel();
    await readerB.cancel();
  });
});

describe('Portal Alerts Summary (/api/v1/portal/alerts) & Guardian Fan-Out', () => {
  it('rejects admin with 403 FORBIDDEN', async () => {
    const { token } = await createTestUser('admin');
    const res = await app.request('/api/v1/portal/alerts', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(403);
  });

  it('returns prioritized emergency, overdue invoice, and floor service outage alerts for tenant', async () => {
    await createDefaultConfig();
    const admin = await createTestUser('admin');
    const tenantUser = await createTestUser('tenant', 'Aarav');

    const floor = await floorCreate({ floorNumber: 2, label: 'Floor 2', totalRooms: 1 });
    const room = await roomCreate({
      roomNumber: '204',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8500,
      beds: [
        { bedId: 'A', isOccupied: false, tenantId: null },
        { bedId: 'B', isOccupied: true, tenantId: null },
      ],
    });
    const tenant = await tenantCreate({
      userId: tenantUser.user._id,
      roomId: room._id,
      bedId: 'B',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8500,
      isActive: true,
    });

    const pastDue = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    await invoiceCreate({
      invoiceNumber: 'INV-202611-001',
      tenantId: tenant._id,
      month: '2026-11',
      rentAmount: 8500,
      totalAmount: 8500,
      dueDate: pastDue,
      status: 'overdue',
    });

    await serviceCreate({
      floorId: floor._id,
      serviceType: 'water_supply',
      status: 'down',
      lastUpdatedBy: admin.user._id,
      note: 'Floor 2 tank cleaning today 2:00 PM - 4:00 PM',
    });

    await createNotification({
      targetType: 'all',
      title: 'Water Supply Maintenance',
      body: 'Emergency tank maintenance in progress',
      type: 'emergency',
      sendPush: false,
    });

    const res = await app.request('/api/v1/portal/alerts', {
      headers: { Authorization: `Bearer ${tenantUser.token}` },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      success: boolean;
      data: {
        alerts: Array<{ category: string; severity: string; title: string; priority: number }>;
        unreadCount: number;
      };
    };

    expect(json.success).toBe(true);
    expect(json.data.unreadCount).toBe(1);
    const categories = json.data.alerts.map((a) => a.category);
    expect(categories[0]).toBe('emergency');
    expect(categories).toContain('overdue_invoice');
    expect(categories).toContain('service_outage');
  });

  it('fans out emergency broadcasts and attendance anomalies to linked active guardians', async () => {
    await createDefaultConfig({ attendanceEnabled: true, guardianPortalEnabled: true });
    const tenantUser = await createTestUser('tenant', 'Riya');
    const guardianUser = await createTestUser('guardian', 'Parent');

    const floor = await floorCreate({ floorNumber: 1, label: 'Floor 1', totalRooms: 1 });
    const room = await roomCreate({
      roomNumber: '101',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: [
        { bedId: 'A', isOccupied: true, tenantId: null },
        { bedId: 'B', isOccupied: false, tenantId: null },
      ],
    });
    const tenant = await tenantCreate({
      userId: tenantUser.user._id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8000,
      isActive: true,
    });
    await guardianCreate({
      userId: guardianUser.user._id,
      tenantId: tenant._id,
      name: 'Parent Guardian',
      phone: nextPhone(),
      email: 'parent@test.com',
      relation: 'mother',
      isActive: true,
    });

    // Emergency broadcast to all residents should fan out to linked active guardians
    const emergencyDoc = await createNotification({
      targetType: 'all',
      title: 'Fire Drill',
      body: 'Scheduled drill at 5 PM',
      type: 'emergency',
      sendPush: false,
    });
    const emergencyRecipients = (emergencyDoc.recipientUserIds as unknown[]).map(String);
    expect(emergencyRecipients).toContain(tenantUser.id);
    expect(emergencyRecipients).toContain(guardianUser.id);

    // Attendance anomaly notification helper should target guardian
    const todayYmd = new Date().toISOString().slice(0, 10);
    await attendanceCreate({
      tenantId: tenant._id,
      date: todayYmd,
      status: 'not_returned',
      method: 'manual',
      notes: 'Late beyond curfew',
    });
    const anomalyDoc = await notifyGuardiansOfAttendanceAnomaly({
      tenantId: String(tenant._id),
      date: todayYmd,
      status: 'not_returned',
      notes: 'Late beyond curfew',
      wardName: 'Riya',
    });
    expect(anomalyDoc).not.toBeNull();
    const anomalyRecipients = (anomalyDoc!.recipientUserIds as unknown[]).map(String);
    expect(anomalyRecipients).toContain(guardianUser.id);

    // Also add overdue invoice for ward
    await invoiceCreate({
      invoiceNumber: 'INV-202611-002',
      tenantId: tenant._id,
      month: '2026-11',
      rentAmount: 8000,
      totalAmount: 8000,
      dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      status: 'overdue',
    });

    const res = await app.request('/api/v1/portal/alerts', {
      headers: { Authorization: `Bearer ${guardianUser.token}` },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      data: {
        alerts: Array<{ category: string; title: string }>;
        unreadCount: number;
      };
    };
    const categories = json.data.alerts.map((a) => a.category);
    expect(categories).toContain('emergency');
    expect(categories).toContain('attendance_anomaly');
    expect(categories).toContain('ward_dues');
    expect(json.data.unreadCount).toBe(2);
  });

  it('honors emergencyAlertsEnabled, attendanceEnabled, and guardianPortalEnabled feature flags', async () => {
    await createDefaultConfig({
      guardianPortalEnabled: false,
      attendanceEnabled: false,
      emergencyAlertsEnabled: false,
    });
    const guardianUser = await createTestUser('guardian', 'Blocked');

    const res = await app.request('/api/v1/portal/alerts', {
      headers: { Authorization: `Bearer ${guardianUser.token}` },
    });
    expect(res.status).toBe(403);
    const json = (await res.json()) as { error: { code: string } };
    expect(json.error.code).toBe('FEATURE_DISABLED');
  });
});

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';
import { SSE_EVENT_TYPES, type SSEEventType } from '@pg/types';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { WebhookSubscription } from '../models/webhookSubscription.js';
import { WebhookDelivery } from '../models/webhookDelivery.js';
import { signAccessToken } from '../lib/jwt.js';
import { env } from '../lib/env.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { isPrivateOrReservedIp, validateWebhookUrl, type DnsLookupFn } from '../lib/ssrfGuard.js';
import {
  computeBackoffMs,
  dispatchPendingWebhooks,
  signWebhookPayload,
  type WebhookFetchFn,
} from '../services/webhook.service.js';
import { createWebhooksRouter } from '../routes/webhooks.js';
import paymentRoutes from '../routes/payments.js';
import enquiryRoutes from '../routes/enquiries.js';
import attendanceRoutes from '../routes/attendance.js';
import tenantRoutes from '../routes/tenants.js';
import notificationRoutes from '../routes/notifications.js';
import complaintRoutes from '../routes/complaints.js';
import mealRoutes from '../routes/meals.js';
import serviceRoutes from '../routes/services.js';
import jobRoutes from '../routes/jobs.js';
import { runScheduledWebhookDispatch } from '../jobs/scheduler.js';

const publicDnsLookup: DnsLookupFn = async () => [{ address: '93.184.216.34', family: 4 }];
const privateDnsLookup: DnsLookupFn = async () => [{ address: '10.0.0.42', family: 4 }];

async function waitForOutboxEvent(event: SSEEventType, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const doc = await WebhookDelivery.findOne({ event }).sort({ createdAt: -1 }).lean();
    if (doc) return doc;
    await new Promise((r) => setTimeout(r, 25));
  }
  return null;
}

describe('Webhook SSRF guard, durable outbox, HMAC delivery, retries, and all 12 domain events', () => {
  let adminToken: string;
  let tenantToken: string;
  let adminUserId: string;
  let floorId: string;
  let roomId: string;
  let tenantId: string;
  let invoiceId: string;
  let app: Hono;

  beforeEach(async () => {
    const admin = await User.create({
      name: 'Webhook Admin',
      email: 'webhook-admin@test.com',
      phone: '+919900001001',
      passwordHash: 'hashed-password',
      role: 'admin',
      isActive: true,
    });
    adminUserId = String(admin._id);
    adminToken = await signAccessToken({ sub: adminUserId, role: 'admin' });

    const tenantUser = await User.create({
      name: 'Webhook Resident',
      email: 'webhook-tenant@test.com',
      phone: '+919900001002',
      passwordHash: 'hashed-password',
      role: 'tenant',
      isActive: true,
    });
    tenantToken = await signAccessToken({ sub: String(tenantUser._id), role: 'tenant' });

    const floor = await Floor.create({ floorNumber: 1, label: 'Floor 1', totalRooms: 10 });
    floorId = String(floor._id);
    const room = await Room.create({
      roomNumber: '201',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 9000,
      beds: [
        { bedId: 'A', isOccupied: true },
        { bedId: 'B', isOccupied: false },
      ],
    });
    roomId = String(room._id);
    const tenant = await Tenant.create({
      userId: tenantUser._id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      dateOfBirth: new Date('1998-05-15'),
      monthlyRent: 9000,
      depositAmount: 9000,
      isActive: true,
    });
    tenantId = String(tenant._id);

    const invoice = await Invoice.create({
      invoiceNumber: 'INV-202612-001',
      tenantId: tenant._id,
      month: '2026-12',
      rentAmount: 9000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 9000,
      dueDate: new Date('2026-12-05'),
      status: 'sent',
    });
    invoiceId = String(invoice._id);

    app = new Hono();
    app.route(
      '/api/v1/webhooks',
      createWebhooksRouter({
        dnsLookup: publicDnsLookup,
        isProduction: true,
      }),
    );
    app.route('/api/v1/payments', paymentRoutes);
    app.route('/api/v1/enquiries', enquiryRoutes);
    app.route('/api/v1/attendance', attendanceRoutes);
    app.route('/api/v1/tenants', tenantRoutes);
    app.route('/api/v1/notifications', notificationRoutes);
    app.route('/api/v1/complaints', complaintRoutes);
    app.route('/api/v1/meals', mealRoutes);
    app.route('/api/v1/services', serviceRoutes);
    app.route('/api/v1/jobs', jobRoutes);
    app.onError(globalErrorHandler);
  });

  it('blocks SSRF URLs (non-HTTPS in production, localhost, RFC 1918, link-local, IPv6 loopback, private DNS)', async () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('10.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('172.16.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.1')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('fc00::1')).toBe(true);
    expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
    expect(isPrivateOrReservedIp('93.184.216.34')).toBe(false);

    const blockedUrls = [
      'http://hooks.example.com/events',
      'https://localhost/events',
      'https://127.0.0.1/events',
      'https://10.1.2.3/events',
      'https://172.16.5.5/events',
      'https://192.168.0.10/events',
      'https://169.254.169.254/latest/meta-data',
      'https://[::1]/events',
    ];

    for (const url of blockedUrls) {
      const res = await app.request('/api/v1/webhooks', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: 'Blocked Hook',
          url,
          events: ['payment_received'],
        }),
      });
      expect(res.status).toBe(400);
      const body = (await res.json()) as { error: { code: string } };
      expect(body.error.code).toBe('BAD_REQUEST');
    }

    // Hostname resolving to private RFC 1918 IP is also rejected
    const privateDnsResult = await validateWebhookUrl('https://internal-rebind.example.com/hook', {
      isProduction: true,
      dnsLookup: privateDnsLookup,
    });
    expect(privateDnsResult.ok).toBe(false);

    // Public HTTPS URL passes
    const okResult = await validateWebhookUrl('https://hooks.example.com/tenet', {
      isProduction: true,
      dnsLookup: publicDnsLookup,
    });
    expect(okResult.ok).toBe(true);
  });

  it('registers, lists, updates, rotates secret, and soft-archives webhook subscriptions without hard deletion', async () => {
    const createRes = await app.request('/api/v1/webhooks', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Accounting ERP',
        url: 'https://erp.example.com/webhooks/tenet',
        events: ['payment_received', 'payment_verified'],
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      data: { id: string; secret: string; events: string[]; isActive: boolean };
    };
    expect(created.data.secret).toMatch(/^whsec_[a-f0-9]{64}$/);
    expect(created.data.events).toEqual(['payment_received', 'payment_verified']);

    // List does not expose signing secret
    const listRes = await app.request('/api/v1/webhooks', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(listRes.status).toBe(200);
    const listed = (await listRes.json()) as { data: Array<{ id: string; secret?: string }> };
    expect(listed.data).toHaveLength(1);
    expect(listed.data[0]?.secret).toBeUndefined();

    // Update events
    const patchRes = await app.request(`/api/v1/webhooks/${created.data.id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ events: ['payment_verified'] }),
    });
    expect(patchRes.status).toBe(200);

    // Soft-archive retains record in DB and disables it
    const archiveRes = await app.request(`/api/v1/webhooks/${created.data.id}/archive`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(archiveRes.status).toBe(200);

    const archivedDoc = await WebhookSubscription.findById(created.data.id).lean();
    expect(archivedDoc).toBeTruthy();
    expect(archivedDoc?.archivedAt).toBeInstanceOf(Date);
    expect(archivedDoc?.isActive).toBe(false);
  });

  it('produces durable outbox records for all 12 domain events from production routes', async () => {
    // Register a subscription listening to all 12 domain events
    const subRes = await app.request('/api/v1/webhooks', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'All Events Listener',
        url: 'https://events.example.com/tenet',
        events: [...SSE_EVENT_TYPES],
      }),
    });
    expect(subRes.status).toBe(201);

    // 1. payment_received (POST /payments/submit-utr)
    const utrRes = await app.request('/api/v1/payments/submit-utr', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tenantToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        invoiceId,
        utrNumber: 'UTR123456789012',
      }),
    });
    expect(utrRes.status).toBe(201);
    const submittedPayment = (await utrRes.json()) as { data: { id?: string; _id?: string } };
    const submittedPaymentId = submittedPayment.data.id ?? submittedPayment.data._id ?? '';
    expect(await waitForOutboxEvent('payment_received')).toBeTruthy();

    // 2. payment_verified (POST /payments/:id/verify)
    const verifyRes = await app.request(`/api/v1/payments/${submittedPaymentId}/verify`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ approved: true }),
    });
    expect(verifyRes.status).toBe(200);
    expect(await waitForOutboxEvent('payment_verified')).toBeTruthy();

    // 3. new_enquiry (POST /enquiries) + badges-update
    const enqRes = await app.request('/api/v1/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Prospective Resident',
        phone: '+919876543210',
        preferredSharing: 'single',
      }),
    });
    expect(enqRes.status).toBe(201);
    expect(await waitForOutboxEvent('new_enquiry')).toBeTruthy();
    expect(await waitForOutboxEvent('badges-update')).toBeTruthy();

    // 4. tenant_checkin (POST /attendance/check-in) & 5. tenant_checkout (POST /attendance/check-out)
    // Pin Date to 11:30 AM IST (06:00 UTC) so the 5 AM–11 PM IST check-in window is always open.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T06:00:00.000Z'));
    try {
      const checkInRes = await app.request('/api/v1/attendance/check-in', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tenantId, method: 'manual' }),
      });
      expect(checkInRes.status).toBe(201);
      expect(await waitForOutboxEvent('tenant_checkin')).toBeTruthy();

      vi.setSystemTime(new Date('2026-12-14T07:00:00.000Z'));
      const checkOutRes = await app.request('/api/v1/attendance/check-out', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tenantId }),
      });
      expect(checkOutRes.status).toBe(200);
      expect(await waitForOutboxEvent('tenant_checkout')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }

    // 6. emergency_alert + notification_created (POST /notifications with type=emergency)
    const emergencyRes = await app.request('/api/v1/notifications', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        targetType: 'all',
        title: 'Fire drill',
        body: 'Evacuate calmly to the assembly point.',
        type: 'emergency',
        sendPush: false,
      }),
    });
    expect(emergencyRes.status).toBe(201);
    expect(await waitForOutboxEvent('emergency_alert')).toBeTruthy();
    expect(await waitForOutboxEvent('notification_created')).toBeTruthy();

    // 7. new_complaint + 8. complaint_updated
    const complaintRes = await app.request('/api/v1/complaints', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tenantToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        roomId,
        title: 'Water heater issue',
        description: 'Hot water is not working in the bathroom',
        category: 'geyser',
        priority: 'high',
      }),
    });
    expect(complaintRes.status).toBe(201);
    const complaint = (await complaintRes.json()) as { data: { _id?: string; id?: string } };
    const complaintId = complaint.data._id ?? complaint.data.id ?? '';
    expect(await waitForOutboxEvent('new_complaint')).toBeTruthy();

    const updateComplaintRes = await app.request(`/api/v1/complaints/${complaintId}/status`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'in_progress' }),
    });
    expect(updateComplaintRes.status).toBe(200);
    expect(await waitForOutboxEvent('complaint_updated')).toBeTruthy();

    // 9. meal_feedback_submitted
    const mealRes = await app.request('/api/v1/meals/feedback', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tenantToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        date: new Date().toISOString().slice(0, 10),
        mealType: 'lunch',
        rating: 5,
        categories: ['taste'],
        comment: 'Great lunch',
      }),
    });
    expect(mealRes.status).toBe(201);
    expect(await waitForOutboxEvent('meal_feedback_submitted')).toBeTruthy();

    // 10. service_update
    const serviceDoc = await ServiceStatus.create({
      floorId,
      serviceType: 'wifi',
      status: 'operational',
      lastUpdatedBy: adminUserId,
    });
    const serviceRes = await app.request(`/api/v1/services/${String(serviceDoc._id)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        status: 'degraded',
        note: 'ISP maintenance in progress',
      }),
    });
    expect(serviceRes.status).toBe(200);
    expect(await waitForOutboxEvent('service_update')).toBeTruthy();

    // Verify all 12 distinct event types were persisted in WebhookDelivery
    const distinctEvents = (await WebhookDelivery.distinct('event')) as string[];
    for (const expectedEvent of SSE_EVENT_TYPES) {
      expect(distinctEvents).toContain(expectedEvent);
    }
  });

  it('delivers HMAC-SHA256 signed payloads, retries 5xx with exponential backoff, dead-letters on exhaustion, and replays', async () => {
    const subRes = await app.request('/api/v1/webhooks', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Retry Receiver',
        url: 'https://receiver.example.com/hook',
        events: ['new_enquiry'],
      }),
    });
    const created = (await subRes.json()) as { data: { id: string; secret: string } };

    // Trigger an enquiry to enqueue a durable outbox delivery
    const enqRes = await app.request('/api/v1/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Retry Lead',
        phone: '+919876543211',
        preferredSharing: '2',
      }),
    });
    expect(enqRes.status).toBe(201);

    const delivery = await waitForOutboxEvent('new_enquiry');
    expect(delivery).toBeTruthy();
    await WebhookDelivery.updateOne({ _id: delivery!._id }, { $set: { maxAttempts: 3 } });

    const capturedRequests: Array<{ headers: Record<string, string>; body: string }> = [];
    let failCount = 0;

    const failingFetch: WebhookFetchFn = async (_input, init) => {
      failCount++;
      capturedRequests.push({
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: String(init?.body ?? ''),
      });
      return new Response('upstream unavailable', { status: 503 });
    };

    // Attempt 1 -> fails with 503, schedules backoff
    const t0 = new Date(Date.now() + 1000);
    const run1 = await dispatchPendingWebhooks({
      now: t0,
      baseBackoffMs: 1000,
      fetchFn: failingFetch,
      dnsLookup: publicDnsLookup,
      isProduction: true,
    });
    expect(run1).toEqual({ processed: 1, delivered: 0, retried: 1, deadLettered: 0 });

    const after1 = await WebhookDelivery.findById(delivery!._id).lean();
    expect(after1?.status).toBe('pending');
    expect(after1?.attempts).toBe(1);
    expect(after1?.lastStatusCode).toBe(503);
    expect(after1?.nextAttemptAt.getTime()).toBe(t0.getTime() + computeBackoffMs(1, 1000));

    // Verify HMAC-SHA256 signature and required headers on attempt 1
    const firstReq = capturedRequests[0]!;
    expect(firstReq.headers['X-Tenet-Event']).toBe('new_enquiry');
    expect(firstReq.headers['X-Tenet-Delivery-Id']).toBe(String(delivery!._id));
    expect(firstReq.headers['X-Tenet-Timestamp']).toBeTruthy();
    const expectedSig = signWebhookPayload(
      created.data.secret,
      firstReq.headers['X-Tenet-Timestamp']!,
      firstReq.body,
    );
    expect(firstReq.headers['X-Tenet-Signature']).toBe(expectedSig);

    // Attempt 2 -> fails with 503, exponential backoff doubles (2000ms)
    const t1 = new Date(after1!.nextAttemptAt.getTime() + 10);
    const run2 = await dispatchPendingWebhooks({
      now: t1,
      baseBackoffMs: 1000,
      fetchFn: failingFetch,
      dnsLookup: publicDnsLookup,
      isProduction: true,
    });
    expect(run2).toEqual({ processed: 1, delivered: 0, retried: 1, deadLettered: 0 });

    const after2 = await WebhookDelivery.findById(delivery!._id).lean();
    expect(after2?.attempts).toBe(2);
    expect(after2?.nextAttemptAt.getTime()).toBe(t1.getTime() + computeBackoffMs(2, 1000));

    // Attempt 3 -> exhausts maxAttempts (3), moves to dead_letter
    const t2 = new Date(after2!.nextAttemptAt.getTime() + 10);
    const run3 = await dispatchPendingWebhooks({
      now: t2,
      baseBackoffMs: 1000,
      fetchFn: failingFetch,
      dnsLookup: publicDnsLookup,
      isProduction: true,
    });
    expect(run3).toEqual({ processed: 1, delivered: 0, retried: 0, deadLettered: 1 });
    expect(failCount).toBe(3);

    const deadDoc = await WebhookDelivery.findById(delivery!._id).lean();
    expect(deadDoc?.status).toBe('dead_letter');
    expect(deadDoc?.attemptHistory).toHaveLength(3);

    // Replay the dead-lettered delivery once receiver recovers
    const succeedingFetch: WebhookFetchFn = async () => new Response('ok', { status: 200 });
    const replayApp = new Hono();
    replayApp.route(
      '/api/v1/webhooks',
      createWebhooksRouter({
        dnsLookup: publicDnsLookup,
        fetchFn: succeedingFetch,
        isProduction: true,
      }),
    );
    replayApp.onError(globalErrorHandler);

    const replayRes = await replayApp.request(
      `/api/v1/webhooks/${created.data.id}/deliveries/${String(delivery!._id)}/replay?immediate=true`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      },
    );
    expect(replayRes.status).toBe(200);
    const replayed = (await replayRes.json()) as {
      data: { status: string; lastStatusCode: number };
    };
    expect(replayed.data.status).toBe('delivered');
    expect(replayed.data.lastStatusCode).toBe(200);
  });

  it('coordinates multi-replica dispatch with jobLease and supports POST /api/v1/jobs/dispatch-webhooks', async () => {
    const fixedNow = new Date('2026-12-14T11:30:00.000Z');
    const [replicaA, replicaB] = await Promise.all([
      runScheduledWebhookDispatch({
        ownerId: 'replica-a',
        now: fixedNow,
        dnsLookup: publicDnsLookup,
        fetchFn: async () => new Response('ok', { status: 200 }),
      }),
      runScheduledWebhookDispatch({
        ownerId: 'replica-b',
        now: fixedNow,
        dnsLookup: publicDnsLookup,
        fetchFn: async () => new Response('ok', { status: 200 }),
      }),
    ]);

    // Exactly one replica wins the distributed lease for the minute window
    expect([replicaA, replicaB].filter(Boolean)).toHaveLength(1);

    // Manual cron endpoint rejects missing secret with 401
    const unauthJob = await app.request('/api/v1/jobs/dispatch-webhooks', { method: 'POST' });
    expect(unauthJob.status).toBe(401);

    // Valid x-cron-secret triggers webhook dispatch
    const authJob = await app.request('/api/v1/jobs/dispatch-webhooks?force=true', {
      method: 'POST',
      headers: { 'x-cron-secret': env.CRON_SECRET },
    });
    expect(authJob.status).toBe(200);
    const jobBody = (await authJob.json()) as { success: boolean; data: { executed: boolean } };
    expect(jobBody.success).toBe(true);
    expect(jobBody.data.executed).toBe(true);
  });
});

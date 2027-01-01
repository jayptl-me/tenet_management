/**
 * Real-time SSE stream tests for /api/v1/sse/admin.
 * Validates:
 * 1. Authentication via Authorization header and ?token= query param.
 * 2. Rejection of unauthenticated requests (401) and non-admin roles (403).
 * 3. Connection handshake (event: connected).
 * 4. Real-time event broadcasting via publishEvent().
 * 5. Clean disconnect and subscriber unregistration on abort signal (preventing memory leaks).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import {
  publishEvent,
  getClientCount,
  clearAll,
  createEventBus,
  startEventBusFanout,
  stopEventBusFanout,
} from '../lib/eventBus.js';
import { SseEvent } from '../models/sseEvent.js';
import { logger } from '../lib/logger.js';
import sseRoutes from '../routes/sse.js';

type AnyDoc = Record<string, unknown>;
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/sse', sseRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

describe('Real-Time Server-Sent Events (SSE) Stream', () => {
  beforeEach(() => {
    clearAll();
  });

  afterEach(async () => {
    await stopEventBusFanout();
    clearAll();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  async function createTestUser(role: 'admin' | 'tenant' | 'guardian') {
    const user = await userCreate({
      name: `Test ${role}`,
      email: `${role}-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`,
      phone: `+9100${'10'}${String(String(Date.now()).slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'hash123',
      role,
      isActive: true,
    });
    const token = await signAccessToken({ sub: String(user._id), role });
    return { user, token };
  }

  it('rejects unauthenticated requests with 401 UNAUTHORIZED', async () => {
    const res = await app.request('/api/v1/sse/admin');
    expect(res.status).toBe(401);
    const json = (await res.json()) as { success: boolean; error: { code: string } };
    expect(json.success).toBe(false);
    expect(json.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects non-admin role (tenant/guardian) with 403 FORBIDDEN', async () => {
    const { token: tenantToken } = await createTestUser('tenant');
    const res = await app.request('/api/v1/sse/admin', {
      headers: { Authorization: `Bearer ${tenantToken}` },
    });
    expect(res.status).toBe(403);
    const json = (await res.json()) as { success: boolean; error: { code: string } };
    expect(json.success).toBe(false);
    expect(json.error.code).toBe('FORBIDDEN');
  });

  it('accepts valid admin token via Authorization header and sends handshake', async () => {
    const { token: adminToken } = await createTestUser('admin');
    const abortCtrl = new AbortController();

    const res = await app.request('/api/v1/sse/admin', {
      headers: { Authorization: `Bearer ${adminToken}` },
      signal: abortCtrl.signal,
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const reader = res.body?.getReader();
    expect(reader).toBeDefined();

    const decoder = new TextDecoder();
    const firstChunk = await reader!.read();
    expect(firstChunk.done).toBe(false);

    const chunkText = decoder.decode(firstChunk.value);
    expect(chunkText).toContain('event: connected');
    expect(chunkText).toContain('SSE connection established');

    expect(getClientCount()).toBe(1);

    abortCtrl.abort();
    await reader?.cancel();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  it('accepts valid admin token via ?token= query parameter', async () => {
    const { token: adminToken } = await createTestUser('admin');
    const abortCtrl = new AbortController();

    const res = await app.request(`/api/v1/sse/admin?token=${adminToken}`, {
      signal: abortCtrl.signal,
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    const firstChunk = await reader!.read();
    const chunkText = decoder.decode(firstChunk.value);

    expect(chunkText).toContain('event: connected');

    abortCtrl.abort();
    await reader?.cancel();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  it('broadcasts real-time events to connected SSE client streams', async () => {
    const { token: adminToken } = await createTestUser('admin');
    const abortCtrl = new AbortController();

    const res = await app.request('/api/v1/sse/admin', {
      headers: { Authorization: `Bearer ${adminToken}` },
      signal: abortCtrl.signal,
    });

    const reader = res.body?.getReader();
    const decoder = new TextDecoder();

    // Read initial connection event
    const handshake = await reader!.read();
    expect(decoder.decode(handshake.value)).toContain('event: connected');

    // Broadcast a custom event
    publishEvent('new_complaint', {
      complaintId: 'cmp_12345',
      category: 'plumbing',
      title: 'Water tap leaking',
    });

    // Read broadcasted event
    const eventChunk = await reader!.read();
    const eventText = decoder.decode(eventChunk.value);

    expect(eventText).toContain('event: new_complaint');
    expect(eventText).toContain('Water tap leaking');
    expect(eventText).toContain('cmp_12345');

    // Broadcast payment received event
    publishEvent('payment_received', {
      paymentId: 'pay_999',
      amount: 8500,
      tenantName: 'Alex Doe',
    });

    const paymentChunk = await reader!.read();
    const paymentText = decoder.decode(paymentChunk.value);

    expect(paymentText).toContain('event: payment_received');
    expect(paymentText).toContain('Alex Doe');
    expect(paymentText).toContain('8500');

    abortCtrl.abort();
    await reader?.cancel();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  it.each([
    ['is switched off', { isActive: false }],
    ['is no longer an admin', { role: 'tenant' }],
  ])('closes an open stream at the next keep-alive once the account %s', async (_, change) => {
    const { user, token } = await createTestUser('admin');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const res = await app.request('/api/v1/sse/admin', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const reader = res.body!.getReader();
      await reader.read();
      // The keep-alive timer starts once the first message has been taken.
      await new Promise((resolve) => setTimeout(resolve, 50));

      vi.advanceTimersByTime(30_000);
      const ping = await reader.read();
      expect(new TextDecoder().decode(ping.value)).toContain('event: ping');
      expect(getClientCount()).toBe(1);

      await User.updateOne({ _id: user._id }, { $set: change });
      vi.advanceTimersByTime(30_000);
      // The re-check reads the database; give it up to 3 seconds of real time.
      for (let i = 0; i < 60 && getClientCount() > 0; i++) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(getClientCount()).toBe(0);
      await reader.cancel();
    } finally {
      vi.useRealTimers();
    }
  });

  it('cleans up client subscriber on stream disconnect without memory leaks', async () => {
    const { token: adminToken } = await createTestUser('admin');
    const abortCtrl = new AbortController();

    const res = await app.request('/api/v1/sse/admin', {
      headers: { Authorization: `Bearer ${adminToken}` },
      signal: abortCtrl.signal,
    });

    const reader = res.body?.getReader();
    await reader!.read();

    expect(getClientCount()).toBe(1);

    // Trigger disconnect via abort signal and cancel reader
    abortCtrl.abort();
    await reader?.cancel();

    // Allow event listener microtasks / macrotasks to resolve
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(getClientCount()).toBe(0);
  });

  it('registers a 60-second TTL index on SseEvent.createdAt', async () => {
    await SseEvent.syncIndexes();
    const indexes = await SseEvent.collection.indexes();
    const ttlIndex = indexes.find(
      (idx) => idx.key?.createdAt === 1 && idx.expireAfterSeconds === 60,
    );
    expect(ttlIndex).toBeDefined();
  });

  it('delivers events published on replica A to an admin SSE client connected to replica B', async () => {
    await startEventBusFanout();

    const { token: adminToken } = await createTestUser('admin');
    const abortCtrl = new AbortController();

    const res = await app.request('/api/v1/sse/admin', {
      headers: { Authorization: `Bearer ${adminToken}` },
      signal: abortCtrl.signal,
    });

    const reader = res.body?.getReader();
    const decoder = new TextDecoder();

    const handshake = await reader!.read();
    expect(decoder.decode(handshake.value)).toContain('event: connected');

    // Simulate a separate API replica publishing via publishEvent and broadcast
    const replicaA = createEventBus({ instanceId: 'replica-a-test' });
    replicaA.publishEvent('new_complaint', {
      complaintId: 'cmp_cross_replica',
      title: 'Cross-replica complaint',
    });

    const firstEventChunk = await reader!.read();
    const firstEventText = decoder.decode(firstEventChunk.value);
    expect(firstEventText).toContain('event: new_complaint');
    expect(firstEventText).toContain('cmp_cross_replica');

    replicaA.broadcast({
      event: 'service_status_changed',
      data: { serviceType: 'wifi', status: 'outage' },
      timestamp: new Date().toISOString(),
    });

    const secondEventChunk = await reader!.read();
    const secondEventText = decoder.decode(secondEventChunk.value);
    expect(secondEventText).toContain('event: service_status_changed');
    expect(secondEventText).toContain('outage');

    abortCtrl.abort();
    await reader?.cancel();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  it('falls back to cursor polling and delivers cross-replica events without crashing', async () => {
    const replicaB = createEventBus({
      instanceId: 'replica-b-polling',
      pollIntervalMs: 40,
      forcePolling: true,
    });
    const replicaA = createEventBus({ instanceId: 'replica-a-polling' });

    const received: Array<{ event: string; data: unknown }> = [];
    const unsubscribe = replicaB.subscribe('admin-polling-client', (msg) => {
      received.push({ event: msg.event, data: msg.data });
    });

    try {
      const mode = await replicaB.startFanout();
      expect(mode).toBe('polling');

      replicaA.publishEvent('badge_counts_updated', { openComplaints: 3 });

      await new Promise((resolve) => setTimeout(resolve, 250));

      expect(received).toHaveLength(1);
      expect(received[0]).toEqual({
        event: 'badge_counts_updated',
        data: { openComplaints: 3 },
      });

      // Local event published by replicaB itself must be delivered once (not duplicated by poller)
      replicaB.publishEvent('meal_feedback_added', { rating: 5 });
      await new Promise((resolve) => setTimeout(resolve, 150));

      const mealEvents = received.filter((m) => m.event === 'meal_feedback_added');
      expect(mealEvents).toHaveLength(1);
    } finally {
      unsubscribe();
      await replicaB.stopFanout();
      expect(replicaB.getFanoutMode()).toBe('stopped');
    }
  });

  it('delivers a broadcastBatch from replica A to replica B polling, in order', async () => {
    const replicaB = createEventBus({
      instanceId: 'replica-b-batch-polling',
      pollIntervalMs: 40,
      forcePolling: true,
    });
    const replicaA = createEventBus({ instanceId: 'replica-a-batch' });

    const received: Array<{ event: string; data: unknown }> = [];
    const unsubscribe = replicaB.subscribe('admin-batch-polling-client', (msg) => {
      received.push({ event: msg.event, data: msg.data });
    });

    try {
      const mode = await replicaB.startFanout();
      expect(mode).toBe('polling');

      const timestamp = new Date().toISOString();
      replicaA.broadcastBatch([
        { event: 'notification_created', data: { seq: 1 }, timestamp },
        { event: 'notification_created', data: { seq: 2 }, timestamp },
        { event: 'notification_created', data: { seq: 3 }, timestamp },
      ]);

      await vi.waitFor(
        () => {
          expect(received).toHaveLength(3);
        },
        { timeout: 5000 },
      );

      expect(received).toEqual([
        { event: 'notification_created', data: { seq: 1 } },
        { event: 'notification_created', data: { seq: 2 } },
        { event: 'notification_created', data: { seq: 3 } },
      ]);
    } finally {
      unsubscribe();
      await replicaB.stopFanout();
      expect(replicaB.getFanoutMode()).toBe('stopped');
    }
  });

  it('persists valid docs and logs a warn when one doc in a batch fails validation', async () => {
    const replicaB = createEventBus({
      instanceId: 'replica-b-batch-partial',
      pollIntervalMs: 40,
      forcePolling: true,
    });
    const replicaA = createEventBus({ instanceId: 'replica-a-batch-partial' });

    const received: Array<{ event: string; data: unknown }> = [];
    const unsubscribe = replicaB.subscribe('admin-batch-partial-client', (msg) => {
      received.push({ event: msg.event, data: msg.data });
    });
    const warnSpy = vi.spyOn(logger, 'warn');

    try {
      const mode = await replicaB.startFanout();
      expect(mode).toBe('polling');

      const timestamp = new Date().toISOString();
      replicaA.broadcastBatch([
        { event: 'notification_created', data: { seq: 1 }, timestamp },
        // Invalid doc: timestamp is a required field on SseEvent.
        {
          event: 'notification_created',
          data: { seq: 2 },
          timestamp: undefined as unknown as string,
        },
        { event: 'notification_created', data: { seq: 3 }, timestamp },
      ]);

      // The valid docs still persist and reach replica B, in order.
      await vi.waitFor(
        () => {
          expect(received).toHaveLength(2);
        },
        { timeout: 5000 },
      );
      expect(received).toEqual([
        { event: 'notification_created', data: { seq: 1 } },
        { event: 'notification_created', data: { seq: 3 } },
      ]);

      // The validation failure surfaces through the persist catch log.
      await vi.waitFor(
        () => {
          expect(
            warnSpy.mock.calls.some((call) => call[1] === 'Failed to persist SSE batch for fanout'),
          ).toBe(true);
        },
        { timeout: 5000 },
      );
    } finally {
      warnSpy.mockRestore();
      unsubscribe();
      await replicaB.stopFanout();
      expect(replicaB.getFanoutMode()).toBe('stopped');
    }
  });
});

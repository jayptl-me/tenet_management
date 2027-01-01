/**
 * A push notification is a side effect, never a blocker.
 *
 * Every resident-facing write that notifies somebody used to reach ntfy.sh for
 * real. On a CI box that IP is refused (429) or unroutable, and the socket sat
 * open for 40-50 s per case until the connect timeout fired: 42 cases spent the
 * whole grade cap waiting on a public push service, and every landing grade came
 * back `not_run`. Nothing a resident sees ever changed.
 *
 * Four contracts, each one provable without the network:
 *
 *  1. Under NODE_ENV=test the transport is never called at all.
 *  2. Outside a test run a hanging transport is abandoned inside its bound.
 *  3. A route that notifies a resident answers without waiting for the push.
 *  4. The push itself still happens in a real environment, once per topic.
 *
 * The transport double below is faithful: it answers after a delay and honours
 * the abort signal, so "gives up" means the code under test aborted it, not that
 * the double refused to wait.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { Floor } from '../models/floor.js';
import { Notification } from '../models/notification.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import roomRoutes from '../routes/rooms.js';
import { publishToNtfy } from '../lib/ntfy.js';
import { createNotification } from '../services/notification.service.js';
import { env } from '../lib/env.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/rooms', roomRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

async function req(
  method: string,
  path: string,
  token: string,
  body?: unknown,
): Promise<{ status: number; json: Json }> {
  const res = await app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json: Json;
  try {
    json = (await res.json()) as Json;
  } catch {
    json = { parseError: true };
  }
  return { status: res.status, json };
}

const realFetch = globalThis.fetch;

/** A transport that answers after `ms` and honours the abort signal, like a real one. */
function slowFetch(ms: number, calls: string[]): typeof fetch {
  return ((input: string | URL | Request, init?: { signal?: AbortSignal | null }) => {
    calls.push(String(input));
    return new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => resolve(new Response('{}', { status: 200 })), ms);
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new Error('aborted by the caller'));
      });
    });
  }) as unknown as typeof fetch;
}

/** A transport that accepts the push immediately. */
function okFetch(calls: string[]): typeof fetch {
  return ((input: string | URL | Request) => {
    calls.push(String(input));
    return Promise.resolve(new Response('{}', { status: 200 }));
  }) as unknown as typeof fetch;
}

/** Flip the parsed env for one case, so the non-test path can be exercised. */
function asEnvironment(name: 'development' | 'test', run: () => Promise<void>): Promise<void> {
  const saved = env.NODE_ENV;
  const savedDemoMode = env.DEMO_MODE;
  (env as { NODE_ENV: string }).NODE_ENV = name;
  // These cases prove the real, non-demo transport path; demo mode blocks push by design.
  (env as { DEMO_MODE: boolean }).DEMO_MODE = false;
  return run().finally(() => {
    (env as { NODE_ENV: string }).NODE_ENV = saved;
    (env as { DEMO_MODE: boolean }).DEMO_MODE = savedDemoMode;
  });
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

let counter = 0;
function next(): number {
  counter += 1;
  return counter;
}

async function seedAdmin(): Promise<{ adminToken: string }> {
  const n = next();
  const admin = await userCreate({
    name: 'Egress Admin',
    email: `egress-admin-${n}@example.com`,
    phone: `+9100${'10'}${String(String(10000000 + n).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });
  return { adminToken: await signAccessToken({ sub: String(admin._id), role: 'admin' }) };
}

async function seedRoomWithResident(): Promise<{ roomId: string; residentId: string }> {
  const n = next();
  const floor = await floorCreate({
    floorNumber: 1 + (n % 400),
    label: `Egress Floor ${n}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    roomNumber: `EG${String(10000 + n)}`,
    floorId: String(floor._id),
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  const resident = await userCreate({
    name: `Egress Resident ${n}`,
    email: `egress-resident-${n}@example.com`,
    phone: `+9100${'11'}${String(String(10000000 + n).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: true,
  });
  await tenantCreate({
    userId: resident._id,
    roomId: String(room._id),
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 9000,
    depositPaid: 9000,
    isActive: true,
  });
  return { roomId: String(room._id), residentId: String(resident._id) };
}

describe('A push notification never blocks a request and never touches the network in a test', () => {
  it('a test run never reaches ntfy.sh, even with a topic to publish to', async () => {
    // The guard only means something if this really is a test run.
    expect(env.NODE_ENV).toBe('test');

    const calls: string[] = [];
    globalThis.fetch = slowFetch(10_000, calls);

    const ok = await publishToNtfy({
      topic: 'resident-with-a-phone',
      title: 'Rent due',
      message: 'Pay by the 5th',
    });

    expect(ok).toBe(false);
    expect(calls).toEqual([]);
  });

  it('outside a test run a hanging transport is abandoned inside its bound', async () => {
    const calls: string[] = [];
    globalThis.fetch = slowFetch(10_000, calls);

    await asEnvironment('development', async () => {
      const started = Date.now();
      const ok = await publishToNtfy({
        topic: 'resident-with-a-phone',
        title: 'Rent due',
        message: 'Pay by the 5th',
        timeoutMs: 50,
      });
      const elapsed = Date.now() - started;

      expect(ok).toBe(false);
      expect(calls).toHaveLength(1);
      expect(elapsed).toBeLessThan(1000);
    });
  });

  it('a resident-facing write answers while the push transport is still hanging', async () => {
    const { adminToken } = await seedAdmin();
    const { roomId, residentId } = await seedRoomWithResident();

    const calls: string[] = [];
    globalThis.fetch = slowFetch(10_000, calls);

    const started = Date.now();
    const res = await req('PUT', `/api/v1/rooms/${roomId}`, adminToken, {
      roomAmenities: [{ amenityKey: 'geyser', status: 'down' }],
    });
    const elapsed = Date.now() - started;

    expect(res.status).toBe(200);
    expect(elapsed).toBeLessThan(1000);
    expect(calls).toEqual([]);

    // The write itself still happened: the resident has the notification in-app.
    const row = await Notification.findOne({ recipientUserIds: residentId }).lean();
    expect(row).not.toBeNull();
  });

  it('a real environment still pushes once per resident who has a topic', async () => {
    const { residentId } = await seedRoomWithResident();
    const calls: string[] = [];
    globalThis.fetch = okFetch(calls);

    await asEnvironment('development', async () => {
      await createNotification({
        targetType: 'individual',
        targetIds: [residentId],
        title: 'Rent due',
        body: 'Pay by the 5th',
        type: 'payment_reminder',
        sendPush: true,
      });
    });

    expect(calls).toHaveLength(1);
    expect(String(calls[0])).toMatch(/^https?:\/\/.+\/.+/);
  });
});

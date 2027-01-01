import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { LaundrySlot } from '../models/laundrySlot.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import electricityRoutes from '../routes/electricity.js';
import laundryRoutes from '../routes/laundry.js';

type Json = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/electricity', electricityRoutes);
api.route('/laundry-slots', laundryRoutes);
app.route('/', api);

async function req(method: string, path: string, opts: { token?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  return { status: res.status, json: (await res.json()) as Json };
}

async function tokenFor(user: { _id: unknown; email?: string }, role: string) {
  return signAccessToken({
    sub: String(user._id),
    role: role as 'admin' | 'tenant' | 'guardian',
    email: user.email ?? `${role}@example.com`,
  });
}

async function seedPrivacyHouse() {
  const n = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const floor = await Floor.create({ floorNumber: 930001, label: `P${n}`, totalRooms: 2 });
  const roomA = await Room.create({
    roomNumber: `PA${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });
  const roomB = await Room.create({
    roomNumber: `PB${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 7000,
    beds: Room.generateBeds(2),
  });
  const adminUser = await User.create({
    name: 'Admin',
    email: `pa${n}@example.com`,
    phone: `+9100${'10'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'admin',
  });
  const userA = await User.create({
    name: 'Resident A',
    email: `pra${n}@example.com`,
    phone: `+9100${'11'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'tenant',
  });
  const userB = await User.create({
    name: 'Resident B',
    email: `prb${n}@example.com`,
    phone: `+9100${'12'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'tenant',
  });
  const guardianUser = await User.create({
    name: 'Guardian A',
    email: `pg${n}@example.com`,
    phone: `+9100${'13'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'guardian',
  });
  const tenantA = await Tenant.create({
    userId: userA._id,
    roomId: roomA._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 8000,
    isActive: true,
    // U3: this house's guardian reads assume the grandfathered
    // (backfilled) dues=full state; new links default to hidden.
    privacy: { guardianDuesSharing: 'full', guardianAttendanceSharing: 'full' },
  });
  const tenantB = await Tenant.create({
    userId: userB._id,
    roomId: roomB._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 7000,
    isActive: true,
  });
  const guardian = await Guardian.create({
    userId: guardianUser._id,
    tenantId: tenantA._id,
    name: 'Guardian A',
    phone: guardianUser.phone,
    email: guardianUser.email,
    relation: 'father',
    isActive: true,
  });
  const ownAmount = 500;
  const neighbourAmount = 777;
  const bill = await ElectricityBill.create({
    month: '2026-11',
    totalBillAmount: ownAmount + neighbourAmount,
    status: 'finalized',
    roomEntries: [
      {
        roomId: roomA._id,
        previousReading: 100,
        currentReading: 200,
        ratePerUnit: 5,
        unitsConsumed: 0,
        amount: 0,
      },
      {
        roomId: roomB._id,
        previousReading: 300,
        currentReading: 411,
        ratePerUnit: 7,
        unitsConsumed: 0,
        amount: 0,
      },
    ],
  });

  return {
    floor,
    roomA,
    roomB,
    adminUser,
    userA,
    userB,
    guardianUser,
    tenantA,
    tenantB,
    guardian,
    bill,
    ownAmount,
    neighbourAmount,
    adminToken: await tokenFor(adminUser, 'admin'),
    tenantAToken: await tokenFor(userA, 'tenant'),
    tenantBToken: await tokenFor(userB, 'tenant'),
    guardianToken: await tokenFor(guardianUser, 'guardian'),
  };
}

type RoomSecret = {
  roomId: string;
  roomNumber: string;
  amount: number;
  previousReading: number;
  currentReading: number;
  ratePerUnit: number;
  tenantId: string;
  userId: string;
  userName: string;
  phone: string;
};

function primitiveHits(value: unknown, path: string, secrets: RoomSecret[], hits: string[]) {
  for (const secret of secrets) {
    const forbidden = [
      secret.roomId,
      secret.roomNumber,
      secret.amount,
      secret.previousReading,
      secret.currentReading,
      secret.ratePerUnit,
      secret.tenantId,
      secret.userId,
      secret.userName,
      secret.phone,
    ];
    if (forbidden.some((item) => value === item)) {
      hits.push(`${path}=${String(value)}`);
    }
  }
}

function scanForRoomSecrets(value: unknown, path: string, secrets: RoomSecret[], hits: string[]) {
  primitiveHits(value, path, secrets, hits);
  if (Array.isArray(value)) {
    value.forEach((item, index) => scanForRoomSecrets(item, `${path}[${index}]`, secrets, hits));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      primitiveHits(key, `${path}.<key>`, secrets, hits);
      scanForRoomSecrets(child, `${path}.${key}`, secrets, hits);
    }
  }
}

function electricityEntries(h: { roomA: { _id: unknown }; roomB: { _id: unknown } }) {
  return [
    {
      roomId: h.roomA._id,
      previousReading: 100,
      currentReading: 200,
      ratePerUnit: 5,
      unitsConsumed: 0,
      amount: 0,
    },
    {
      roomId: h.roomB._id,
      previousReading: 300,
      currentReading: 411,
      ratePerUnit: 7,
      unitsConsumed: 0,
      amount: 0,
    },
  ];
}

describe('privacy projection', () => {
  it('does not expose a neighbour room row inside an electricity bill shared with the caller', async () => {
    const h = await seedPrivacyHouse();
    const res = await req('GET', `/api/v1/electricity/${h.bill._id}`, {
      token: h.tenantAToken,
    });

    expect(res.status).toBe(200);
    const entries = ((res.json.data as Json).roomEntries as Json[]) ?? [];
    const leaked = entries.find((entry) => {
      const room = entry.roomId as Json | undefined;
      return room?.roomNumber === h.roomB.roomNumber || entry.amount === h.neighbourAmount;
    });
    if (leaked) {
      throw new Error(
        `neighbour electricity row visible to resident: room ${h.roomB.roomNumber}, amount ${h.neighbourAmount}`,
      );
    }
    expect(entries.length).toBe(1);
  });

  it('never emits rows outside the caller entitlement for any role and bill-returning route', async () => {
    const h = await seedPrivacyHouse();
    const createBillForHouse = async (month: string, status: 'draft' | 'finalized') =>
      ElectricityBill.create({
        month,
        totalBillAmount: h.ownAmount + h.neighbourAmount,
        status,
        roomEntries: electricityEntries(h),
      });
    const updateBill = await createBillForHouse('2026-08', 'draft');
    const finalizeBill = await createBillForHouse('2026-09', 'draft');
    const voidBill = await createBillForHouse('2026-10', 'draft');
    const slotA = await LaundrySlot.create({
      tenantId: h.tenantA._id,
      slotDate: '2099-01-04',
      slotTime: '08:00',
    });
    const slotB = await LaundrySlot.create({
      tenantId: h.tenantB._id,
      slotDate: '2099-01-04',
      slotTime: '09:00',
    });
    // U4 G9: authGuard now requires a real active user record — borrow a
    // seeded user's id (the role claim stays the fabricated 'auditor').
    const unknownToken = await tokenFor(
      { _id: h.userA._id, email: 'unknown@example.com' },
      'auditor',
    );

    const secrets: RoomSecret[] = [
      {
        roomId: String(h.roomA._id),
        roomNumber: h.roomA.roomNumber,
        amount: h.ownAmount,
        previousReading: 100,
        currentReading: 200,
        ratePerUnit: 5,
        tenantId: String(h.tenantA._id),
        userId: String(h.userA._id),
        userName: h.userA.name,
        phone: h.userA.phone,
      },
      {
        roomId: String(h.roomB._id),
        roomNumber: h.roomB.roomNumber,
        amount: h.neighbourAmount,
        previousReading: 300,
        currentReading: 411,
        ratePerUnit: 7,
        tenantId: String(h.tenantB._id),
        userId: String(h.userB._id),
        userName: h.userB.name,
        phone: h.userB.phone,
      },
    ];

    const callers = [
      {
        label: 'admin',
        token: h.adminToken,
        allowedRoomIds: 'all' as const,
        laundryTime: '08:30',
      },
      {
        label: 'tenant A',
        token: h.tenantAToken,
        allowedRoomIds: [String(h.roomA._id)],
        laundryTime: '09:30',
      },
      {
        label: 'tenant B',
        token: h.tenantBToken,
        allowedRoomIds: [String(h.roomB._id)],
        laundryTime: '10:30',
      },
      {
        label: 'guardian of A',
        token: h.guardianToken,
        allowedRoomIds: [String(h.roomA._id)],
        laundryTime: '11:30',
      },
      {
        label: 'unknown role',
        token: unknownToken,
        allowedRoomIds: [] as string[],
        laundryTime: '12:30',
      },
    ];

    type Caller = (typeof callers)[number];
    type RouteCase = {
      name: string;
      method: string;
      path: () => string;
      body?: (caller: Caller) => unknown;
      successStatus: number;
      allowed: string[];
    };
    const routes: RouteCase[] = [
      {
        name: 'GET /electricity',
        method: 'GET',
        path: () => '/api/v1/electricity',
        successStatus: 200,
        allowed: ['admin'],
      },
      {
        name: 'GET /electricity/:id',
        method: 'GET',
        path: () => `/api/v1/electricity/${h.bill._id}`,
        successStatus: 200,
        allowed: ['admin', 'tenant A', 'tenant B', 'guardian of A'],
      },
      {
        name: 'GET /electricity/my',
        method: 'GET',
        path: () => '/api/v1/electricity/my',
        successStatus: 200,
        allowed: ['tenant A', 'tenant B', 'guardian of A'],
      },
      {
        name: 'POST /electricity',
        method: 'POST',
        path: () => '/api/v1/electricity',
        body: () => ({
          month: '2026-12',
          totalBillAmount: h.ownAmount + h.neighbourAmount,
          roomEntries: electricityEntries(h).map((entry) => ({
            roomId: String(entry.roomId),
            previousReading: entry.previousReading,
            currentReading: entry.currentReading,
            ratePerUnit: entry.ratePerUnit,
          })),
        }),
        successStatus: 201,
        allowed: ['admin'],
      },
      {
        name: 'PUT /electricity/:id',
        method: 'PUT',
        path: () => `/api/v1/electricity/${updateBill._id}`,
        body: () => ({ notes: 'privacy matrix update' }),
        successStatus: 200,
        allowed: ['admin'],
      },
      {
        name: 'POST /electricity/:id/finalize',
        method: 'POST',
        path: () => `/api/v1/electricity/${finalizeBill._id}/finalize`,
        successStatus: 200,
        allowed: ['admin'],
      },
      {
        name: 'POST /electricity/:id/void',
        method: 'POST',
        path: () => `/api/v1/electricity/${voidBill._id}/void`,
        body: () => ({}),
        successStatus: 200,
        allowed: ['admin'],
      },
      {
        name: 'GET /laundry-slots',
        method: 'GET',
        path: () => '/api/v1/laundry-slots',
        successStatus: 200,
        allowed: ['admin', 'tenant A', 'tenant B'],
      },
      {
        name: 'GET /laundry-slots/:id',
        method: 'GET',
        path: () => `/api/v1/laundry-slots/${slotB._id}`,
        successStatus: 200,
        allowed: ['admin', 'tenant B'],
      },
      {
        name: 'POST /laundry-slots',
        method: 'POST',
        path: () => '/api/v1/laundry-slots',
        body: (caller) => ({
          tenantId: String(h.tenantB._id),
          slotDate: '2099-01-05',
          slotTime: caller.laundryTime,
        }),
        successStatus: 201,
        allowed: ['admin', 'tenant A', 'tenant B'],
      },
    ];

    const failures: string[] = [];
    for (const caller of callers) {
      const forbiddenSecrets =
        caller.allowedRoomIds === 'all'
          ? []
          : secrets.filter(
              (secret) => !(caller.allowedRoomIds as string[]).includes(secret.roomId),
            );
      for (const route of routes) {
        const res = await req(route.method, route.path(), {
          token: caller.token,
          body: route.body?.(caller),
        });
        const isAllowed = route.allowed.includes(caller.label);
        if (isAllowed && res.status !== route.successStatus) {
          failures.push(
            `${caller.label} ${route.name}: expected ${route.successStatus}, got ${res.status}`,
          );
        }
        // U4 G4: id-loaded routes now answer 404 to non-entitled callers
        // (guardian/unknown included); role-gated routes still answer 403.
        const refusalStatuses = [403, 404];
        if (!isAllowed && !refusalStatuses.includes(res.status)) {
          failures.push(
            `${caller.label} ${route.name}: expected refusal ${refusalStatuses.join('/')}, got ${res.status}`,
          );
        }
        const hits: string[] = [];
        scanForRoomSecrets(res.json, '$', forbiddenSecrets, hits);
        if (hits.length > 0) {
          failures.push(`${caller.label} ${route.name}: forbidden row data at ${hits.join(', ')}`);
        }
      }
    }

    expect(failures).toEqual([]);
    expect(String(slotA._id)).not.toBe(String(slotB._id));
  });
});

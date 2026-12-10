/**
 * Shared HTTP test helpers for API integration suites.
 * Uses the real Hono app created via createApp() without binding a port.
 */
import { createApp } from '../app.js';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { signAccessToken } from '../lib/jwt.js';

export type Json = Record<string, unknown>;

export const testApp = createApp({ enableRateLimiter: false, enableLogger: false });

let seq = 0;
export function nextSeq(): number {
  seq += 1;
  return seq;
}

export function uniquePhone(offset = nextSeq()): string {
  const tail = String(8000000000 + ((Date.now() % 100000000) + offset * 97) % 1000000000).slice(
    0,
    10,
  );
  return `+91${tail}`;
}

export async function apiRequest(
  method: string,
  path: string,
  opts: {
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
): Promise<{ status: number; json: Json; headers: Headers }> {
  const headers: Record<string, string> = {
    ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(opts.headers ?? {}),
  };
  if (opts.token) {
    headers.Authorization = `Bearer ${opts.token}`;
  }
  const res = await testApp.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  let json: Json;
  try {
    json = (await res.json()) as Json;
  } catch {
    json = {};
  }
  return { status: res.status, json, headers: res.headers };
}

export async function seedAdmin(): Promise<{ userId: string; email: string; token: string }> {
  const n = nextSeq();
  const email = `admin-${n}-${Date.now()}@example.com`;
  const user = new User({
    name: `Test Admin ${n}`,
    email,
    phone: uniquePhone(n),
    passwordHash: 'Admin1234!',
    role: 'admin',
    isActive: true,
  });
  await user.save();
  const token = await signAccessToken({ sub: String(user._id), role: 'admin' });
  return { userId: String(user._id), email, token };
}

export async function seedFloorAndRoom(sharingType: 2 | 3 | 4 = 2, monthlyRent = 8000) {
  const n = nextSeq();
  const floor = await Floor.create({
    floorNumber: 100 + n,
    label: `Floor ${n}`,
    totalRooms: 5,
  });
  const room = await Room.create({
    roomNumber: `R${n}${Date.now().toString().slice(-4)}`,
    floorId: floor._id,
    sharingType,
    monthlyRent,
    beds: Room.generateBeds(sharingType),
  });
  return {
    floorId: String(floor._id),
    roomId: String(room._id),
    roomNumber: room.roomNumber,
  };
}

export async function createTenantViaApi(
  adminToken: string,
  roomId: string,
  bedId: string,
  overrides: Record<string, unknown> = {},
): Promise<{
  status: number;
  json: Json;
  tenantId: string;
  userId: string;
  tenantToken: string;
}> {
  const n = nextSeq();
  const res = await apiRequest('POST', '/api/v1/tenants', {
    token: adminToken,
    body: {
      name: `Tenant ${n}`,
      email: `tenant-${n}-${Date.now()}@example.com`,
      phone: uniquePhone(n),
      roomId,
      bedId,
      moveInDate: '2026-06-01T00:00:00.000Z',
      monthlyRent: 8000,
      depositPaid: 8000,
      ...overrides,
    },
  });
  const data = (res.json.data ?? {}) as Json;
  const tenantId = String(data._id ?? data.id ?? '');
  let userId = '';
  let tenantToken = '';
  if (tenantId) {
    const t = await Tenant.findById(tenantId).lean();
    if (t) {
      userId = String(t.userId);
      tenantToken = await signAccessToken({ sub: userId, role: 'tenant' });
    }
  }
  return { status: res.status, json: res.json, tenantId, userId, tenantToken };
}

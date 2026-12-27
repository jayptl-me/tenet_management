import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { AppConfig } from '../models/appConfig.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import guardianRoutes from '../routes/guardians.js';
import tenantRoutes from '../routes/tenants.js';

type AnyDoc = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/guardians', guardianRoutes);
api.route('/tenants', tenantRoutes);
app.route('/', api);

async function req(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<{ status: number; json: AnyDoc }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  return { status: res.status, json: (await res.json()) as AnyDoc };
}

async function seedWard(dob?: Date) {
  await AppConfig.findOneAndUpdate(
    {},
    { $set: { 'features.guardianPortalEnabled': true } },
    { upsert: true },
  );
  invalidateFeatureFlagCache();
  const n = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const floor = await Floor.create({
    floorNumber: 500000 + Math.floor(Math.random() * 400000),
    label: `GF ${n}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `G${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 7000,
    beds: Room.generateBeds(2),
  });
  const tenantUser = await User.create({
    name: 'Ward',
    email: `ward-${n}@example.com`,
    phone: `+9100${'10'}${String(String(Date.now()).slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await Tenant.create({
    userId: tenantUser._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 7000,
    isActive: true,
    verificationProfile: dob ? { dob } : {},
    privacy: { guardianLeaveSharing: 'hidden' },
  });
  const guardianUser = await User.create({
    name: 'Guardian',
    email: `guardian-${n}@example.com`,
    phone: `+9100${'11'}${String(String(Date.now()).slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'guardian',
    isActive: true,
  });
  const guardian = await Guardian.create({
    userId: guardianUser._id,
    tenantId: tenant._id,
    name: 'Guardian',
    phone: guardianUser.phone,
    email: guardianUser.email,
    relation: 'father',
    isActive: true,
  });
  await LeaveApplication.create({
    tenantId: tenant._id,
    fromDate: '2026-06-01',
    toDate: '2026-06-03',
    reason: 'Family function',
    status: 'approved',
  });
  const tenantToken = await signAccessToken({
    sub: String(tenantUser._id),
    role: 'tenant',
    tenantId: String(tenant._id),
    email: tenantUser.email,
  });
  const guardianToken = await signAccessToken({
    sub: String(guardianUser._id),
    role: 'guardian',
    guardianId: String(guardian._id),
    email: guardianUser.email,
  });
  return { tenantToken, guardianToken };
}

describe('guardian leave privacy', () => {
  it('adult leaves are hidden by default, then honor tenant-controlled sharing levels', async () => {
    const { tenantToken, guardianToken } = await seedWard(new Date('1998-01-01T00:00:00.000Z'));

    const hidden = await req('GET', '/api/v1/guardians/me/ward/leaves', { token: guardianToken });
    expect(hidden.status).toBe(200);
    expect(hidden.json.data).toEqual([]);
    expect((hidden.json.meta as AnyDoc).sharingLevel).toBe('hidden');

    const consent = await req('POST', '/api/v1/tenants/me/attendance-location-consent', {
      token: tenantToken,
      body: {},
    });
    expect(consent.status).toBe(200);
    expect((consent.json.data as AnyDoc).version).toBe('attendance-geofence-v1');

    const privacyUpdate = await req('PATCH', '/api/v1/tenants/me/privacy', {
      token: tenantToken,
      body: { guardianLeaveSharing: 'dates_status' },
    });
    expect(privacyUpdate.status).toBe(200);

    const datesOnly = await req('GET', '/api/v1/guardians/me/ward/leaves', {
      token: guardianToken,
    });
    expect(datesOnly.status).toBe(200);
    expect((datesOnly.json.data as AnyDoc[]).length).toBe(1);
    expect((datesOnly.json.data as AnyDoc[])[0].reason).toBeUndefined();
    expect((datesOnly.json.meta as AnyDoc).sharingLevel).toBe('dates_status');

    await req('PATCH', '/api/v1/tenants/me/privacy', {
      token: tenantToken,
      body: { guardianLeaveSharing: 'full' },
    });
    const full = await req('GET', '/api/v1/guardians/me/ward/leaves', { token: guardianToken });
    expect((full.json.data as AnyDoc[])[0].reason).toBe('Family function');
  });

  it('minor ward leave details are visible to linked guardian regardless of adult privacy default', async () => {
    const { guardianToken } = await seedWard(new Date('2012-01-01T00:00:00.000Z'));
    const res = await req('GET', '/api/v1/guardians/me/ward/leaves', { token: guardianToken });
    expect(res.status).toBe(200);
    expect((res.json.meta as AnyDoc).sharingLevel).toBe('full');
    expect((res.json.data as AnyDoc[])[0].reason).toBe('Family function');
  });
});

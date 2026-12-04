import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { LaundrySlot } from '../models/laundrySlot.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import laundryRoutes from '../routes/laundry.js';

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/laundry-slots', laundryRoutes);
app.route('/', api);

type Fixture = Awaited<ReturnType<typeof createFixture>>;

async function createFixture() {
  const n = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const floor = await Floor.create({ floorNumber: 950001, label: `L${n}`, totalRooms: 1 });
  const room = await Room.create({
    roomNumber: `LR${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });
  const user = await User.create({
    name: 'Resident',
    email: `laundry-write-${n}@example.com`,
    phone: '+919999999999',
    passwordHash: 'x',
    role: 'tenant',
  });
  const admin = await User.create({
    name: 'Admin',
    email: `laundry-admin-${n}@example.com`,
    phone: '+919999999998',
    passwordHash: 'x',
    role: 'admin',
  });
  const tenant = await Tenant.create({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 8000,
    isActive: true,
  });
  const tenantToken = await signAccessToken({
    sub: String(user._id),
    role: 'tenant',
    email: user.email,
  });
  const adminToken = await signAccessToken({
    sub: String(admin._id),
    role: 'admin',
    email: admin.email,
  });
  return { tenant, tenantToken, adminToken };
}

function freeze(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.parse(iso));
}

async function postSlot(fixture: Fixture, slotDate: string, slotTime: string) {
  const res = await app.request('/api/v1/laundry-slots', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fixture.tenantToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenantId: 'client-ignored', slotDate, slotTime }),
  });
  const body = (await res.json()) as {
    success?: boolean;
    data?: { cancelCutoff?: string | null };
    error?: { code?: string; message?: string };
  };
  return { res, body };
}

async function putSlot(fixture: Fixture, slotId: unknown, slotDate: string) {
  const res = await app.request(`/api/v1/laundry-slots/${slotId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${fixture.adminToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ slotDate }),
  });
  const body = (await res.json()) as {
    success?: boolean;
    error?: { code?: string; message?: string };
  };
  return { res, body };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('laundry write date guard in PG timezone', () => {
  it('refuses an IST-past slotDate when UTC still shows that date', async () => {
    freeze('2026-12-05T02:00:00+05:30');
    const fixture = await createFixture();

    const { res, body } = await postSlot(fixture, '2026-12-04', '09:00 - 10:00');

    expect(res.status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error?.message).toContain('past dates');
  });

  it('over-refusal control: accepts IST today at 22:00 and keeps cancelCutoff future', async () => {
    freeze('2026-12-05T02:00:00+05:30');
    const fixture = await createFixture();

    const { res, body } = await postSlot(fixture, '2026-12-05', '22:00 - 23:00');

    expect(res.status).toBe(201);
    expect(body.success).toBe(true);
    expect(body.data?.cancelCutoff).toBeTruthy();
    expect(Date.parse(body.data?.cancelCutoff ?? '')).toBeGreaterThan(Date.now());
  });

  it('refuses an impossible calendar date on create instead of coercing it', async () => {
    freeze('2026-01-15T12:00:00+05:30');
    const fixture = await createFixture();

    const { res, body } = await postSlot(fixture, '2026-02-31', '22:00 - 23:00');

    expect(res.status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error?.message).toContain('calendar date');
  });

  it('refuses an IST-past slotDate when rescheduling', async () => {
    freeze('2026-12-05T02:00:00+05:30');
    const fixture = await createFixture();
    const slot = await LaundrySlot.create({
      tenantId: fixture.tenant._id,
      slotDate: '2026-12-06',
      slotTime: '22:00 - 23:00',
    });

    const { res, body } = await putSlot(fixture, slot._id, '2026-12-04');

    expect(res.status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error?.message).toContain('past date');
  });

  it('refuses an impossible calendar date when rescheduling', async () => {
    freeze('2026-01-15T12:00:00+05:30');
    const fixture = await createFixture();
    const slot = await LaundrySlot.create({
      tenantId: fixture.tenant._id,
      slotDate: '2026-02-20',
      slotTime: '22:00 - 23:00',
    });

    const { res, body } = await putSlot(fixture, slot._id, '2026-02-31');

    expect(res.status).toBe(400);
    expect(body.success).toBe(false);
    expect(body.error?.message).toContain('calendar date');
  });
});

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

function dateDaysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function createCancelFixture(slotDate: string, slotTime: string) {
  const n = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const floor = await Floor.create({ floorNumber: 940001, label: `L${n}`, totalRooms: 1 });
  const room = await Room.create({
    roomNumber: `LR${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });
  const user = await User.create({
    name: 'Resident',
    email: `laundry-${n}@example.com`,
    phone: '+919999999999',
    passwordHash: 'x',
    role: 'tenant',
  });
  const tenant = await Tenant.create({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 8000,
    isActive: true,
  });
  const slot = await LaundrySlot.create({
    tenantId: tenant._id,
    slotDate,
    slotTime,
    status: 'confirmed',
  });
  const token = await signAccessToken({
    sub: String(user._id),
    role: 'tenant',
    email: user.email,
  });

  return { slot, token };
}

async function cancelSlot(slotId: unknown, token: string) {
  const res = await app.request(`/api/v1/laundry-slots/${slotId}/cancel`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  const body = (await res.json()) as {
    success?: boolean;
    error?: { code?: string; message?: string };
  };
  return { res, body };
}

function mockNow(iso: string) {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse(iso));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('laundry cancel time guard', () => {
  it('cancels a future slot in the seed range format', async () => {
    const { slot, token } = await createCancelFixture(dateDaysFromNow(2), '08:00-10:00');

    const { res, body } = await cancelSlot(slot._id, token);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect((await LaundrySlot.findById(slot._id).lean())?.status).toBe('cancelled');
  });

  it('refuses a past range-format slot with SLOT_PAST', async () => {
    const { slot, token } = await createCancelFixture('2020-01-01', '08:00-10:00');

    const { res, body } = await cancelSlot(slot._id, token);

    expect(res.status).toBe(409);
    expect(body.error?.code).toBe('SLOT_PAST');
    expect(body.error?.message).toContain('already passed');
  });

  it('cancelling a past single-time booking is refused with a reason', async () => {
    const { slot, token } = await createCancelFixture('2020-01-01', '09:00');

    const { res, body } = await cancelSlot(slot._id, token);

    expect(res.status).toBe(409);
    expect(body.error?.code).toBe('SLOT_PAST');
    expect(body.error?.message).toContain('already passed');
  });

  it('refuses cancellation when the slot date cannot be read', async () => {
    const { slot, token } = await createCancelFixture(dateDaysFromNow(2), '08:00-10:00');
    await LaundrySlot.collection.updateOne(
      { _id: slot._id },
      { $set: { slotDate: 'not-a-readable-date' } },
    );

    const { res, body } = await cancelSlot(slot._id, token);

    expect(res.status).toBe(409);
    expect(body.error?.code).toBe('SLOT_DATE_UNREADABLE');
    expect(body.error?.message).toBe(
      "this slot's date cannot be read, so it cannot be cancelled here - ask the office.",
    );
    expect((await LaundrySlot.findById(slot._id).lean())?.status).toBe('confirmed');
  });

  it('allows an unparseable legacy time before the end-of-day fallback', async () => {
    mockNow('2026-12-10T06:30:00.000Z'); // 12:00 in PG time
    const { slot, token } = await createCancelFixture('2026-12-10', 'when the machine is free');

    const { res, body } = await cancelSlot(slot._id, token);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
  });

  it('refuses an unparseable legacy time at the end-of-day fallback', async () => {
    mockNow('2026-12-10T18:29:59.000Z'); // 23:59:59 in PG time
    const { slot, token } = await createCancelFixture('2026-12-10', 'when the machine is free');

    const { res, body } = await cancelSlot(slot._id, token);

    expect(res.status).toBe(409);
    expect(body.error?.code).toBe('SLOT_PAST');
  });

  it('allows cancellation inside a same-day range before the window end', async () => {
    mockNow('2026-12-10T03:30:00.000Z'); // 09:00 in PG time
    const { slot, token } = await createCancelFixture('2026-12-10', '08:00-10:00');

    const { res, body } = await cancelSlot(slot._id, token);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
  });

  it('refuses cancellation after a same-day range window end', async () => {
    mockNow('2026-12-10T04:31:00.000Z'); // 10:01 in PG time
    const { slot, token } = await createCancelFixture('2026-12-10', '08:00-10:00');

    const { res, body } = await cancelSlot(slot._id, token);

    expect(res.status).toBe(409);
    expect(body.error?.code).toBe('SLOT_PAST');
  });

  it('does not permanently refuse an unparseable legacy time', async () => {
    const { slot, token } = await createCancelFixture(
      dateDaysFromNow(2),
      'when the machine is free',
    );

    const { res, body } = await cancelSlot(slot._id, token);

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect((await LaundrySlot.findById(slot._id).lean())?.status).toBe('cancelled');
  });
});

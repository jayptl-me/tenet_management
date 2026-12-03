import { describe, expect, it } from 'vitest';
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

describe('laundry cancel time guard', () => {
  it('cancelling a past booking is refused with a reason', async () => {
    const n = `${Date.now()}`;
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
      slotDate: '2020-01-01',
      slotTime: '09:00',
      status: 'confirmed',
    });
    const token = await signAccessToken({
      sub: String(user._id),
      role: 'tenant',
      email: user.email,
    });

    const res = await app.request(`/api/v1/laundry-slots/${slot._id}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    const body = (await res.json()) as { error?: { code?: string; message?: string } };

    expect(res.status).toBe(409);
    expect(body.error?.code).toBe('SLOT_PAST');
    expect(body.error?.message).toContain('already passed');
  });
});

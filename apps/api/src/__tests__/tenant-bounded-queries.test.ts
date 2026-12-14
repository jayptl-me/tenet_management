import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Complaint } from '../models/complaint.js';
import { LaundrySlot } from '../models/laundrySlot.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import * as paymentStatusService from '../services/payment-status.service.js';
import invoiceRoutes from '../routes/invoices.js';
import complaintRoutes from '../routes/complaints.js';
import laundryRoutes from '../routes/laundry.js';

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/invoices', invoiceRoutes);
api.route('/complaints', complaintRoutes);
api.route('/laundry-slots', laundryRoutes);
app.route('/', api);

async function createTenantFixture() {
  const n = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const floor = await Floor.create({
    floorNumber: Math.floor(Math.random() * 100000) + 100,
    label: `FL-${n}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `TB${n.slice(-5)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });
  const user = await User.create({
    name: 'Bounded Tenant',
    email: `bounded-${n}@example.com`,
    phone: '+919876543210',
    passwordHash: 'x',
    role: 'tenant',
  });
  const tenant = await Tenant.create({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2025-01-01'),
    monthlyRent: 8000,
    isActive: true,
  });
  const token = await signAccessToken({
    sub: String(user._id),
    role: 'tenant',
    email: user.email,
  });
  return { floor, room, user, tenant, token };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('tenant bounded list queries', () => {
  it('GET /invoices/my respects optional limit before getInvoiceSettlements and returns full list when omitted', async () => {
    const { tenant, token } = await createTenantFixture();

    for (let i = 1; i <= 8; i++) {
      const mm = String(i).padStart(2, '0');
      await Invoice.create({
        invoiceNumber: `INV-2026${mm}-${String(i).padStart(3, '0')}`,
        tenantId: tenant._id,
        month: `2026-${mm}`,
        rentAmount: 8000,
        electricityAmount: 0,
        lateFee: 0,
        totalAmount: 8000,
        dueDate: new Date(`2026-${mm}-05`),
        status: 'sent',
      });
    }

    const settlementsSpy = vi.spyOn(paymentStatusService, 'getInvoiceSettlements');

    const limitedRes = await app.request('/api/v1/invoices/my?limit=5', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(limitedRes.status).toBe(200);
    const limitedBody = (await limitedRes.json()) as {
      success: boolean;
      data: Array<{ month: string }>;
    };
    expect(limitedBody.success).toBe(true);
    expect(limitedBody.data).toHaveLength(5);
    expect(limitedBody.data.map((r) => r.month)).toEqual([
      '2026-08',
      '2026-07',
      '2026-06',
      '2026-05',
      '2026-04',
    ]);
    expect(settlementsSpy).toHaveBeenCalledTimes(1);
    const firstCallIds = settlementsSpy.mock.calls[0]?.[0] ?? [];
    expect(firstCallIds).toHaveLength(5);

    const fullRes = await app.request('/api/v1/invoices/my', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(fullRes.status).toBe(200);
    const fullBody = (await fullRes.json()) as {
      success: boolean;
      data: Array<{ month: string }>;
    };
    expect(fullBody.data).toHaveLength(8);

    const invalidRes = await app.request('/api/v1/invoices/my?limit=0', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(invalidRes.status).toBe(400);
  });

  it('GET /complaints/my respects optional limit and returns full list when omitted', async () => {
    const { tenant, room, token } = await createTenantFixture();

    const baseTime = Date.parse('2026-06-01T10:00:00Z');
    for (let i = 1; i <= 7; i++) {
      await Complaint.create({
        tenantId: tenant._id,
        roomId: room._id,
        title: `Complaint ${i}`,
        description: `Description for complaint ${i}`,
        category: 'other',
        priority: 'medium',
        status: 'open',
        createdAt: new Date(baseTime + i * 60_000),
      });
    }

    const limitedRes = await app.request('/api/v1/complaints/my?limit=5', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(limitedRes.status).toBe(200);
    const limitedBody = (await limitedRes.json()) as {
      success: boolean;
      data: Array<{ title: string }>;
    };
    expect(limitedBody.success).toBe(true);
    expect(limitedBody.data).toHaveLength(5);
    expect(limitedBody.data[0]?.title).toBe('Complaint 7');

    const fullRes = await app.request('/api/v1/complaints/my', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(fullRes.status).toBe(200);
    const fullBody = (await fullRes.json()) as {
      success: boolean;
      data: Array<{ title: string }>;
    };
    expect(fullBody.data).toHaveLength(7);

    const invalidRes = await app.request('/api/v1/complaints/my?limit=-3', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(invalidRes.status).toBe(400);
  });

  it('GET /laundry-slots filters tenant slots by slotDate and respects limit', async () => {
    const { tenant, token } = await createTenantFixture();

    await LaundrySlot.create([
      { tenantId: tenant._id, slotDate: '2026-12-14', slotTime: '08:00-10:00', status: 'booked' },
      { tenantId: tenant._id, slotDate: '2026-12-14', slotTime: '10:00-12:00', status: 'booked' },
      { tenantId: tenant._id, slotDate: '2026-12-14', slotTime: '14:00-16:00', status: 'booked' },
      {
        tenantId: tenant._id,
        slotDate: '2026-12-13',
        slotTime: '08:00-10:00',
        status: 'completed',
      },
      {
        tenantId: tenant._id,
        slotDate: '2026-12-12',
        slotTime: '08:00-10:00',
        status: 'completed',
      },
    ]);

    const filteredRes = await app.request('/api/v1/laundry-slots?slotDate=2026-12-14&limit=2', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(filteredRes.status).toBe(200);
    const filteredBody = (await filteredRes.json()) as {
      success: boolean;
      data: Array<{ slotDate: string }>;
      meta: { total: number; limit: number };
    };
    expect(filteredBody.success).toBe(true);
    expect(filteredBody.data).toHaveLength(2);
    expect(filteredBody.data.every((s) => s.slotDate === '2026-12-14')).toBe(true);
    expect(filteredBody.meta.total).toBe(3);
    expect(filteredBody.meta.limit).toBe(2);

    const unfilteredRes = await app.request('/api/v1/laundry-slots', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(unfilteredRes.status).toBe(200);
    const unfilteredBody = (await unfilteredRes.json()) as {
      data: Array<{ slotDate: string }>;
    };
    expect(unfilteredBody.data).toHaveLength(5);

    const invalidDateRes = await app.request('/api/v1/laundry-slots?slotDate=14-12-2026', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(invalidDateRes.status).toBe(400);
  });
});

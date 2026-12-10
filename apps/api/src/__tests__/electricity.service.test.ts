import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { generateSingleInvoice } from '../services/invoice.service.js';
import {
  RECONCILE_BLOCK_THRESHOLD,
  assertReconcile,
  createElectricityBill,
  deleteElectricityBill,
  distributeElectricityBill,
  finalizeElectricityBill,
  getTenantElectricityShare,
} from '../services/electricity.service.js';

async function seedRoomWithTwoTenants() {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const floor = await Floor.create({
    floorNumber: 55,
    label: `Elec Floor ${suffix}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `E${suffix.slice(-5)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });

  const makeTenant = async (bedId: 'A' | 'B', idx: number) => {
    const user = await User.create({
      name: `Elec Tenant ${idx}`,
      email: `elec-${idx}-${suffix}@example.com`,
      phone: `+9197${idx}${String(Date.now()).slice(-7)}`,
      passwordHash: 'Password123!',
      role: 'tenant',
      isActive: true,
    });
    return Tenant.create({
      userId: user._id,
      roomId: room._id,
      bedId,
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8000,
      isActive: true,
    });
  };

  const t1 = await makeTenant('A', 1);
  const t2 = await makeTenant('B', 2);
  const adminId = String(new mongoose.Types.ObjectId());
  return { room, t1, t2, adminId };
}

describe('electricity.service', () => {
  it('enforces reconcile drift threshold in assertReconcile', () => {
    expect(() =>
      assertReconcile(1000, [{ previousReading: 100, currentReading: 200, ratePerUnit: 10 }]),
    ).not.toThrow();

    expect(() =>
      assertReconcile(1000 + RECONCILE_BLOCK_THRESHOLD + 1, [
        { previousReading: 100, currentReading: 200, ratePerUnit: 10 },
      ]),
    ).toThrow(/differ by/i);
  });

  it('rejects negative consumption readings on createElectricityBill', async () => {
    const { room, adminId } = await seedRoomWithTwoTenants();
    await expect(
      createElectricityBill(
        {
          month: '2026-07',
          totalBillAmount: 500,
          roomEntries: [
            {
              roomId: String(room._id),
              previousReading: 300,
              currentReading: 200,
              ratePerUnit: 10,
            },
          ],
        },
        adminId,
      ),
    ).rejects.toThrow(/greater than or equal/i);
  });

  it('creates, finalizes, splits across room occupants, updates existing invoice, and blocks deleting distributed bill', async () => {
    const { room, t1, t2, adminId } = await seedRoomWithTwoTenants();
    const month = '2026-08';

    // Pre-generate invoice for t1 only; t2 has no invoice yet
    const t1Invoice = await generateSingleInvoice({ tenantId: String(t1._id), month });

    const created = (await createElectricityBill(
      {
        month,
        totalBillAmount: 1000,
        roomEntries: [
          {
            roomId: String(room._id),
            previousReading: 100,
            currentReading: 200,
            ratePerUnit: 10,
          },
        ],
      },
      adminId,
    )) as Record<string, unknown>;

    const billId = String(created._id);
    expect(created.status).toBe('draft');

    // Finalize
    const finalized = (await finalizeElectricityBill(billId, adminId)) as Record<string, unknown>;
    expect(finalized.status).toBe('finalized');

    // Second finalize should fail
    await expect(finalizeElectricityBill(billId, adminId)).rejects.toThrow(/Only draft bills/i);

    // Check share calculation before distribution
    const share = await getTenantElectricityShare(String(t1._id), month);
    expect(share).toBeTruthy();
    expect(share?.occupantCount).toBe(2);
    expect(share?.tenantShare).toBe(500);

    // Distribute
    const dist = await distributeElectricityBill(billId, adminId);
    expect(dist.fullyDistributed).toBe(true);
    expect(dist.distributed).toBe(2);
    expect(dist.updated).toBe(1);
    expect(dist.created).toBe(1);

    // Verify t1's existing invoice and pending payment were updated with 500 electricity share
    const updatedT1Inv = await Invoice.findById(t1Invoice._id).lean();
    expect(updatedT1Inv?.electricityAmount).toBe(500);
    expect(updatedT1Inv?.totalAmount).toBe(8500);

    const t1Pending = await Payment.findOne({ invoiceId: t1Invoice._id, status: 'pending' }).lean();
    expect(t1Pending?.amount).toBe(8500);

    // Verify t2 got a newly generated invoice including electricity
    const t2Inv = await Invoice.findOne({ tenantId: t2._id, month }).lean();
    expect(t2Inv).toBeTruthy();
    expect(t2Inv?.electricityAmount).toBe(500);
    expect(t2Inv?.totalAmount).toBe(8500);

    // Distributed bill cannot be deleted
    await expect(deleteElectricityBill(billId, adminId)).rejects.toThrow(/distributed bill/i);
  });
});

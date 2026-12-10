import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { generateSingleInvoice } from '../services/invoice.service.js';
import {
  checkoutTenant,
  createTenant,
  deleteTenantCascade,
  getTenantDues,
  reinstateTenant,
  updateTenant,
} from '../services/tenant.service.js';

async function seedTwoRooms() {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const floor = await Floor.create({
    floorNumber: 77,
    label: `Tenant Svc Floor ${suffix}`,
    totalRooms: 2,
  });
  const room1 = await Room.create({
    roomNumber: `T1${suffix.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8500,
    beds: Room.generateBeds(2),
  });
  const room2 = await Room.create({
    roomNumber: `T2${suffix.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  const adminId = String(new mongoose.Types.ObjectId());
  return { room1, room2, adminId, suffix };
}

describe('tenant.service', () => {
  it('onboards tenant transactionally, transfers rooms/beds, enforces checkout dues, reinstates, and cascade-deletes', async () => {
    const { room1, room2, adminId, suffix } = await seedTwoRooms();

    const created = await createTenant(
      {
        name: 'Service Tenant',
        email: `svc-${suffix}@example.com`,
        phone: `+91955${String(Date.now()).slice(-7)}`,
        roomId: String(room1._id),
        bedId: 'A',
        moveInDate: new Date('2026-01-10').toISOString(),
        monthlyRent: 8500,
        depositPaid: 10000,
      },
      adminId,
    );

    const tenantId = String(created._id);
    expect(typeof created.temporaryPassword).toBe('string');

    // Duplicate email rejected
    await expect(
      createTenant(
        {
          name: 'Dup Tenant',
          email: `svc-${suffix}@example.com`,
          phone: `+91954${String(Date.now()).slice(-7)}`,
          roomId: String(room1._id),
          bedId: 'B',
          moveInDate: new Date('2026-01-10').toISOString(),
          monthlyRent: 8500,
        },
        adminId,
      ),
    ).rejects.toThrow(/email already exists/i);

    // Bed swap within room1: A -> B
    await updateTenant(tenantId, { bedId: 'B' }, adminId);
    const room1AfterSwap = await Room.findById(room1._id).lean();
    expect(room1AfterSwap?.beds.find((b) => b.bedId === 'A')?.isOccupied).toBe(false);
    expect(room1AfterSwap?.beds.find((b) => b.bedId === 'B')?.isOccupied).toBe(true);

    // Room transfer: room1/B -> room2/A
    await updateTenant(tenantId, { roomId: String(room2._id), bedId: 'A' }, adminId);
    const [r1AfterTransfer, r2AfterTransfer] = await Promise.all([
      Room.findById(room1._id).lean(),
      Room.findById(room2._id).lean(),
    ]);
    expect(r1AfterTransfer?.occupancyCount).toBe(0);
    expect(r2AfterTransfer?.occupancyCount).toBe(1);
    expect(r2AfterTransfer?.beds.find((b) => b.bedId === 'A')?.isOccupied).toBe(true);

    // Checkout with no dues succeeds
    await checkoutTenant(tenantId, adminId);
    const afterCheckout = await Tenant.findById(tenantId).lean();
    expect(afterCheckout?.isActive).toBe(false);
    const r2AfterCheckout = await Room.findById(room2._id).lean();
    expect(r2AfterCheckout?.occupancyCount).toBe(0);

    // Reinstate to room2/B
    await reinstateTenant(tenantId, { roomId: String(room2._id), bedId: 'B' }, adminId);
    const afterReinstate = await Tenant.findById(tenantId).lean();
    expect(afterReinstate?.isActive).toBe(true);
    expect(afterReinstate?.bedId).toBe('B');

    // Generate unpaid invoice -> dues show balance and checkout is blocked
    await generateSingleInvoice({ tenantId, month: '2026-11' });
    const dues = await getTenantDues(tenantId);
    expect(dues.totalDue).toBe(8500);
    await expect(checkoutTenant(tenantId, adminId)).rejects.toThrow(/unpaid invoice/i);

    // Cascade delete removes tenant, invoices, payments, frees bed, anonymizes user
    const userId = String(afterReinstate?.userId);
    const delResult = await deleteTenantCascade(tenantId, adminId);
    expect(delResult.deletedCounts.tenant).toBe(1);
    expect(delResult.deletedCounts.invoices).toBe(1);
    expect(delResult.deletedCounts.payments).toBe(1);

    const deletedTenant = await Tenant.findById(tenantId).lean();
    expect(deletedTenant).toBeNull();
    const deactivatedUser = await User.findById(userId).lean();
    expect(deactivatedUser?.isActive).toBe(false);
    expect(deactivatedUser?.email).toMatch(/^deleted:/);
    const r2AfterDelete = await Room.findById(room2._id).lean();
    expect(r2AfterDelete?.occupancyCount).toBe(0);
  });
});

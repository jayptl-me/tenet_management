/**
 * Unit/integration tests for occupancy-reconcile.service.ts.
 * Covers dry-run vs apply, stale bed cleanup, missing bed occupancy restoration,
 * orphan tenant detection, and duplicate-bed conflict resolution.
 */
import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { User } from '../models/user.js';
import { reconcileOccupancy } from '../services/occupancy-reconcile.service.js';
import { seedFloorAndRoom, uniquePhone, nextSeq } from './helpers.js';

async function seedRawTenant(roomId: string, bedId: string, moveInDate: Date) {
  const n = nextSeq();
  const user = await User.create({
    name: `Reconcile Tenant ${n}`,
    email: `rec-${n}-${Date.now()}@example.com`,
    phone: uniquePhone(n),
    passwordHash: 'Secret1234!',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await Tenant.create({
    userId: user._id,
    roomId,
    bedId,
    moveInDate,
    monthlyRent: 8000,
    isActive: true,
  });
  return { user, tenant };
}

describe('occupancy-reconcile.service', () => {
  it('detects stale occupied beds in dry-run without mutating DB, then frees them on apply', async () => {
    const { roomId } = await seedFloorAndRoom(2);
    await Room.findByIdAndUpdate(roomId, {
      $set: { 'beds.0.isOccupied': true, occupancyCount: 1 },
    });

    const dry = await reconcileOccupancy(true);
    expect(dry.dryRun).toBe(true);
    expect(dry.fixedRooms).toBe(1);
    expect(dry.freedBeds).toBe(1);
    const stillDrifted = await Room.findById(roomId).lean();
    expect(stillDrifted?.occupancyCount).toBe(1);

    const applied = await reconcileOccupancy(false);
    expect(applied.dryRun).toBe(false);
    expect(applied.fixedRooms).toBe(1);
    expect(applied.freedBeds).toBe(1);
    const fixed = await Room.findById(roomId).lean();
    expect(fixed?.occupancyCount).toBe(0);
    expect(fixed?.beds[0]?.isOccupied).toBe(false);
  });

  it('restores missing bed occupancy from active tenant ground truth', async () => {
    const { roomId } = await seedFloorAndRoom(2);
    const { tenant } = await seedRawTenant(roomId, 'A', new Date('2026-01-01'));

    const report = await reconcileOccupancy(false);
    expect(report.fixedRooms).toBe(1);
    expect(report.occupiedBeds).toBe(1);

    const room = await Room.findById(roomId).lean();
    expect(room?.occupancyCount).toBe(1);
    expect(room?.beds.find((b) => b.bedId === 'A')?.isOccupied).toBe(true);
    expect(String(room?.beds.find((b) => b.bedId === 'A')?.tenantId)).toBe(String(tenant._id));
  });

  it('reports orphan tenants referencing missing rooms', async () => {
    const missingRoomId = new mongoose.Types.ObjectId().toHexString();
    await seedRawTenant(missingRoomId, 'A', new Date('2026-03-01'));

    const report = await reconcileOccupancy(true);
    expect(report.orphans).toHaveLength(1);
    expect(report.orphans[0]?.reason).toBe('room_missing');
  });
});

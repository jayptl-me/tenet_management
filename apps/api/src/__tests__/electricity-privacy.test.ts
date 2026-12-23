import { describe, expect, it } from 'vitest';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { ElectricityBill } from '../models/electricityBill.js';
import {
  projectElectricityBillForCaller,
  projectElectricityBillsForCaller,
} from '../lib/electricity-privacy.js';
import type { AccessTokenPayload } from '../lib/jwt.js';

function makeCaller(sub: string, role: string): AccessTokenPayload {
  return {
    sub,
    email: `${role}@example.com`,
    role: role as AccessTokenPayload['role'],
  };
}

async function seedRoomsAndUsers() {
  const floor = await Floor.create({ floorNumber: 1, label: 'Floor 1', totalRooms: 2 });
  const roomA = await Room.create({
    floorId: floor._id,
    roomNumber: '101',
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });
  const roomB = await Room.create({
    floorId: floor._id,
    roomNumber: '102',
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });

  const tenantUser = await User.create({
    name: 'Active Tenant',
    email: 'active-tenant@example.com',
    phone: '+919876543211',
    passwordHash: 'Password123!',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await Tenant.create({
    userId: tenantUser._id,
    roomId: roomA._id,
    bedId: 'A',
    monthlyRent: 8000,
    depositPaid: 8000,
    moveInDate: new Date('2026-01-01T00:00:00.000Z'),
    isActive: true,
  });

  const inactiveTenantUser = await User.create({
    name: 'Inactive Tenant',
    email: 'inactive-tenant@example.com',
    phone: '+919876543212',
    passwordHash: 'Password123!',
    role: 'tenant',
    isActive: true,
  });
  await Tenant.create({
    userId: inactiveTenantUser._id,
    roomId: roomA._id,
    bedId: 'B',
    monthlyRent: 8000,
    depositPaid: 8000,
    moveInDate: new Date('2026-01-01T00:00:00.000Z'),
    isActive: false,
  });

  const guardianUser = await User.create({
    name: 'Active Guardian',
    email: 'active-guardian@example.com',
    phone: '+919876543213',
    passwordHash: 'Password123!',
    role: 'guardian',
    isActive: true,
  });
  await Guardian.create({
    userId: guardianUser._id,
    tenantId: tenant._id,
    name: 'Active Guardian',
    phone: '+919876543213',
    relation: 'father',
    isActive: true,
  });

  const inactiveGuardianUser = await User.create({
    name: 'Inactive Guardian',
    email: 'inactive-guardian@example.com',
    phone: '+919876543214',
    passwordHash: 'Password123!',
    role: 'guardian',
    isActive: true,
  });
  await Guardian.create({
    userId: inactiveGuardianUser._id,
    tenantId: tenant._id,
    name: 'Inactive Guardian',
    phone: '+919876543214',
    relation: 'father',
    isActive: false,
  });

  return {
    floor,
    roomA,
    roomB,
    tenant,
    tenantUser,
    inactiveTenantUser,
    guardianUser,
    inactiveGuardianUser,
  };
}

describe('electricity-privacy bill projection', () => {
  it('returns null for null or non-object bill inputs', async () => {
    const admin = makeCaller('admin-1', 'admin');
    expect(await projectElectricityBillForCaller(admin, null)).toBeNull();
    expect(await projectElectricityBillForCaller(admin, undefined)).toBeNull();
    expect(await projectElectricityBillForCaller(admin, 'not-an-object')).toBeNull();
  });

  it('passes through full bill with all roomEntries for admin callers', async () => {
    const { roomA, roomB } = await seedRoomsAndUsers();
    const bill = {
      _id: 'bill-1',
      month: '2026-12',
      roomEntries: [
        { roomId: roomA._id, amount: 1200 },
        { roomId: roomB._id, amount: 1500 },
      ],
    };

    const result = await projectElectricityBillForCaller(makeCaller('admin-1', 'admin'), bill);
    expect(result).toEqual(bill);
  });

  it('filters roomEntries to only the active tenant room (supporting raw and populated roomId)', async () => {
    const { roomA, roomB, tenantUser } = await seedRoomsAndUsers();
    const caller = makeCaller(String(tenantUser._id), 'tenant');

    const rawBill = {
      _id: 'bill-raw',
      month: '2026-12',
      roomEntries: [
        { roomId: roomA._id, amount: 1200 },
        { roomId: roomB._id, amount: 1500 },
      ],
    };
    const projectedRaw = await projectElectricityBillForCaller(caller, rawBill);
    expect(projectedRaw?.roomEntries).toEqual([{ roomId: roomA._id, amount: 1200 }]);

    const populatedBill = {
      _id: 'bill-pop',
      month: '2026-12',
      roomEntries: [
        { roomId: { _id: roomA._id, roomNumber: '101' }, amount: 1200 },
        { roomId: { _id: roomB._id, roomNumber: '102' }, amount: 1500 },
      ],
    };
    const projectedPop = await projectElectricityBillForCaller(caller, populatedBill);
    expect(projectedPop?.roomEntries).toEqual([
      { roomId: { _id: roomA._id, roomNumber: '101' }, amount: 1200 },
    ]);

    const otherRoomOnlyBill = {
      _id: 'bill-other',
      month: '2026-12',
      roomEntries: [{ roomId: roomB._id, amount: 1500 }],
    };
    expect(await projectElectricityBillForCaller(caller, otherRoomOnlyBill)).toBeNull();
  });

  it('filters roomEntries to the ward room for active guardian callers only when dues sharing is full', async () => {
    const { roomA, roomB, tenant, guardianUser } = await seedRoomsAndUsers();
    const caller = makeCaller(String(guardianUser._id), 'guardian');

    const bill = {
      _id: 'bill-g',
      month: '2026-12',
      roomEntries: [
        { roomId: roomA._id, amount: 900 },
        { roomId: roomB._id, amount: 1100 },
      ],
    };

    // Default (hidden) and summary dues sharing levels must not expose ward electricity charges
    expect(await projectElectricityBillForCaller(caller, bill)).toBeNull();

    await Tenant.updateOne(
      { _id: tenant._id },
      { $set: { 'privacy.guardianDuesSharing': 'summary' } },
    );
    expect(await projectElectricityBillForCaller(caller, bill)).toBeNull();

    await Tenant.updateOne(
      { _id: tenant._id },
      { $set: { 'privacy.guardianDuesSharing': 'full' } },
    );
    const projected = await projectElectricityBillForCaller(caller, bill);
    expect(projected?.roomEntries).toEqual([{ roomId: roomA._id, amount: 900 }]);
  });

  it('returns null for unknown roles and inactive tenant or guardian records', async () => {
    const { roomA, inactiveTenantUser, inactiveGuardianUser } = await seedRoomsAndUsers();
    const bill = {
      _id: 'bill-1',
      month: '2026-12',
      roomEntries: [{ roomId: roomA._id, amount: 1200 }],
    };

    expect(
      await projectElectricityBillForCaller(makeCaller('u-visitor', 'visitor'), bill),
    ).toBeNull();
    expect(await projectElectricityBillForCaller(makeCaller('u-staff', 'staff'), bill)).toBeNull();
    expect(
      await projectElectricityBillForCaller(
        makeCaller(String(inactiveTenantUser._id), 'tenant'),
        bill,
      ),
    ).toBeNull();
    expect(
      await projectElectricityBillForCaller(
        makeCaller(String(inactiveGuardianUser._id), 'guardian'),
        bill,
      ),
    ).toBeNull();
  });

  it('supports Mongoose documents via toJSON() and filters arrays in projectElectricityBillsForCaller', async () => {
    const { floor, roomA, roomB, tenantUser } = await seedRoomsAndUsers();

    const docWithBothRooms = await ElectricityBill.create({
      month: '2026-12',
      floorId: floor._id,
      totalBillAmount: 2000,
      roomEntries: [
        {
          roomId: roomA._id,
          previousReading: 100,
          currentReading: 180,
          unitsConsumed: 80,
          ratePerUnit: 10,
          amount: 800,
        },
        {
          roomId: roomB._id,
          previousReading: 200,
          currentReading: 320,
          unitsConsumed: 120,
          ratePerUnit: 10,
          amount: 1200,
        },
      ],
    });

    const docWithOtherRoomOnly = await ElectricityBill.create({
      month: '2026-11',
      floorId: floor._id,
      totalBillAmount: 1000,
      roomEntries: [
        {
          roomId: roomB._id,
          previousReading: 100,
          currentReading: 200,
          unitsConsumed: 100,
          ratePerUnit: 10,
          amount: 1000,
        },
      ],
    });

    const caller = makeCaller(String(tenantUser._id), 'tenant');
    const projectedList = await projectElectricityBillsForCaller(caller, [
      docWithBothRooms,
      docWithOtherRoomOnly,
      null,
    ]);

    expect(projectedList).toHaveLength(1);
    const visibleEntries = projectedList[0]?.roomEntries as Array<{
      roomId: unknown;
      amount: number;
    }>;
    expect(visibleEntries).toHaveLength(1);
    expect(String(visibleEntries[0]?.roomId)).toBe(String(roomA._id));
    expect(visibleEntries[0]?.amount).toBe(800);
  });
});

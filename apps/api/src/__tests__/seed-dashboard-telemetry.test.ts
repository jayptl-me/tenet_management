import mongoose from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { AppConfig } from '../models/appConfig.js';
import { Complaint } from '../models/complaint.js';
import { DailyMenu } from '../models/dailyMenu.js';
import { Enquiry } from '../models/enquiry.js';
import { Floor } from '../models/floor.js';
import { Invoice } from '../models/invoice.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { Payment } from '../models/payment.js';
import { Room } from '../models/room.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { Tenant } from '../models/tenant.js';
import { User } from '../models/user.js';
import {
  isExplicitReseedEnabled,
  seedDashboardTelemetry,
} from '../scripts/seed-dashboard-telemetry.js';

const ALL_MODELS = [
  ['User', User],
  ['AppConfig', AppConfig],
  ['Floor', Floor],
  ['Room', Room],
  ['Tenant', Tenant],
  ['ServiceStatus', ServiceStatus],
  ['Complaint', Complaint],
  ['DailyMenu', DailyMenu],
  ['MealFeedback', MealFeedback],
  ['Enquiry', Enquiry],
  ['Invoice', Invoice],
  ['Payment', Payment],
] as const;

async function snapshotAllCollections(): Promise<Record<string, unknown[]>> {
  const snapshot: Record<string, unknown[]> = {};
  for (const [name, model] of ALL_MODELS) {
    const docs = await model.collection.find({}).sort({ _id: 1 }).toArray();
    snapshot[name] = JSON.parse(JSON.stringify(docs));
  }
  return snapshot;
}

async function seedSamplePreconditions(): Promise<{
  adminId: mongoose.Types.ObjectId;
  floors: Array<{ _id: mongoose.Types.ObjectId }>;
  rooms: Array<{
    _id: mongoose.Types.ObjectId;
    monthlyRent: number;
    beds: Array<{ bedId: string }>;
  }>;
  tenants: Array<{ _id: mongoose.Types.ObjectId; roomId: mongoose.Types.ObjectId }>;
}> {
  const admin = await User.create({
    name: 'Admin User',
    email: 'admin@sunrisepg.in',
    phone: '+919876543210',
    passwordHash: 'Admin1234!',
    role: 'admin',
  });

  await AppConfig.create({
    pgName: 'Sunrise PG',
    tagline: 'Your home, your space.',
    address: {
      line1: '42 MG Road',
      city: 'Bangalore',
      state: 'Karnataka',
      pincode: '560001',
    },
    phone: '+919876543210',
    email: 'hello@sunrisepg.in',
    roomPricing: { sharing2: 8000, sharing3: 6500, sharing4: 5000 },
  });

  const floors = await Floor.insertMany([
    {
      floorNumber: 0,
      label: 'Ground Floor',
      totalRooms: 4,
      amenities: { washingMachines: 2, fridges: 1 },
    },
    {
      floorNumber: 1,
      label: 'First Floor',
      totalRooms: 4,
      amenities: { washingMachines: 2, fridges: 1 },
    },
    {
      floorNumber: 2,
      label: 'Second Floor',
      totalRooms: 4,
      amenities: { washingMachines: 2, fridges: 1 },
    },
  ]);

  const roomConfigs = [
    { f: 0, sharing: 2, rent: 8000 },
    { f: 0, sharing: 3, rent: 6500 },
    { f: 0, sharing: 4, rent: 5000 },
    { f: 0, sharing: 2, rent: 8500 },
    { f: 1, sharing: 2, rent: 7500 },
    { f: 1, sharing: 3, rent: 6000 },
    { f: 1, sharing: 4, rent: 5000 },
    { f: 1, sharing: 2, rent: 8000 },
    { f: 2, sharing: 3, rent: 6500 },
    { f: 2, sharing: 4, rent: 5000 },
    { f: 2, sharing: 2, rent: 9000 },
    { f: 2, sharing: 3, rent: 7000 },
  ];

  const rooms = await Room.insertMany(
    roomConfigs.map((c, i) => {
      const bedIds =
        c.sharing === 2 ? ['A', 'B'] : c.sharing === 3 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
      return {
        roomNumber: `R${String(i + 1).padStart(2, '0')}`,
        floorId: floors[c.f]!._id,
        sharingType: c.sharing,
        monthlyRent: c.rent,
        isActive: true,
        beds: bedIds.map((bedId) => ({ bedId, isOccupied: false, tenantId: null })),
      };
    }),
  );

  const serviceTypes = [
    'wifi',
    'electricity',
    'water_supply',
    'geyser',
    'washing_machine',
    'fridge',
  ];
  await ServiceStatus.insertMany(
    floors.flatMap((floor) =>
      serviceTypes.map((serviceType) => ({
        floorId: floor._id,
        serviceType,
        status: 'operational',
        lastUpdatedBy: admin._id,
      })),
    ),
  );

  const sampleTenants = [
    {
      name: 'Rahul Sharma',
      email: 'rahul@example.com',
      phone: '+919876543211',
      roomIdx: 0,
      bedIdx: 0,
    },
    {
      name: 'Priya Mehta',
      email: 'priya@example.com',
      phone: '+919876543212',
      roomIdx: 1,
      bedIdx: 1,
    },
    {
      name: 'Amit Kumar',
      email: 'amit@example.com',
      phone: '+919876543213',
      roomIdx: 3,
      bedIdx: 0,
    },
    {
      name: 'Sneha Patel',
      email: 'sneha@example.com',
      phone: '+919876543214',
      roomIdx: 4,
      bedIdx: 1,
    },
    {
      name: 'Vikram Rao',
      email: 'vikram@example.com',
      phone: '+919876543215',
      roomIdx: 6,
      bedIdx: 0,
    },
    {
      name: 'Neha Gupta',
      email: 'neha@example.com',
      phone: '+919876543216',
      roomIdx: 7,
      bedIdx: 1,
    },
  ];

  const tenants: Array<{ _id: mongoose.Types.ObjectId; roomId: mongoose.Types.ObjectId }> = [];
  for (const data of sampleTenants) {
    const user = await User.create({
      name: data.name,
      email: data.email,
      phone: data.phone,
      passwordHash: 'password123',
      role: 'tenant',
    });
    const room = rooms[data.roomIdx]!;
    const tenant = await Tenant.create({
      userId: user._id,
      roomId: room._id,
      bedId: room.beds[data.bedIdx]!.bedId,
      moveInDate: new Date('2026-01-05T00:00:00.000Z'),
      depositPaid: 5000,
      monthlyRent: room.monthlyRent,
      isActive: true,
      emergencyContact: {
        name: `${data.name}'s Parent`,
        phone: '+919876543300',
        relation: 'parent',
      },
    });
    await Room.updateOne(
      { _id: room._id, 'beds.bedId': room.beds[data.bedIdx]!.bedId },
      { $set: { 'beds.$.isOccupied': true, 'beds.$.tenantId': tenant._id } },
    );
    user.tenantId = String(tenant._id);
    await user.save();
    tenants.push({
      _id: tenant._id as mongoose.Types.ObjectId,
      roomId: room._id as mongoose.Types.ObjectId,
    });
  }

  await Complaint.create({
    tenantId: tenants[0]!._id,
    roomId: tenants[0]!.roomId,
    category: 'wifi',
    title: 'WiFi keeps disconnecting',
    description: 'Drops every 10 minutes.',
    priority: 'high',
    status: 'open',
  });

  const today = new Date().toISOString().slice(0, 10);
  await DailyMenu.create({
    date: today,
    meals: {
      breakfast: [{ name: 'Idli Sambar' }],
      lunch: [{ name: 'Dal Makhani' }],
      dinner: [{ name: 'Paneer Butter Masala' }],
    },
  });

  await MealFeedback.create({
    tenantId: tenants[0]!._id,
    date: today,
    mealType: 'lunch',
    rating: 4,
    categories: ['taste'],
  });

  return {
    adminId: admin._id as mongoose.Types.ObjectId,
    floors: floors as unknown as Array<{ _id: mongoose.Types.ObjectId }>,
    rooms: rooms as unknown as Array<{
      _id: mongoose.Types.ObjectId;
      monthlyRent: number;
      beds: Array<{ bedId: string }>;
    }>,
    tenants,
  };
}

describe('seed-dashboard-telemetry preflight reseed checks', () => {
  it('parses --reseed and DASHBOARD_TELEMETRY_RESEED=true flags consistently', () => {
    expect(isExplicitReseedEnabled(['node', 'script.ts'], {})).toBe(false);
    expect(isExplicitReseedEnabled(['node', 'script.ts', '--reseed'], {})).toBe(true);
    expect(
      isExplicitReseedEnabled(['node', 'script.ts'], { DASHBOARD_TELEMETRY_RESEED: 'true' }),
    ).toBe(true);
    expect(
      isExplicitReseedEnabled(['node', 'script.ts'], { DASHBOARD_TELEMETRY_RESEED: 'false' }),
    ).toBe(false);
  });

  it('refuses with exitCode 2 after seed:sample preconditions and leaves all 12 collections untouched', async () => {
    await seedSamplePreconditions();
    const before = await snapshotAllCollections();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const result = await seedDashboardTelemetry({
        explicitReseed: false,
        manageConnection: false,
      });

      expect(result.status).toBe('refused');
      expect(result.exitCode).toBe(2);
      expect(result.blockingCollections.map((entry) => entry.collection)).toEqual(
        expect.arrayContaining(['ServiceStatus', 'Complaint', 'DailyMenu', 'MealFeedback']),
      );
      expect(
        result.blockingCollections.find((entry) => entry.collection === 'ServiceStatus')?.count,
      ).toBe(18);
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('Service statuses (18)'));
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('Complaints (1)'));
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('--reseed'));

      const after = await snapshotAllCollections();
      expect(after).toEqual(before);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('refuses with exitCode 2 when only unarchived fixture Invoice rows exist', async () => {
    const tenantId = new mongoose.Types.ObjectId();
    await Invoice.create({
      invoiceNumber: 'INV-202612-001',
      tenantId,
      month: '2026-12',
      lineItems: [{ description: 'Room Accommodation Fee', amount: 7500, type: 'rent' }],
      rentAmount: 7500,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 7500,
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      status: 'sent',
      captureSeed: true,
    });

    const before = await snapshotAllCollections();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const result = await seedDashboardTelemetry({
        explicitReseed: false,
        manageConnection: false,
      });

      expect(result.status).toBe('refused');
      expect(result.exitCode).toBe(2);
      expect(result.blockingCollections).toEqual([
        { label: 'Fixture invoices', collection: 'Invoice', count: 1 },
      ]);

      const after = await snapshotAllCollections();
      expect(after).toEqual(before);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('refuses with exitCode 2 when only unarchived fixture Payment rows exist', async () => {
    await Payment.create({
      tenantId: new mongoose.Types.ObjectId(),
      invoiceId: new mongoose.Types.ObjectId(),
      amount: 7500,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-12',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      paidAt: new Date('2026-12-04T00:00:00.000Z'),
      captureSeed: true,
    });

    const before = await snapshotAllCollections();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const result = await seedDashboardTelemetry({
        explicitReseed: false,
        manageConnection: false,
      });

      expect(result.status).toBe('refused');
      expect(result.exitCode).toBe(2);
      expect(result.blockingCollections).toEqual([
        { label: 'Fixture payments', collection: 'Payment', count: 1 },
      ]);

      const after = await snapshotAllCollections();
      expect(after).toEqual(before);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('allows non-reseed run when only already-archived rows exist', async () => {
    const archivedAt = new Date('2026-01-01T00:00:00.000Z');
    const dummyId = new mongoose.Types.ObjectId();

    await ServiceStatus.create({
      floorId: dummyId,
      serviceType: 'wifi',
      status: 'operational',
      lastUpdatedBy: dummyId,
      archivedAt,
    });
    await Complaint.create({
      tenantId: dummyId,
      roomId: dummyId,
      category: 'wifi',
      title: 'Archived ticket',
      description: 'Already archived',
      priority: 'low',
      status: 'resolved',
      archivedAt,
    });
    await DailyMenu.create({
      date: '2026-01-01',
      meals: { breakfast: [{ name: 'Poha' }], lunch: [], dinner: [] },
      archivedAt,
    });
    await MealFeedback.create({
      tenantId: dummyId,
      date: '2026-01-01',
      mealType: 'breakfast',
      rating: 4,
      categories: ['taste'],
      archivedAt,
    });
    await Enquiry.create({
      name: 'Archived Prospect',
      email: 'archived@example.com',
      phone: '+919800000001',
      preferredSharing: '2',
      source: 'walk_in',
      status: 'contacted',
      archivedAt,
    });
    await Invoice.create({
      invoiceNumber: 'INV-202501-001',
      tenantId: dummyId,
      month: '2025-01',
      lineItems: [{ description: 'Room Accommodation Fee', amount: 7500, type: 'rent' }],
      rentAmount: 7500,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 7500,
      dueDate: new Date('2025-01-05T00:00:00.000Z'),
      status: 'cancelled',
      captureSeed: true,
      archivedAt,
    });
    await Payment.create({
      tenantId: dummyId,
      invoiceId: dummyId,
      amount: 7500,
      type: 'rent',
      method: 'upi',
      status: 'cancelled',
      month: '2025-01',
      dueDate: new Date('2025-01-05T00:00:00.000Z'),
      captureSeed: true,
      archivedAt,
    });

    const result = await seedDashboardTelemetry({
      explicitReseed: false,
      manageConnection: false,
    });

    expect(result.status).toBe('seeded');
    expect(result.exitCode).toBe(0);
    expect(await ServiceStatus.countDocuments({ archivedAt: null })).toBe(18);
    expect(await Complaint.countDocuments({ archivedAt: null })).toBe(28);
    expect(await DailyMenu.countDocuments({ archivedAt: null })).toBe(14);
    expect(await MealFeedback.countDocuments({ archivedAt: null })).toBe(84);
    expect(await Enquiry.countDocuments({ archivedAt: null })).toBe(4);
    expect(await Invoice.countDocuments({ archivedAt: null, captureSeed: true })).toBeGreaterThan(
      0,
    );
    expect(await Payment.countDocuments({ archivedAt: null, captureSeed: true })).toBeGreaterThan(
      0,
    );
  });

  it('seeds a fresh database cleanly and reconciles bed occupancy', async () => {
    const result = await seedDashboardTelemetry({
      explicitReseed: false,
      manageConnection: false,
    });

    expect(result.status).toBe('seeded');
    expect(result.exitCode).toBe(0);
    expect(result.blockingCollections).toEqual([]);

    const [floors, rooms, activeTenants, serviceStatuses, complaints, menus, feedbacks, enquiries] =
      await Promise.all([
        Floor.countDocuments(),
        Room.find().lean(),
        Tenant.find({ isActive: true }).lean(),
        ServiceStatus.countDocuments({ archivedAt: null }),
        Complaint.countDocuments({ archivedAt: null }),
        DailyMenu.countDocuments({ archivedAt: null }),
        MealFeedback.countDocuments({ archivedAt: null }),
        Enquiry.countDocuments({ archivedAt: null }),
      ]);

    expect(floors).toBe(3);
    expect(rooms.length).toBe(12);
    expect(activeTenants.length).toBeGreaterThanOrEqual(20);
    expect(serviceStatuses).toBe(18);
    expect(complaints).toBe(28);
    expect(menus).toBe(14);
    expect(feedbacks).toBe(84);
    expect(enquiries).toBe(4);
    expect(await Invoice.countDocuments({ archivedAt: null, captureSeed: true })).toBe(
      activeTenants.length * 6,
    );
    expect(await Payment.countDocuments({ archivedAt: null, captureSeed: true })).toBeGreaterThan(
      0,
    );

    const occupiedBedCount = rooms.reduce(
      (sum, room) => sum + room.beds.filter((bed) => bed.isOccupied && bed.tenantId != null).length,
      0,
    );
    expect(occupiedBedCount).toBe(activeTenants.length);
  });

  it('archives prior telemetry fixtures and replaces them on --reseed', async () => {
    const first = await seedDashboardTelemetry({
      explicitReseed: false,
      manageConnection: false,
    });
    expect(first.status).toBe('seeded');

    const initialInvoiceCount = await Invoice.countDocuments({ archivedAt: null });
    const initialPaymentCount = await Payment.countDocuments({ archivedAt: null });

    const second = await seedDashboardTelemetry({
      explicitReseed: true,
      manageConnection: false,
    });
    expect(second.status).toBe('seeded');
    expect(second.exitCode).toBe(0);

    expect(await ServiceStatus.countDocuments({ archivedAt: { $ne: null } })).toBe(18);
    expect(await ServiceStatus.countDocuments({ archivedAt: null })).toBe(18);
    expect(await Complaint.countDocuments({ archivedAt: { $ne: null } })).toBe(28);
    expect(await Complaint.countDocuments({ archivedAt: null })).toBe(28);
    expect(await DailyMenu.countDocuments({ archivedAt: { $ne: null } })).toBe(14);
    expect(await DailyMenu.countDocuments({ archivedAt: null })).toBe(14);
    expect(await MealFeedback.countDocuments({ archivedAt: { $ne: null } })).toBe(84);
    expect(await MealFeedback.countDocuments({ archivedAt: null })).toBe(84);
    expect(await Enquiry.countDocuments({ archivedAt: { $ne: null } })).toBe(4);
    expect(await Enquiry.countDocuments({ archivedAt: null })).toBe(4);
    expect(await Invoice.countDocuments({ archivedAt: { $ne: null } })).toBe(initialInvoiceCount);
    expect(await Invoice.countDocuments({ archivedAt: null })).toBe(initialInvoiceCount);
    expect(await Payment.countDocuments({ archivedAt: { $ne: null } })).toBe(initialPaymentCount);
    expect(await Payment.countDocuments({ archivedAt: null })).toBe(initialPaymentCount);
  });
});

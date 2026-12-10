/**
 * Invoice + payment happy path (finance critical flow).
 *
 * Drives the real generateSingleInvoice service entry (creates invoice + pending
 * payment), then the production updateInvoicePaymentStatus helper after marking
 * the pending payment paid — same status derivation used by offline/verify routes.
 */
import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Counter, reserveInvoiceNumbers } from '../models/counter.js';
import { generateMonthlyInvoices, generateSingleInvoice } from '../services/invoice.service.js';
import { updateInvoicePaymentStatus } from '../services/payment-status.service.js';
import { getPaymentsMonthSummary } from '../routes/payments.js';

type AnyDoc = Record<string, unknown>;

const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

async function seedActiveTenant(rent = 9000) {
  const n = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const floor = await floorCreate({
    floorNumber: 40 + (Date.now() % 50),
    label: `Finance Floor ${n}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    roomNumber: `F${n.slice(-6)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: rent,
    beds: Room.generateBeds(2),
  });
  const user = await userCreate({
    name: 'Finance Tenant',
    email: `fin-${n}@example.com`,
    phone: `+91988${String(Date.now()).slice(-7)}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: rent,
    isActive: true,
  });
  const fullRoom = await Room.findById(room._id as string);
  if (!fullRoom) throw new Error('room seed failed');
  const bed = fullRoom.beds.find((b) => b.bedId === 'A');
  if (bed) {
    bed.isOccupied = true;
    bed.tenantId = tenant._id as unknown as mongoose.Schema.Types.ObjectId;
  }
  fullRoom.occupancyCount = 1;
  await fullRoom.save();

  const fullTenant = await Tenant.findById(tenant._id as string);
  if (!fullTenant) throw new Error('tenant seed failed');
  return { tenant: fullTenant, rent };
}

describe('Invoice-Payment happy path', () => {
  it('generateSingleInvoice creates invoice+pending payment; full pay marks invoice paid', async () => {
    const { tenant, rent } = await seedActiveTenant(9500);
    const month = '2026-03';

    const invoice = await generateSingleInvoice({
      tenantId: String(tenant._id),
      month,
    });

    expect(invoice).toBeTruthy();
    expect(invoice.status).toBe('sent');
    expect(invoice.month).toBe(month);
    expect(invoice.rentAmount).toBe(rent);
    // pre-save recomputes total from rent + electricity + other
    const reloaded = await Invoice.findById(invoice._id);
    expect(reloaded).toBeTruthy();
    expect((reloaded!.totalAmount as number) >= rent).toBe(true);

    const pending = await Payment.findOne({
      invoiceId: String(invoice._id),
      status: 'pending',
    } as Record<string, unknown>);
    expect(pending).toBeTruthy();
    expect(pending!.tenantId.toString()).toBe(String(tenant._id));
    expect(pending!.amount).toBe(reloaded!.totalAmount);

    // Mirror offline/verify success: mark pending payment paid, recompute invoice
    pending!.status = 'paid';
    pending!.paidAt = new Date();
    pending!.method = 'cash';
    await pending!.save();

    await updateInvoicePaymentStatus(String(invoice._id));

    const paidInvoice = await Invoice.findById(invoice._id);
    expect(paidInvoice!.status).toBe('paid');

    const paidPayment = await Payment.findById(pending!._id);
    expect(paidPayment!.status).toBe('paid');
    expect(paidPayment!.paidAt).toBeTruthy();
  });

  it('partial payment leaves invoice partial', async () => {
    const { tenant, rent } = await seedActiveTenant(10000);
    const month = '2026-04';

    const invoice = await generateSingleInvoice({
      tenantId: String(tenant._id),
      month,
    });
    const reloaded = await Invoice.findById(invoice._id);
    const total = reloaded!.totalAmount as number;
    expect(total).toBe(rent);

    const pending = await Payment.findOne({
      invoiceId: String(invoice._id),
      status: 'pending',
    } as Record<string, unknown>);
    expect(pending).toBeTruthy();

    pending!.amount = Math.floor(total / 2);
    pending!.status = 'paid';
    pending!.paidAt = new Date();
    await pending!.save();

    await updateInvoicePaymentStatus(String(invoice._id));

    const partial = await Invoice.findById(invoice._id);
    expect(partial!.status).toBe('partial');
  });

  it('getPaymentsMonthSummary aggregates via bound Payment.aggregate (summary path)', async () => {
    const { tenant, rent } = await seedActiveTenant(8000);
    // Use current calendar month so summary $match hits the seeded rows
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const invoice = await generateSingleInvoice({
      tenantId: String(tenant._id),
      month,
    });
    const reloaded = await Invoice.findById(invoice._id);
    const total = reloaded!.totalAmount as number;
    expect(total).toBe(rent);

    // Before pay: expected includes pending, collected is 0
    const before = await getPaymentsMonthSummary(month);
    expect(before.month).toBe(month);
    expect(before.expected).toBeGreaterThanOrEqual(total);
    expect(before.collected).toBeGreaterThanOrEqual(0);

    const pending = await Payment.findOne({
      invoiceId: String(invoice._id),
      status: 'pending',
    } as Record<string, unknown>);
    expect(pending).toBeTruthy();
    pending!.status = 'paid';
    pending!.paidAt = new Date();
    await pending!.save();
    await updateInvoicePaymentStatus(String(invoice._id));

    const after = await getPaymentsMonthSummary(month);
    expect(after.collected).toBeGreaterThanOrEqual(total);
    expect(after.expected).toBeGreaterThanOrEqual(after.collected);
    expect(after.pending).toBe(after.expected - after.collected);
  });
});

async function seedRoomWithTenants(params: {
  roomNumber: string;
  sharingType: 2 | 3 | 4;
  tenantRents: number[];
  floorId: unknown;
  moveInDate?: Date;
  moveOutDate?: Date | null;
}) {
  const room = await roomCreate({
    roomNumber: params.roomNumber,
    floorId: params.floorId,
    sharingType: params.sharingType,
    monthlyRent: params.tenantRents[0] ?? 8000,
    beds: Room.generateBeds(params.sharingType),
  });

  const bedIds = ['A', 'B', 'C', 'D'] as const;
  const tenants: AnyDoc[] = [];

  for (let i = 0; i < params.tenantRents.length; i++) {
    const tag = `${params.roomNumber}-${i}-${Math.random().toString(36).slice(2, 7)}`;
    const user = await userCreate({
      name: `Bulk Tenant ${tag}`,
      email: `bulk-${tag}@example.com`,
      phone: `+91987${String(Math.floor(1000000 + Math.random() * 8999999))}`,
      passwordHash: 'dummyhash',
      role: 'tenant',
      isActive: true,
    });
    const tenant = await tenantCreate({
      userId: user._id,
      roomId: room._id,
      bedId: bedIds[i],
      moveInDate: params.moveInDate ?? new Date('2026-01-01'),
      moveOutDate: params.moveOutDate ?? null,
      monthlyRent: params.tenantRents[i],
      isActive: true,
    });
    tenants.push(tenant);
  }

  return { room, tenants };
}

describe('generateMonthlyInvoices (batch pre-fetch and bulk insert)', () => {
  it('reserveInvoiceNumbers returns empty for count <= 0 and consecutive INV-YYYYMM-NNN ranges', async () => {
    expect(await reserveInvoiceNumbers('2026-05', 0)).toEqual([]);
    expect(await reserveInvoiceNumbers('2026-05', -3)).toEqual([]);

    const batch1 = await reserveInvoiceNumbers('2026-05', 3);
    expect(batch1).toEqual(['INV-202605-001', 'INV-202605-002', 'INV-202605-003']);

    const batch2 = await reserveInvoiceNumbers('2026-05', 2);
    expect(batch2).toEqual(['INV-202605-004', 'INV-202605-005']);
  });

  it('splits shared-room electricity, skips existing invoices, counts missing rooms, and creates matching pending payments', async () => {
    const month = '2026-07';
    const floor = await floorCreate({
      floorNumber: 11,
      label: 'Bulk Floor 11',
      totalRooms: 4,
    });

    // Room 101: 3 tenants sharing a Rs 1000 electricity bill -> 333.33 each
    const { room: room101, tenants: room101Tenants } = await seedRoomWithTenants({
      roomNumber: 'B101',
      sharingType: 3,
      tenantRents: [7000, 7500, 8000],
      floorId: floor._id,
    });

    // Room 102: 1 tenant with no electricity entry (and we pre-generate invoice for them)
    const { tenants: room102Tenants } = await seedRoomWithTenants({
      roomNumber: 'B102',
      sharingType: 2,
      tenantRents: [11000],
      floorId: floor._id,
    });
    await generateSingleInvoice({
      tenantId: String(room102Tenants[0]!._id),
      month,
    });

    // Orphan tenant whose room does not exist in Room collection
    const orphanUser = await userCreate({
      name: 'Orphan Tenant',
      email: `orphan-${Date.now()}@example.com`,
      phone: '+919870001122',
      passwordHash: 'dummyhash',
      role: 'tenant',
      isActive: true,
    });
    const missingRoomId = new mongoose.Types.ObjectId();
    const orphanTenant = await tenantCreate({
      userId: orphanUser._id,
      roomId: missingRoomId,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 6000,
      isActive: true,
    });

    // Finalized electricity bill covering only Room 101
    await ElectricityBill.create({
      month,
      totalBillAmount: 1000,
      status: 'finalized',
      roomEntries: [
        {
          roomId: room101._id,
          previousReading: 100,
          currentReading: 200,
          unitsConsumed: 100,
          ratePerUnit: 10,
          amount: 1000,
        },
      ],
    });

    const result = await generateMonthlyInvoices(month);
    expect(result).toEqual({ generated: 3, skipped: 1, errors: 1 });

    // Verify all 4 invoices exist (1 pre-existing + 3 newly generated) with sequential numbers
    const invoices = (await Invoice.find({ month })
      .sort({ invoiceNumber: 1 })
      .lean()) as unknown as Array<Record<string, unknown>>;
    expect(invoices).toHaveLength(4);
    expect(invoices.map((i) => i.invoiceNumber)).toEqual([
      'INV-202607-001',
      'INV-202607-002',
      'INV-202607-003',
      'INV-202607-004',
    ]);

    // Verify no invoice for orphan tenant
    const orphanInv = await Invoice.findOne({ tenantId: orphanTenant._id, month } as Record<
      string,
      unknown
    >);
    expect(orphanInv).toBeNull();

    // Verify Room 101 invoices have exact rent, electricity share, totalAmount, lineItems, and matching pending payment
    for (const t of room101Tenants) {
      const inv = invoices.find((i) => String(i.tenantId) === String(t._id));
      expect(inv).toBeTruthy();
      expect(inv!.rentAmount).toBe(t.monthlyRent);
      expect(inv!.electricityAmount).toBe(333.33);
      expect(inv!.otherCharges).toBe(0);
      expect(inv!.totalAmount).toBe((t.monthlyRent as number) + 333.33);
      expect(inv!.status).toBe('sent');
      expect(inv!.dueDate).toBeInstanceOf(Date);
      const lineItems = inv!.lineItems as Array<{ description: string; amount: number }>;
      expect(lineItems).toEqual([
        { description: 'Room Rent - Room B101 (3-sharing)', amount: t.monthlyRent },
        { description: `Electricity Charges - ${month}`, amount: 333.33 },
      ]);

      const payment = await Payment.findOne({
        invoiceId: inv!._id,
        tenantId: t._id,
      } as Record<string, unknown>);
      expect(payment).toBeTruthy();
      expect(payment!.amount).toBe(inv!.totalAmount);
      expect(payment!.type).toBe('rent');
      expect(payment!.method).toBe('upi');
      expect(payment!.status).toBe('pending');
      expect(payment!.month).toBe(month);
    }

    // Re-running for the same month skips all 4 existing invoices and still reports the missing-room error
    const rerun = await generateMonthlyInvoices(month);
    expect(rerun).toEqual({ generated: 0, skipped: 4, errors: 1 });
  });

  it('handles concurrent bulk runs without duplicate payments or aborting the batch', async () => {
    const month = '2026-08';
    const floor = await floorCreate({
      floorNumber: 12,
      label: 'Bulk Floor 12',
      totalRooms: 2,
    });
    await seedRoomWithTenants({
      roomNumber: 'B201',
      sharingType: 2,
      tenantRents: [8500, 8500],
      floorId: floor._id,
    });
    await seedRoomWithTenants({
      roomNumber: 'B202',
      sharingType: 2,
      tenantRents: [9000, 9000],
      floorId: floor._id,
    });

    await Promise.all([Invoice.init(), Payment.init(), Counter.init()]);

    // Fire two concurrent bulk generations for the same month
    const [resA, resB] = await Promise.all([
      generateMonthlyInvoices(month),
      generateMonthlyInvoices(month),
    ]);

    expect(resA.generated + resB.generated).toBe(4);
    expect(resA.skipped + resB.skipped).toBe(4);
    expect(resA.errors + resB.errors).toBe(0);

    const totalInvoices = await Invoice.countDocuments({ month });
    const totalPayments = await Payment.countDocuments({ month });
    expect(totalInvoices).toBe(4);
    expect(totalPayments).toBe(4);
  });

  it('executes constant O(1) (at most 8) MongoDB operations as tenant count scales', async () => {
    await Promise.all([
      Floor.init(),
      Room.init(),
      User.init(),
      Tenant.init(),
      Invoice.init(),
      Payment.init(),
      Counter.init(),
      ElectricityBill.init(),
    ]);

    const measureQueriesForTenantCount = async (tenantCount: number, month: string) => {
      // Clean collections before seeding this scale run
      await Promise.all([
        Floor.deleteMany({}),
        Room.deleteMany({}),
        User.deleteMany({}),
        Tenant.deleteMany({}),
        Invoice.deleteMany({}),
        Payment.deleteMany({}),
        Counter.deleteMany({}),
        ElectricityBill.deleteMany({}),
      ]);

      const floor = await floorCreate({
        floorNumber: 1,
        label: `Scale Floor ${tenantCount}`,
        totalRooms: Math.ceil(tenantCount / 2),
      });

      const roomDocs: AnyDoc[] = [];
      for (let i = 0; i < Math.ceil(tenantCount / 2); i++) {
        roomDocs.push({
          roomNumber: `S${100 + i}`,
          floorId: floor._id,
          sharingType: 2,
          monthlyRent: 8000,
          beds: Room.generateBeds(2),
        });
      }
      const rooms = await Room.insertMany(roomDocs);

      const userDocs: AnyDoc[] = [];
      for (let i = 0; i < tenantCount; i++) {
        userDocs.push({
          name: `Scale Tenant ${i}`,
          email: `scale-${tenantCount}-${i}@example.com`,
          phone: `+9198666${String(10000 + i)}`,
          passwordHash: 'dummyhash',
          role: 'tenant',
          isActive: true,
        });
      }
      const users = await User.insertMany(userDocs);

      const tenantDocs: AnyDoc[] = [];
      for (let i = 0; i < tenantCount; i++) {
        tenantDocs.push({
          userId: users[i]!._id,
          roomId: rooms[Math.floor(i / 2)]!._id,
          bedId: i % 2 === 0 ? 'A' : 'B',
          moveInDate: new Date('2026-01-01'),
          monthlyRent: 8000,
          isActive: true,
        });
      }
      await Tenant.insertMany(tenantDocs);

      await ElectricityBill.create({
        month,
        totalBillAmount: rooms.length * 1000,
        status: 'finalized',
        roomEntries: rooms.map((r) => ({
          roomId: r._id,
          previousReading: 100,
          currentReading: 200,
          unitsConsumed: 100,
          ratePerUnit: 10,
          amount: 1000,
        })),
      });

      let queryCount = 0;
      mongoose.set('debug', (_coll: string, method: string) => {
        if (method === 'createIndex') return;
        queryCount++;
      });

      let result;
      try {
        result = await generateMonthlyInvoices(month);
      } finally {
        mongoose.set('debug', false);
      }

      return { queryCount, result };
    };

    const smallRun = await measureQueriesForTenantCount(4, '2026-09');
    expect(smallRun.result).toEqual({ generated: 4, skipped: 0, errors: 0 });
    expect(smallRun.queryCount).toBeLessThanOrEqual(8);

    const largeRun = await measureQueriesForTenantCount(24, '2026-10');
    expect(largeRun.result).toEqual({ generated: 24, skipped: 0, errors: 0 });
    expect(largeRun.queryCount).toBeLessThanOrEqual(8);
    expect(largeRun.queryCount).toBe(smallRun.queryCount);
  });
});

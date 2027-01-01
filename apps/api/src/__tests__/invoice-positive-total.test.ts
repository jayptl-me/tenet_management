import { describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Notification } from '../models/notification.js';
import { generateMonthlyInvoices, generateSingleInvoice } from '../services/invoice.service.js';

type AnyDoc = Record<string, unknown>;

const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

async function seedTenant(rent: number, label: string) {
  const n = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const floor = await floorCreate({
    floorNumber: 100000 + Math.floor(Math.random() * 1800000000),
    label: `Invoice Floor ${n}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    roomNumber: `I${n.slice(-7)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: Math.max(rent, 1000),
    beds: Room.generateBeds(2),
  });
  const user = await userCreate({
    name: `Invoice Resident ${label}`,
    email: `invoice-${label}-${n}@example.com`,
    phone: `+9100${'10'}${String(String(Date.now()).slice(-8)).slice(-6).padStart(6, '0')}`,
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
  return { tenant, user };
}

async function moneyRows(tenantId: unknown, month: string) {
  const id = String(tenantId);
  return {
    invoices: await Invoice.countDocuments({ tenantId: new mongoose.Types.ObjectId(id), month }),
    payments: await Payment.countDocuments({ tenantId: new mongoose.Types.ObjectId(id), month }),
    notifications: await Notification.countDocuments({ 'data.month': month }),
  };
}

describe('positive invoice totals', () => {
  it('refuses a zero-total invoice before any invoice, payment expectation or notification is written', async () => {
    const { tenant } = await seedTenant(8000, 'zero');
    const month = '2026-07';

    await expect(
      generateSingleInvoice({
        tenantId: String(tenant._id),
        month,
        lineItems: [{ description: 'Room Rent', amount: 0, type: 'rent' }],
      }),
    ).rejects.toMatchObject({
      code: 'INVOICE_TOTAL_NOT_POSITIVE',
      message: expect.stringContaining('must charge something'),
    });

    expect(await moneyRows(tenant._id, month)).toEqual({
      invoices: 0,
      payments: 0,
      notifications: 0,
    });
  });

  it('refuses a negative line item instead of letting it discount the bill', async () => {
    const { tenant } = await seedTenant(8000, 'negative');
    const month = '2026-07';

    await expect(
      generateSingleInvoice({
        tenantId: String(tenant._id),
        month,
        lineItems: [
          { description: 'Room Rent', amount: 8000, type: 'rent' },
          { description: 'Credit', amount: -500, type: 'other' },
        ],
      }),
    ).rejects.toMatchObject({
      code: 'INVOICE_LINE_ITEM_NEGATIVE',
      message: expect.stringContaining('credit'),
    });

    expect(await moneyRows(tenant._id, month)).toEqual({
      invoices: 0,
      payments: 0,
      notifications: 0,
    });
  });

  it('still issues a real rent plus electricity invoice with the same total', async () => {
    const { tenant } = await seedTenant(8000, 'positive');
    const month = '2026-08';

    const invoice = await generateSingleInvoice({
      tenantId: String(tenant._id),
      month,
      lineItems: [
        { description: 'Room Rent', amount: 8000, type: 'rent' },
        { description: 'Electricity Charges', amount: 1250, type: 'electricity' },
      ],
    });

    expect(invoice.totalAmount).toBe(9250);
    expect(invoice.status).toBe('sent');
    const payment = await Payment.findOne({ invoiceId: invoice._id, status: 'pending' });
    expect(payment?.amount).toBe(9250);
  });

  it('skips and reports a zero-rent resident in bulk while valid residents still issue', async () => {
    const valid = await seedTenant(8100, 'bulk-valid');
    const zero = await seedTenant(1000, 'bulk-zero');
    await Tenant.updateOne({ _id: zero.tenant._id }, { monthlyRent: 0 });
    const month = '2026-09';

    const result = await generateMonthlyInvoices(month);

    expect(result.generated).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.errors).toBe(0);
    expect(result.skippedDetails).toEqual([
      expect.objectContaining({
        tenantId: String(zero.tenant._id),
        code: 'INVOICE_TOTAL_NOT_POSITIVE',
      }),
    ]);
    expect(await Invoice.countDocuments({ tenantId: valid.tenant._id, month })).toBe(1);
    expect(await Invoice.countDocuments({ tenantId: zero.tenant._id, month })).toBe(0);
  });
});

/**
 * Invoice + payment happy path (finance critical flow).
 *
 * Drives the real generateSingleInvoice service entry (creates invoice + pending
 * payment), then the production updateInvoicePaymentStatus helper after marking
 * the pending payment paid — same status derivation used by offline/verify routes.
 */
import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { Hono } from 'hono';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { generateSingleInvoice } from '../services/invoice.service.js';
import { updateInvoicePaymentStatus } from '../services/payment-status.service.js';
import { getPaymentsMonthSummary } from '../routes/payments.js';
import tenantRoutes from '../routes/tenants.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';

type AnyDoc = Record<string, unknown>;

function buildTenantTestApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/tenants', tenantRoutes);
  app.route('/', api);
  return app;
}

const tenantRouteApp = buildTenantTestApp();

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
    phone: `+9100${'10'}${String(String(Date.now()).slice(-7)).slice(-6).padStart(6, '0')}`,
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
  it('generateSingleInvoice issues a sent invoice with an open payment expectation; full pay marks it paid', async () => {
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
    expect(reloaded!.totalAmount).toBe(rent);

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

  it('tenant invoice list hides unissued drafts while admin can still see them', async () => {
    const { tenant } = await seedActiveTenant(9200);
    const invoice = await Invoice.create({
      invoiceNumber: 'INV-202605-991',
      tenantId: tenant._id,
      month: '2026-05',
      lineItems: [{ description: 'Room Rent', amount: 9200, type: 'rent' }],
      rentAmount: 9200,
      totalAmount: 9200,
      status: 'draft',
      dueDate: new Date('2026-05-05T18:29:59.000Z'),
    });
    expect(invoice.status).toBe('draft');

    const tenantToken = await signAccessToken({ sub: String(tenant.userId), role: 'tenant' });
    const admin = await userCreate({
      name: 'Invoice Admin',
      email: `invoice-admin-${Date.now()}@example.com`,
      phone: `+9100${'11'}${String(String(Date.now()).slice(-7)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'dummyhash',
      role: 'admin',
      isActive: true,
    });
    const adminToken = await signAccessToken({ sub: String(admin._id), role: 'admin' });

    const tenantDraftResponse = await tenantRouteApp.request(
      `/api/v1/tenants/${tenant._id}/invoices`,
      {
        headers: { Authorization: `Bearer ${tenantToken}` },
      },
    );
    expect(tenantDraftResponse.status).toBe(200);
    const tenantDraftJson = (await tenantDraftResponse.json()) as AnyDoc;
    expect(tenantDraftJson.data).toEqual([]);

    const adminDraftResponse = await tenantRouteApp.request(
      `/api/v1/tenants/${tenant._id}/invoices`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
      },
    );
    expect(adminDraftResponse.status).toBe(200);
    const adminDraftJson = (await adminDraftResponse.json()) as AnyDoc;
    expect(
      (adminDraftJson.data as AnyDoc[]).some((row) => String(row._id) === String(invoice._id)),
    ).toBe(true);

    const reloaded = await Invoice.findById(invoice._id);
    reloaded!.status = 'sent';
    await reloaded!.save();

    const tenantSentResponse = await tenantRouteApp.request(
      `/api/v1/tenants/${tenant._id}/invoices`,
      {
        headers: { Authorization: `Bearer ${tenantToken}` },
      },
    );
    expect(tenantSentResponse.status).toBe(200);
    const tenantSentJson = (await tenantSentResponse.json()) as AnyDoc;
    expect(
      (tenantSentJson.data as AnyDoc[]).some((row) => String(row._id) === String(invoice._id)),
    ).toBe(true);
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
    expect(before.expected).toBe(total);
    expect(before.collected).toBe(0);
    expect(before.pending).toBe(total);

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
    expect(after.collected).toBe(total);
    expect(after.expected).toBe(total);
    expect(after.pending).toBe(0);
  });
});

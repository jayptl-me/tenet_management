/**
 * §2.5 money/date residuals (L-90):
 *  - F1-24: residual obligation rows created by electricity distribute and
 *    by draft release are typed from the invoice split (invoicePaymentType),
 *    not hard-coded 'rent'.
 *  - F1-27: the before-move-in refusal derives the move-in month in the
 *    business timezone (monthStringInTZ), never host-local getters.
 *  - F1-31: dues electricity falls through a stored 0 to the line-item sum
 *    (legacy electricity-only-in-lines invoices).
 *  - F1-32: dashboard occupancy month bounds are business-TZ midnights.
 *  - F1-34: voiding against a missing/unknown invoice flags the orphan
 *    obligation in the audit row + error log instead of silently resting
 *    on a confident 0.
 */
import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { AuditLog } from '../models/auditLog.js';
import { signAccessToken } from '../lib/jwt.js';
import { logger } from '../lib/logger.js';
import { makeDateInTZ } from '../lib/dates.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import invoiceRoutes from '../routes/invoices.js';
import electricityRoutes from '../routes/electricity.js';
import tenantRoutes from '../routes/tenants.js';
import paymentRoutes from '../routes/payments.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/invoices', invoiceRoutes);
api.route('/electricity', electricityRoutes);
api.route('/tenants', tenantRoutes);
api.route('/payments', paymentRoutes);
app.route('/', api);

async function req(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<{ status: number; json: Json }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  let json: Json;
  try {
    json = (await res.json()) as Json;
  } catch {
    json = { parseError: true };
  }
  return { status: res.status, json };
}

const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const paymentCreate = Payment.create.bind(Payment) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

let counter = 0;
function stamp(): string {
  counter += 1;
  return `${Date.now()}${counter}`;
}

async function seedAdmin(): Promise<string> {
  const n = stamp();
  const admin = await userCreate({
    name: 'L90 Admin',
    email: `l90-admin-${n}@example.com`,
    phone: `+9100${'10'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'admin',
    isActive: true,
  });
  return signAccessToken({ sub: String(admin._id), role: 'admin' });
}

interface SeededTenant {
  userId: string;
  tenantId: string;
  roomId: string;
  token: string;
}

async function seedTenant(
  label: string,
  moveInDate: Date = new Date('2026-01-01T00:00:00.000Z'),
): Promise<SeededTenant> {
  const n = stamp();
  const floor = await Floor.create({
    floorNumber: 500000 + Math.floor(Math.random() * 400000),
    label: `L90F ${n}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `L${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  const user = await userCreate({
    name: `L90 ${label}`,
    email: `l90-${label}-${n}@example.com`,
    phone: `+9100${'11'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate,
    monthlyRent: 9000,
    isActive: true,
  });
  return {
    userId: String(user._id),
    tenantId: String(tenant._id),
    roomId: String(room._id),
    token: await signAccessToken({ sub: String(user._id), role: 'tenant' }),
  };
}

async function seedInvoice(
  tenantId: string,
  month: string,
  amounts: { rent: number; electricity?: number; other?: number },
  status: 'draft' | 'sent' = 'sent',
): Promise<string> {
  const electricity = amounts.electricity ?? 0;
  const other = amounts.other ?? 0;
  const items: Array<{ description: string; amount: number; type: string }> = [];
  if (amounts.rent > 0)
    items.push({ description: 'Room Rent', amount: amounts.rent, type: 'rent' });
  if (electricity > 0)
    items.push({ description: 'Electricity', amount: electricity, type: 'electricity' });
  if (other > 0) items.push({ description: 'Other', amount: other, type: 'other' });
  if (items.length === 0) items.push({ description: 'Room Rent', amount: 0, type: 'rent' });
  const invoice = await invoiceCreate({
    invoiceNumber: `INV-${month.replace('-', '')}-${stamp().slice(-3)}`,
    tenantId,
    month,
    lineItems: items,
    rentAmount: amounts.rent,
    electricityAmount: electricity,
    otherCharges: other,
    totalAmount: amounts.rent + electricity + other,
    status,
    dueDate: new Date(`${month}-05T00:00:00.000Z`),
  });
  return String(invoice._id);
}

describe('§2.5 residuals (L-90)', () => {
  it('F1-24: electricity distribute residual obligation is typed from the invoice split', async () => {
    const admin = await seedAdmin();
    const tenant = await seedTenant('elec-residual');
    const invoiceId = await seedInvoice(tenant.tenantId, '2026-12', { rent: 0 });
    const bill = await ElectricityBill.create({
      month: '2026-12',
      totalBillAmount: 500,
      roomEntries: [
        {
          roomId: new mongoose.Types.ObjectId(tenant.roomId),
          previousReading: 100,
          currentReading: 120,
          unitsConsumed: 20,
          ratePerUnit: 25,
          amount: 500,
        },
      ],
      status: 'finalized',
    });

    const res = await req('POST', `/api/v1/electricity/${String(bill._id)}/distribute`, {
      token: admin,
      body: {},
    });
    expect(res.status).toBe(200);

    const residual = (await Payment.findOne({
      invoiceId: new mongoose.Types.ObjectId(invoiceId),
      status: 'pending',
    }).lean()) as unknown as AnyDoc | null;
    expect(residual).toBeTruthy();
    expect(residual!.type).toBe('electricity');
  });

  it('F1-24: draft-release obligation is typed from the invoice split (rent control stays rent)', async () => {
    const admin = await seedAdmin();
    const elecTenant = await seedTenant('release-elec');
    const elecDraft = await seedInvoice(
      elecTenant.tenantId,
      '2026-12',
      {
        rent: 0,
        electricity: 5000,
      },
      'draft',
    );

    const releaseElec = await req('PUT', `/api/v1/invoices/${elecDraft}`, {
      token: admin,
      body: { status: 'sent' },
    });
    expect(releaseElec.status).toBe(200);
    const elecRow = (await Payment.findOne({
      invoiceId: new mongoose.Types.ObjectId(elecDraft),
      status: 'pending',
    }).lean()) as unknown as AnyDoc | null;
    expect(elecRow?.type).toBe('electricity');

    const rentTenant = await seedTenant('release-rent');
    const rentDraft = await seedInvoice(rentTenant.tenantId, '2026-12', { rent: 7000 }, 'draft');
    const releaseRent = await req('PUT', `/api/v1/invoices/${rentDraft}`, {
      token: admin,
      body: { status: 'sent' },
    });
    expect(releaseRent.status).toBe(200);
    const rentRow = (await Payment.findOne({
      invoiceId: new mongoose.Types.ObjectId(rentDraft),
      status: 'pending',
    }).lean()) as unknown as AnyDoc | null;
    expect(rentRow?.type).toBe('rent');
  });

  it('F1-27: before-move-in refusal uses the business-TZ move-in month', async () => {
    const admin = await seedAdmin();
    // 2025-12-31T18:30Z is 2026-01-01 00:00 in Asia/Kolkata: IST move-in month
    // is 2026-01 on every host; host-local getters read Dec 2025 under UTC/US.
    const tenant = await seedTenant('movein', new Date('2025-12-31T18:30:00.000Z'));

    const refused = await req('POST', '/api/v1/invoices/generate-single', {
      token: admin,
      body: {
        tenantId: tenant.tenantId,
        month: '2025-12',
        lineItems: [{ description: 'Room Rent', amount: 9000, type: 'rent' }],
      },
    });
    expect(String((refused.json.error as Json)?.message ?? JSON.stringify(refused.json))).toContain(
      'before the resident moved in',
    );
    expect(
      await Invoice.countDocuments({
        tenantId: new mongoose.Types.ObjectId(tenant.tenantId),
        month: '2025-12',
      }),
    ).toBe(0);

    // Positive control: the move-in month itself generates.
    const allowed = await req('POST', '/api/v1/invoices/generate-single', {
      token: admin,
      body: {
        tenantId: tenant.tenantId,
        month: '2026-01',
        lineItems: [{ description: 'Room Rent', amount: 9000, type: 'rent' }],
      },
    });
    expect([200, 201]).toContain(allowed.status);
  });

  it('F1-31: dues electricity falls through a stored 0 to the line-item sum', async () => {
    const tenant = await seedTenant('dues-elec');
    const _id = new mongoose.Types.ObjectId();
    await Invoice.collection.insertOne({
      _id,
      invoiceNumber: `INV-202604-${stamp().slice(-3)}`,
      tenantId: new mongoose.Types.ObjectId(tenant.tenantId),
      month: '2026-04',
      lineItems: [
        { description: 'Room Rent', amount: 7000, type: 'rent' },
        { description: 'Electricity', amount: 2000, type: 'electricity' },
      ],
      rentAmount: 7000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 9000,
      status: 'sent',
      dueDate: new Date('2026-04-05T00:00:00.000Z'),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await req('GET', '/api/v1/tenants/me/dues', { token: tenant.token });
    expect(res.status).toBe(200);
    expect((res.json.data as Json).electricityDues).toBe(2000);
    expect((res.json.data as Json).totalDue).toBe(9000);
  });

  it('F1-32: dashboard month bounds are business-TZ midnights (host-independent)', async () => {
    const dash = (await import('../routes/dashboard.js')) as unknown as {
      monthBounds?: (m: string) => { start: Date; end: Date };
      isTenantActiveInMonth?: (moveIn: unknown, moveOut: unknown, month: string) => boolean;
    };
    expect(typeof dash.monthBounds).toBe('function');
    expect(typeof dash.isTenantActiveInMonth).toBe('function');
    const bounds = dash.monthBounds!('2026-01');
    expect(bounds.start.getTime()).toBe(makeDateInTZ('2026-01-01', '00:00')!.getTime());
    expect(bounds.end.getTime()).toBe(makeDateInTZ('2026-01-31', '23:59:59')!.getTime() + 999);

    // Move-in at 2026-01-01 00:00 IST = 2025-12-31T18:30Z: not active in
    // Dec 2025 under business-TZ bounds on any host.
    const moveIn = new Date('2025-12-31T18:30:00.000Z');
    expect(dash.isTenantActiveInMonth!(moveIn, null, '2025-12')).toBe(false);
    expect(dash.isTenantActiveInMonth!(moveIn, null, '2026-01')).toBe(true);
  });

  it('F1-34: void against a missing invoice flags the orphan obligation (audit + error log)', async () => {
    const admin = await seedAdmin();
    const tenant = await seedTenant('void-orphan');
    const payment = await paymentCreate({
      tenantId: tenant.tenantId,
      invoiceId: new mongoose.Types.ObjectId(),
      amount: 5000,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-12',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      paidAt: new Date('2026-12-06T00:00:00.000Z'),
      utrNumber: 'UTRL90ORPHAN1',
    });
    const paymentId = String(payment._id);

    const seen: string[] = [];
    const spies = (['info', 'warn', 'error'] as const).map((level) =>
      vi.spyOn(logger, level).mockImplementation((...args: unknown[]) => {
        seen.push(JSON.stringify(args));
        return logger;
      }),
    );
    let status = 0;
    try {
      const res = await req('POST', `/api/v1/payments/${paymentId}/void`, {
        token: admin,
        body: { notes: 'duplicate collection' },
      });
      status = res.status;
    } finally {
      for (const spy of spies) spy.mockRestore();
    }

    expect(status).toBe(200);
    const audit = (await AuditLog.findOne({
      resource: 'payment',
      resourceId: paymentId,
      action: 'void',
    }).lean()) as unknown as AnyDoc | null;
    expect(audit).toBeTruthy();
    expect((audit!.details as Json).invoiceBalanceUnknown).toBe(true);
    expect(seen.join('\n')).toContain(paymentId);

    // No confident-zero obligation row was fabricated for the orphan.
    const fabricated = await Payment.countDocuments({
      invoiceId: payment.invoiceId,
      status: 'pending',
      amount: 0,
    });
    expect(fabricated).toBe(0);
  });
});

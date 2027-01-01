/**
 * Feature 1 U2 money truth core (L-87): the 9 Dec money-audit disagreements
 * that remain after L-86.
 *
 *  - D8: UTR verification must recheck the current balance before settling
 *    the submitted amount (both verify endpoints), and a rejection must
 *    quote the balance still due, not the submitted amount.
 *  - D1: the guardian ward summary carries the unknown-balance count and
 *    never reads clear while an unknown invoice is open.
 *  - D5: an unknown invoice total is never coerced to 0 in dues rows.
 *  - D3: month money chunks past the 500-invoice settlement cap and counts
 *    unknown-total invoices instead of silently dropping them.
 *  - D4: the aging report counts unknowns separately instead of parking
 *    them in "current".
 *  - D6: an invoice edit cannot zero a positive invoice total.
 *  - D9: an archived/checked-out tenant's dues are computed and labelled,
 *    never silently zeroed.
 *  - F1-23: the generic payment PUT can neither resurrect a rejected
 *    payment into pending_verification nor rewrite the amount of a payment
 *    awaiting verification.
 */
import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Guardian } from '../models/guardian.js';
import { Notification } from '../models/notification.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import paymentRoutes from '../routes/payments.js';
import invoiceRoutes from '../routes/invoices.js';
import tenantRoutes from '../routes/tenants.js';
import guardianRoutes from '../routes/guardians.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/payments', paymentRoutes);
api.route('/invoices', invoiceRoutes);
api.route('/tenants', tenantRoutes);
api.route('/guardians', guardianRoutes);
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
let invoiceSeq = 0;
function stamp(): string {
  counter += 1;
  return `${Date.now()}${counter}`;
}

async function seedAdmin(): Promise<{ userId: string; token: string }> {
  const n = stamp();
  const admin = await userCreate({
    name: 'U2 Admin',
    email: `u2-admin-${n}@example.com`,
    phone: `+9100${'10'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'admin',
    isActive: true,
  });
  return {
    userId: String(admin._id),
    token: await signAccessToken({ sub: String(admin._id), role: 'admin' }),
  };
}

interface SeededTenant {
  userId: string;
  tenantId: string;
  token: string;
}

async function seedTenant(label: string, isActive = true): Promise<SeededTenant> {
  const n = stamp();
  const floor = await Floor.create({
    floorNumber: 700000 + Math.floor(Math.random() * 200000),
    label: `U2F ${n}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `V${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  const user = await userCreate({
    name: `U2 Resident ${label}`,
    email: `u2-${label}-${n}@example.com`,
    phone: `+9100${'11'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 9000,
    depositPaid: 9000,
    isActive,
  });
  return {
    userId: String(user._id),
    tenantId: String(tenant._id),
    token: await signAccessToken({ sub: String(user._id), role: 'tenant' }),
  };
}

async function seedInvoice(
  tenantId: string,
  month: string,
  total: number,
  status: 'draft' | 'sent' | 'partial' = 'sent',
  dueDate?: Date,
): Promise<{ invoiceId: string; invoiceNumber: string }> {
  const invoiceNumber = `INV-${month.replace('-', '')}-${String((invoiceSeq += 1) % 1000).padStart(3, '0')}`;
  const invoice = await invoiceCreate({
    invoiceNumber,
    tenantId,
    month,
    lineItems: [{ description: 'Room Rent', amount: total, type: 'rent' }],
    rentAmount: total,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: total,
    status,
    dueDate: dueDate ?? new Date(`${month}-05T00:00:00.000Z`),
  });
  return { invoiceId: String(invoice._id), invoiceNumber };
}

/** Legacy invoice with no totalAmount field at all (raw driver, as in prod). */
async function seedUnknownInvoice(
  tenantId: string,
  month: string,
  dueDate: Date = new Date('2026-04-05T00:00:00.000Z'),
): Promise<string> {
  const _id = new mongoose.Types.ObjectId();
  await Invoice.collection.insertOne({
    _id,
    invoiceNumber: `INV-${month.replace('-', '')}-${String((invoiceSeq += 1) % 1000).padStart(3, '0')}`,
    tenantId: new mongoose.Types.ObjectId(tenantId),
    month,
    lineItems: [],
    rentAmount: 0,
    electricityAmount: 0,
    otherCharges: 0,
    status: 'sent',
    dueDate,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return String(_id);
}

async function seedPaid(
  tenantId: string,
  invoiceId: string,
  amount: number,
  month: string,
): Promise<string> {
  const payment = await paymentCreate({
    tenantId,
    invoiceId,
    amount,
    type: 'rent',
    method: 'cash',
    status: 'paid',
    month,
    dueDate: new Date(`${month}-05T00:00:00.000Z`),
    paidAt: new Date('2026-06-01T00:00:00.000Z'),
  });
  return String(payment._id);
}

async function notificationsFor(userId: string): Promise<AnyDoc[]> {
  const docs = await Notification.find({ recipientUserIds: userId }).sort({ createdAt: -1 }).lean();
  return docs as unknown as AnyDoc[];
}

async function submitUtr(
  resident: SeededTenant,
  invoiceId: string,
  utrNumber: string,
): Promise<{ status: number; paymentId: string }> {
  const res = await req('POST', '/api/v1/payments/submit-utr', {
    token: resident.token,
    body: { invoiceId, utrNumber },
  });
  const data = res.json.data as Json;
  return { status: res.status, paymentId: String(data._id ?? data.id ?? '') };
}

describe('Feature 1 U2 money truth core (L-87)', () => {
  it('D8: approving a UTR after the office already collected refuses with 409 and settles nothing twice', async () => {
    const admin = await seedAdmin();
    const resident = await seedTenant('d8-double');
    const { invoiceId } = await seedInvoice(resident.tenantId, '2026-12', 9000);

    const submitted = await submitUtr(resident, invoiceId, 'UTRD8DOUBLE01');
    expect(submitted.status).toBe(201);

    // The office collects the same bill in cash while the UTR is pending.
    await seedPaid(resident.tenantId, invoiceId, 9000, '2026-12');

    const res = await req('POST', `/api/v1/payments/verify-utr/${submitted.paymentId}`, {
      token: admin.token,
      body: { status: 'paid' },
    });
    expect(res.status).toBe(409);
    expect((res.json.error as Json).code).toBe('PAYMENT_BALANCE_CONFLICT');

    // Nothing settled twice: the UTR row is untouched, still awaiting a decision.
    const row = (await Payment.findById(submitted.paymentId).lean()) as unknown as AnyDoc;
    expect(row.status).toBe('pending_verification');
  });

  it('D8: the second verify endpoint rechecks too, and a clean approval still settles', async () => {
    const admin = await seedAdmin();
    const resident = await seedTenant('d8-second');
    const { invoiceId } = await seedInvoice(resident.tenantId, '2026-12', 9000);
    const submitted = await submitUtr(resident, invoiceId, 'UTRD8SECOND1');
    expect(submitted.status).toBe(201);
    // Partial move: 6000 of 9000 collected offline, submitted amount is 9000.
    await seedPaid(resident.tenantId, invoiceId, 6000, '2026-12');

    const res = await req('POST', `/api/v1/payments/${submitted.paymentId}/verify`, {
      token: admin.token,
      body: { approved: true },
    });
    expect(res.status).toBe(409);
    expect((res.json.error as Json).code).toBe('PAYMENT_BALANCE_CONFLICT');

    // Positive control: no intervening collection -> approval settles as before.
    const clean = await seedTenant('d8-clean');
    const cleanInvoice = await seedInvoice(clean.tenantId, '2026-12', 9000);
    const cleanSubmit = await submitUtr(clean, cleanInvoice.invoiceId, 'UTRD8CLEAN01');
    expect(cleanSubmit.status).toBe(201);
    const ok = await req('POST', `/api/v1/payments/verify-utr/${cleanSubmit.paymentId}`, {
      token: admin.token,
      body: { status: 'paid' },
    });
    expect(ok.status).toBe(200);
    const row = (await Payment.findById(cleanSubmit.paymentId).lean()) as unknown as AnyDoc;
    expect(row.status).toBe('paid');
  });

  it('D8: rejection quotes the balance still due after an intervening collection', async () => {
    const admin = await seedAdmin();
    const resident = await seedTenant('d8-reject');
    const { invoiceId } = await seedInvoice(resident.tenantId, '2026-12', 9000);
    const submitted = await submitUtr(resident, invoiceId, 'UTRD8REJECT1');
    expect(submitted.status).toBe(201);
    await seedPaid(resident.tenantId, invoiceId, 6000, '2026-12');

    const res = await req('POST', `/api/v1/payments/verify-utr/${submitted.paymentId}`, {
      token: admin.token,
      body: { status: 'rejected' },
    });
    expect(res.status).toBe(200);

    const mine = await notificationsFor(resident.userId);
    const rejection = mine.find((n) => n.title === 'Payment not verified');
    expect(rejection).toBeTruthy();
    const body = String(rejection!.body);
    // 3000 remains due; the copy must say that number, not the submitted 9000.
    expect(body).toContain('still due is ₹3,000');
  });

  it('D8: approving against an unknown-total invoice conflicts instead of settling blind', async () => {
    const admin = await seedAdmin();
    const resident = await seedTenant('d8-unknown');
    const invoiceId = await seedUnknownInvoice(resident.tenantId, '2026-12');
    const pending = await paymentCreate({
      tenantId: resident.tenantId,
      invoiceId,
      amount: 5000,
      type: 'rent',
      method: 'upi',
      status: 'pending_verification',
      month: '2026-12',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      utrNumber: 'UTRD8UNKNOWN1',
    });

    const res = await req('POST', `/api/v1/payments/verify-utr/${String(pending._id)}`, {
      token: admin.token,
      body: { status: 'paid' },
    });
    expect(res.status).toBe(409);
    expect((res.json.error as Json).code).toBe('PAYMENT_BALANCE_CONFLICT');
  });

  it('D1: guardian ward summary counts unknown invoices and never reads clear for them', async () => {
    const ward = await seedTenant('d1-ward');
    // U3: dues must be shared (full) for the ward summary to carry money —
    // the grandfathered state this pre-U3 fixture intends.
    await Tenant.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(ward.tenantId) },
      { $set: { 'privacy.guardianDuesSharing': 'full' } },
    );
    const n = stamp();
    const guardianUser = await userCreate({
      name: 'U2 Guardian',
      email: `u2-guardian-${n}@example.com`,
      phone: `+9100${'12'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'x',
      role: 'guardian',
      isActive: true,
    });
    const guardian = await Guardian.create({
      userId: guardianUser._id,
      tenantId: new mongoose.Types.ObjectId(ward.tenantId),
      name: 'U2 Guardian',
      phone: guardianUser.phone,
      email: guardianUser.email,
      relation: 'father',
      isActive: true,
    });
    const guardianToken = await signAccessToken({
      sub: String(guardianUser._id),
      role: 'guardian',
      guardianId: String(guardian._id),
      email: guardianUser.email,
    });

    await seedUnknownInvoice(ward.tenantId, '2026-04');

    const res = await req('GET', '/api/v1/guardians/me/ward', { token: guardianToken });
    expect(res.status).toBe(200);
    const summary = (res.json.data as Json).duesSummary as Json;
    expect(summary.unknownBalanceInvoices).toBe(1);
    expect(summary.isClear).toBe(false);
    expect(summary.totalDue).toBe(0);

    // Positive control: a known open invoice counts in totalDue, unknown stays 0.
    await seedInvoice(ward.tenantId, '2026-05', 9000, 'sent');
    const after = await req('GET', '/api/v1/guardians/me/ward', { token: guardianToken });
    const summaryAfter = (after.json.data as Json).duesSummary as Json;
    expect(summaryAfter.totalDue).toBe(9000);
    expect(summaryAfter.unknownBalanceInvoices).toBe(1);
    expect(summaryAfter.isClear).toBe(false);
  });

  it('D5: dues rows carry a null total for unknown invoices, never 0', async () => {
    const resident = await seedTenant('d5-null');
    const unknownId = await seedUnknownInvoice(resident.tenantId, '2026-04');

    const res = await req('GET', '/api/v1/tenants/me/dues', { token: resident.token });
    expect(res.status).toBe(200);
    const rows = (res.json.data as Json).unpaidInvoices as Json[];
    const unknown = rows.find((row) => String(row._id) === unknownId);
    expect(unknown).toBeTruthy();
    expect(unknown!.totalAmount).toBeNull();
    expect(unknown!.remaining).toBeNull();
    expect((res.json.data as Json).unknownBalanceInvoices).toBe(1);
  });

  it('D3: month money counts unknown-total invoices instead of dropping them', async () => {
    const admin = await seedAdmin();
    const resident = await seedTenant('d3-month');
    await seedInvoice(resident.tenantId, '2026-06', 9000, 'sent');
    // A second tenant's unknown invoice in the same month (one invoice per
    // tenant per month is a unique index); month money aggregates by month.
    await seedUnknownInvoice(new mongoose.Types.ObjectId().toHexString(), '2026-06');

    const res = await req('GET', '/api/v1/payments/summary?month=2026-06', { token: admin.token });
    expect(res.status).toBe(200);
    const data = res.json.data as Json;
    expect(data.expected).toBe(9000);
    expect(data.pending).toBe(9000);
    expect(data.unknownInvoices).toBe(1);
  });

  it('D3: month money chunks past the 500-invoice settlement cap', async () => {
    const admin = await seedAdmin();
    // 501 billable invoices in one month (distinct tenants: the
    // tenantId+month unique index allows one invoice per tenant per month).
    const docs = Array.from({ length: 501 }, (_, i) => ({
      _id: new mongoose.Types.ObjectId(),
      invoiceNumber: `INV-202605-${String(i + 1).padStart(3, '0')}`,
      tenantId: new mongoose.Types.ObjectId(),
      month: '2026-05',
      lineItems: [{ description: 'Room Rent', amount: 100, type: 'rent' }],
      rentAmount: 100,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 100,
      status: 'sent',
      dueDate: new Date('2026-05-05T00:00:00.000Z'),
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    await Invoice.collection.insertMany(docs);

    const res = await req('GET', '/api/v1/payments/summary?month=2026-05', { token: admin.token });
    expect(res.status).toBe(200);
    const data = res.json.data as Json;
    // 501 × ₹100: the 501st invoice must not vanish past the settlement cap.
    expect(data.expected).toBe(50100);
    expect(data.pending).toBe(50100);
    expect(data.unknownInvoices).toBe(0);
  });

  it('D4: aging counts unknown invoices separately, never in "current"', async () => {
    const admin = await seedAdmin();
    const resident = await seedTenant('d4-aging');
    const future = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    await seedInvoice(resident.tenantId, '2099-01', 9000, 'sent', future);
    await seedUnknownInvoice(resident.tenantId, '2026-01', new Date('2026-01-05T00:00:00.000Z'));

    const res = await req('GET', '/api/v1/invoices/aging', { token: admin.token });
    expect(res.status).toBe(200);
    const data = res.json.data as Json;
    expect(data.unknownInvoices).toBe(1);
    const buckets = data.buckets as Json;
    expect((buckets.current as Json).count).toBe(1);
    expect((buckets.current as Json).amount).toBe(9000);
  });

  it('D6: an edit cannot zero a positive invoice total; ordinary edits still work', async () => {
    const admin = await seedAdmin();
    const resident = await seedTenant('d6-zero');
    const { invoiceId } = await seedInvoice(resident.tenantId, '2026-12', 9000, 'sent');

    const zeroed = await req('PUT', `/api/v1/invoices/${invoiceId}`, {
      token: admin.token,
      body: { rentAmount: 0 },
    });
    expect(zeroed.status).toBe(400);
    // badRequest surfaces VALIDATION_ERROR with the message (the same shape
    // as every other guard in this handler); the refusal itself is the point.
    expect(String((zeroed.json.error as Json).message)).toContain('must charge something');
    const unchanged = (await Invoice.findById(invoiceId).lean()) as unknown as AnyDoc;
    expect(unchanged.totalAmount).toBe(9000);

    const linesZeroed = await req('PUT', `/api/v1/invoices/${invoiceId}`, {
      token: admin.token,
      body: { lineItems: [{ description: 'Room Rent', amount: 0, type: 'rent' }] },
    });
    expect(linesZeroed.status).toBe(400);

    // Positive control: an ordinary amount edit still lands.
    const edited = await req('PUT', `/api/v1/invoices/${invoiceId}`, {
      token: admin.token,
      body: { rentAmount: 8000 },
    });
    expect(edited.status).toBe(200);
  });

  it('D6: a legacy zero-total invoice can still receive non-amount edits', async () => {
    const admin = await seedAdmin();
    const resident = await seedTenant('d6-legacy');
    const legacy = await seedInvoice(resident.tenantId, '2026-12', 0, 'sent');

    const res = await req('PUT', `/api/v1/invoices/${legacy.invoiceId}`, {
      token: admin.token,
      body: { dueDate: '2027-01-05T00:00:00.000Z' },
    });
    expect(res.status).toBe(200);
  });

  it('D9: an inactive tenant with open dues reads them labelled, never zeroed', async () => {
    const admin = await seedAdmin();
    const archived = await seedTenant('d9-archived', false);
    await seedInvoice(archived.tenantId, '2026-12', 9000, 'sent');

    const res = await req('GET', `/api/v1/tenants/${archived.tenantId}/dues`, {
      token: admin.token,
    });
    expect(res.status).toBe(200);
    const data = res.json.data as Json;
    expect(data.checkedOut).toBe(true);
    expect(data.totalDue).toBe(9000);
    expect((data.unpaidInvoices as Json[]).length).toBe(1);

    // Positive control: an inactive tenant settled in full still reads zero.
    const settled = await seedTenant('d9-settled', false);
    const settledInvoice = await seedInvoice(settled.tenantId, '2026-12', 9000, 'sent');
    await seedPaid(settled.tenantId, settledInvoice.invoiceId, 9000, '2026-12');
    const settledRes = await req('GET', `/api/v1/tenants/${settled.tenantId}/dues`, {
      token: admin.token,
    });
    expect((settledRes.json.data as Json).totalDue).toBe(0);
    expect((settledRes.json.data as Json).checkedOut).toBe(true);
  });

  it('F1-23: generic PUT cannot resurrect pending_verification or rewrite a pending amount', async () => {
    const admin = await seedAdmin();
    const resident = await seedTenant('f123');
    const { invoiceId } = await seedInvoice(resident.tenantId, '2026-12', 9000);

    const rejected = await paymentCreate({
      tenantId: resident.tenantId,
      invoiceId,
      amount: 9000,
      type: 'rent',
      method: 'upi',
      status: 'rejected',
      month: '2026-12',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      utrNumber: 'UTRF123REJ001',
    });
    const resurrect = await req('PUT', `/api/v1/payments/${String(rejected._id)}`, {
      token: admin.token,
      body: { status: 'pending_verification' },
    });
    expect(resurrect.status).toBe(400);
    const rejectedRow = (await Payment.findById(rejected._id).lean()) as unknown as AnyDoc;
    expect(rejectedRow.status).toBe('rejected');

    const pending = await paymentCreate({
      tenantId: resident.tenantId,
      invoiceId,
      amount: 9000,
      type: 'rent',
      method: 'upi',
      status: 'pending_verification',
      month: '2026-12',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      utrNumber: 'UTRF123PEN001',
    });
    const rewrite = await req('PUT', `/api/v1/payments/${String(pending._id)}`, {
      token: admin.token,
      body: { amount: 1 },
    });
    expect(rewrite.status).toBe(422);
    const pendingRow = (await Payment.findById(pending._id).lean()) as unknown as AnyDoc;
    expect(pendingRow.amount).toBe(9000);

    // Controls: notes-only edit on a pending row works, and the payment then
    // approves at its original amount through the verify flow.
    const notes = await req('PUT', `/api/v1/payments/${String(pending._id)}`, {
      token: admin.token,
      body: { notes: 'checked with bank' },
    });
    expect(notes.status).toBe(200);
    const approve = await req('POST', `/api/v1/payments/verify-utr/${String(pending._id)}`, {
      token: admin.token,
      body: { status: 'paid' },
    });
    expect(approve.status).toBe(200);
  });
});

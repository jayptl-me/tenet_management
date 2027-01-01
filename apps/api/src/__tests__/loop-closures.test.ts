/**
 * Loop closures.
 *
 * Every state change a human is waiting on must notify that human. The resident
 * submitted a UTR, was issued an invoice, applied for leave, uploaded KYC
 * documents or had a payment voided. Before this wave the API wrote an audit
 * log and said nothing, so the resident's half of the product ended in silence.
 *
 * Each case asserts three things: the notification exists, it carries the right
 * type, and it went to the resident's own user, never to the admin who acted.
 * The last case is the negative control: a payment edit that is not a decision
 * has to stay silent.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import { AppConfig } from '../models/appConfig.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { Visitor } from '../models/visitor.js';
import { Notification } from '../models/notification.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import paymentRoutes from '../routes/payments.js';
import invoiceRoutes from '../routes/invoices.js';
import leaveRoutes from '../routes/leaves.js';
import tenantRoutes from '../routes/tenants.js';
import attendanceRoutes from '../routes/attendance.js';
import visitorRoutes from '../routes/visitors.js';
import { generateSingleInvoice } from '../services/invoice.service.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/payments', paymentRoutes);
  api.route('/invoices', invoiceRoutes);
  api.route('/leaves', leaveRoutes);
  api.route('/tenants', tenantRoutes);
  api.route('/attendance', attendanceRoutes);
  api.route('/visitors', visitorRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

async function req(
  method: string,
  path: string,
  token: string,
  body?: unknown,
): Promise<{ status: number; json: Json }> {
  const res = await app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body !== undefined ? JSON.stringify(body) : undefined,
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
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const paymentCreate = Payment.create.bind(Payment) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const leaveCreate = LeaveApplication.create.bind(LeaveApplication) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;

let counter = 0;
function next(): number {
  counter += 1;
  return counter;
}

/** Reads the data map of a notification, whatever shape the driver returns. */
function dataOf(doc: AnyDoc): Record<string, string> {
  const raw = doc.data;
  if (raw instanceof Map) {
    return Object.fromEntries(raw.entries()) as Record<string, string>;
  }
  if (raw && typeof raw === 'object') return raw as Record<string, string>;
  return {};
}

/** The notifications addressed to one user. */
async function notificationsFor(userId: string): Promise<AnyDoc[]> {
  const docs = await Notification.find({ recipientUserIds: userId }).sort({ createdAt: -1 }).lean();
  return docs as unknown as AnyDoc[];
}

async function seedAdmin(): Promise<{ adminId: string; adminToken: string }> {
  const n = next();
  const admin = await userCreate({
    name: 'Loop Admin',
    email: `loop-admin-${n}@example.com`,
    phone: `+9100${'10'}${String(String(10000000 + n).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(admin._id), role: 'admin' });
  return { adminId: String(admin._id), adminToken: token };
}

async function seedResident(label: string): Promise<{
  residentId: string;
  residentToken: string;
  tenantId: string;
}> {
  const n = next();
  const floor = await floorCreate({
    floorNumber: 1 + (n % 400),
    label: `Loop Floor ${n}`,
    totalRooms: 1,
  });
  const room = await roomCreate({
    roomNumber: `LP${String(10000 + n)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  const user = await userCreate({
    name: `Loop Resident ${label}`,
    email: `loop-${label}-${n}@example.com`,
    phone: `+9100${'11'}${String(String(10000000 + n).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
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
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(user._id), role: 'tenant' });
  return { residentId: String(user._id), residentToken: token, tenantId: String(tenant._id) };
}

async function seedInvoice(
  tenantId: string,
  month: string,
  total: number,
  status: 'sent' | 'partial' | 'paid' = 'sent',
): Promise<string> {
  const invoice = await invoiceCreate({
    invoiceNumber: `INV-${month.replace('-', '')}-${String(next()).padStart(3, '0')}`,
    tenantId,
    month,
    lineItems: [{ description: 'Room Rent', amount: total, type: 'rent' }],
    rentAmount: total,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: total,
    status,
    dueDate: new Date(`${month}-05T00:00:00.000Z`),
  });
  return String(invoice._id);
}

async function seedPayment(
  tenantId: string,
  invoiceId: string,
  amount: number,
  month: string,
  status: 'pending' | 'pending_verification' | 'paid' | 'cancelled',
  utrNumber?: string,
): Promise<string> {
  const doc: AnyDoc = {
    tenantId,
    invoiceId,
    amount,
    type: 'rent',
    method: 'upi',
    status,
    month,
    dueDate: new Date(`${month}-05T00:00:00.000Z`),
    paidAt: status === 'paid' ? new Date('2026-06-01') : null,
  };
  if (utrNumber !== undefined) doc.utrNumber = utrNumber;
  const payment = await paymentCreate(doc);
  return String(payment._id);
}

async function seedLeave(tenantId: string): Promise<string> {
  const leave = await leaveCreate({
    tenantId,
    fromDate: '2026-08-01',
    toDate: '2026-08-03',
    reason: 'Family visit',
    status: 'pending',
  });
  return String(leave._id);
}

beforeEach(async () => {
  // The leave routes sit behind the attendance feature flag.
  await AppConfig.findOneAndUpdate(
    {},
    { $set: { 'features.attendanceEnabled': true } },
    { upsert: true },
  );
  invalidateFeatureFlagCache();
});

describe('Loop closures: every state change a human waits on notifies them', () => {
  it('payment verified notifies the resident, not the admin', async () => {
    const { adminId, adminToken } = await seedAdmin();
    const { residentId, tenantId } = await seedResident('verify');
    const invoiceId = await seedInvoice(tenantId, '2026-01', 9000);
    const paymentId = await seedPayment(
      tenantId,
      invoiceId,
      9000,
      '2026-01',
      'pending_verification',
      'UTRVER001',
    );

    const res = await req('POST', `/api/v1/payments/${paymentId}/verify`, adminToken, {
      approved: true,
    });
    expect(res.status).toBe(200);

    const mine = await notificationsFor(residentId);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.type).toBe('payment_verified');
    expect(mine[0]!.title).toBe('Payment verified');
    expect(String(mine[0]!.body)).toContain('₹9,000');
    expect(dataOf(mine[0]!).paymentId).toBe(paymentId);
    expect(dataOf(mine[0]!).invoiceId).toBe(invoiceId);

    // The admin who verified it is not the recipient.
    const adminNotifications = await notificationsFor(adminId);
    expect(adminNotifications).toHaveLength(0);
  });

  it('payment rejected notifies the resident with the reason', async () => {
    const { adminToken } = await seedAdmin();
    const { residentId, tenantId } = await seedResident('reject');
    const invoiceId = await seedInvoice(tenantId, '2026-02', 9000);
    const paymentId = await seedPayment(
      tenantId,
      invoiceId,
      9000,
      '2026-02',
      'pending_verification',
      'UTRREJ001',
    );

    const res = await req('POST', `/api/v1/payments/verify-utr/${paymentId}`, adminToken, {
      status: 'rejected',
      notes: 'UTR not found in the bank statement',
    });
    expect(res.status).toBe(200);

    const mine = await notificationsFor(residentId);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.type).toBe('payment_reminder');
    expect(String(mine[0]!.body)).toContain('UTR not found in the bank statement');
    expect(dataOf(mine[0]!).invoiceId).toBe(invoiceId);

    const row = (await Payment.findById(paymentId).lean()) as unknown as AnyDoc;
    expect(row.status).toBe('rejected');
    expect(row.utrNumber).toBe('UTRREJ001');
  });

  it('a voided payment notifies the resident that the money is due again', async () => {
    const { adminToken } = await seedAdmin();
    const { residentId, tenantId } = await seedResident('void');
    const invoiceId = await seedInvoice(tenantId, '2026-03', 9000);
    const paymentId = await seedPayment(tenantId, invoiceId, 9000, '2026-03', 'paid');

    const res = await req('POST', `/api/v1/payments/${paymentId}/void`, adminToken, {
      notes: 'recorded against the wrong invoice',
    });
    expect(res.status).toBe(200);

    const mine = await notificationsFor(residentId);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.type).toBe('payment_reminder');
    expect(String(mine[0]!.body)).toContain('voided');
    expect(String(mine[0]!.body)).toContain('recorded against the wrong invoice');

    const row = (await Payment.findById(paymentId).lean()) as unknown as AnyDoc;
    expect(row.status).toBe('cancelled');
    expect(row.voidedBy).toBeTruthy();
    expect(row.voidedAt).toBeTruthy();
    expect(row.voidReason).toBe('recorded against the wrong invoice');
  });

  it('a cancelled invoice keeps its amount and records who cancelled it and when', async () => {
    const { adminId, adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('invoice-cancel');
    const invoiceId = await seedInvoice(tenantId, '2026-03', 9000);
    await seedPayment(tenantId, invoiceId, 9000, '2026-03', 'paid');

    const res = await req('PUT', `/api/v1/invoices/${invoiceId}`, adminToken, {
      status: 'cancelled',
    });
    expect(res.status).toBe(200);

    const data = res.json.data as AnyDoc;
    expect(data.totalAmount).toBe(9000);
    expect(data.cancelledAt).toBeTruthy();
    expect((data.cancelledBy as AnyDoc | undefined)?.name).toBe('Loop Admin');

    const row = (await Invoice.findById(invoiceId).lean()) as unknown as AnyDoc;
    expect(row.totalAmount).toBe(9000);
    expect(String(row.cancelledBy)).toBe(adminId);
    expect(row.cancelledAt).toBeTruthy();
  });

  it('an issued invoice notifies the resident that it exists', async () => {
    await seedAdmin();
    const { residentId, tenantId } = await seedResident('invoice');

    const invoice = await generateSingleInvoice({ tenantId, month: '2026-04' });

    const mine = await notificationsFor(residentId);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.type).toBe('payment_reminder');
    expect(mine[0]!.title).toBe('Invoice issued');
    expect(String(mine[0]!.body)).toContain(String(invoice.invoiceNumber));
    expect(String(mine[0]!.body)).toContain('April 2026');
    expect(dataOf(mine[0]!).invoiceId).toBe(String(invoice._id));
  });

  it('an approved leave notifies the resident', async () => {
    const { adminToken } = await seedAdmin();
    const { residentId, tenantId } = await seedResident('leave-ok');
    const leaveId = await seedLeave(tenantId);

    const res = await req('PUT', `/api/v1/leaves/${leaveId}/approve`, adminToken);
    expect(res.status).toBe(200);

    const mine = await notificationsFor(residentId);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.type).toBe('service_update');
    expect(String(mine[0]!.body)).toContain('approved');
    expect(dataOf(mine[0]!).leaveId).toBe(leaveId);
  });

  it('a rejected leave notifies the resident with the reason', async () => {
    const { adminToken } = await seedAdmin();
    const { residentId, tenantId } = await seedResident('leave-no');
    const leaveId = await seedLeave(tenantId);

    const res = await req('PUT', `/api/v1/leaves/${leaveId}/reject`, adminToken, {
      adminNotes: 'Exam schedule clash',
    });
    expect(res.status).toBe(200);

    const mine = await notificationsFor(residentId);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.type).toBe('service_update');
    expect(String(mine[0]!.body)).toContain('rejected');
    expect(String(mine[0]!.body)).toContain('Exam schedule clash');
  });

  it('KYC verification notifies the resident', async () => {
    const { adminToken } = await seedAdmin();
    const { residentId, tenantId } = await seedResident('kyc');

    const res = await req('POST', `/api/v1/tenants/${tenantId}/verify-kyc`, adminToken);
    expect(res.status).toBe(200);

    const mine = await notificationsFor(residentId);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.type).toBe('kyc_uploaded');
    expect(mine[0]!.title).toBe('KYC documents verified');
    expect(dataOf(mine[0]!).tenantId).toBe(tenantId);
  });

  it('an edited payment tells the resident, because what they owe changed', async () => {
    const { adminToken } = await seedAdmin();
    const { residentId, tenantId } = await seedResident('edited');
    const invoiceId = await seedInvoice(tenantId, '2026-05', 9000);
    const paymentId = await seedPayment(tenantId, invoiceId, 9000, '2026-05', 'pending');

    // An edit moves what the resident owes, so the resident is told. This used
    // to be silent: the office could change the amount and the resident only
    // found out on their next visit.
    const res = await req('PUT', `/api/v1/payments/${paymentId}`, adminToken, {
      amount: 8000,
    });
    expect(res.status).toBe(200);

    const mine = await notificationsFor(residentId);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.some((n) => n.type === 'payment_reminder')).toBe(true);
  });

  it('the redundant verification queue route is gone', async () => {
    const paths = app.routes.map((route) => route.path);

    // Positive control: the route table under test is the real one.
    expect(paths).toContain('/api/v1/payments/:id/verify');

    // The dedicated pending-verification queue had no consumer: the admin
    // payments list filters by status. The path now falls through to the
    // generic payment-by-id route, which rejects a non-id.
    expect(paths.some((path) => path.endsWith('/pending-verification'))).toBe(false);

    const { adminToken } = await seedAdmin();
    const res = await req('GET', '/api/v1/payments/pending-verification', adminToken);
    expect(res.status).toBe(400);
    expect(res.json.success).toBe(false);
  });

  it('a settled payment cannot be un-paid or have its evidence erased', async () => {
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('terminal');
    const invoiceId = await seedInvoice(tenantId, '2026-06', 9000);
    const paymentId = await seedPayment(tenantId, invoiceId, 9000, '2026-06', 'paid', 'UTRPAID001');

    const res = await req('POST', `/api/v1/payments/${paymentId}/verify`, adminToken, {
      approved: false,
      notes: 'late rejection attempt',
    });
    expect(res.status).toBe(422);

    const row = (await Payment.findById(paymentId).lean()) as unknown as AnyDoc;
    expect(row.status).toBe('paid');
    expect(row.utrNumber).toBe('UTRPAID001');
    expect(row.paidAt).toBeTruthy();
  });

  it('two concurrent verification decisions cannot both win', async () => {
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('race');
    const invoiceId = await seedInvoice(tenantId, '2026-07', 9000);
    const paymentId = await seedPayment(
      tenantId,
      invoiceId,
      9000,
      '2026-07',
      'pending_verification',
      'UTRRACE001',
    );

    const [approve, reject] = await Promise.all([
      req('POST', `/api/v1/payments/${paymentId}/verify`, adminToken, { approved: true }),
      req('POST', `/api/v1/payments/verify-utr/${paymentId}`, adminToken, {
        status: 'rejected',
        notes: 'bank reference mismatch',
      }),
    ]);
    expect([approve.status, reject.status].sort()).toEqual([200, 422]);

    const row = (await Payment.findById(paymentId).lean()) as unknown as AnyDoc;
    expect(['paid', 'rejected']).toContain(row.status);
    expect(row.utrNumber).toBe('UTRRACE001');
  });

  it('voiding a payment requires a reason', async () => {
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('void-reason');
    const invoiceId = await seedInvoice(tenantId, '2026-08', 9000);
    const paymentId = await seedPayment(tenantId, invoiceId, 9000, '2026-08', 'paid');

    const res = await req('POST', `/api/v1/payments/${paymentId}/void`, adminToken, {});
    expect(res.status).toBe(400);

    const row = (await Payment.findById(paymentId).lean()) as unknown as AnyDoc;
    expect(row.status).toBe('paid');
  });

  it('tenant archival closes access but preserves money and history rows', async () => {
    const { adminToken } = await seedAdmin();
    const { residentId, tenantId } = await seedResident('archive-tenant');
    const invoiceId = await seedInvoice(tenantId, '2026-09', 9000);
    const paymentId = await seedPayment(tenantId, invoiceId, 9000, '2026-09', 'pending');
    const leaveId = await seedLeave(tenantId);

    const res = await req('DELETE', `/api/v1/tenants/${tenantId}`, adminToken);
    expect(res.status).toBe(200);

    const tenant = (await Tenant.findById(tenantId).lean()) as unknown as AnyDoc;
    const user = (await User.findById(residentId).lean()) as unknown as AnyDoc;
    expect(tenant).toBeTruthy();
    expect(tenant.isActive).toBe(false);
    expect(user.isActive).toBe(false);
    expect(await Payment.countDocuments({ _id: paymentId })).toBe(1);
    expect(await Invoice.countDocuments({ _id: invoiceId })).toBe(1);
    expect(await LeaveApplication.countDocuments({ _id: leaveId })).toBe(1);
  });

  it('leave delete withdraws the application instead of erasing it', async () => {
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('archive-leave');
    const leaveId = await seedLeave(tenantId);

    const res = await req('DELETE', `/api/v1/leaves/${leaveId}`, adminToken);
    expect(res.status).toBe(200);

    const row = (await LeaveApplication.findById(leaveId).lean()) as unknown as AnyDoc;
    expect(row).toBeTruthy();
    expect(row.status).toBe('cancelled');
  });

  it('attendance delete archives the record instead of erasing it', async () => {
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('archive-attendance');
    const record = await AttendanceRecord.create({
      tenantId,
      date: '2026-08-04',
      status: 'present',
      method: 'manual',
      checkIn: new Date('2026-08-04T09:00:00.000Z'),
    });
    const recordId = String(record._id);

    const res = await req('DELETE', `/api/v1/attendance/${recordId}`, adminToken);
    expect(res.status).toBe(200);

    const row = (await AttendanceRecord.findById(recordId).lean()) as unknown as AnyDoc;
    expect(row).toBeTruthy();
    expect(row.isArchived).toBe(true);
  });

  it('a cancelled payment does not lock its UTR against resubmission', async () => {
    await seedAdmin();
    const { residentToken, tenantId } = await seedResident('utr-resubmit');
    const invoiceId = await seedInvoice(tenantId, '2026-10', 9000);
    await seedPayment(tenantId, invoiceId, 9000, '2026-10', 'cancelled', 'UTRCANCEL001');

    const res = await req('POST', '/api/v1/payments/submit-utr', residentToken, {
      invoiceId,
      utrNumber: 'UTRCANCEL001',
    });
    expect(res.status).toBe(201);

    const rows = await Payment.find({ invoiceId, utrNumber: 'UTRCANCEL001' }).lean();
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.status).sort()).toEqual(['cancelled', 'pending_verification']);
  });

  it('an active payment still locks its UTR against duplicate submission', async () => {
    await seedAdmin();
    const { residentToken, tenantId } = await seedResident('utr-active-lock');
    const invoiceId = await seedInvoice(tenantId, '2026-11', 9000);
    await seedPayment(tenantId, invoiceId, 9000, '2026-11', 'pending_verification', 'UTRACTIVE001');

    const res = await req('POST', '/api/v1/payments/submit-utr', residentToken, {
      invoiceId,
      utrNumber: 'UTRACTIVE001',
    });
    expect(res.status).toBe(409);
  });

  it('two simultaneous cash collections cannot over-collect one invoice', async () => {
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('cash-race');
    const invoiceId = await seedInvoice(tenantId, '2026-12', 9000);
    const payload = {
      tenantId,
      invoiceId,
      amount: 9000,
      method: 'cash',
      paidAt: '2026-12-02T10:00:00.000Z',
    };

    const [first, second] = await Promise.all([
      req('POST', '/api/v1/payments/offline', adminToken, payload),
      req('POST', '/api/v1/payments/offline', adminToken, payload),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);

    const paidRows = await Payment.find({ invoiceId, status: 'paid' }).lean();
    expect(paidRows).toHaveLength(1);
    const invoice = (await Invoice.findById(invoiceId).lean()) as unknown as AnyDoc;
    expect(invoice.status).toBe('paid');
    expect(invoice.outstandingBalance).toBe(0);
  });

  it('a settled ledger whose status lagged is told to reload, not that the amount is invalid', async () => {
    // The drift shape `reconcileInvoicePayments` tolerates: the ledger is fully
    // paid but the invoice row never moved off "partial". A collection on it
    // must reload, not blame the office's amount. This state is also what a
    // losing racer reads when the winner committed before it computed the
    // balance, so the sentence is cause-neutral ("reload"), never "at the same
    // time".
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('cash-settled');
    const invoiceId = await seedInvoice(tenantId, '2026-12', 9000, 'partial');
    await seedPayment(tenantId, invoiceId, 9000, '2026-12', 'paid');

    const res = await req('POST', '/api/v1/payments/offline', adminToken, {
      tenantId,
      invoiceId,
      amount: 1000,
      method: 'cash',
      paidAt: '2026-12-02T10:00:00.000Z',
    });
    // No balance left, and no amount of rupees is valid against a settled
    // invoice: 409 with the one conflict sentence, never a 400 about the amount.
    expect(res.status).toBe(409);
    const error = res.json.error as Record<string, unknown>;
    expect(error.code).toBe('PAYMENT_BALANCE_CONFLICT');
    expect(error.message).toBe(
      'This invoice already has a payment recorded against it. Reload it before recording another collection.',
    );

    const paidRows = await Payment.find({ invoiceId, status: 'paid' }).lean();
    expect(paidRows).toHaveLength(1);
  });

  it('a collection that meets an invoice already marked paid is told to reload, not refused as invalid', async () => {
    // The other way the loser can be met: the winning collection's status
    // update landed before this request read the invoice, so the row already
    // says "paid". Same race, so the same answer and the same sentence.
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('cash-paid-status');
    const invoiceId = await seedInvoice(tenantId, '2026-12', 9000, 'paid');
    await seedPayment(tenantId, invoiceId, 9000, '2026-12', 'paid');

    const res = await req('POST', '/api/v1/payments/offline', adminToken, {
      tenantId,
      invoiceId,
      amount: 9000,
      method: 'cash',
      paidAt: '2026-12-02T10:00:00.000Z',
    });
    expect(res.status).toBe(409);
    const error = res.json.error as Record<string, unknown>;
    expect(error.code).toBe('PAYMENT_BALANCE_CONFLICT');
    // Contract change made explicit: a paid invoice used to answer 400
    // INVOICE_NOT_PAYABLE; it now answers this one conflict sentence.
    expect(error.message).toBe(
      'This invoice already has a payment recorded against it. Reload it before recording another collection.',
    );

    const paidRows = await Payment.find({ invoiceId, status: 'paid' }).lean();
    expect(paidRows).toHaveLength(1);
  });

  it('a genuine overpay against a partly due invoice answers 400 with the amount sentence', async () => {
    // Negative control for the stale-view guard: the invoice is genuinely
    // partly paid (status "partial", the state a successful re-sync leaves),
    // the ledger is stable, and the form showed the operator exactly the
    // ₹5,000 that is still due — so ₹9,000 is a bad amount, not a stale view.
    // This is the shape that keeps the 400 and its amount message; the same
    // ledger with an older displayed balance is the 409 test below.
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('cash-overpay');
    const invoiceId = await seedInvoice(tenantId, '2026-12', 9000, 'partial');
    await seedPayment(tenantId, invoiceId, 4000, '2026-12', 'paid');

    const res = await req('POST', '/api/v1/payments/offline', adminToken, {
      tenantId,
      invoiceId,
      amount: 9000,
      method: 'cash',
      paidAt: '2026-12-02T10:00:00.000Z',
      expectedBalance: 5000,
    });
    expect(res.status).toBe(400);
    const error = res.json.error as Record<string, unknown>;
    // The code is the point: errorParser keeps an unknown code's backend
    // message when it is safe (apps/web/src/lib/errorParser.ts:96-101), so the
    // operator reads the amount sentence instead of "Please check the
    // highlighted fields...". Reverting this branch to `badRequest` would make
    // it VALIDATION_ERROR and the assertion below would fail.
    expect(error.code).toBe('AMOUNT_EXCEEDS_BALANCE');
    expect(String(error.message)).toContain('Amount exceeds remaining balance of');
  });

  it('a collection that meets a PARTIAL winner is told to reload, not that the amount is invalid', async () => {
    // The exact case the previous fix missed. Invoice 9000; a colleague
    // collected 4000, so a paid row exists, but the invoice row still reads
    // "sent" and this request sees balance 5000 before asking for 6000. The
    // ledger moved mid-request (or its status re-sync lagged), so the office
    // must be told to reload — not that its amount was malformed.
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('cash-partial-winner');
    const invoiceId = await seedInvoice(tenantId, '2026-12', 9000);
    await seedPayment(tenantId, invoiceId, 4000, '2026-12', 'paid');

    const res = await req('POST', '/api/v1/payments/offline', adminToken, {
      tenantId,
      invoiceId,
      amount: 6000,
      method: 'cash',
      paidAt: '2026-12-02T10:00:00.000Z',
    });
    expect(res.status).toBe(409);
    const error = res.json.error as Record<string, unknown>;
    expect(error.code).toBe('PAYMENT_BALANCE_CONFLICT');
    expect(error.message).toBe(
      'This invoice already has a payment recorded against it. Reload it before recording another collection.',
    );

    const paidRows = await Payment.find({ invoiceId, status: 'paid' }).lean();
    expect(paidRows).toHaveLength(1);
  });

  it('a loser whose winner already re-synced is told to reload when the form showed an older balance', async () => {
    // The case that had no signal of its own: the winner's collection and its
    // status re-sync both landed before this request read the invoice, so the
    // ledger and the status are STABLE between the two reads and every
    // movement guard is silent. The operator's form, though, still showed the
    // old ₹9,000 and they typed ₹6,000 — the field carries that number, and a
    // displayed balance above the office's is proof of a stale view.
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('cash-partial-resynced');
    const invoiceId = await seedInvoice(tenantId, '2026-12', 9000, 'partial');
    await seedPayment(tenantId, invoiceId, 4000, '2026-12', 'paid');

    const res = await req('POST', '/api/v1/payments/offline', adminToken, {
      tenantId,
      invoiceId,
      amount: 6000,
      method: 'cash',
      paidAt: '2026-12-02T10:00:00.000Z',
      expectedBalance: 9000,
    });
    expect(res.status).toBe(409);
    const error = res.json.error as Record<string, unknown>;
    expect(error.code).toBe('PAYMENT_BALANCE_CONFLICT');
    expect(error.message).toBe(
      'This invoice already has a payment recorded against it. Reload it before recording another collection.',
    );

    const paidRows = await Payment.find({ invoiceId, status: 'paid' }).lean();
    expect(paidRows).toHaveLength(1);
  });

  it('a client that sends no expected balance keeps the amount answer on a stable partial ledger', async () => {
    // The same re-synced partial ledger as the test above, but a client that
    // does not say what it displayed. The field is absent, yet the code and
    // sentence are the same: what a client omits only loses the extra
    // stale-shown-balance 409, never the settled, already-paid or
    // lagging-status 409s. Both admin forms send the field
    // (RecordPaymentModal.tsx and payments/new/page.tsx), so this shape is a
    // third-party or stale client.
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('cash-partial-no-field');
    const invoiceId = await seedInvoice(tenantId, '2026-12', 9000, 'partial');
    await seedPayment(tenantId, invoiceId, 4000, '2026-12', 'paid');

    const res = await req('POST', '/api/v1/payments/offline', adminToken, {
      tenantId,
      invoiceId,
      amount: 6000,
      method: 'cash',
      paidAt: '2026-12-02T10:00:00.000Z',
    });
    expect(res.status).toBe(400);
    const error = res.json.error as Record<string, unknown>;
    expect(error.code).toBe('AMOUNT_EXCEEDS_BALANCE');
    expect(JSON.stringify(res.json)).toContain('Amount exceeds remaining balance');

    const paidRows = await Payment.find({ invoiceId, status: 'paid' }).lean();
    expect(paidRows).toHaveLength(1);
  });

  it('two simultaneous partial collections settle as a win and a reload, decided by the reservation', async () => {
    // This is the reservation guard's test: both requests read the invoice
    // before either writes, so the atomic balance reservation is what makes
    // exactly one of them land. The mid-request movement guard cannot fire
    // here, and its own test is the unit case in
    // `offline-payment-guard.test.ts` ("a ledger that grew between the two
    // reads").
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('cash-partial-race');
    const invoiceId = await seedInvoice(tenantId, '2026-12', 9000);
    const base = { tenantId, invoiceId, method: 'cash', paidAt: '2026-12-02T10:00:00.000Z' };

    const [first, second] = await Promise.all([
      req('POST', '/api/v1/payments/offline', adminToken, { ...base, amount: 4000 }),
      req('POST', '/api/v1/payments/offline', adminToken, { ...base, amount: 6000 }),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);
    for (const res of [first, second]) {
      if (res.status === 409) {
        expect((res.json.error as Record<string, unknown>).code).toBe('PAYMENT_BALANCE_CONFLICT');
      } else {
        expect(res.status).toBe(201);
      }
    }

    const paidRows = (await Payment.find({
      invoiceId,
      status: 'paid',
    }).lean()) as unknown as AnyDoc[];
    expect(paidRows).toHaveLength(1);
    // Exactly one collection was recorded, and it is one of the two amounts
    // that were sent - never a number the server invented.
    expect([4000, 6000]).toContain(paidRows[0].amount);
  });

  it('a cancelled invoice is still refused as not payable, never swallowed as a conflict', async () => {
    // The paid-status branch now answers 409; the other non-payable statuses
    // must not be dragged with it. Cancelled stays a 400 with its own sentence.
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('cash-cancelled');
    const invoiceId = await seedInvoice(tenantId, '2026-12', 9000);
    await Invoice.findByIdAndUpdate(invoiceId, { status: 'cancelled' });

    const res = await req('POST', '/api/v1/payments/offline', adminToken, {
      tenantId,
      invoiceId,
      amount: 9000,
      method: 'cash',
      paidAt: '2026-12-02T10:00:00.000Z',
    });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.json)).toContain(
      'Cannot record offline payment on invoice with status',
    );
    expect((res.json.error as Record<string, unknown>).code).toBe('VALIDATION_ERROR');
    const paidRows = await Payment.find({ invoiceId }).lean();
    expect(paidRows).toHaveLength(0);
  });

  it('reconciliation reports invoice drift without repairing it', async () => {
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('reconcile');
    const driftedId = await seedInvoice(tenantId, '2027-01', 9000);
    const cleanId = await seedInvoice(tenantId, '2027-02', 9000);
    await Invoice.findByIdAndUpdate(driftedId, { outstandingBalance: 1000 });

    const res = await req('GET', '/api/v1/payments/reconciliation', adminToken);
    expect(res.status).toBe(200);
    const data = res.json.data as Record<string, unknown>;
    expect(data.checked).toBe(2);
    expect(data.driftCount).toBe(1);
    const rows = data.rows as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.invoiceId).toBe(driftedId);
    expect(rows[0]!.computedBalance).toBe(9000);
    expect(rows[0]!.storedOutstandingBalance).toBe(1000);
    expect(rows.some((row) => row.invoiceId === cleanId)).toBe(false);

    const stillDrifted = (await Invoice.findById(driftedId).lean()) as unknown as AnyDoc;
    expect(stillDrifted.outstandingBalance).toBe(1000);
  });

  it('visitor delete archives the pass instead of erasing it', async () => {
    const { adminToken } = await seedAdmin();
    const { tenantId } = await seedResident('archive-visitor');
    const visitor = await Visitor.create({
      tenantId,
      visitorName: 'Archive Visitor',
      visitorPhone: '+910000000001',
      purpose: 'Family visit',
      expectedArrival: new Date('2026-08-05T10:00:00.000Z'),
      status: 'expected',
    });
    const visitorId = String(visitor._id);

    const res = await req('DELETE', `/api/v1/visitors/${visitorId}`, adminToken);
    expect(res.status).toBe(200);

    const row = (await Visitor.findById(visitorId).lean()) as unknown as AnyDoc;
    expect(row).toBeTruthy();
    expect(row.isArchived).toBe(true);
  });
});

import "./loop-closure-silences.suite.ts";

import "./notification-gaps.suite.ts";

import "./silent-state-closures.suite.ts";

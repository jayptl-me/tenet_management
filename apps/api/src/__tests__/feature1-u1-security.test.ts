/**
 * Feature 1 U1 security quick wins (L-86): the round-one isolation/money
 * audit leftovers that must not leak:
 *
 *  - G1/G7: password-reset URLs/tokens, raw emails and raw bank UTR
 *    references must never be written to application logs.
 *  - G2: a draft invoice must not announce itself — editing its amounts or
 *    cancelling it sends the resident nothing, while issued invoices still
 *    notify.
 *  - G3: a draft electricity bill is unreadable by residents/guardians,
 *    directly and through the invoice-detail side door; finalized reads and
 *    admin reads are unchanged.
 *  - G6: a draft invoice embedded in a resident's payment reads is stripped
 *    for non-admins; once issued, the embed is visible again.
 *  - F1-21: `guardianPortalEnabled` is a kill switch on EVERY guardian
 *    branch (invoices, PDF, QR, receipts, payment detail, leave detail,
 *    attendance, electricity, notices), not only `/guardians/me/*`. Tenants and
 *    admins are unaffected, and flag-on behaviour is exactly today's.
 *
 * No U3 consent semantics here: with the flag on, a linked guardian reads
 * exactly what they read before this unit.
 */
import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Guardian } from '../models/guardian.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Notification } from '../models/notification.js';
import { NoticePost } from '../models/noticePost.js';
import { AppConfig } from '../models/appConfig.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import { signAccessToken } from '../lib/jwt.js';
import { logger } from '../lib/logger.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import authRoutes from '../routes/auth.js';
import paymentRoutes from '../routes/payments.js';
import invoiceRoutes from '../routes/invoices.js';
import electricityRoutes from '../routes/electricity.js';
import leaveRoutes from '../routes/leaves.js';
import attendanceRoutes from '../routes/attendance.js';
import noticeRoutes from '../routes/notices.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/auth', authRoutes);
api.route('/payments', paymentRoutes);
api.route('/invoices', invoiceRoutes);
api.route('/electricity', electricityRoutes);
api.route('/leaves', leaveRoutes);
api.route('/attendance', attendanceRoutes);
api.route('/notices', noticeRoutes);
app.route('/', api);

async function req(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<{ status: number; json: Json; text: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: Json;
  try {
    json = JSON.parse(text) as Json;
  } catch {
    json = { parseError: true };
  }
  return { status: res.status, json, text };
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

/** Captures every logger.info/warn/error call made while `fn` runs. */
async function captureLogs(fn: () => Promise<void>): Promise<string> {
  const seen: string[] = [];
  const spies = (['info', 'warn', 'error'] as const).map((level) =>
    vi.spyOn(logger, level).mockImplementation((...args: unknown[]) => {
      seen.push(JSON.stringify(args));
      return logger;
    }),
  );
  try {
    await fn();
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
  return seen.join('\n');
}

async function seedAdmin(): Promise<string> {
  const n = stamp();
  const admin = await userCreate({
    name: 'U1 Admin',
    email: `u1-admin-${n}@example.com`,
    phone: `+9100${'10'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'admin',
    isActive: true,
  });
  return signAccessToken({ sub: String(admin._id), role: 'admin' });
}

interface SeededResident {
  userId: string;
  tenantId: string;
  token: string;
  roomId: string;
}

async function seedResidentWithRoom(label: string, privacyFull = false): Promise<SeededResident> {
  const n = stamp();
  const floor = await Floor.create({
    floorNumber: 600000 + Math.floor(Math.random() * 300000),
    label: `U1F ${n}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `U${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  const user = await userCreate({
    name: `U1 Resident ${label}`,
    email: `u1-${label}-${n}@example.com`,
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
    isActive: true,
    verificationProfile: { dob: new Date('1998-01-01T00:00:00.000Z') },
    // U3: privacyFull now also grants dues/attendance — the backfilled
    // grandfathered state these pre-U3 guardian-read fixtures intend.
    ...(privacyFull
      ? {
          privacy: {
            guardianLeaveSharing: 'full',
            guardianDuesSharing: 'full',
            guardianAttendanceSharing: 'full',
          },
        }
      : {}),
  });
  const token = await signAccessToken({ sub: String(user._id), role: 'tenant' });
  return {
    userId: String(user._id),
    tenantId: String(tenant._id),
    token,
    roomId: String(room._id),
  };
}

async function seedGuardian(tenantId: string, userId: string): Promise<string> {
  const n = stamp();
  const guardianUser = await userCreate({
    name: 'U1 Guardian',
    email: `u1-guardian-${n}@example.com`,
    phone: `+9100${'12'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'guardian',
    isActive: true,
  });
  const guardian = await Guardian.create({
    userId: guardianUser._id,
    tenantId: new mongoose.Types.ObjectId(tenantId),
    name: 'U1 Guardian',
    phone: guardianUser.phone,
    email: guardianUser.email,
    relation: 'father',
    isActive: true,
  });
  void userId;
  return signAccessToken({
    sub: String(guardianUser._id),
    role: 'guardian',
    guardianId: String(guardian._id),
    email: guardianUser.email,
  });
}

async function seedInvoice(
  tenantId: string,
  month: string,
  total: number,
  status: 'draft' | 'sent' = 'sent',
): Promise<{ invoiceId: string; invoiceNumber: string }> {
  const invoiceNumber = `INV-${month.replace('-', '')}-${String((invoiceSeq += 1)).padStart(3, '0')}`;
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
    dueDate: new Date(`${month}-05T00:00:00.000Z`),
  });
  return { invoiceId: String(invoice._id), invoiceNumber };
}

async function notificationsFor(userId: string): Promise<AnyDoc[]> {
  const docs = await Notification.find({ recipientUserIds: userId }).sort({ createdAt: -1 }).lean();
  return docs as unknown as AnyDoc[];
}

async function setGuardianPortal(enabled: boolean): Promise<void> {
  await AppConfig.findOneAndUpdate(
    {},
    { $set: { 'features.guardianPortalEnabled': enabled, 'features.attendanceEnabled': true } },
    { upsert: true },
  );
  invalidateFeatureFlagCache();
}

async function seedElectricityBill(
  roomId: string,
  month: string,
  status: 'draft' | 'finalized',
): Promise<string> {
  const bill = await ElectricityBill.create({
    month,
    totalBillAmount: 500,
    roomEntries: [
      {
        roomId: new mongoose.Types.ObjectId(roomId),
        previousReading: 100,
        currentReading: 120,
        unitsConsumed: 20,
        ratePerUnit: 25,
        amount: 500,
      },
    ],
    status,
  });
  return String(bill._id);
}

describe('Feature 1 U1 security quick wins (L-86)', () => {
  it('G1: password reset never writes email, reset URL or token to logs', async () => {
    const n = stamp();
    const email = `u1-reset-${n}@example.com`;
    await userCreate({
      name: 'Reset Resident',
      email,
      phone: `+9100${'13'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'dummyhash',
      role: 'tenant',
      isActive: true,
    });

    let status = 0;
    const logs = await captureLogs(async () => {
      const res = await req('POST', '/api/v1/auth/forgot-password', { body: { email } });
      status = res.status;
    });

    expect(status).toBe(200);
    expect(logs).not.toContain(email);
    expect(logs).not.toContain('reset-password?token=');
    expect(logs).not.toContain('resetUrl');
    expect(logs).not.toMatch(/token=[0-9a-f]{16,}/);
  });

  it('G7: a submitted UTR is logged masked (last 4) only, never in full', async () => {
    const resident = await seedResidentWithRoom('utr-mask');
    const { invoiceId } = await seedInvoice(resident.tenantId, '2026-12', 9000, 'sent');
    const utr = 'UTRG7MASK001234';

    let status = 0;
    const logs = await captureLogs(async () => {
      const res = await req('POST', '/api/v1/payments/submit-utr', {
        token: resident.token,
        body: { invoiceId, utrNumber: utr },
      });
      status = res.status;
    });

    expect(status).toBe(201);
    expect(logs).not.toContain(utr);
    expect(logs).toContain('****1234');
  });

  it('G2: editing or cancelling a draft invoice announces nothing; issued invoices still notify', async () => {
    const adminToken = await seedAdmin();
    const resident = await seedResidentWithRoom('draft-talk');

    // Amount edit on a draft: silent.
    const draft = await seedInvoice(resident.tenantId, '2026-11', 9000, 'draft');
    const editDraft = await req('PUT', `/api/v1/invoices/${draft.invoiceId}`, {
      token: adminToken,
      body: { rentAmount: 8000 },
    });
    expect(editDraft.status).toBe(200);
    expect((editDraft.json.data as Json).status).toBe('draft');
    expect(await notificationsFor(resident.userId)).toHaveLength(0);

    // Amount edit on a sent invoice: the resident hears the new number.
    const sent = await seedInvoice(resident.tenantId, '2026-10', 9000, 'sent');
    const editSent = await req('PUT', `/api/v1/invoices/${sent.invoiceId}`, {
      token: adminToken,
      body: { rentAmount: 7000 },
    });
    expect(editSent.status).toBe(200);
    let mine = await notificationsFor(resident.userId);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.title).toBe('Invoice updated');

    // Cancelling a never-issued draft (zero total so the balance guard
    // passes): silent.
    const draftZero = await seedInvoice(resident.tenantId, '2026-09', 0, 'draft');
    const cancelDraft = await req('PUT', `/api/v1/invoices/${draftZero.invoiceId}`, {
      token: adminToken,
      body: { status: 'cancelled' },
    });
    expect(cancelDraft.status).toBe(200);
    mine = await notificationsFor(resident.userId);
    expect(mine.some((nDoc) => nDoc.title === 'Invoice cancelled')).toBe(false);

    // Cancelling an issued invoice: still announced.
    const sentZero = await seedInvoice(resident.tenantId, '2026-08', 0, 'sent');
    const cancelSent = await req('PUT', `/api/v1/invoices/${sentZero.invoiceId}`, {
      token: adminToken,
      body: { status: 'cancelled' },
    });
    expect(cancelSent.status).toBe(200);
    mine = await notificationsFor(resident.userId);
    expect(mine.some((nDoc) => nDoc.title === 'Invoice cancelled')).toBe(true);
  });

  it('G2 composite: draft -> cancelled + amount change in one PUT announces nothing at all', async () => {
    const adminToken = await seedAdmin();
    const resident = await seedResidentWithRoom('draft-cancel-amount');
    // Zero-total draft: the pre-edit balance guard lets the cancel through,
    // and the same PUT also raises the amount. The resident never saw this
    // invoice, so neither the cancel nor the amount change may announce it.
    const draftZero = await seedInvoice(resident.tenantId, '2026-11', 0, 'draft');

    const res = await req('PUT', `/api/v1/invoices/${draftZero.invoiceId}`, {
      token: adminToken,
      body: { status: 'cancelled', rentAmount: 5000 },
    });
    expect(res.status).toBe(200);
    expect((res.json.data as Json).status).toBe('cancelled');
    expect(await notificationsFor(resident.userId)).toHaveLength(0);
  });

  it('G2 composite: draft -> sent + amount change sends exactly the issued notify at the new total', async () => {
    const adminToken = await seedAdmin();
    const resident = await seedResidentWithRoom('draft-release-amount');
    const draft = await seedInvoice(resident.tenantId, '2026-11', 9000, 'draft');

    const res = await req('PUT', `/api/v1/invoices/${draft.invoiceId}`, {
      token: adminToken,
      body: { status: 'sent', rentAmount: 7000 },
    });
    expect(res.status).toBe(200);

    const mine = await notificationsFor(resident.userId);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.title).toBe('Invoice issued');
    expect(String(mine[0]!.body)).toContain('7,000');
    expect(String(mine[0]!.body)).not.toContain('9,000');
  });

  it('G3: draft electricity bills are unreadable by the resident, directly and via invoice detail', async () => {
    const adminToken = await seedAdmin();
    const resident = await seedResidentWithRoom('elec-room');
    const billId = await seedElectricityBill(resident.roomId, '2026-07', 'draft');
    const { invoiceId } = await seedInvoice(resident.tenantId, '2026-07', 9000, 'sent');

    // Direct read of the draft bill: refused for the resident, fine for admin.
    const draftRead = await req('GET', `/api/v1/electricity/${billId}`, { token: resident.token });
    // U4 G4: a draft bill answers a non-admin exactly like a missing bill.
    expect(draftRead.status).toBe(404);
    const adminRead = await req('GET', `/api/v1/electricity/${billId}`, { token: adminToken });
    expect(adminRead.status).toBe(200);

    // Side door through the resident's own invoice: no billId/readings leak.
    const detailDraft = await req('GET', `/api/v1/invoices/${invoiceId}`, {
      token: resident.token,
    });
    expect(detailDraft.status).toBe(200);
    expect((detailDraft.json.data as Json).electricityDetails ?? null).toBeNull();

    // Control: once finalized, both doors open as before.
    await ElectricityBill.findByIdAndUpdate(billId, { status: 'finalized' });
    const finalRead = await req('GET', `/api/v1/electricity/${billId}`, { token: resident.token });
    expect(finalRead.status).toBe(200);
    const detailFinal = await req('GET', `/api/v1/invoices/${invoiceId}`, {
      token: resident.token,
    });
    expect((detailFinal.json.data as Json).electricityDetails).toBeTruthy();
    expect(((detailFinal.json.data as Json).electricityDetails as Json).billId).toBe(billId);
  });

  it('G6: a draft invoice embedded in resident payment reads is stripped until issued', async () => {
    const resident = await seedResidentWithRoom('pay-embed');
    const draft = await seedInvoice(resident.tenantId, '2026-12', 9000, 'draft');
    const payment = await paymentCreate({
      tenantId: resident.tenantId,
      invoiceId: draft.invoiceId,
      amount: 4000,
      type: 'rent',
      method: 'upi',
      status: 'pending_verification',
      month: '2026-12',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      utrNumber: 'UTRG6EMBED001',
    });
    const paymentId = String(payment._id);

    const mine = await req('GET', '/api/v1/payments/my', { token: resident.token });
    expect(mine.status).toBe(200);
    const rows = mine.json.data as AnyDoc[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.invoiceId ?? null).toBeNull();

    const detail = await req('GET', `/api/v1/payments/${paymentId}`, { token: resident.token });
    expect(detail.status).toBe(200);
    expect((detail.json.data as Json).invoiceNumber ?? null).toBeNull();

    // S2 (review): the receipt endpoint strips the same draft embed.
    const receipt = await req('GET', `/api/v1/payments/${paymentId}/receipt`, {
      token: resident.token,
    });
    expect(receipt.status).toBe(200);
    expect((receipt.json.data as Json).invoiceId ?? null).toBeNull();

    // Control: once the office issues the invoice, the embed is visible.
    await Invoice.findByIdAndUpdate(draft.invoiceId, { status: 'sent' });
    const mineAfter = await req('GET', '/api/v1/payments/my', { token: resident.token });
    const rowsAfter = mineAfter.json.data as AnyDoc[];
    expect((rowsAfter[0]!.invoiceId as Json).invoiceNumber).toBe(draft.invoiceNumber);
    const receiptAfter = await req('GET', `/api/v1/payments/${paymentId}/receipt`, {
      token: resident.token,
    });
    expect(receiptAfter.status).toBe(200);
    expect(((receiptAfter.json.data as Json).invoiceId as Json).invoiceNumber).toBe(
      draft.invoiceNumber,
    );
  });

  it('F1-21: guardianPortalEnabled off refuses every guardian branch; tenants unaffected; on = today', async () => {
    await setGuardianPortal(true);
    const resident = await seedResidentWithRoom('guardian-ward', true);
    const guardianToken = await seedGuardian(resident.tenantId, resident.userId);
    const { invoiceId } = await seedInvoice(resident.tenantId, '2026-12', 9000, 'sent');
    const payment = await paymentCreate({
      tenantId: resident.tenantId,
      invoiceId,
      amount: 1000,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-12',
      dueDate: new Date('2026-12-05T00:00:00.000Z'),
      paidAt: new Date('2026-12-06T00:00:00.000Z'),
    });
    const paymentId = String(payment._id);
    const leave = await LeaveApplication.create({
      tenantId: resident.tenantId,
      fromDate: '2026-06-01',
      toDate: '2026-06-03',
      reason: 'Family function',
      status: 'approved',
    });
    const record = await AttendanceRecord.create({
      tenantId: resident.tenantId,
      date: '2026-06-02',
      status: 'present',
      method: 'manual',
      checkIn: new Date('2026-06-02T09:00:00.000Z'),
    });
    const billId = await seedElectricityBill(resident.roomId, '2026-06', 'finalized');

    // Flag on: today's behaviour (U1 adds no consent semantics).
    const onInvoice = await req('GET', `/api/v1/invoices/${invoiceId}`, { token: guardianToken });
    expect(onInvoice.status).toBe(200);

    await setGuardianPortal(false);

    const guardianCalls: Array<[string, string]> = [
      ['GET', `/api/v1/invoices/${invoiceId}`],
      ['GET', `/api/v1/invoices/${invoiceId}/pdf`],
      ['GET', `/api/v1/payments/qr-code?invoiceId=${invoiceId}`],
      ['GET', `/api/v1/payments/${paymentId}/receipt`],
      ['GET', `/api/v1/payments/${paymentId}`],
      ['GET', `/api/v1/leaves/${String(leave._id)}`],
      ['GET', '/api/v1/attendance/summary?fromDate=2026-06-01&toDate=2026-06-30'],
      ['GET', `/api/v1/attendance/${String(record._id)}`],
      ['GET', '/api/v1/electricity/my?month=2026-06'],
      ['GET', `/api/v1/electricity/${billId}`],
    ];
    for (const [method, path] of guardianCalls) {
      const res = await req(method, path, { token: guardianToken });
      expect({ path, status: res.status }).toEqual({ path, status: 403 });
      expect(String((res.json.error as Json)?.code ?? res.text)).toContain('FEATURE_DISABLED');
    }

    // Negative control: the gate is guardian-scoped — the ward themself and
    // reads with the flag back on behave exactly as before.
    const tenantOwn = await req('GET', `/api/v1/invoices/${invoiceId}`, { token: resident.token });
    expect(tenantOwn.status).toBe(200);

    await setGuardianPortal(true);
    const backOn = await req('GET', `/api/v1/invoices/${invoiceId}`, { token: guardianToken });
    expect(backOn.status).toBe(200);
    const backOnLeave = await req('GET', `/api/v1/leaves/${String(leave._id)}`, {
      token: guardianToken,
    });
    expect(backOnLeave.status).toBe(200);
  });

  it('S1: guardianPortalEnabled off refuses guardian notice reads; tenant unaffected; on = today', async () => {
    await setGuardianPortal(true);
    const resident = await seedResidentWithRoom('notice-ward', true);
    const guardianToken = await seedGuardian(resident.tenantId, resident.userId);
    const notice = await NoticePost.create({
      title: 'PG announcement',
      content: 'Building-wide notice for every resident.',
      authorId: new mongoose.Types.ObjectId(),
      targetType: 'all',
      targetIds: [],
    });
    const noticeId = String(notice._id);

    // Flag on: today's behaviour.
    const onList = await req('GET', '/api/v1/notices', { token: guardianToken });
    expect(onList.status).toBe(200);
    const onDetail = await req('GET', `/api/v1/notices/${noticeId}`, { token: guardianToken });
    expect(onDetail.status).toBe(200);

    await setGuardianPortal(false);

    const offList = await req('GET', '/api/v1/notices', { token: guardianToken });
    expect(offList.status).toBe(403);
    expect((offList.json.error as Json).code).toBe('FEATURE_DISABLED');
    const offDetail = await req('GET', `/api/v1/notices/${noticeId}`, { token: guardianToken });
    expect(offDetail.status).toBe(403);
    expect((offDetail.json.error as Json).code).toBe('FEATURE_DISABLED');

    // Negative control: the gate is guardian-scoped — the tenant still reads.
    const tenantRead = await req('GET', '/api/v1/notices', { token: resident.token });
    expect(tenantRead.status).toBe(200);

    await setGuardianPortal(true);
    const backOn = await req('GET', `/api/v1/notices/${noticeId}`, { token: guardianToken });
    expect(backOn.status).toBe(200);
  });
});

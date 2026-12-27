/**
 * Feature 1 U4 security lows (L-89): G4 neighbour-oracle sweep, G5 leave
 * ordering, G9 deactivated-token handling.
 *
 * G4 rule: a caller probing another tenant's (or an unlinked guardian's)
 * record by id gets the same response as a nonexistent id — 404 with the
 * route's own not-found shape (mirror-checked against a random missing id
 * on every site). Legit refusals stay 403: portal FEATURE_DISABLED (U1),
 * guardian linked-but-not-sharing (U3), role gates with no id oracle.
 */
import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Guardian } from '../models/guardian.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Visitor } from '../models/visitor.js';
import { Complaint } from '../models/complaint.js';
import { Notification } from '../models/notification.js';
import { LaundrySlot } from '../models/laundrySlot.js';
import { WashingMachine } from '../models/washingMachine.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import tenantRoutes from '../routes/tenants.js';
import guardianRoutes from '../routes/guardians.js';
import invoiceRoutes from '../routes/invoices.js';
import paymentRoutes from '../routes/payments.js';
import electricityRoutes from '../routes/electricity.js';
import leaveRoutes from '../routes/leaves.js';
import attendanceRoutes from '../routes/attendance.js';
import notificationRoutes from '../routes/notifications.js';
import visitorRoutes from '../routes/visitors.js';
import roomRoutes from '../routes/rooms.js';
import complaintRoutes from '../routes/complaints.js';
import laundryRoutes from '../routes/laundry.js';
import washingRoutes from '../routes/washingMachines.js';
import sseRoutes from '../routes/sse.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/tenants', tenantRoutes);
api.route('/guardians', guardianRoutes);
api.route('/invoices', invoiceRoutes);
api.route('/payments', paymentRoutes);
api.route('/electricity', electricityRoutes);
api.route('/leaves', leaveRoutes);
api.route('/attendance', attendanceRoutes);
api.route('/notifications', notificationRoutes);
api.route('/visitors', visitorRoutes);
api.route('/rooms', roomRoutes);
api.route('/complaints', complaintRoutes);
api.route('/laundry-slots', laundryRoutes);
api.route('/washing-machines', washingRoutes);
api.route('/sse', sseRoutes);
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
function missingId(): string {
  return new mongoose.Types.ObjectId().toHexString();
}

interface SeededTenant {
  userId: string;
  tenantId: string;
  roomId: string;
  floorId: string;
  token: string;
}

async function seedTenant(label: string, privacy?: Json): Promise<SeededTenant> {
  const n = stamp();
  const floor = await Floor.create({
    floorNumber: 900000 + Math.floor(Math.random() * 90000),
    label: `U4F ${label} ${n}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `R${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  const user = await userCreate({
    name: `U4 ${label}`,
    email: `u4-${label}-${n}@example.com`,
    phone: `+9100${'10'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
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
    ...(privacy ? { privacy } : {}),
  });
  return {
    userId: String(user._id),
    tenantId: String(tenant._id),
    roomId: String(room._id),
    floorId: String(floor._id),
    token: await signAccessToken({ sub: String(user._id), role: 'tenant' }),
  };
}

async function seedGuardianFor(ward: SeededTenant): Promise<string> {
  const n = stamp();
  const guardianUser = await userCreate({
    name: 'U4 Guardian',
    email: `u4-guardian-${n}@example.com`,
    phone: `+9100${'11'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'guardian',
    isActive: true,
  });
  await Guardian.create({
    userId: guardianUser._id,
    tenantId: new mongoose.Types.ObjectId(ward.tenantId),
    name: 'U4 Guardian',
    phone: guardianUser.phone,
    email: guardianUser.email,
    relation: 'father',
    isActive: true,
  });
  return signAccessToken({ sub: String(guardianUser._id), role: 'guardian' });
}

async function seedStrangerGuardianToken(): Promise<string> {
  const n = stamp();
  const user = await userCreate({
    name: 'Stranger',
    email: `u4-stranger-${n}@example.com`,
    phone: `+9100${'12'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'guardian',
    isActive: true,
  });
  return signAccessToken({ sub: String(user._id), role: 'guardian' });
}

async function seedInvoiceFor(tenant: SeededTenant, status: 'sent' | 'draft' = 'sent') {
  const invoice = await invoiceCreate({
    invoiceNumber: `INV-202612-${stamp().slice(-3)}`,
    tenantId: tenant.tenantId,
    month: '2026-12',
    lineItems: [{ description: 'Room Rent', amount: 9000, type: 'rent' }],
    rentAmount: 9000,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 9000,
    status,
    dueDate: new Date('2026-12-05T00:00:00.000Z'),
  });
  return String(invoice._id);
}

/** Neighbour-id probe result must be indistinguishable from a missing id. */
function expectNotFoundPair(
  neighbour: { status: number; json: Json },
  missing: { status: number; json: Json },
) {
  expect(neighbour.status).toBe(404);
  expect(missing.status).toBe(404);
  expect((neighbour.json.error as Json).code).toBe((missing.json.error as Json).code);
  expect((neighbour.json.error as Json).message).toBe((missing.json.error as Json).message);
}

describe('Feature 1 U4 security lows (L-89)', () => {
  it('G4 tenants helper: neighbour tenant reads 404 like a missing tenant', async () => {
    const a = await seedTenant('a-helper');
    const b = await seedTenant('b-helper');

    const neighbour = await req('GET', `/api/v1/tenants/${a.tenantId}`, { token: b.token });
    const missing = await req('GET', `/api/v1/tenants/${missingId()}`, { token: b.token });
    expectNotFoundPair(neighbour, missing);

    // /:id/dues is adminOnly (role gate answered before any id lookup):
    // a tenant gets 403 for existing and missing ids alike — LEGIT, no oracle.
    const neighbourDues = await req('GET', `/api/v1/tenants/${a.tenantId}/dues`, {
      token: b.token,
    });
    expect(neighbourDues.status).toBe(403);
    const missingDues = await req('GET', `/api/v1/tenants/${missingId()}/dues`, {
      token: b.token,
    });
    expect(missingDues.status).toBe(403);

    // Positive control: own record still reads.
    const own = await req('GET', `/api/v1/tenants/${a.tenantId}`, { token: a.token });
    expect(own.status).toBe(200);
  });

  it('G4 invoices: neighbour/stranger/draft are 404; linked-not-full guardian keeps 403', async () => {
    const a = await seedTenant('a-inv', { guardianDuesSharing: 'summary' });
    const b = await seedTenant('b-inv');
    const invoiceId = await seedInvoiceFor(a);
    const guardianToken = await seedGuardianFor(a);
    const strangerToken = await seedStrangerGuardianToken();

    const neighbour = await req('GET', `/api/v1/invoices/${invoiceId}`, { token: b.token });
    const missing = await req('GET', `/api/v1/invoices/${missingId()}`, { token: b.token });
    expectNotFoundPair(neighbour, missing);

    const neighbourPdf = await req('GET', `/api/v1/invoices/${invoiceId}/pdf`, { token: b.token });
    expect(neighbourPdf.status).toBe(404);

    const stranger = await req('GET', `/api/v1/invoices/${invoiceId}`, {
      token: strangerToken,
    });
    expect(stranger.status).toBe(404);

    // Split preserved: the ward's own guardian, dues=summary → U3 refusal stays.
    const linkedHidden = await req('GET', `/api/v1/invoices/${invoiceId}`, {
      token: guardianToken,
    });
    expect(linkedHidden.status).toBe(403);
    expect((linkedHidden.json.error as Json).code).toBe('FORBIDDEN');

    // Draft invoices are invisible to every non-admin: owner and neighbour
    // both get the missing-id response.
    const draft = await invoiceCreate({
      invoiceNumber: `INV-202611-${stamp().slice(-3)}`,
      tenantId: a.tenantId,
      month: '2026-11',
      lineItems: [{ description: 'Room Rent', amount: 5000, type: 'rent' }],
      rentAmount: 5000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 5000,
      status: 'draft',
      dueDate: new Date('2026-11-05T00:00:00.000Z'),
    });
    const draftId = String(draft._id);
    const ownerDraft = await req('GET', `/api/v1/invoices/${draftId}`, { token: a.token });
    expect(ownerDraft.status).toBe(404);
    const neighbourDraft = await req('GET', `/api/v1/invoices/${draftId}`, { token: b.token });
    expect(neighbourDraft.status).toBe(404);
  });

  it('G4 payments: neighbour/stranger 404 on detail, receipt, QR; linked-not-full keeps sharing 403', async () => {
    const a = await seedTenant('a-pay', { guardianDuesSharing: 'summary' });
    const b = await seedTenant('b-pay');
    const invoiceId = await seedInvoiceFor(a);
    const payment = await paymentCreate({
      tenantId: a.tenantId,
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
    const guardianToken = await seedGuardianFor(a);
    const strangerToken = await seedStrangerGuardianToken();

    for (const path of [`/api/v1/payments/${paymentId}`, `/api/v1/payments/${paymentId}/receipt`]) {
      const neighbour = await req('GET', path, { token: b.token });
      const missingPath = path.includes('receipt')
        ? `/api/v1/payments/${missingId()}/receipt`
        : `/api/v1/payments/${missingId()}`;
      const missing = await req('GET', missingPath, { token: b.token });
      expectNotFoundPair(neighbour, missing);

      const stranger = await req('GET', path, { token: strangerToken });
      expect(stranger.status).toBe(404);

      const linkedHidden = await req('GET', path, { token: guardianToken });
      expect(linkedHidden.status).toBe(403);
      expect((linkedHidden.json.error as Json).code).toBe('GUARDIAN_SHARING_HIDDEN');
    }

    const neighbourQr = await req('GET', `/api/v1/payments/qr-code?invoiceId=${invoiceId}`, {
      token: b.token,
    });
    const missingQr = await req('GET', `/api/v1/payments/qr-code?invoiceId=${missingId()}`, {
      token: b.token,
    });
    expectNotFoundPair(neighbourQr, missingQr);
  });

  it('G4 submit-utr: neighbour invoice answers exactly like a missing invoice', async () => {
    const a = await seedTenant('a-utr');
    const b = await seedTenant('b-utr');
    const invoiceId = await seedInvoiceFor(a);

    const neighbour = await req('POST', '/api/v1/payments/submit-utr', {
      token: b.token,
      body: { invoiceId, utrNumber: 'UTRB1PROBE001' },
    });
    const missing = await req('POST', '/api/v1/payments/submit-utr', {
      token: b.token,
      body: { invoiceId: missingId(), utrNumber: 'UTRB1PROBE001' },
    });
    expectNotFoundPair(neighbour, missing);

    // Controls: own draft still answers the not-issued refusal; own payable
    // invoice still accepts the submission.
    const draft = await invoiceCreate({
      invoiceNumber: `INV-202611-${stamp().slice(-3)}`,
      tenantId: a.tenantId,
      month: '2026-11',
      lineItems: [{ description: 'Room Rent', amount: 5000, type: 'rent' }],
      rentAmount: 5000,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 5000,
      status: 'draft',
      dueDate: new Date('2026-11-05T00:00:00.000Z'),
    });
    const ownDraft = await req('POST', '/api/v1/payments/submit-utr', {
      token: a.token,
      body: { invoiceId: String(draft._id), utrNumber: 'UTRB1DRAFT01' },
    });
    expect(ownDraft.status).toBe(400);
    expect(String((ownDraft.json.error as Json).message)).toContain('not been issued');

    const ownSubmit = await req('POST', '/api/v1/payments/submit-utr', {
      token: a.token,
      body: { invoiceId, utrNumber: 'UTRB1OWN0001' },
    });
    expect(ownSubmit.status).toBe(201);
  });

  it('G4 electricity: neighbour and owner-draft bill reads are 404 like a missing bill', async () => {
    const a = await seedTenant('a-elec');
    const b = await seedTenant('b-elec');
    const bill = await ElectricityBill.create({
      month: '2026-12',
      totalBillAmount: 500,
      roomEntries: [
        {
          roomId: new mongoose.Types.ObjectId(a.roomId),
          previousReading: 100,
          currentReading: 120,
          unitsConsumed: 20,
          ratePerUnit: 25,
          amount: 500,
        },
      ],
      status: 'draft',
    });
    const billId = String(bill._id);

    const neighbour = await req('GET', `/api/v1/electricity/${billId}`, { token: b.token });
    const missing = await req('GET', `/api/v1/electricity/${missingId()}`, { token: b.token });
    expectNotFoundPair(neighbour, missing);

    // Owner reading a still-draft bill: also not-found (G3 surface, U4 shape).
    const ownerDraft = await req('GET', `/api/v1/electricity/${billId}`, { token: a.token });
    expect(ownerDraft.status).toBe(404);

    // Positive control: finalized own-room bill reads 200.
    await ElectricityBill.findByIdAndUpdate(billId, { status: 'finalized' });
    const own = await req('GET', `/api/v1/electricity/${billId}`, { token: a.token });
    expect(own.status).toBe(200);
  });

  it('G5+G4 leaves: neighbour create gets the missing-tenant shape (no 409 leak); detail/cancel neighbour 404', async () => {
    const a = await seedTenant('a-leave');
    const b = await seedTenant('b-leave');
    const leave = await LeaveApplication.create({
      tenantId: a.tenantId,
      fromDate: '2026-06-10',
      toDate: '2026-06-12',
      reason: 'Family function',
      status: 'approved',
    });
    const leaveId = String(leave._id);

    // G5: B posts a leave naming A with overlapping dates — must NOT reach
    // the overlap query (no 409, no A leave dates in the body).
    const probe = await req('POST', '/api/v1/leaves', {
      token: b.token,
      body: { tenantId: a.tenantId, fromDate: '2026-06-11', toDate: '2026-06-11', reason: 'probe' },
    });
    expect(probe.status).toBe(400);
    expect(String((probe.json.error as Json).message)).toBe('Tenant not found');
    expect(JSON.stringify(probe.json)).not.toContain('2026-06-10');

    const missingTenant = await req('POST', '/api/v1/leaves', {
      token: b.token,
      body: {
        tenantId: missingId(),
        fromDate: '2026-06-11',
        toDate: '2026-06-11',
        reason: 'probe',
      },
    });
    expect(missingTenant.status).toBe(probe.status);
    expect((missingTenant.json.error as Json).message).toBe((probe.json.error as Json).message);

    // Positive control: A overlapping A's own leave still 409s with dates.
    const ownOverlap = await req('POST', '/api/v1/leaves', {
      token: a.token,
      body: { tenantId: a.tenantId, fromDate: '2026-06-11', toDate: '2026-06-11', reason: 'mine' },
    });
    expect(ownOverlap.status).toBe(409);

    // Detail + cancel neighbour probes.
    const neighbourDetail = await req('GET', `/api/v1/leaves/${leaveId}`, { token: b.token });
    const missingDetail = await req('GET', `/api/v1/leaves/${missingId()}`, { token: b.token });
    expectNotFoundPair(neighbourDetail, missingDetail);

    const neighbourCancel = await req('POST', `/api/v1/leaves/${leaveId}/cancel`, {
      token: b.token,
      body: {},
    });
    expect(neighbourCancel.status).toBe(404);

    // Guardian stranger also 404s on detail (linked-hidden keeps its 403 in U3 suite).
    const strangerToken = await seedStrangerGuardianToken();
    const strangerDetail = await req('GET', `/api/v1/leaves/${leaveId}`, {
      token: strangerToken,
    });
    expect(strangerDetail.status).toBe(404);
  });

  it('G4 attendance: neighbour detail 404; check-in for neighbour mirrors missing-tenant 400', async () => {
    const a = await seedTenant('a-att');
    const b = await seedTenant('b-att');
    const record = await AttendanceRecord.create({
      tenantId: a.tenantId,
      date: '2026-06-02',
      status: 'present',
      method: 'manual',
      checkIn: new Date('2026-06-02T09:00:00.000Z'),
    });
    const recordId = String(record._id);

    const neighbour = await req('GET', `/api/v1/attendance/${recordId}`, { token: b.token });
    const missing = await req('GET', `/api/v1/attendance/${missingId()}`, { token: b.token });
    expectNotFoundPair(neighbour, missing);

    const neighbourCheckIn = await req('POST', '/api/v1/attendance/check-in', {
      token: b.token,
      body: { tenantId: a.tenantId, method: 'manual' },
    });
    const missingCheckIn = await req('POST', '/api/v1/attendance/check-in', {
      token: b.token,
      body: { tenantId: missingId(), method: 'manual' },
    });
    expect(neighbourCheckIn.status).toBe(400);
    expect(missingCheckIn.status).toBe(400);
    expect((neighbourCheckIn.json.error as Json).message).toBe(
      (missingCheckIn.json.error as Json).message,
    );
  });

  it('FIX-BACK 2 washing release: neighbour/guardian probes are 404 regardless of machine state; owner+admin controls', async () => {
    const a = await seedTenant('a-rel');
    const b = await seedTenant('b-rel');
    const admin = await seedAdminUser();
    const guardianToken = await seedGuardianFor(a);

    const inUseMine = await WashingMachine.create({
      machineNumber: 920001,
      floorId: new mongoose.Types.ObjectId(a.floorId),
      status: 'in_use',
      currentUserId: new mongoose.Types.ObjectId(a.tenantId),
    });
    const availableOther = await WashingMachine.create({
      machineNumber: 920002,
      floorId: new mongoose.Types.ObjectId(a.floorId),
      status: 'available',
      currentUserId: null,
    });
    const availableMine = await WashingMachine.create({
      machineNumber: 920003,
      floorId: new mongoose.Types.ObjectId(a.floorId),
      status: 'available',
      currentUserId: new mongoose.Types.ObjectId(a.tenantId),
    });
    const inUseForAdmin = await WashingMachine.create({
      machineNumber: 920004,
      floorId: new mongoose.Types.ObjectId(a.floorId),
      status: 'in_use',
      currentUserId: new mongoose.Types.ObjectId(a.tenantId),
    });

    // Neighbour on an in-use machine owned by A: 404 ≡ missing.
    const nInUse = await req('POST', `/api/v1/washing-machines/${String(inUseMine._id)}/release`, {
      token: b.token,
      body: {},
    });
    const nMissing = await req('POST', `/api/v1/washing-machines/${missingId()}/release`, {
      token: b.token,
      body: {},
    });
    expectNotFoundPair(nInUse, nMissing);

    // Neighbour on an AVAILABLE machine: state must not leak (was 400 NOT_IN_USE).
    const nAvailable = await req(
      'POST',
      `/api/v1/washing-machines/${String(availableOther._id)}/release`,
      { token: b.token, body: {} },
    );
    expectNotFoundPair(nAvailable, nMissing);

    // Guardian (never had release rights): existing id answers as missing.
    const gRelease = await req(
      'POST',
      `/api/v1/washing-machines/${String(inUseMine._id)}/release`,
      {
        token: guardianToken,
        body: {},
      },
    );
    expect(gRelease.status).toBe(404);

    // Controls: owner releases own in-use claim; owner+available still 400
    // NOT_IN_USE; admin releases another tenant's in-use machine.
    const ownRelease = await req(
      'POST',
      `/api/v1/washing-machines/${String(inUseMine._id)}/release`,
      { token: a.token, body: {} },
    );
    expect(ownRelease.status).toBe(200);

    const ownAvailable = await req(
      'POST',
      `/api/v1/washing-machines/${String(availableMine._id)}/release`,
      { token: a.token, body: {} },
    );
    expect(ownAvailable.status).toBe(400);
    expect(String((ownAvailable.json.error as Json).message)).toContain('not currently in use');

    const adminRelease = await req(
      'POST',
      `/api/v1/washing-machines/${String(inUseForAdmin._id)}/release`,
      { token: admin.token, body: {} },
    );
    expect(adminRelease.status).toBe(200);
  });

  it('FIX-BACK 3 washing claim: other-floor and room-less tenant probes are 404 ≡ missing; own-floor paths unchanged', async () => {
    const a = await seedTenant('a-claim');
    const b = await seedTenant('b-claim');
    const machineA = await WashingMachine.create({
      machineNumber: 930001,
      floorId: new mongoose.Types.ObjectId(a.floorId),
      status: 'available',
      currentUserId: null,
    });
    const machineAInUse = await WashingMachine.create({
      machineNumber: 930002,
      floorId: new mongoose.Types.ObjectId(a.floorId),
      status: 'in_use',
      currentUserId: new mongoose.Types.ObjectId(b.tenantId),
    });

    // B (different floor) claims A's machine: 404 ≡ missing machine.
    const neighbour = await req('POST', `/api/v1/washing-machines/${String(machineA._id)}/claim`, {
      token: b.token,
      body: {},
    });
    const missing = await req('POST', `/api/v1/washing-machines/${missingId()}/claim`, {
      token: b.token,
      body: {},
    });
    expectNotFoundPair(neighbour, missing);

    // Tenant with no resolvable room: same 404 mirror (incl. the !room branch).
    const roomlessUser = await userCreate({
      name: 'Roomless',
      email: `u4-roomless-${stamp()}@example.com`,
      phone: `+9100${'13'}${String(stamp().slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'x',
      role: 'tenant',
      isActive: true,
    });
    await tenantCreate({
      userId: roomlessUser._id,
      roomId: new mongoose.Types.ObjectId().toHexString(),
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 9000,
      isActive: true,
    });
    const roomlessToken = await signAccessToken({
      sub: String(roomlessUser._id),
      role: 'tenant',
    });
    const roomless = await req('POST', `/api/v1/washing-machines/${String(machineA._id)}/claim`, {
      token: roomlessToken,
      body: {},
    });
    expect(roomless.status).toBe(404);
    expect((roomless.json.error as Json).code).toBe((missing.json.error as Json).code);

    // Controls: own-floor in-use machine still answers the availability
    // conflict; own-floor available claim still succeeds.
    const ownInUse = await req(
      'POST',
      `/api/v1/washing-machines/${String(machineAInUse._id)}/claim`,
      {
        token: a.token,
        body: {},
      },
    );
    expect(ownInUse.status).toBe(409);

    const ownClaim = await req('POST', `/api/v1/washing-machines/${String(machineA._id)}/claim`, {
      token: a.token,
      body: {},
    });
    expect(ownClaim.status).toBe(200);
  });

  it('G4 notifications/visitors/rooms/complaints/laundry/washing: neighbour ids are 404 like missing ids', async () => {
    const a = await seedTenant('a-misc');
    const b = await seedTenant('b-misc');

    const notification = await Notification.create({
      targetType: 'individual',
      targetIds: [a.userId],
      title: 'For A only',
      body: 'Private notice body',
      type: 'payment_reminder',
      recipientUserIds: [new mongoose.Types.ObjectId(a.userId)],
      unreadBy: [new mongoose.Types.ObjectId(a.userId)],
    });
    const nNeighbour = await req('GET', `/api/v1/notifications/${String(notification._id)}`, {
      token: b.token,
    });
    const nMissing = await req('GET', `/api/v1/notifications/${missingId()}`, { token: b.token });
    expectNotFoundPair(nNeighbour, nMissing);

    const visitor = await Visitor.create({
      tenantId: new mongoose.Types.ObjectId(a.tenantId),
      visitorName: 'Guest',
      visitorPhone: '+910000000002',
      purpose: 'visit',
      expectedArrival: new Date('2026-12-20T10:00:00.000Z'),
      status: 'expected',
    });
    const vNeighbour = await req('GET', `/api/v1/visitors/${String(visitor._id)}`, {
      token: b.token,
    });
    const vMissing = await req('GET', `/api/v1/visitors/${missingId()}`, { token: b.token });
    expectNotFoundPair(vNeighbour, vMissing);
    const vCancel = await req('POST', `/api/v1/visitors/${String(visitor._id)}/cancel`, {
      token: b.token,
      body: {},
    });
    expect(vCancel.status).toBe(404);

    const rNeighbour = await req('GET', `/api/v1/rooms/${a.roomId}`, { token: b.token });
    const rMissing = await req('GET', `/api/v1/rooms/${missingId()}`, { token: b.token });
    expectNotFoundPair(rNeighbour, rMissing);

    const guardianToken = await seedGuardianFor(a);
    const rGuardian = await req('GET', `/api/v1/rooms/${a.roomId}`, { token: guardianToken });
    expect(rGuardian.status).toBe(404);

    const complaint = await Complaint.create({
      tenantId: a.tenantId,
      roomId: a.roomId,
      category: 'wifi',
      title: 'Broken wifi',
      description: 'No signal',
      priority: 'medium',
      status: 'open',
    });
    const ownPhoto =
      'https://res.cloudinary.com/demo/image/upload/v1700000000/tenet_pg/payments/proof.jpg';
    const cNeighbour = await req('POST', `/api/v1/complaints/${String(complaint._id)}/photos`, {
      token: b.token,
      body: { photos: [ownPhoto] },
    });
    const cMissing = await req('POST', `/api/v1/complaints/${missingId()}/photos`, {
      token: b.token,
      body: { photos: [ownPhoto] },
    });
    // Photo-append missing path may answer through notFound('Complaint').
    expect(cNeighbour.status).toBe(404);
    expect(cMissing.status).toBe(404);

    const future = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const slot = await LaundrySlot.create({
      tenantId: a.tenantId,
      slotDate: future,
      slotTime: '10:00',
      status: 'booked',
    });
    const lNeighbour = await req('POST', `/api/v1/laundry-slots/${String(slot._id)}/cancel`, {
      token: b.token,
      body: {},
    });
    const lMissing = await req('POST', `/api/v1/laundry-slots/${missingId()}/cancel`, {
      token: b.token,
      body: {},
    });
    expectNotFoundPair(lNeighbour, lMissing);

    const machine = await WashingMachine.create({
      machineNumber: 910000 + (counter += 1),
      floorId: new mongoose.Types.ObjectId(b.floorId),
      status: 'available',
    });
    const wNeighbour = await req('GET', `/api/v1/washing-machines/${String(machine._id)}`, {
      token: a.token,
    });
    const wMissing = await req('GET', `/api/v1/washing-machines/${missingId()}`, {
      token: a.token,
    });
    expectNotFoundPair(wNeighbour, wMissing);
  });

  it('G9: deactivated or deleted user tokens are refused 401; active token unchanged', async () => {
    const tenant = await seedTenant('g9-tenant');

    const before = await req('GET', '/api/v1/tenants/me/dues', { token: tenant.token });
    expect(before.status).toBe(200);

    await User.findByIdAndUpdate(tenant.userId, { isActive: false });
    const after = await req('GET', '/api/v1/tenants/me/dues', { token: tenant.token });
    expect(after.status).toBe(401);

    const ghostToken = await signAccessToken({
      sub: missingId(),
      role: 'tenant',
    });
    const ghost = await req('GET', '/api/v1/tenants/me/dues', { token: ghostToken });
    expect(ghost.status).toBe(401);

    // SSE admin stream applies the same active-user check.
    const admin = await seedAdminUser();
    await User.findByIdAndUpdate(admin.userId, { isActive: false });
    const sse = await req('GET', `/api/v1/sse/admin?token=${admin.token}`, {});
    expect(sse.status).toBe(401);
  });
});

async function seedAdminUser(): Promise<{ userId: string; token: string }> {
  const n = stamp();
  const admin = await userCreate({
    name: 'U4 Admin',
    email: `u4-admin-${n}@example.com`,
    phone: `+9100${'14'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'admin',
    isActive: true,
  });
  return {
    userId: String(admin._id),
    token: await signAccessToken({ sub: String(admin._id), role: 'admin' }),
  };
}

/**
 * Feature 1 U3 guardian consent (L-88, F1-20 + G8): every guardian ward read
 * is gated by the resident's per-category sharing choice.
 *
 * Gate order everywhere: U1 portal flag (403 FEATURE_DISABLED) → active
 * link → minor override (always full) → resident category level:
 *  - dues: hidden → ward summary null; summary → totals only (U2 truthful
 *    unknowns); full → today's behaviour incl. invoice/PDF/payment/QR/
 *    electricity reads.
 *  - attendance: hidden → nothing; dates_status → date+status only;
 *    full → today.
 *  - leaves: unchanged (existing gate, now via the shared helper).
 *
 * Backfill (ASK A-028 option A) is exercised here against the in-memory
 * test DB only — the script is never run against a persistent database.
 */
import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { AppConfig } from '../models/appConfig.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import guardianRoutes from '../routes/guardians.js';
import tenantRoutes from '../routes/tenants.js';
import invoiceRoutes from '../routes/invoices.js';
import paymentRoutes from '../routes/payments.js';
import electricityRoutes from '../routes/electricity.js';
import leaveRoutes from '../routes/leaves.js';
import attendanceRoutes from '../routes/attendance.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/guardians', guardianRoutes);
api.route('/tenants', tenantRoutes);
api.route('/invoices', invoiceRoutes);
api.route('/payments', paymentRoutes);
api.route('/electricity', electricityRoutes);
api.route('/leaves', leaveRoutes);
api.route('/attendance', attendanceRoutes);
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

async function setGuardianPortal(enabled: boolean): Promise<void> {
  await AppConfig.findOneAndUpdate(
    {},
    { $set: { 'features.guardianPortalEnabled': enabled, 'features.attendanceEnabled': true } },
    { upsert: true },
  );
  invalidateFeatureFlagCache();
}

interface SeededWard {
  tenantId: string;
  tenantUserId: string;
  tenantToken: string;
  guardianId: string;
  guardianToken: string;
  roomId: string;
}

async function seedWard(opts: { dob?: Date; privacy?: Json } = {}): Promise<SeededWard> {
  await setGuardianPortal(true);
  const n = stamp();
  const floor = await Floor.create({
    floorNumber: 800000 + Math.floor(Math.random() * 100000),
    label: `U3F ${n}`,
    totalRooms: 1,
  });
  const room = await Room.create({
    roomNumber: `W${n.slice(-4)}`,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 9000,
    beds: Room.generateBeds(2),
  });
  const tenantUser = await userCreate({
    name: 'Ward',
    email: `u3-ward-${n}@example.com`,
    phone: `+9100${'10'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: tenantUser._id,
    roomId: room._id,
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 9000,
    isActive: true,
    verificationProfile: { dob: opts.dob ?? new Date('1998-01-01T00:00:00.000Z') },
    ...(opts.privacy ? { privacy: opts.privacy } : {}),
  });
  if (opts.privacy) {
    // Raw write so dues/attendance fields land even before the schema does.
    await Tenant.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(String(tenant._id)) },
      { $set: { privacy: opts.privacy } },
    );
  }
  const guardianUser = await userCreate({
    name: 'Guardian',
    email: `u3-guardian-${n}@example.com`,
    phone: `+9100${'11'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role: 'guardian',
    isActive: true,
  });
  const guardian = await Guardian.create({
    userId: guardianUser._id,
    tenantId: tenant._id,
    name: 'Guardian',
    phone: guardianUser.phone,
    email: guardianUser.email,
    relation: 'father',
    isActive: true,
  });
  return {
    tenantId: String(tenant._id),
    tenantUserId: String(tenantUser._id),
    tenantToken: await signAccessToken({ sub: String(tenantUser._id), role: 'tenant' }),
    guardianId: String(guardian._id),
    guardianToken: await signAccessToken({
      sub: String(guardianUser._id),
      role: 'guardian',
      guardianId: String(guardian._id),
      email: guardianUser.email,
    }),
    roomId: String(room._id),
  };
}

async function setPrivacy(tenantId: string, privacy: Json): Promise<void> {
  await Tenant.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(tenantId) },
    { $set: { privacy } },
  );
}

async function seedWardMoney(ward: SeededWard) {
  const invoice = await invoiceCreate({
    invoiceNumber: `INV-202612-${stamp().slice(-3)}`,
    tenantId: ward.tenantId,
    month: '2026-12',
    lineItems: [{ description: 'Room Rent', amount: 9000, type: 'rent' }],
    rentAmount: 9000,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 9000,
    status: 'sent',
    dueDate: new Date('2026-12-05T00:00:00.000Z'),
  });
  const payment = await paymentCreate({
    tenantId: ward.tenantId,
    invoiceId: invoice._id,
    amount: 1000,
    type: 'rent',
    method: 'upi',
    status: 'paid',
    month: '2026-12',
    dueDate: new Date('2026-12-05T00:00:00.000Z'),
    paidAt: new Date('2026-12-06T00:00:00.000Z'),
  });
  const bill = await ElectricityBill.create({
    month: '2026-12',
    totalBillAmount: 500,
    roomEntries: [
      {
        roomId: new mongoose.Types.ObjectId(ward.roomId),
        previousReading: 100,
        currentReading: 120,
        unitsConsumed: 20,
        ratePerUnit: 25,
        amount: 500,
      },
    ],
    status: 'finalized',
  });
  const record = await AttendanceRecord.create({
    tenantId: ward.tenantId,
    date: '2026-06-02',
    status: 'present',
    method: 'manual',
    checkIn: new Date('2026-06-02T09:00:00.000Z'),
    checkOut: new Date('2026-06-02T21:00:00.000Z'),
  });
  return {
    invoiceId: String(invoice._id),
    paymentId: String(payment._id),
    billId: String(bill._id),
    recordId: String(record._id),
  };
}

describe('guardian sharing consent (U3)', () => {
  it('S1 helper: minor overrides stored hidden; missing privacy reads hidden', async () => {
    const helper = await import('../lib/guardian-sharing.js');
    const adult = { verificationProfile: { dob: new Date('1998-01-01T00:00:00.000Z') } };
    const minor = { verificationProfile: { dob: new Date('2012-01-01T00:00:00.000Z') } };
    expect(helper.guardianDuesLevel(adult)).toBe('hidden');
    expect(
      helper.guardianDuesLevel({ ...adult, privacy: { guardianDuesSharing: 'summary' } }),
    ).toBe('summary');
    expect(helper.guardianDuesLevel({ ...minor, privacy: { guardianDuesSharing: 'hidden' } })).toBe(
      'full',
    );
    expect(helper.guardianAttendanceLevel(minor)).toBe('full');
    expect(helper.guardianLeaveLevel(minor)).toBe('full');
    expect(helper.isMinorWard({ verificationProfile: {} })).toBe(false);
  });

  it('1: adult default hides ward dues (null summary) and attendance (empty + meta)', async () => {
    const ward = await seedWard({});
    const money = await seedWardMoney(ward);

    const wardRes = await req('GET', '/api/v1/guardians/me/ward', { token: ward.guardianToken });
    expect(wardRes.status).toBe(200);
    expect((wardRes.json.data as Json).duesSummary ?? null).toBeNull();
    expect((wardRes.json.meta as Json).sharingLevel).toBe('hidden');

    const attRes = await req('GET', '/api/v1/guardians/me/ward/attendance', {
      token: ward.guardianToken,
    });
    expect(attRes.status).toBe(200);
    expect(attRes.json.data).toEqual([]);
    expect((attRes.json.meta as Json).sharingLevel).toBe('hidden');
    void money;
  });

  it('2: dues summary shows totals only; every money detail read is refused', async () => {
    const ward = await seedWard({});
    const money = await seedWardMoney(ward);
    await setPrivacy(ward.tenantId, { guardianDuesSharing: 'summary' });

    const wardRes = await req('GET', '/api/v1/guardians/me/ward', { token: ward.guardianToken });
    const summary = (wardRes.json.data as Json).duesSummary as Json;
    expect(summary.totalDue).toBe(8000);
    expect(summary.isClear).toBe(false);
    expect(summary.unknownBalanceInvoices).toBe(0);

    // Refusal shapes per surface (U4 G4 split): invoice detail/PDF keep the
    // U3 403 FORBIDDEN for the ward's own guardian (linked-not-full);
    // electricity /:id answers 404 (projection-empty); payment reads name
    // the consent gate with 403 GUARDIAN_SHARING_HIDDEN. No money data anywhere.
    const denied: Array<[string, string, number, string]> = [
      ['GET', `/api/v1/invoices/${money.invoiceId}`, 403, 'FORBIDDEN'],
      ['GET', `/api/v1/invoices/${money.invoiceId}/pdf`, 403, 'FORBIDDEN'],
      ['GET', `/api/v1/payments/${money.paymentId}`, 403, 'GUARDIAN_SHARING_HIDDEN'],
      ['GET', `/api/v1/payments/${money.paymentId}/receipt`, 403, 'GUARDIAN_SHARING_HIDDEN'],
      [
        'GET',
        `/api/v1/payments/qr-code?invoiceId=${money.invoiceId}`,
        403,
        'GUARDIAN_SHARING_HIDDEN',
      ],
      ['GET', `/api/v1/electricity/${money.billId}`, 404, 'ELECTRICITY BILL_NOT_FOUND'],
    ];
    for (const [method, path, status, code] of denied) {
      const res = await req(method, path, { token: ward.guardianToken });
      expect({ path, status: res.status }).toEqual({ path, status });
      expect((res.json.error as Json).code).toBe(code);
    }

    const elecMine = await req('GET', '/api/v1/electricity/my?month=2026-12', {
      token: ward.guardianToken,
    });
    expect(elecMine.status).toBe(200);
    expect((elecMine.json.data as Json).readings).toEqual([]);
  });

  it('3: dues full restores today behaviour; unlinked guardian still refused', async () => {
    const ward = await seedWard({});
    const money = await seedWardMoney(ward);
    await setPrivacy(ward.tenantId, { guardianDuesSharing: 'full' });

    const invoice = await req('GET', `/api/v1/invoices/${money.invoiceId}`, {
      token: ward.guardianToken,
    });
    expect(invoice.status).toBe(200);
    const payment = await req('GET', `/api/v1/payments/${money.paymentId}`, {
      token: ward.guardianToken,
    });
    expect(payment.status).toBe(200);
    const elec = await req('GET', `/api/v1/electricity/${money.billId}`, {
      token: ward.guardianToken,
    });
    expect(elec.status).toBe(200);

    const strangerUser = await userCreate({
      name: 'Stranger Guardian',
      email: `u3-stranger-${stamp()}@example.com`,
      phone: `+9100${'12'}${String(stamp().slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'x',
      role: 'guardian',
      isActive: true,
    });
    const strangerToken = await signAccessToken({
      sub: String(strangerUser._id),
      role: 'guardian',
    });
    const refused = await req('GET', `/api/v1/invoices/${money.invoiceId}`, {
      token: strangerToken,
    });
    // U4 G4: an unlinked guardian probing a ward invoice gets not-found.
    expect(refused.status).toBe(404);
  });

  it('4+5: attendance dates_status strips times; hidden refuses summary/detail', async () => {
    const ward = await seedWard({});
    const money = await seedWardMoney(ward);

    await setPrivacy(ward.tenantId, { guardianAttendanceSharing: 'dates_status' });
    const list = await req('GET', '/api/v1/guardians/me/ward/attendance', {
      token: ward.guardianToken,
    });
    expect(list.status).toBe(200);
    const rows = list.json.data as Json[];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.checkIn).toBeUndefined();
      expect(row.checkOut).toBeUndefined();
      expect(row.checkInTime).toBeUndefined();
      expect(row.checkOutTime).toBeUndefined();
      expect(row.date).toBeTruthy();
      expect(row.status).toBeTruthy();
    }
    const detail = await req('GET', `/api/v1/attendance/${money.recordId}`, {
      token: ward.guardianToken,
    });
    expect(detail.status).toBe(200);
    const detailData = detail.json.data as Json;
    expect(detailData.checkIn).toBeUndefined();
    expect(detailData.checkOut).toBeUndefined();
    expect(detailData.verificationNotes ?? '').toBe('');
    const summary = await req(
      'GET',
      '/api/v1/attendance/summary?fromDate=2026-06-01&toDate=2026-06-30',
      { token: ward.guardianToken },
    );
    expect(summary.status).toBe(200);

    await setPrivacy(ward.tenantId, { guardianAttendanceSharing: 'hidden' });
    const hiddenSummary = await req(
      'GET',
      '/api/v1/attendance/summary?fromDate=2026-06-01&toDate=2026-06-30',
      { token: ward.guardianToken },
    );
    expect(hiddenSummary.status).toBe(403);
    expect((hiddenSummary.json.error as Json).code).toBe('GUARDIAN_SHARING_HIDDEN');
    const hiddenDetail = await req('GET', `/api/v1/attendance/${money.recordId}`, {
      token: ward.guardianToken,
    });
    expect(hiddenDetail.status).toBe(403);
    expect((hiddenDetail.json.error as Json).code).toBe('GUARDIAN_SHARING_HIDDEN');
  });

  it('B1: attendance detail at dates_status returns ONLY the ward-list whitelist keys', async () => {
    const ward = await seedWard({});
    await setPrivacy(ward.tenantId, { guardianAttendanceSharing: 'dates_status' });
    const record = await AttendanceRecord.create({
      tenantId: ward.tenantId,
      date: '2026-06-04',
      status: 'present',
      method: 'app',
      checkIn: new Date('2026-06-04T09:05:00.000Z'),
      checkOut: new Date('2026-06-04T21:00:00.000Z'),
      locationProof: {
        distanceMeters: 120,
        accuracyMeters: 18,
        insideGeofence: true,
        isMocked: false,
        capturedAt: new Date('2026-06-04T09:05:00.000Z'),
      },
      checkOutLocationProof: {
        distanceMeters: 140,
        accuracyMeters: 20,
        insideGeofence: true,
        isMocked: false,
        capturedAt: new Date('2026-06-04T21:00:00.000Z'),
      },
      verifiedAt: new Date('2026-06-04T22:00:00.000Z'),
      verificationNotes: 'office verification note',
      notes: 'private note',
      recordedBy: ward.tenantUserId,
    });

    const res = await req('GET', `/api/v1/attendance/${String(record._id)}`, {
      token: ward.guardianToken,
    });
    expect(res.status).toBe(200);
    // Exactly the ward-list whitelist — no locationProof, no timestamps,
    // no staff names, no tenant contacts (deep-equal key set).
    expect(Object.keys(res.json.data as Json).sort()).toEqual(['_id', 'date', 'status']);
  });

  it('attendance full shows times as today (positive control)', async () => {
    const ward = await seedWard({});
    const money = await seedWardMoney(ward);
    await setPrivacy(ward.tenantId, { guardianAttendanceSharing: 'full' });

    const list = await req('GET', '/api/v1/guardians/me/ward/attendance', {
      token: ward.guardianToken,
    });
    const rows = list.json.data as Json[];
    expect(rows[0]!.checkInTime).toBeTruthy();
    const detail = await req('GET', `/api/v1/attendance/${money.recordId}`, {
      token: ward.guardianToken,
    });
    expect((detail.json.data as Json).checkIn).toBeTruthy();
  });

  it('6: minor ward is full on dues and attendance regardless of stored hidden', async () => {
    const ward = await seedWard({
      dob: new Date('2012-01-01T00:00:00.000Z'),
      privacy: { guardianDuesSharing: 'hidden', guardianAttendanceSharing: 'hidden' },
    });
    const money = await seedWardMoney(ward);

    const wardRes = await req('GET', '/api/v1/guardians/me/ward', { token: ward.guardianToken });
    expect((wardRes.json.data as Json).duesSummary).toBeTruthy();
    const invoice = await req('GET', `/api/v1/invoices/${money.invoiceId}`, {
      token: ward.guardianToken,
    });
    expect(invoice.status).toBe(200);
    const list = await req('GET', '/api/v1/guardians/me/ward/attendance', {
      token: ward.guardianToken,
    });
    expect((list.json.data as Json[]).length).toBeGreaterThan(0);
  });

  it('7: partial PATCH — old leave-only payload leaves other categories untouched', async () => {
    const ward = await seedWard({
      privacy: {
        guardianLeaveSharing: 'full',
        guardianDuesSharing: 'summary',
        guardianAttendanceSharing: 'dates_status',
        legacySharingReviewNeeded: true,
      },
    });

    const before = await req('GET', '/api/v1/tenants/me/privacy', { token: ward.tenantToken });
    expect(before.status).toBe(200);
    const beforeData = before.json.data as Json;
    expect(beforeData.guardianDuesSharing).toBe('summary');
    expect(beforeData.guardianAttendanceSharing).toBe('dates_status');
    expect(beforeData.legacySharingReviewNeeded).toBe(true);
    expect(beforeData.isMinor).toBe(false);

    // The exact old-mobile shape: leave only.
    const patched = await req('PATCH', '/api/v1/tenants/me/privacy', {
      token: ward.tenantToken,
      body: { guardianLeaveSharing: 'hidden' },
    });
    expect(patched.status).toBe(200);

    const after = await req('GET', '/api/v1/tenants/me/privacy', { token: ward.tenantToken });
    const afterData = after.json.data as Json;
    expect(afterData.guardianLeaveSharing).toBe('hidden');
    expect(afterData.guardianDuesSharing).toBe('summary');
    expect(afterData.guardianAttendanceSharing).toBe('dates_status');
    // Saving any sharing field clears the review flag.
    expect(afterData.legacySharingReviewNeeded).toBe(false);
  });

  it('8: resident disconnect deactivates link+login; other tenant cannot; office reactivation keeps levels', async () => {
    const ward = await seedWard({
      privacy: { guardianDuesSharing: 'full', guardianAttendanceSharing: 'full' },
    });
    const other = await seedWard({});

    const refused = await req('DELETE', `/api/v1/tenants/me/guardians/${ward.guardianId}`, {
      token: other.tenantToken,
    });
    expect([403, 404]).toContain(refused.status);
    const stillActive = (await Guardian.findById(ward.guardianId).lean()) as unknown as AnyDoc;
    expect(stillActive.isActive).toBe(true);

    const done = await req('DELETE', `/api/v1/tenants/me/guardians/${ward.guardianId}`, {
      token: ward.tenantToken,
    });
    expect(done.status).toBe(200);
    const guardianAfter = (await Guardian.findById(ward.guardianId).lean()) as unknown as AnyDoc;
    expect(guardianAfter.isActive).toBe(false);
    const guardianUser = (await User.findById(guardianAfter.userId).lean()) as unknown as AnyDoc;
    expect(guardianUser.isActive).toBe(false);

    // U4 G9: the guardian User is deactivated, so the token itself is
    // refused at authGuard (401) before any ward lookup.
    const wardRead = await req('GET', '/api/v1/guardians/me/ward', { token: ward.guardianToken });
    expect(wardRead.status).toBe(401);

    // Office reactivates; resident levels persist (not reset on disconnect).
    const adminUser = await userCreate({
      name: 'U3 Admin',
      email: `u3-admin-${stamp()}@example.com`,
      phone: `+9100${'13'}${String(stamp().slice(-8)).slice(-6).padStart(6, '0')}`,
      passwordHash: 'x',
      role: 'admin',
      isActive: true,
    });
    const adminToken = await signAccessToken({ sub: String(adminUser._id), role: 'admin' });
    const reactivated = await req('PUT', `/api/v1/guardians/${ward.guardianId}`, {
      token: adminToken,
      body: { isActive: true },
    });
    expect(reactivated.status).toBe(200);
    const privacy = await req('GET', '/api/v1/tenants/me/privacy', { token: ward.tenantToken });
    expect((privacy.json.data as Json).guardianDuesSharing).toBe('full');
  });

  it('9: backfill grandfathers linked tenants, leaves unlinked untouched, idempotent', async () => {
    const script = await import('../scripts/backfill-guardian-sharing.js');
    const linked = await seedWard({});
    // Legacy shape: pre-U3 document with the new fields absent entirely
    // (schema defaults would otherwise write 'hidden' at create).
    await Tenant.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(linked.tenantId) },
      {
        $unset: {
          'privacy.guardianDuesSharing': '',
          'privacy.guardianAttendanceSharing': '',
          'privacy.legacySharingReviewNeeded': '',
        },
      },
    );
    const unlinked = await seedTenantOnly();

    const dry = await script.runBackfill({ apply: false });
    expect(dry.wouldUpdate).toBeGreaterThanOrEqual(1);
    expect(dry.wouldUpdate).toBe(dry.selected.length);
    const dryDoc = (await Tenant.findById(linked.tenantId).lean()) as unknown as AnyDoc;
    // Schema default is 'hidden' at create; dry-run must not grandfather it.
    expect((dryDoc.privacy as Json)?.guardianDuesSharing).not.toBe('full');

    const applied = await script.runBackfill({ apply: true });
    expect(applied.updated).toBe(applied.selected.length);
    const doc = (await Tenant.findById(linked.tenantId).lean()) as unknown as AnyDoc;
    expect((doc.privacy as Json).guardianDuesSharing).toBe('full');
    expect((doc.privacy as Json).guardianAttendanceSharing).toBe('full');
    expect((doc.privacy as Json).legacySharingReviewNeeded).toBe(true);

    const untouched = (await Tenant.findById(unlinked).lean()) as unknown as AnyDoc;
    expect((untouched.privacy as Json)?.guardianDuesSharing).toBe('hidden');

    const again = await script.runBackfill({ apply: true });
    expect(again.updated).toBe(0);
  });

  it('B2: backfill never overwrites resident-set levels (customised + partial)', async () => {
    const script = await import('../scripts/backfill-guardian-sharing.js');

    // (b) Fully customised resident: every field set, flag cleared by their
    // own save. Re-running the backfill must change NOTHING.
    const customised = await seedWard({
      privacy: {
        guardianLeaveSharing: 'hidden',
        guardianDuesSharing: 'hidden',
        guardianAttendanceSharing: 'dates_status',
        legacySharingReviewNeeded: false,
      },
    });
    const beforeCustom = ((await Tenant.findById(customised.tenantId).lean()) as unknown as AnyDoc)
      .privacy;

    // (c) Partial legacy tenant: dues absent, attendance customised to a
    // SET value, flag unset → only the absent dues field fills (+flag).
    const partial = await seedWard({});
    await Tenant.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(partial.tenantId) },
      {
        $unset: {
          'privacy.guardianDuesSharing': '',
          'privacy.legacySharingReviewNeeded': '',
        },
        $set: { 'privacy.guardianAttendanceSharing': 'dates_status' },
      },
    );

    await script.runBackfill({ apply: true });

    const afterCustom = ((await Tenant.findById(customised.tenantId).lean()) as unknown as AnyDoc)
      .privacy as Json;
    expect(JSON.stringify(afterCustom)).toBe(JSON.stringify(beforeCustom));
    expect(afterCustom.guardianDuesSharing).toBe('hidden');
    expect(afterCustom.legacySharingReviewNeeded).toBe(false);

    const afterPartial = ((await Tenant.findById(partial.tenantId).lean()) as unknown as AnyDoc)
      .privacy as Json;
    expect(afterPartial.guardianDuesSharing).toBe('full');
    expect(afterPartial.guardianAttendanceSharing).toBe('dates_status');
    expect(afterPartial.legacySharingReviewNeeded).toBe(true);
  });

  it('10: portal flag off refuses guardian branches even at full sharing (U1 layering)', async () => {
    const ward = await seedWard({
      privacy: { guardianDuesSharing: 'full', guardianAttendanceSharing: 'full' },
    });
    const money = await seedWardMoney(ward);
    await setGuardianPortal(false);

    const invoice = await req('GET', `/api/v1/invoices/${money.invoiceId}`, {
      token: ward.guardianToken,
    });
    expect(invoice.status).toBe(403);
    expect((invoice.json.error as Json).code).toBe('FEATURE_DISABLED');

    // Tenant self-reads are unaffected by both layers.
    const own = await req('GET', `/api/v1/invoices/${money.invoiceId}`, {
      token: ward.tenantToken,
    });
    expect(own.status).toBe(200);
  });

  it('leaves gate still enforced through the shared helper (regression)', async () => {
    const ward = await seedWard({
      privacy: { guardianLeaveSharing: 'hidden' },
    });
    await LeaveApplication.create({
      tenantId: ward.tenantId,
      fromDate: '2026-06-01',
      toDate: '2026-06-03',
      reason: 'Family function',
      status: 'approved',
    });
    const list = await req('GET', '/api/v1/guardians/me/ward/leaves', {
      token: ward.guardianToken,
    });
    expect(list.status).toBe(200);
    expect(list.json.data).toEqual([]);
    expect((list.json.meta as Json).sharingLevel).toBe('hidden');
  });
});

async function seedTenantOnly(): Promise<string> {
  const n = stamp();
  const user = await userCreate({
    name: 'No Guardian Tenant',
    email: `u3-noguardian-${n}@example.com`,
    phone: `+9100${'14'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: new mongoose.Types.ObjectId().toHexString(),
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 9000,
    isActive: true,
    verificationProfile: { dob: new Date('1995-01-01T00:00:00.000Z') },
  });
  return String(tenant._id);
}

import './guardian-leaves-privacy.suite.ts';

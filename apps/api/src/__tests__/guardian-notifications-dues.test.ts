import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { Notification } from '../models/notification.js';
import { AppConfig } from '../models/appConfig.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { createNotification, resolveTargetUsers } from '../services/notification.service.js';
import guardianRoutes from '../routes/guardians.js';
import tenantRoutes from '../routes/tenants.js';
import leaveRoutes from '../routes/leaves.js';
import notificationRoutes from '../routes/notifications.js';

type AnyDoc = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/guardians', guardianRoutes);
api.route('/tenants', tenantRoutes);
api.route('/leaves', leaveRoutes);
api.route('/notifications', notificationRoutes);
app.route('/', api);

async function req(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<{ status: number; json: AnyDoc }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await app.request(path, {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  return { status: res.status, json: (await res.json()) as AnyDoc };
}

let seq = 0;
function uid(): string {
  seq += 1;
  return `${Date.now()}-${seq}`;
}

function phone(seed: number): string {
  return `+9198${String(10000000 + seed).slice(-8)}`;
}

async function seedBase() {
  await AppConfig.findOneAndUpdate(
    {},
    {
      $set: {
        'features.guardianPortalEnabled': true,
        'features.attendanceEnabled': true,
        'features.emergencyAlertsEnabled': true,
      },
    },
    { upsert: true },
  );
  invalidateFeatureFlagCache();

  const tag = uid();
  const adminUser = await User.create({
    name: 'Admin User',
    email: `admin-${tag}@example.com`,
    phone: phone(seq * 10 + 1),
    passwordHash: 'AdminPass123!',
    role: 'admin',
    isActive: true,
  });
  const adminToken = await signAccessToken({
    sub: String(adminUser._id),
    role: 'admin',
    email: adminUser.email,
  });

  const floor1 = await Floor.create({
    floorNumber: 10000 + seq,
    label: `Floor 1-${tag}`,
    totalRooms: 2,
  });
  const floor2 = await Floor.create({
    floorNumber: 20000 + seq,
    label: `Floor 2-${tag}`,
    totalRooms: 1,
  });

  const room1 = await Room.create({
    roomNumber: `R1-${seq}`,
    floorId: floor1._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });
  const room2 = await Room.create({
    roomNumber: `R2-${seq}`,
    floorId: floor2._id,
    sharingType: 2,
    monthlyRent: 8000,
    beds: Room.generateBeds(2),
  });

  return { adminUser, adminToken, floor1, floor2, room1, room2 };
}

async function seedTenantWithGuardian(opts: {
  roomId: unknown;
  bedId?: string;
  dob?: Date;
  sharing?: 'hidden' | 'dates_status' | 'full';
  duesSharing?: 'hidden' | 'summary' | 'full';
  tenantActive?: boolean;
  guardianActive?: boolean;
}) {
  const tag = uid();
  const tenantUser = await User.create({
    name: `Resident ${tag}`,
    email: `resident-${tag}@example.com`,
    phone: phone(seq * 10 + 2),
    passwordHash: 'Resident123!',
    role: 'tenant',
    isActive: opts.tenantActive ?? true,
  });

  const tenant = await Tenant.create({
    userId: tenantUser._id,
    roomId: opts.roomId,
    bedId: opts.bedId ?? 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 8000,
    depositPaid: 5000,
    isActive: opts.tenantActive ?? true,
    verificationProfile: opts.dob ? { dob: opts.dob } : {},
    privacy: {
      guardianLeaveSharing: opts.sharing ?? 'hidden',
      ...(opts.duesSharing ? { guardianDuesSharing: opts.duesSharing } : {}),
    },
  });

  const guardianUser = await User.create({
    name: `Guardian ${tag}`,
    email: `guardian-${tag}@example.com`,
    phone: phone(seq * 10 + 3),
    passwordHash: 'Guardian123!',
    role: 'guardian',
    isActive: opts.guardianActive ?? true,
  });

  const guardian = await Guardian.create({
    userId: guardianUser._id,
    tenantId: tenant._id,
    name: `Guardian ${tag}`,
    phone: guardianUser.phone,
    email: guardianUser.email,
    relation: 'father',
    isActive: opts.guardianActive ?? true,
  });

  const tenantToken = await signAccessToken({
    sub: String(tenantUser._id),
    role: 'tenant',
    tenantId: String(tenant._id),
    email: tenantUser.email,
  });
  const guardianToken = await signAccessToken({
    sub: String(guardianUser._id),
    role: 'guardian',
    guardianId: String(guardian._id),
    email: guardianUser.email,
  });

  return { tenantUser, tenant, guardianUser, guardian, tenantToken, guardianToken };
}

describe('guardian notifications, leave consent alerts, lifecycle notices, and dues parity', () => {
  beforeEach(() => {
    invalidateFeatureFlagCache();
  });

  it('includes active linked guardians in emergency broadcasts for all, floor, and room targets', async () => {
    const { adminToken, floor1, room1, room2 } = await seedBase();
    const pair1 = await seedTenantWithGuardian({ roomId: room1._id, bedId: 'A' });
    const pair2 = await seedTenantWithGuardian({ roomId: room2._id, bedId: 'A' });
    const inactiveGuardianPair = await seedTenantWithGuardian({
      roomId: room1._id,
      bedId: 'B',
      guardianActive: false,
    });

    // Non-emergency "all" excludes guardians
    const announcementRes = await req('POST', '/api/v1/notifications', {
      token: adminToken,
      body: {
        targetType: 'all',
        title: 'Water schedule',
        body: 'Tank cleaning at 2 PM.',
        type: 'announcement',
        sendPush: false,
      },
    });
    expect(announcementRes.status).toBe(201);
    const annDoc = await Notification.findById((announcementRes.json.data as AnyDoc).id).lean();
    const annRecipients = ((annDoc as AnyDoc).recipientUserIds as unknown[]).map(String);
    expect(annRecipients).toContain(String(pair1.tenantUser._id));
    expect(annRecipients).not.toContain(String(pair1.guardianUser._id));

    // Emergency "all" includes active tenants and active linked guardians, never inactive guardians
    const emergencyAllRes = await req('POST', '/api/v1/notifications', {
      token: adminToken,
      body: {
        targetType: 'all',
        title: 'Fire drill',
        body: 'Evacuate immediately.',
        type: 'emergency',
        sendPush: false,
      },
    });
    expect(emergencyAllRes.status).toBe(201);
    const allDoc = await Notification.findById((emergencyAllRes.json.data as AnyDoc).id).lean();
    const allRecipients = ((allDoc as AnyDoc).recipientUserIds as unknown[]).map(String);
    const allUnread = ((allDoc as AnyDoc).unreadBy as unknown[]).map(String);
    expect(allRecipients).toContain(String(pair1.tenantUser._id));
    expect(allRecipients).toContain(String(pair1.guardianUser._id));
    expect(allRecipients).toContain(String(pair2.tenantUser._id));
    expect(allRecipients).toContain(String(pair2.guardianUser._id));
    expect(allRecipients).not.toContain(String(inactiveGuardianPair.guardianUser._id));
    expect(allUnread).toEqual(allRecipients);
    expect(new Set(allRecipients).size).toBe(allRecipients.length);

    // Emergency "floor" includes floor 1 tenants and active linked guardians only
    const emergencyFloorRes = await req('POST', '/api/v1/notifications', {
      token: adminToken,
      body: {
        targetType: 'floor',
        targetIds: [String(floor1._id)],
        title: 'Floor 1 alert',
        body: 'Power trip on floor 1.',
        type: 'emergency',
        sendPush: false,
      },
    });
    expect(emergencyFloorRes.status).toBe(201);
    const floorDoc = await Notification.findById((emergencyFloorRes.json.data as AnyDoc).id).lean();
    const floorRecipients = ((floorDoc as AnyDoc).recipientUserIds as unknown[]).map(String);
    expect(floorRecipients).toContain(String(pair1.tenantUser._id));
    expect(floorRecipients).toContain(String(pair1.guardianUser._id));
    expect(floorRecipients).not.toContain(String(pair2.guardianUser._id));
    expect(floorRecipients).not.toContain(String(inactiveGuardianPair.guardianUser._id));

    // Emergency "room" includes room 2 tenant and active linked guardian only
    const emergencyRoomRes = await req('POST', '/api/v1/notifications', {
      token: adminToken,
      body: {
        targetType: 'room',
        targetIds: [String(room2._id)],
        title: 'Room 2 alert',
        body: 'Urgent check required.',
        type: 'emergency',
        sendPush: false,
      },
    });
    expect(emergencyRoomRes.status).toBe(201);
    const roomDoc = await Notification.findById((emergencyRoomRes.json.data as AnyDoc).id).lean();
    const roomRecipients = ((roomDoc as AnyDoc).recipientUserIds as unknown[]).map(String);
    expect(roomRecipients).toContain(String(pair2.tenantUser._id));
    expect(roomRecipients).toContain(String(pair2.guardianUser._id));
    expect(roomRecipients).not.toContain(String(pair1.guardianUser._id));
  });

  it('supports includeInactive for individual targets and deduplicates IDs', async () => {
    const { room1 } = await seedBase();
    const pair = await seedTenantWithGuardian({
      roomId: room1._id,
      guardianActive: false,
    });
    const gid = String(pair.guardianUser._id);

    const activeOnly = await resolveTargetUsers('individual', [gid, gid]);
    expect(activeOnly).toHaveLength(0);

    const withInactive = await resolveTargetUsers('individual', [gid, gid], 'service_update', {
      includeInactive: true,
    });
    expect(withInactive).toHaveLength(1);
    expect(String(withInactive[0]?._id)).toBe(gid);

    const doc = await createNotification({
      targetType: 'individual',
      targetIds: [gid, gid],
      includeInactive: true,
      title: 'Access ended',
      body: 'Your account was deactivated.',
      type: 'service_update',
      sendPush: false,
    });
    expect(doc.recipientUserIds.map(String)).toEqual([gid]);
  });

  it('notifies guardians on leave approve, reject, and cancel respecting sharingLevel without leaking adminNotes', async () => {
    const { adminToken, room1, room2 } = await seedBase();

    // 1. Adult with hidden sharing -> no guardian notification
    const hiddenPair = await seedTenantWithGuardian({
      roomId: room1._id,
      bedId: 'A',
      dob: new Date('1998-05-01T00:00:00.000Z'),
      sharing: 'hidden',
    });
    const leaveHidden = await LeaveApplication.create({
      tenantId: hiddenPair.tenant._id,
      fromDate: '2026-07-01',
      toDate: '2026-07-03',
      reason: 'Private medical visit',
      status: 'pending',
    });
    const approveHidden = await req('PUT', `/api/v1/leaves/${leaveHidden._id}/approve`, {
      token: adminToken,
      body: { adminNotes: 'Internal office note' },
    });
    expect(approveHidden.status).toBe(200);
    const hiddenGuardianNotifs = await Notification.find({
      recipientUserIds: hiddenPair.guardianUser._id,
    }).lean();
    expect(hiddenGuardianNotifs).toHaveLength(0);

    // 2. Adult with dates_status -> guardian notified WITHOUT leaveReason and WITHOUT adminNotes
    const datesPair = await seedTenantWithGuardian({
      roomId: room1._id,
      bedId: 'B',
      dob: new Date('1997-03-15T00:00:00.000Z'),
      sharing: 'dates_status',
    });
    const leaveDates = await LeaveApplication.create({
      tenantId: datesPair.tenant._id,
      fromDate: '2026-07-10',
      toDate: '2026-07-12',
      reason: 'Confidential interview',
      status: 'pending',
    });
    const rejectDates = await req('PUT', `/api/v1/leaves/${leaveDates._id}/reject`, {
      token: adminToken,
      body: { adminNotes: 'Secret staff remark' },
    });
    expect(rejectDates.status).toBe(200);
    const datesGuardianNotifs = await Notification.find({
      recipientUserIds: datesPair.guardianUser._id,
    }).lean();
    expect(datesGuardianNotifs).toHaveLength(1);
    const datesBody = String((datesGuardianNotifs[0] as AnyDoc).body);
    expect(datesBody).toContain('rejected');
    expect(datesBody).not.toContain('Confidential interview');
    expect(datesBody).not.toContain('Secret staff remark');

    // 3. Minor ward (even with hidden adult default) -> full sharing on cancel, includes leaveReason
    const minorPair = await seedTenantWithGuardian({
      roomId: room2._id,
      bedId: 'A',
      dob: new Date('2012-02-01T00:00:00.000Z'),
      sharing: 'hidden',
    });
    const leaveMinor = await LeaveApplication.create({
      tenantId: minorPair.tenant._id,
      fromDate: '2026-08-01',
      toDate: '2026-08-02',
      reason: 'School trip',
      status: 'pending',
    });
    const cancelMinor = await req('POST', `/api/v1/leaves/${leaveMinor._id}/cancel`, {
      token: adminToken,
      body: {},
    });
    expect(cancelMinor.status).toBe(200);
    const minorGuardianNotifs = await Notification.find({
      recipientUserIds: minorPair.guardianUser._id,
    }).lean();
    expect(minorGuardianNotifs).toHaveLength(1);
    const minorBody = String((minorGuardianNotifs[0] as AnyDoc).body);
    expect(minorBody).toContain('School trip');
    expect(minorBody).toContain('cancelled');
  });

  it('emits notifications on guardian create, update, reactivate, deactivate, and tenant checkout', async () => {
    const { adminToken, room1 } = await seedBase();
    const tag = uid();
    const tenantUser = await User.create({
      name: 'Ward Checkout',
      email: `ward-co-${tag}@example.com`,
      phone: phone(seq * 10 + 4),
      passwordHash: 'WardPass123!',
      role: 'tenant',
      isActive: true,
    });
    const tenant = await Tenant.create({
      userId: tenantUser._id,
      roomId: room1._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8000,
      isActive: true,
    });

    // Create guardian
    const createRes = await req('POST', '/api/v1/guardians', {
      token: adminToken,
      body: {
        tenantId: String(tenant._id),
        name: 'Parent One',
        phone: phone(seq * 10 + 5),
        email: `parent1-${tag}@example.com`,
        relation: 'mother',
      },
    });
    expect(createRes.status).toBe(201);
    const createdData = createRes.json.data as AnyDoc;
    const guardianId = String(createdData._id);
    const guardianUserId = String(createdData.userId);

    let gNotifs = await Notification.find({ recipientUserIds: guardianUserId }).lean();
    let tNotifs = await Notification.find({ recipientUserIds: tenantUser._id }).lean();
    expect(gNotifs.some((n) => (n as AnyDoc).title === 'Guardian access enabled')).toBe(true);
    expect(tNotifs.some((n) => (n as AnyDoc).title === 'Guardian contact added')).toBe(true);

    // Update guardian details
    const updateRes = await req('PUT', `/api/v1/guardians/${guardianId}`, {
      token: adminToken,
      body: { name: 'Parent One Updated' },
    });
    expect(updateRes.status).toBe(200);
    gNotifs = await Notification.find({ recipientUserIds: guardianUserId }).lean();
    tNotifs = await Notification.find({ recipientUserIds: tenantUser._id }).lean();
    expect(gNotifs.some((n) => (n as AnyDoc).title === 'Guardian contact updated')).toBe(true);
    expect(tNotifs.some((n) => (n as AnyDoc).title === 'Guardian contact updated')).toBe(true);

    // Deactivate via PUT then reactivate via PUT
    const deactivatePutRes = await req('PUT', `/api/v1/guardians/${guardianId}`, {
      token: adminToken,
      body: { isActive: false },
    });
    expect(deactivatePutRes.status).toBe(200);
    gNotifs = await Notification.find({ recipientUserIds: guardianUserId }).lean();
    expect(gNotifs.some((n) => (n as AnyDoc).title === 'Guardian access deactivated')).toBe(true);

    const reactivatePutRes = await req('PUT', `/api/v1/guardians/${guardianId}`, {
      token: adminToken,
      body: { isActive: true },
    });
    expect(reactivatePutRes.status).toBe(200);
    gNotifs = await Notification.find({ recipientUserIds: guardianUserId }).lean();
    expect(gNotifs.some((n) => (n as AnyDoc).title === 'Guardian access reactivated')).toBe(true);

    // Checkout tenant -> deactivates guardian and notifies both guardian and resident
    const checkoutRes = await req('POST', `/api/v1/tenants/${tenant._id}/checkout`, {
      token: adminToken,
      body: {},
    });
    expect(checkoutRes.status).toBe(200);
    gNotifs = await Notification.find({ recipientUserIds: guardianUserId }).lean();
    tNotifs = await Notification.find({ recipientUserIds: tenantUser._id }).lean();
    expect(gNotifs.some((n) => (n as AnyDoc).title === 'Checkout confirmed')).toBe(true);
    expect(tNotifs.some((n) => (n as AnyDoc).title === 'Checkout confirmed')).toBe(true);

    // DELETE /guardians/:id notifies guardian and resident
    const pair2 = await seedTenantWithGuardian({ roomId: room1._id, bedId: 'B' });
    const delRes = await req('DELETE', `/api/v1/guardians/${pair2.guardian._id}`, {
      token: adminToken,
    });
    expect(delRes.status).toBe(200);
    const delGNotifs = await Notification.find({
      recipientUserIds: pair2.guardianUser._id,
    }).lean();
    const delTNotifs = await Notification.find({
      recipientUserIds: pair2.tenantUser._id,
    }).lean();
    expect(delGNotifs.some((n) => (n as AnyDoc).title === 'Guardian access deactivated')).toBe(
      true,
    );
    expect(delTNotifs.some((n) => (n as AnyDoc).title === 'Guardian contact deactivated')).toBe(
      true,
    );
  });

  it('matches GET /tenants/:id/dues on GET /guardians/me/ward for active, unknown-balance, and checked-out wards', async () => {
    const { adminToken, room1 } = await seedBase();
    const pair = await seedTenantWithGuardian({
      roomId: room1._id,
      bedId: 'A',
      duesSharing: 'summary',
    });

    // Create an open invoice with electricity and a pending payment
    const openInvoice = await Invoice.create({
      invoiceNumber: 'INV-202609-001',
      tenantId: pair.tenant._id,
      roomId: room1._id,
      month: '2026-09',
      rentAmount: 8000,
      electricityAmount: 650,
      otherCharges: 0,
      totalAmount: 8650,
      status: 'sent',
      dueDate: new Date('2026-09-10'),
    });
    // Create an open invoice with missing/unknown totalAmount directly in collection
    await Invoice.collection.insertOne({
      invoiceNumber: 'INV-202608-002',
      tenantId: pair.tenant._id,
      roomId: room1._id,
      month: '2026-08',
      status: 'overdue',
      dueDate: new Date('2026-08-10'),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await Payment.create({
      tenantId: pair.tenant._id,
      invoiceId: openInvoice._id,
      amount: 2000,
      type: 'rent',
      paymentMethod: 'upi',
      status: 'pending_verification',
      month: '2026-09',
      dueDate: new Date('2026-09-10'),
    });

    const officeRes = await req('GET', `/api/v1/tenants/${pair.tenant._id}/dues`, {
      token: adminToken,
    });
    const guardianRes = await req('GET', '/api/v1/guardians/me/ward', {
      token: pair.guardianToken,
    });
    expect(officeRes.status).toBe(200);
    expect(guardianRes.status).toBe(200);

    const officeDues = officeRes.json.data as AnyDoc;
    const guardianDues = (guardianRes.json.data as AnyDoc).duesSummary as AnyDoc;

    expect(guardianDues.totalDue).toBe(officeDues.totalDue);
    expect(guardianDues.unknownBalanceInvoices).toBe(officeDues.unknownBalanceInvoices);
    expect(guardianDues.unknownBalanceInvoices).toBe(1);
    expect(guardianDues.electricityDues).toBe(officeDues.electricityDues);
    expect(guardianDues.electricityDues).toBe(650);
    expect(guardianDues.pendingPayments).toBe(officeDues.pendingPayments);
    expect(guardianDues.pendingPayments).toBe(1);
    expect(guardianDues.checkedOut).toBe(false);
    expect(guardianDues.isClear).toBe(false);
    expect(guardianDues.latestMonth).toBe('2026-08');

    // Even when totalDue is 0, unknownBalanceInvoices > 0 must keep isClear = false
    await Invoice.deleteOne({ month: '2026-09', tenantId: pair.tenant._id });
    const unknownOnlyRes = await req('GET', '/api/v1/guardians/me/ward', {
      token: pair.guardianToken,
    });
    const unknownOnlyDues = (unknownOnlyRes.json.data as AnyDoc).duesSummary as AnyDoc;
    expect(unknownOnlyDues.totalDue).toBe(0);
    expect(unknownOnlyDues.unknownBalanceInvoices).toBe(1);
    expect(unknownOnlyDues.isClear).toBe(false);

    // Checked-out ward matches office dues (D9: checkedOut: true, still reports open/unknown invoices)
    await Tenant.findByIdAndUpdate(pair.tenant._id, { isActive: false });
    const officeCheckedOut = await req('GET', `/api/v1/tenants/${pair.tenant._id}/dues`, {
      token: adminToken,
    });
    const guardianCheckedOut = await req('GET', '/api/v1/guardians/me/ward', {
      token: pair.guardianToken,
    });
    const officeCoDues = officeCheckedOut.json.data as AnyDoc;
    const guardianCoDues = (guardianCheckedOut.json.data as AnyDoc).duesSummary as AnyDoc;
    expect(guardianCoDues.checkedOut).toBe(true);
    expect(guardianCoDues.checkedOut).toBe(officeCoDues.checkedOut);
    expect(guardianCoDues.totalDue).toBe(officeCoDues.totalDue);
    expect(guardianCoDues.unknownBalanceInvoices).toBe(officeCoDues.unknownBalanceInvoices);
    expect(guardianCoDues.unknownBalanceInvoices).toBe(1);
    expect(guardianCoDues.isClear).toBe(false);
  });
});

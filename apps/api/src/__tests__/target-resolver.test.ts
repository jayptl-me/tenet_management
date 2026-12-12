import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import {
  resolveNotificationPayload,
  resolveTargetsBatch,
  UNAVAILABLE_RECORD_LABEL,
} from '../lib/targetResolver.js';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Complaint } from '../models/complaint.js';
import { NoticePost } from '../models/noticePost.js';
import { Invoice } from '../models/invoice.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Asset } from '../models/asset.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { Payment } from '../models/payment.js';
import { Notification } from '../models/notification.js';
import notifRoutes from '../routes/notifications.js';
import noticeRoutes from '../routes/notices.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

const createUser = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const createFloor = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const createRoom = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const createTenant = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const createComplaint = Complaint.create.bind(Complaint) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const createNotice = NoticePost.create.bind(NoticePost) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const createInvoice = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const createBill = ElectricityBill.create.bind(ElectricityBill) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const createAsset = Asset.create.bind(Asset) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const createLeave = LeaveApplication.create.bind(LeaveApplication) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const createService = ServiceStatus.create.bind(ServiceStatus) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const createPayment = Payment.create.bind(Payment) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const createNotif = Notification.create.bind(Notification) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/notifications', notifRoutes);
api.route('/notices', noticeRoutes);
app.route('/', api);

async function req(method: string, path: string, token: string) {
  const res = await app.request(path, {
    method,
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: res.status, json: (await res.json()) as Json };
}

let seq = 0;
async function seedUser(role: 'admin' | 'tenant' | 'guardian', name?: string) {
  seq += 1;
  const doc = await createUser({
    name: name ?? `Resolver ${role} ${seq}`,
    email: `resolver-${role}-${seq}@example.com`,
    phone: `+9196${String(10000000 + seq).slice(-8)}`,
    passwordHash: 'dummyhash',
    role,
    isActive: true,
  });
  return {
    id: String(doc._id),
    name: String(doc.name),
    token: await signAccessToken({ sub: String(doc._id), role }),
  };
}

describe('targetResolver', () => {
  it('resolves floor, room, and individual targets and falls back safely for missing IDs', async () => {
    const floor = await createFloor({ floorNumber: 1, label: 'First Floor', totalRooms: 1 });
    const room = await createRoom({
      roomNumber: '101',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 9000,
      beds: Room.generateBeds(2),
    });
    const resident = await seedUser('tenant', 'Aarav Sharma');
    const tenant = await createTenant({
      userId: resident.id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 9000,
      depositPaid: 9000,
      isActive: true,
    });
    const missingId = new mongoose.Types.ObjectId().toString();

    const [floors, rooms, individuals, allTargets] = await resolveTargetsBatch([
      { targetType: 'floor', targetIds: [String(floor._id), missingId] },
      { targetType: 'room', targetIds: [String(room._id)] },
      { targetType: 'individual', targetIds: [resident.id, 'not-an-object-id'] },
      { targetType: 'all', targetIds: [] },
    ]);

    expect(floors).toEqual([
      { id: String(floor._id), label: 'First Floor', href: `/floors/${String(floor._id)}` },
      { id: missingId, label: UNAVAILABLE_RECORD_LABEL, href: null },
    ]);
    expect(rooms).toEqual([
      { id: String(room._id), label: 'Room 101', href: `/rooms/${String(room._id)}` },
    ]);
    expect(individuals).toEqual([
      {
        id: resident.id,
        label: 'Aarav Sharma — Room 101',
        href: `/tenants/${String(tenant._id)}`,
      },
      { id: 'not-an-object-id', label: UNAVAILABLE_RECORD_LABEL, href: null },
    ]);
    expect(allTargets).toEqual([]);
  });

  it('resolves more than 100 room targets without truncation', async () => {
    const floor = await createFloor({ floorNumber: 2, label: 'Tower A', totalRooms: 50 });
    const roomDocs = await Room.insertMany(
      Array.from({ length: 105 }, (_, i) => ({
        roomNumber: `T${String(200 + i)}`,
        floorId: floor._id,
        sharingType: 2,
        monthlyRent: 8000,
        beds: Room.generateBeds(2),
      })),
    );
    const roomIds = roomDocs.map((r) => String(r._id));

    const [resolved] = await resolveTargetsBatch([{ targetType: 'room', targetIds: roomIds }]);
    expect(resolved).toHaveLength(105);
    expect(resolved?.[0]).toEqual({
      id: roomIds[0],
      label: 'Room T200',
      href: `/rooms/${roomIds[0]}`,
    });
    expect(resolved?.[104]).toEqual({
      id: roomIds[104],
      label: 'Room T304',
      href: `/rooms/${roomIds[104]}`,
    });
  });

  it('resolves all structured notification payload entity keys and marks deleted records unavailable', async () => {
    const admin = await seedUser('admin', 'Office Admin');
    const floor = await createFloor({ floorNumber: 3, label: 'Third Floor', totalRooms: 1 });
    const room = await createRoom({
      roomNumber: '301',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 9500,
      beds: Room.generateBeds(2),
    });
    const resident = await seedUser('tenant', 'Priya Patel');
    const tenant = await createTenant({
      userId: resident.id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-02-01'),
      monthlyRent: 9500,
      depositPaid: 9500,
      isActive: true,
    });
    const complaint = await createComplaint({
      tenantId: tenant._id,
      roomId: room._id,
      category: 'wifi',
      title: 'Wi-Fi router offline on floor 3',
      description: 'The corridor router has been red since morning.',
      priority: 'high',
      status: 'open',
    });
    const notice = await createNotice({
      title: 'Water supply maintenance',
      content: 'Water supply will pause for 30 minutes at 2 PM.',
      authorId: admin.id,
      targetType: 'all',
    });
    const invoice = await createInvoice({
      invoiceNumber: 'INV-202610-001',
      tenantId: tenant._id,
      month: '2026-10',
      lineItems: [{ description: 'Room Rent', amount: 9500, type: 'rent' }],
      rentAmount: 9500,
      electricityAmount: 0,
      otherCharges: 0,
      totalAmount: 9500,
      status: 'sent',
      dueDate: new Date('2026-10-05T00:00:00.000Z'),
    });
    const bill = await createBill({
      month: '2026-10',
      totalBillAmount: 1200,
      computedRoomTotal: 1200,
      variance: 0,
      varianceReason: '',
      roomEntries: [
        {
          roomId: room._id,
          previousReading: 100,
          currentReading: 220,
          unitsConsumed: 120,
          ratePerUnit: 10,
          amount: 1200,
        },
      ],
      status: 'finalized',
    });
    const asset = await createAsset({
      name: 'Corridor Water Purifier',
      category: 'appliance',
      location: 'Floor 3',
      quantity: 1,
      status: 'available',
    });
    const leave = await createLeave({
      tenantId: tenant._id,
      fromDate: '2026-11-01',
      toDate: '2026-11-04',
      reason: 'Festival visit',
      status: 'pending',
    });
    const service = await createService({
      floorId: floor._id,
      serviceType: 'wifi',
      status: 'down',
      lastUpdatedBy: admin.id,
      lastUpdatedAt: new Date(),
    });
    const payment = await createPayment({
      tenantId: tenant._id,
      invoiceId: invoice._id,
      amount: 9500,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-10',
      dueDate: new Date('2026-10-05T00:00:00.000Z'),
      paidAt: new Date('2026-10-03T00:00:00.000Z'),
    });

    const resolved = await resolveNotificationPayload({
      complaintId: String(complaint._id),
      noticeId: String(notice._id),
      invoiceId: String(invoice._id),
      billId: String(bill._id),
      roomId: String(room._id),
      assetId: String(asset._id),
      leaveId: String(leave._id),
      serviceId: String(service._id),
      paymentId: String(payment._id),
      tenantId: String(tenant._id),
    });

    expect(resolved.complaintId).toEqual({
      label: 'Wi-Fi router offline on floor 3',
      href: `/complaints/${String(complaint._id)}`,
    });
    expect(resolved.noticeId).toEqual({
      label: 'Water supply maintenance',
      href: `/notices/${String(notice._id)}`,
    });
    expect(resolved.invoiceId).toEqual({
      label: 'INV-202610-001 (October 2026)',
      href: `/invoices/${String(invoice._id)}`,
    });
    expect(resolved.billId).toEqual({
      label: 'Electricity Bill — October 2026',
      href: `/electricity/${String(bill._id)}`,
    });
    expect(resolved.roomId).toEqual({
      label: 'Room 301',
      href: `/rooms/${String(room._id)}`,
    });
    expect(resolved.assetId).toEqual({
      label: 'Corridor Water Purifier',
      href: `/assets/${String(asset._id)}`,
    });
    expect(resolved.leaveId).toEqual({
      label: 'Leave (01 Nov 2026 – 04 Nov 2026)',
      href: `/leaves/${String(leave._id)}`,
    });
    expect(resolved.serviceId).toEqual({
      label: 'Wifi — Third Floor',
      href: `/services/${String(service._id)}`,
    });
    expect(resolved.paymentId).toEqual({
      label: '₹9,500 (October 2026)',
      href: `/payments/${String(payment._id)}`,
    });
    expect(resolved.tenantId).toEqual({
      label: 'Priya Patel — Room 301',
      href: `/tenants/${String(tenant._id)}`,
    });

    const missingOid = new mongoose.Types.ObjectId().toString();
    const missingResolved = await resolveNotificationPayload({ complaintId: missingOid });
    expect(missingResolved.complaintId).toEqual({
      label: UNAVAILABLE_RECORD_LABEL,
      href: null,
    });
  });
});

describe('admin resolution and non-admin redaction on HTTP endpoints', () => {
  it('returns resolvedTargets and resolvedPayload only to admins on GET /notifications/:id', async () => {
    const admin = await seedUser('admin');
    const resident = await seedUser('tenant', 'Rohan Verma');
    const outsider = await seedUser('tenant', 'Other Resident');
    const floor = await createFloor({ floorNumber: 4, label: 'Fourth Floor', totalRooms: 1 });
    const room = await createRoom({
      roomNumber: '401',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8500,
      beds: Room.generateBeds(2),
    });
    const tenant = await createTenant({
      userId: resident.id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8500,
      depositPaid: 8500,
      isActive: true,
    });
    const complaint = await createComplaint({
      tenantId: tenant._id,
      roomId: room._id,
      category: 'geyser',
      title: 'Geyser not heating',
      description: 'No hot water in Room 401 since morning.',
      priority: 'medium',
      status: 'open',
    });

    const notif = await createNotif({
      targetType: 'individual',
      targetIds: [resident.id],
      title: 'Complaint update',
      body: 'Technician assigned for your geyser complaint.',
      type: 'complaint_update',
      data: new Map([['complaintId', String(complaint._id)]]),
      recipientUserIds: [new mongoose.Types.ObjectId(resident.id)],
      unreadBy: [new mongoose.Types.ObjectId(resident.id)],
      sentAt: new Date(),
    });

    // Admin gets resolvedTargets and resolvedPayload with internal admin hrefs
    const adminRes = await req('GET', `/api/v1/notifications/${String(notif._id)}`, admin.token);
    expect(adminRes.status).toBe(200);
    const adminData = adminRes.json.data as AnyDoc;
    expect(adminData.resolvedTargets).toEqual([
      {
        id: resident.id,
        label: 'Rohan Verma — Room 401',
        href: `/tenants/${String(tenant._id)}`,
      },
    ]);
    expect(adminData.resolvedPayload).toEqual({
      complaintId: {
        label: 'Geyser not heating',
        href: `/complaints/${String(complaint._id)}`,
      },
    });

    // Recipient tenant gets 200 but NO resolvedTargets or resolvedPayload (no admin URLs)
    const tenantRes = await req(
      'GET',
      `/api/v1/notifications/${String(notif._id)}`,
      resident.token,
    );
    expect(tenantRes.status).toBe(200);
    const tenantData = tenantRes.json.data as AnyDoc;
    expect(tenantData.resolvedTargets).toBeUndefined();
    expect(tenantData.resolvedPayload).toBeUndefined();

    // Non-recipient tenant still receives 403 (IDOR check preserved)
    const outsiderRes = await req(
      'GET',
      `/api/v1/notifications/${String(notif._id)}`,
      outsider.token,
    );
    expect(outsiderRes.status).toBe(403);
  });

  it('returns resolvedTargets only to admins on GET /notices and GET /notices/:id', async () => {
    const admin = await seedUser('admin');
    const resident = await seedUser('tenant', 'Meera Nair');
    const floor = await createFloor({ floorNumber: 5, label: 'Fifth Floor', totalRooms: 1 });
    const room = await createRoom({
      roomNumber: '502',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 9000,
      beds: Room.generateBeds(2),
    });
    await createTenant({
      userId: resident.id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 9000,
      depositPaid: 9000,
      isActive: true,
    });

    const notice = await createNotice({
      title: 'Room 502 inspection tomorrow',
      content: 'Scheduled electrical safety check in Room 502 at 11 AM.',
      authorId: admin.id,
      targetType: 'room',
      targetIds: [String(room._id)],
    });

    // Admin list
    const adminList = await req('GET', '/api/v1/notices', admin.token);
    expect(adminList.status).toBe(200);
    const adminRows = adminList.json.data as AnyDoc[];
    const foundRow = adminRows.find((r) => String(r._id) === String(notice._id));
    expect(foundRow?.resolvedTargets).toEqual([
      { id: String(room._id), label: 'Room 502', href: `/rooms/${String(room._id)}` },
    ]);

    // Admin detail
    const adminDetail = await req('GET', `/api/v1/notices/${String(notice._id)}`, admin.token);
    expect(adminDetail.status).toBe(200);
    expect((adminDetail.json.data as AnyDoc).resolvedTargets).toEqual([
      { id: String(room._id), label: 'Room 502', href: `/rooms/${String(room._id)}` },
    ]);

    // Tenant list & detail must NOT expose resolvedTargets / admin routes
    const tenantList = await req('GET', '/api/v1/notices', resident.token);
    expect(tenantList.status).toBe(200);
    const tenantRows = tenantList.json.data as AnyDoc[];
    const tenantRow = tenantRows.find((r) => String(r._id) === String(notice._id));
    expect(tenantRow).toBeDefined();
    expect(tenantRow?.resolvedTargets).toBeUndefined();

    const tenantDetail = await req('GET', `/api/v1/notices/${String(notice._id)}`, resident.token);
    expect(tenantDetail.status).toBe(200);
    expect((tenantDetail.json.data as AnyDoc).resolvedTargets).toBeUndefined();
  });
});

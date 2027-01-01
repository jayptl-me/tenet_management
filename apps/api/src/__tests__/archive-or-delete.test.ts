import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { User } from '../models/user.js';
import { NoticePost } from '../models/noticePost.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { DailyMenu } from '../models/dailyMenu.js';
import { AuditLog } from '../models/auditLog.js';
import { LaundrySlot } from '../models/laundrySlot.js';
import { Notification } from '../models/notification.js';
import noticeRoutes from '../routes/notices.js';
import floorRoutes from '../routes/floors.js';
import menuRoutes from '../routes/menus.js';
import laundryRoutes from '../routes/laundry.js';
import notificationRoutes from '../routes/notifications.js';
import electricityRoutes from '../routes/electricity.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { getBadgeCounts } from '../lib/broadcast-badges.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;
const createUser = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/notices', noticeRoutes);
api.route('/floors', floorRoutes);
api.route('/menus', menuRoutes);
api.route('/laundry-slots', laundryRoutes);
api.route('/notifications', notificationRoutes);
api.route('/electricity', electricityRoutes);
app.route('/', api);

async function req(method: string, path: string, token: string) {
  const res = await app.request(path, { method, headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, json: (await res.json()) as Json };
}

let n = 0;
async function user(role: 'admin' | 'tenant') {
  n += 1;
  const doc = await createUser({
    name: `Archive ${role} ${n}`,
    email: `archive-${role}-${n}@example.com`,
    phone: `+9100${'10'}${String(String(10000000 + n).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role,
    isActive: true,
  });
  return {
    id: String(doc._id),
    token: await signAccessToken({ sub: String(doc._id), role }),
  };
}

describe('archiveOrDelete route policy', () => {
  it('fails an archive audit write loudly while non-archive audit failures stay non-breaking', async () => {
    await expect(
      writeAuditLog({ userId: 'not-an-object-id', action: 'archive', resource: 'test' }),
    ).rejects.toThrow();
    await expect(
      writeAuditLog({ userId: 'not-an-object-id', action: 'update', resource: 'test' }),
    ).resolves.toBeUndefined();
  });

  it('clears a bill image link while keeping the file as archived evidence', async () => {
    const admin = await user('admin');
    const bill = await ElectricityBill.create({
      month: `2027-${String((n % 12) + 1).padStart(2, '0')}`,
      totalBillAmount: 1200,
      roomEntries: [
        {
          roomId: new mongoose.Types.ObjectId(),
          previousReading: 100,
          currentReading: 160,
          unitsConsumed: 60,
          ratePerUnit: 10,
          amount: 600,
        },
      ],
      billImageUrl: 'https://res.cloudinary.com/example/image/upload/bill-proof.pdf',
      billImagePublicId: 'electricity/test/bill-proof',
    });

    const res = await req(
      'DELETE',
      `/api/v1/electricity/${bill._id}/image?reason=Meter%20photo%20was%20illegible`,
      admin.token,
    );
    expect(res.status).toBe(200);

    const stored = await ElectricityBill.collection.findOne({ _id: bill._id });
    expect(stored?.billImageUrl ?? null).toBeNull();
    expect(stored?.billImagePublicId ?? null).toBeNull();
    expect(stored?.previousBillImages).toHaveLength(1);
    expect(stored?.previousBillImages?.[0]?.url).toBe(
      'https://res.cloudinary.com/example/image/upload/bill-proof.pdf',
    );
    expect(stored?.previousBillImages?.[0]?.archiveReason).toBe('Meter photo was illegible');

    const audit = await AuditLog.collection.findOne({
      action: 'archive',
      resource: 'electricity',
      resourceId: String(bill._id),
    });
    expect(audit).not.toBeNull();
    expect((audit?.details as Json | undefined)?.reason).toBe('Meter photo was illegible');
    expect((audit?.details as Json | undefined)?.billImageLinkCleared).toBe(true);
  });

  it('archives a published notice, keeps it readable to admin, and removes it from the resident feed', async () => {
    const admin = await user('admin');
    const resident = await user('tenant');
    const notice = await NoticePost.create({
      title: 'Water maintenance window',
      content: 'Water will be off for one hour tomorrow morning.',
      authorId: new mongoose.Types.ObjectId(admin.id),
      targetType: 'all',
    });

    const before = await req('GET', '/api/v1/notices', resident.token);
    expect(
      (before.json.data as AnyDoc[]).some((row) => String(row._id) === String(notice._id)),
    ).toBe(true);

    const del = await req('DELETE', `/api/v1/notices/${notice._id}`, admin.token);
    expect(del.status).toBe(200);
    expect((del.json.data as Json).message).toBe('Notice archived');

    const stored = await NoticePost.collection.findOne({ _id: notice._id });
    expect(stored?.archivedAt).toBeInstanceOf(Date);
    const detail = await req('GET', `/api/v1/notices/${notice._id}`, admin.token);
    expect(detail.status).toBe(200);
    const after = await req('GET', '/api/v1/notices', resident.token);
    expect(
      (after.json.data as AnyDoc[]).some((row) => String(row._id) === String(notice._id)),
    ).toBe(false);
  });

  it('refuses to delete a floor that still holds active rooms', async () => {
    const admin = await user('admin');
    const floor = await Floor.create({ floorNumber: 91, label: 'Archive floor', totalRooms: 1 });
    await Room.create({
      roomNumber: 'A901',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
      isActive: true,
    });
    const res = await req('DELETE', `/api/v1/floors/${floor._id}`, admin.token);
    expect(res.status).toBe(409);
    expect((res.json.error as Json).message).toContain('room record');
    expect(await Floor.findById(floor._id)).not.toBeNull();
  });

  it('archives even a future draft menu and audits the retention', async () => {
    const admin = await user('admin');
    const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const menu = await DailyMenu.create({ date, meals: { breakfast: [], lunch: [], dinner: [] } });
    const res = await req('DELETE', `/api/v1/menus/${menu._id}`, admin.token);
    expect(res.status).toBe(200);
    expect((res.json.data as Json).message).toBe('Daily menu archived');
    const stored = await DailyMenu.collection.findOne({ _id: menu._id });
    expect(stored?.archivedAt).toBeInstanceOf(Date);
    const audit = await AuditLog.collection.findOne({
      action: 'archive',
      resource: 'daily_menu',
      resourceId: String(menu._id),
    });
    expect(audit).not.toBeNull();
  });

  it('archives a booked laundry slot instead of destroying its history', async () => {
    const admin = await user('admin');
    const slot = await LaundrySlot.create({
      tenantId: new mongoose.Types.ObjectId(),
      slotDate: '2026-12-03',
      slotTime: '10:00',
      status: 'booked',
    });
    const res = await req('DELETE', `/api/v1/laundry-slots/${slot._id}`, admin.token);
    expect(res.status).toBe(200);
    expect((res.json.data as Json).message).toBe('Laundry slot archived');
    const stored = await LaundrySlot.collection.findOne({ _id: slot._id });
    expect(stored?.archivedAt).toBeInstanceOf(Date);
  });

  it('archives a notification, keeps it readable by id, and removes it from inboxes', async () => {
    const admin = await user('admin');
    const resident = await user('tenant');
    const notification = await Notification.create({
      targetType: 'individual',
      targetIds: [resident.id],
      title: 'Rent receipt ready',
      body: 'The office has recorded your payment receipt.',
      type: 'announcement',
      recipientUserIds: [new mongoose.Types.ObjectId(resident.id)],
      unreadBy: [new mongoose.Types.ObjectId(resident.id)],
    });

    const before = await req('GET', '/api/v1/notifications', resident.token);
    expect(
      (before.json.data as AnyDoc[]).some((row) => String(row.id) === String(notification._id)),
    ).toBe(true);

    const del = await req(
      'DELETE',
      `/api/v1/notifications/${notification._id}?reason=Duplicate%20announcement`,
      admin.token,
    );
    expect(del.status).toBe(200);
    expect((del.json.data as Json).message).toBe('Notification archived');

    const stored = await Notification.collection.findOne({ _id: notification._id });
    expect(stored?.isArchived).toBe(true);
    expect(stored?.archivedAt).toBeInstanceOf(Date);
    expect(stored?.archiveReason).toBe('Duplicate announcement');
    const badges = await getBadgeCounts();
    expect(
      (await Notification.countDocuments({ 'unreadBy.0': { $exists: true } })) >=
        badges.unreadNotifications,
    ).toBe(true);
    expect(badges.unreadNotifications).toBe(
      await Notification.countDocuments({
        'unreadBy.0': { $exists: true },
        isArchived: { $ne: true },
      }),
    );

    const detail = await req('GET', `/api/v1/notifications/${notification._id}`, admin.token);
    expect(detail.status).toBe(200);
    const after = await req('GET', '/api/v1/notifications', resident.token);
    expect(
      (after.json.data as AnyDoc[]).some((row) => String(row.id) === String(notification._id)),
    ).toBe(false);
    const audit = await AuditLog.collection.findOne({
      action: 'archive',
      resource: 'notification',
      resourceId: String(notification._id),
    });
    expect(audit).not.toBeNull();
    expect((audit?.details as Json | undefined)?.reason).toBe('Duplicate announcement');
  });
});

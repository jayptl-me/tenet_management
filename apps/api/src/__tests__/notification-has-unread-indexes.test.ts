import { describe, it, expect, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { Notification } from '../models/notification.js';
import { User } from '../models/user.js';
import {
  createNotification,
  listNotifications,
  markAllAsRead,
  markAsRead,
} from '../services/notification.service.js';
import { getBadgeCounts } from '../lib/broadcast-badges.js';
import { backfillNotificationHasUnread } from '../scripts/backfill-notification-has-unread.js';

function collectPlanStages(node: unknown, stages: string[] = []): string[] {
  if (!node || typeof node !== 'object') return stages;
  const record = node as Record<string, unknown>;
  if (typeof record.stage === 'string') {
    stages.push(record.stage);
  }
  for (const key of ['queryPlanner', 'inputStage', 'winningPlan', 'queryPlan']) {
    if (record[key]) {
      collectPlanStages(record[key], stages);
    }
  }
  if (Array.isArray(record.inputStages)) {
    for (const child of record.inputStages) {
      collectPlanStages(child, stages);
    }
  }
  if (Array.isArray(record.stages)) {
    for (const stage of record.stages) {
      if (stage && typeof stage === 'object' && '$cursor' in stage) {
        const cursor = (stage as Record<string, unknown>).$cursor as Record<string, unknown>;
        collectPlanStages(cursor?.queryPlanner, stages);
      }
    }
  }
  return stages;
}

async function createTestUser(suffix: string, role: 'tenant' | 'admin' = 'tenant') {
  const unique = `${suffix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return User.create({
    name: `User ${suffix}`,
    email: `notif-${unique}@example.com`,
    phone: `+9198${String(Math.floor(10000000 + Math.random() * 89999999))}`,
    passwordHash: 'dummyhash',
    role,
    isActive: true,
  });
}

describe('Notification hasUnread flag and sentAt compound indexes', () => {
  beforeEach(async () => {
    await Notification.init();
  });

  it('defines partial hasUnread index and sentAt compound indexes on the collection', async () => {
    const indexes = await Notification.collection.indexes();

    const hasUnreadIdx = indexes.find(
      (idx) => idx.key && Object.keys(idx.key).length === 1 && idx.key.hasUnread === 1,
    );
    expect(hasUnreadIdx).toBeDefined();
    expect(hasUnreadIdx?.partialFilterExpression).toEqual({ hasUnread: true });

    const sentAtIdx = indexes.find(
      (idx) => idx.key && Object.keys(idx.key).length === 1 && idx.key.sentAt === -1,
    );
    expect(sentAtIdx).toBeDefined();

    const typeSentAtIdx = indexes.find(
      (idx) =>
        idx.key && Object.keys(idx.key).length === 2 && idx.key.type === 1 && idx.key.sentAt === -1,
    );
    expect(typeSentAtIdx).toBeDefined();

    const recipientSentAtIdx = indexes.find(
      (idx) =>
        idx.key &&
        Object.keys(idx.key).length === 2 &&
        idx.key.recipientUserIds === 1 &&
        idx.key.sentAt === -1,
    );
    expect(recipientSentAtIdx).toBeDefined();

    const unreadBySentAtIdx = indexes.find(
      (idx) =>
        idx.key &&
        Object.keys(idx.key).length === 2 &&
        idx.key.unreadBy === 1 &&
        idx.key.sentAt === -1,
    );
    expect(unreadBySentAtIdx).toBeDefined();
  });

  it('uses IXSCAN or COUNT_SCAN with zero COLLSCAN for Notification.countDocuments({ hasUnread: true })', async () => {
    const user = await createTestUser('explain-badge');
    const docs = Array.from({ length: 50 }, (_, i) => ({
      targetType: 'individual',
      targetIds: [String(user._id)],
      title: `Notice ${i}`,
      body: `Body ${i}`,
      type: 'announcement',
      recipientUserIds: [user._id],
      unreadBy: i < 5 ? [user._id] : [],
      hasUnread: i < 5,
      sentAt: new Date(Date.now() - i * 1000),
    }));
    await Notification.insertMany(docs);

    const db = mongoose.connection.db;
    expect(db).toBeDefined();

    // countDocuments runs an aggregate ($match + $group) in Mongoose/MongoDB driver;
    // verify both the aggregate explain and the count command explain.
    const aggExplain = await Notification.collection
      .aggregate([{ $match: { hasUnread: true } }, { $group: { _id: 1, n: { $sum: 1 } } }])
      .explain('executionStats');
    const aggStages = collectPlanStages(aggExplain);
    expect(aggStages.some((s) => s === 'IXSCAN' || s === 'COUNT_SCAN')).toBe(true);
    expect(aggStages).not.toContain('COLLSCAN');

    const countExplain = await db!.command({
      explain: {
        count: Notification.collection.collectionName,
        query: { hasUnread: true },
      },
      verbosity: 'executionStats',
    });
    const countStages = collectPlanStages(countExplain.queryPlanner);
    expect(countStages.some((s) => s === 'IXSCAN' || s === 'COUNT_SCAN')).toBe(true);
    expect(countStages).not.toContain('COLLSCAN');

    const badges = await getBadgeCounts();
    expect(badges).toEqual({
      unreadNotifications: 5,
      openComplaints: 0,
      pendingEnquiries: 0,
    });
  });

  it('executes listNotifications queries via sentAt indexes without blocking in-memory SORT stages', async () => {
    const user = await createTestUser('explain-list');
    const other = await createTestUser('explain-other');
    const now = Date.now();
    const docs = Array.from({ length: 60 }, (_, i) => ({
      targetType: 'individual',
      targetIds: [String(i % 2 === 0 ? user._id : other._id)],
      title: `Item ${i}`,
      body: `Message ${i}`,
      type: i % 3 === 0 ? 'electricity_bill' : 'announcement',
      recipientUserIds: [i % 2 === 0 ? user._id : other._id],
      unreadBy: i % 4 === 0 ? [user._id] : [],
      hasUnread: i % 4 === 0,
      sentAt: new Date(now - i * 1000),
    }));
    await Notification.insertMany(docs);

    // 1. Admin unfiltered list
    const adminPlan = await Notification.find({})
      .sort({ sentAt: -1 })
      .skip(0)
      .limit(20)
      .explain('executionStats');
    const adminStages = collectPlanStages(
      (adminPlan as unknown as Record<string, unknown>).queryPlanner,
    );
    expect(adminStages).toContain('IXSCAN');
    expect(adminStages).not.toContain('SORT');

    // 2. Admin type-filtered list
    const typePlan = await Notification.find({ type: 'electricity_bill' })
      .sort({ sentAt: -1 })
      .skip(0)
      .limit(20)
      .explain('executionStats');
    const typeStages = collectPlanStages(
      (typePlan as unknown as Record<string, unknown>).queryPlanner,
    );
    expect(typeStages).toContain('IXSCAN');
    expect(typeStages).not.toContain('SORT');

    // 3. Unread-only list
    const unreadPlan = await Notification.find({ unreadBy: user._id })
      .sort({ sentAt: -1 })
      .skip(0)
      .limit(20)
      .explain('executionStats');
    const unreadStages = collectPlanStages(
      (unreadPlan as unknown as Record<string, unknown>).queryPlanner,
    );
    expect(unreadStages).toContain('IXSCAN');
    expect(unreadStages).not.toContain('SORT');

    // 4. Resident history list ($or on recipientUserIds and unreadBy)
    const residentPlan = await Notification.find({
      $or: [{ recipientUserIds: user._id }, { unreadBy: user._id }],
    })
      .sort({ sentAt: -1 })
      .skip(0)
      .limit(20)
      .explain('executionStats');
    const residentStages = collectPlanStages(
      (residentPlan as unknown as Record<string, unknown>).queryPlanner,
    );
    expect(residentStages).toContain('IXSCAN');
    expect(residentStages).not.toContain('SORT');

    // Verify listNotifications ordering and isRead derivation remain intact
    const listed = await listNotifications(String(user._id), 'tenant', 1, 10);
    expect(listed.total).toBe(30);
    expect(listed.notifications).toHaveLength(10);
    for (let i = 1; i < listed.notifications.length; i++) {
      const prev = new Date(String(listed.notifications[i - 1]?.sentAt)).getTime();
      const curr = new Date(String(listed.notifications[i]?.sentAt)).getTime();
      expect(prev).toBeGreaterThanOrEqual(curr);
    }
    expect(typeof listed.notifications[0]?.isRead).toBe('boolean');
  });

  it('sets hasUnread based on recipient count on creation and updates atomically on markAsRead and markAllAsRead', async () => {
    const user1 = await createTestUser('lifecycle-1');
    const user2 = await createTestUser('lifecycle-2');

    // Zero recipients -> hasUnread: false
    const emptyNotif = await createNotification({
      targetType: 'individual',
      targetIds: [String(new mongoose.Types.ObjectId())],
      title: 'Empty target',
      body: 'No active users match',
      type: 'announcement',
      sendPush: false,
    });
    expect(emptyNotif.hasUnread).toBe(false);
    expect((await getBadgeCounts()).unreadNotifications).toBe(0);

    // Multi-recipient broadcast -> hasUnread: true
    const broadcast = await createNotification({
      targetType: 'individual',
      targetIds: [String(user1._id), String(user2._id)],
      title: 'Shared notice',
      body: 'Please read',
      type: 'announcement',
      sendPush: false,
    });
    expect(broadcast.hasUnread).toBe(true);
    expect((await getBadgeCounts()).unreadNotifications).toBe(1);

    // Single-recipient notification for user1 -> hasUnread: true
    const single = await createNotification({
      targetType: 'individual',
      targetIds: [String(user1._id)],
      title: 'Personal notice',
      body: 'Just for user1',
      type: 'payment_reminder',
      sendPush: false,
    });
    expect(single.hasUnread).toBe(true);
    expect((await getBadgeCounts()).unreadNotifications).toBe(2);

    // user1 marks all as read:
    // - `single` should now have hasUnread: false
    // - `broadcast` still has user2 unread, so hasUnread stays true
    const markAllRes = await markAllAsRead(String(user1._id));
    expect(markAllRes.modifiedCount).toBe(2);

    const updatedSingle = await Notification.findById(single._id);
    const updatedBroadcast = await Notification.findById(broadcast._id);
    expect(updatedSingle?.unreadBy).toHaveLength(0);
    expect(updatedSingle?.hasUnread).toBe(false);
    expect(updatedBroadcast?.unreadBy.map(String)).toEqual([String(user2._id)]);
    expect(updatedBroadcast?.hasUnread).toBe(true);
    expect((await getBadgeCounts()).unreadNotifications).toBe(1);

    // user2 marks broadcast as read -> final recipient cleared, hasUnread becomes false
    const markOneRes = await markAsRead(String(broadcast._id), String(user2._id));
    expect(markOneRes.modifiedCount).toBe(1);

    const finalBroadcast = await Notification.findById(broadcast._id);
    expect(finalBroadcast?.unreadBy).toHaveLength(0);
    expect(finalBroadcast?.hasUnread).toBe(false);
    expect((await getBadgeCounts()).unreadNotifications).toBe(0);
  });

  it('keeps hasUnread accurate under concurrent markAsRead calls on the same broadcast', async () => {
    const user1 = await createTestUser('concurrent-1');
    const user2 = await createTestUser('concurrent-2');
    const user3 = await createTestUser('concurrent-3');

    // Case 1: 2 recipients read concurrently -> hasUnread becomes false
    const twoRecipientBroadcast = await createNotification({
      targetType: 'individual',
      targetIds: [String(user1._id), String(user2._id)],
      title: 'Two-user broadcast',
      body: 'Concurrent read test',
      type: 'announcement',
      sendPush: false,
    });

    const [res1, res2] = await Promise.all([
      markAsRead(String(twoRecipientBroadcast._id), String(user1._id)),
      markAsRead(String(twoRecipientBroadcast._id), String(user2._id)),
    ]);
    expect(res1.modifiedCount).toBe(1);
    expect(res2.modifiedCount).toBe(1);

    const afterTwo = await Notification.findById(twoRecipientBroadcast._id);
    expect(afterTwo?.unreadBy).toHaveLength(0);
    expect(afterTwo?.hasUnread).toBe(false);

    // Case 2: 3 recipients, 2 read concurrently -> 1 remains, hasUnread stays true
    const threeRecipientBroadcast = await createNotification({
      targetType: 'individual',
      targetIds: [String(user1._id), String(user2._id), String(user3._id)],
      title: 'Three-user broadcast',
      body: 'Partial concurrent read test',
      type: 'announcement',
      sendPush: false,
    });

    const [res3, res4] = await Promise.all([
      markAsRead(String(threeRecipientBroadcast._id), String(user1._id)),
      markAsRead(String(threeRecipientBroadcast._id), String(user2._id)),
    ]);
    expect(res3.modifiedCount).toBe(1);
    expect(res4.modifiedCount).toBe(1);

    const afterThree = await Notification.findById(threeRecipientBroadcast._id);
    expect(afterThree?.unreadBy.map(String)).toEqual([String(user3._id)]);
    expect(afterThree?.hasUnread).toBe(true);
    expect((await getBadgeCounts()).unreadNotifications).toBe(1);
  });

  it('backfills legacy notifications idempotently via backfillNotificationHasUnread', async () => {
    const u1 = new mongoose.Types.ObjectId();
    const u2 = new mongoose.Types.ObjectId();

    // Insert raw legacy documents bypassing Mongoose schema defaults
    await Notification.collection.insertMany([
      {
        targetType: 'individual',
        targetIds: [String(u1)],
        title: 'Legacy unread without hasUnread',
        body: 'Unread legacy doc',
        type: 'announcement',
        recipientUserIds: [u1],
        unreadBy: [u1],
        sentAt: new Date(),
        createdAt: new Date(),
      },
      {
        targetType: 'individual',
        targetIds: [String(u2)],
        title: 'Legacy read without hasUnread',
        body: 'Read legacy doc',
        type: 'announcement',
        recipientUserIds: [u2],
        unreadBy: [],
        sentAt: new Date(),
        createdAt: new Date(),
      },
      {
        targetType: 'individual',
        targetIds: [String(u1)],
        title: 'Stale false with unreadBy',
        body: 'Drifted doc 1',
        type: 'announcement',
        recipientUserIds: [u1],
        unreadBy: [u1],
        hasUnread: false,
        sentAt: new Date(),
        createdAt: new Date(),
      },
      {
        targetType: 'individual',
        targetIds: [String(u2)],
        title: 'Stale true with empty unreadBy',
        body: 'Drifted doc 2',
        type: 'announcement',
        recipientUserIds: [u2],
        unreadBy: [],
        hasUnread: true,
        sentAt: new Date(),
        createdAt: new Date(),
      },
    ]);

    const firstRun = await backfillNotificationHasUnread();
    expect(firstRun.markedUnreadModified).toBe(2);
    expect(firstRun.markedReadModified).toBe(2);

    const allDocs = await Notification.find({}).lean();
    const byTitle = new Map(allDocs.map((d) => [d.title, d]));
    expect(byTitle.get('Legacy unread without hasUnread')?.hasUnread).toBe(true);
    expect(byTitle.get('Legacy read without hasUnread')?.hasUnread).toBe(false);
    expect(byTitle.get('Stale false with unreadBy')?.hasUnread).toBe(true);
    expect(byTitle.get('Stale true with empty unreadBy')?.hasUnread).toBe(false);
    expect((await getBadgeCounts()).unreadNotifications).toBe(2);

    // Second run must be a no-op
    const secondRun = await backfillNotificationHasUnread();
    expect(secondRun.markedUnreadMatched).toBe(0);
    expect(secondRun.markedUnreadModified).toBe(0);
    expect(secondRun.markedReadMatched).toBe(0);
    expect(secondRun.markedReadModified).toBe(0);
  });
});

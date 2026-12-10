/**
 * Unit/integration tests for notification.service.ts with mocked ntfy.sh publisher.
 * Covers target resolution (all residents vs individual vs room), ntfy dispatch,
 * unread count, markAsRead, and markAllAsRead.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { User } from '../models/user.js';
import { publishToNtfy } from '../lib/ntfy.js';
import {
  createNotification,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
} from '../services/notification.service.js';
import { seedAdmin, seedFloorAndRoom, createTenantViaApi, uniquePhone } from './helpers.js';

describe('notification.service', () => {
  beforeEach(() => {
    vi.mocked(publishToNtfy).mockClear();
  });

  it('creates notification for individual user, dispatches ntfy push, and tracks unread count', async () => {
    const user = await User.create({
      name: 'Notif Resident',
      email: `notif-${Date.now()}@example.com`,
      phone: uniquePhone(),
      passwordHash: 'Secret1234!',
      role: 'tenant',
      isActive: true,
    });
    const userId = String(user._id);

    const doc = await createNotification({
      targetType: 'individual',
      targetIds: [userId],
      title: 'Water Maintenance',
      body: 'Scheduled 2-4 PM',
      type: 'emergency',
      sendPush: true,
    });

    expect(doc.title).toBe('Water Maintenance');
    expect(await getUnreadCount(userId)).toBe(1);
    expect(vi.mocked(publishToNtfy)).toHaveBeenCalledOnce();
    expect(vi.mocked(publishToNtfy).mock.calls[0]?.[0]).toMatchObject({
      title: 'Water Maintenance',
      priority: 5,
      tags: 'rotating_light',
    });

    const readRes = await markAsRead(String(doc._id), userId);
    expect(readRes.modifiedCount).toBe(1);
    expect(await getUnreadCount(userId)).toBe(0);
  });

  it('targetType "all" targets active tenants only (excludes admins) and markAllAsRead clears all', async () => {
    const { token, userId: adminId } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { userId: tenantUserId } = await createTenantViaApi(token, roomId, 'A');

    await createNotification({
      targetType: 'all',
      title: 'Notice 1',
      body: 'Body 1',
      type: 'meal_feedback',
      sendPush: false,
    });
    await createNotification({
      targetType: 'room',
      targetIds: [roomId],
      title: 'Room Notice',
      body: 'Body 2',
      type: 'payment_reminder',
      sendPush: false,
    });

    expect(await getUnreadCount(adminId)).toBe(0);
    expect(await getUnreadCount(tenantUserId)).toBe(2);
    expect(vi.mocked(publishToNtfy)).not.toHaveBeenCalled();

    const cleared = await markAllAsRead(tenantUserId);
    expect(cleared.modifiedCount).toBe(2);
    expect(await getUnreadCount(tenantUserId)).toBe(0);
  });
});

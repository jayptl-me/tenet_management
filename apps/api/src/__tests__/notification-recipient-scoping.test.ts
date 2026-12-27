import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { User } from '../models/user.js';
import type { INotificationDocument } from '../models/notification.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import notificationRoutes from '../routes/notifications.js';
import { serializeNotification } from '../services/notification.service.js';

type Json = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/notifications', notificationRoutes);
app.route('/', api);

async function req(
  method: string,
  path: string,
  token: string,
  body?: unknown,
): Promise<{ status: number; json: Json }> {
  const res = await app.request(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as Json };
}

let seq = 0;
async function seedUser(role: 'admin' | 'tenant' | 'guardian') {
  seq += 1;
  const user = await User.create({
    name: `${role}-${seq}`,
    email: `notif-scope-${role}-${seq}@example.com`,
    phone: `+9100${'10'}${String(String(30000000 + seq).slice(-8))
      .slice(-6)
      .padStart(6, '0')}`,
    passwordHash: 'dummyhash',
    role,
    isActive: true,
  });
  const token = await signAccessToken({
    sub: String(user._id),
    role,
    email: user.email,
  });
  return { id: String(user._id), token };
}

describe('Notification recipient & unread field scoping', () => {
  it('omits recipientUserIds and unreadBy for non-admin tenants while preserving isRead and admin arrays', async () => {
    const admin = await seedUser('admin');
    const tenant1 = await seedUser('tenant');
    const tenant2 = await seedUser('tenant');

    // Admin creates a broadcast notification to all active tenants
    const created = await req('POST', '/api/v1/notifications', admin.token, {
      targetType: 'all',
      title: 'Maintenance Notice',
      body: 'Water tank cleaning tomorrow at 10 AM.',
      type: 'announcement',
      sendPush: false,
    });
    expect(created.status).toBe(201);
    const createdData = created.json.data as Json;
    const notifId = String(createdData.id ?? createdData._id);

    // Non-admin tenant1 lists notifications
    const listRes = await req('GET', '/api/v1/notifications', tenant1.token);
    expect(listRes.status).toBe(200);
    const listItems = listRes.json.data as Json[];
    const listItem = listItems.find((n) => String(n.id ?? n._id) === notifId);
    expect(listItem).toBeDefined();
    expect(listItem!.isRead).toBe(false);
    expect('recipientUserIds' in listItem!).toBe(false);
    expect('unreadBy' in listItem!).toBe(false);
    expect(JSON.stringify(listItem)).not.toContain(tenant2.id);

    // Non-admin tenant1 fetches notification detail before tenant2 reads it
    const getBefore = await req('GET', `/api/v1/notifications/${notifId}`, tenant1.token);
    expect(getBefore.status).toBe(200);
    const beforeData = getBefore.json.data as Json;
    expect(beforeData.isRead).toBe(false);
    expect('recipientUserIds' in beforeData).toBe(false);
    expect('unreadBy' in beforeData).toBe(false);
    expect(JSON.stringify(beforeData)).not.toContain(tenant2.id);

    // tenant2 marks the notification as read
    const markTenant2 = await req(
      'PATCH',
      `/api/v1/notifications/${notifId}/read`,
      tenant2.token,
      {},
    );
    expect(markTenant2.status).toBe(200);

    // tenant1 still cannot see recipientUserIds/unreadBy or infer tenant2's read state
    const getAfter = await req('GET', `/api/v1/notifications/${notifId}`, tenant1.token);
    expect(getAfter.status).toBe(200);
    const afterData = getAfter.json.data as Json;
    expect(afterData.isRead).toBe(false);
    expect('recipientUserIds' in afterData).toBe(false);
    expect('unreadBy' in afterData).toBe(false);
    expect(JSON.stringify(afterData)).not.toContain(tenant2.id);

    // tenant1 marks the notification as read -> isRead flips to true, fields stay omitted
    const markTenant1 = await req(
      'PATCH',
      `/api/v1/notifications/${notifId}/read`,
      tenant1.token,
      {},
    );
    expect(markTenant1.status).toBe(200);

    const getAfterSelfRead = await req('GET', `/api/v1/notifications/${notifId}`, tenant1.token);
    expect(getAfterSelfRead.status).toBe(200);
    const selfReadData = getAfterSelfRead.json.data as Json;
    expect(selfReadData.isRead).toBe(true);
    expect('recipientUserIds' in selfReadData).toBe(false);
    expect('unreadBy' in selfReadData).toBe(false);

    // Admin caller still receives recipientUserIds and unreadBy on list, detail, and update
    const adminListRes = await req('GET', '/api/v1/notifications', admin.token);
    expect(adminListRes.status).toBe(200);
    const adminListItem = (adminListRes.json.data as Json[]).find(
      (n) => String(n.id ?? n._id) === notifId,
    );
    expect(adminListItem).toBeDefined();
    expect(Array.isArray(adminListItem!.recipientUserIds)).toBe(true);
    expect(adminListItem!.recipientUserIds).toContain(tenant1.id);
    expect(adminListItem!.recipientUserIds).toContain(tenant2.id);
    expect(Array.isArray(adminListItem!.unreadBy)).toBe(true);
    expect(adminListItem!.unreadBy).not.toContain(tenant1.id);
    expect(adminListItem!.unreadBy).not.toContain(tenant2.id);

    const adminDetailRes = await req('GET', `/api/v1/notifications/${notifId}`, admin.token);
    expect(adminDetailRes.status).toBe(200);
    const adminDetail = adminDetailRes.json.data as Json;
    expect(Array.isArray(adminDetail.recipientUserIds)).toBe(true);
    expect(adminDetail.recipientUserIds).toContain(tenant1.id);
    expect(adminDetail.recipientUserIds).toContain(tenant2.id);
    expect(Array.isArray(adminDetail.unreadBy)).toBe(true);

    const adminUpdateRes = await req('PUT', `/api/v1/notifications/${notifId}`, admin.token, {
      title: 'Maintenance Notice (Updated)',
    });
    expect(adminUpdateRes.status).toBe(200);
    const adminUpdated = adminUpdateRes.json.data as Json;
    expect(Array.isArray(adminUpdated.recipientUserIds)).toBe(true);
    expect(adminUpdated.recipientUserIds).toContain(tenant1.id);
    expect(adminUpdated.recipientUserIds).toContain(tenant2.id);
    expect(Array.isArray(adminUpdated.unreadBy)).toBe(true);
  });

  it('omits recipientUserIds and unreadBy for guardian callers', async () => {
    const admin = await seedUser('admin');
    const guardian = await seedUser('guardian');
    const tenant = await seedUser('tenant');

    const created = await req('POST', '/api/v1/notifications', admin.token, {
      targetType: 'individual',
      targetIds: [guardian.id, tenant.id],
      title: 'Guardian Update',
      body: 'Leave request approved.',
      type: 'service_update',
      sendPush: false,
    });
    expect(created.status).toBe(201);
    const notifId = String((created.json.data as Json).id ?? (created.json.data as Json)._id);

    const listRes = await req('GET', '/api/v1/notifications', guardian.token);
    expect(listRes.status).toBe(200);
    const item = (listRes.json.data as Json[]).find((n) => String(n.id ?? n._id) === notifId);
    expect(item).toBeDefined();
    expect(item!.isRead).toBe(false);
    expect('recipientUserIds' in item!).toBe(false);
    expect('unreadBy' in item!).toBe(false);

    const detailRes = await req('GET', `/api/v1/notifications/${notifId}`, guardian.token);
    expect(detailRes.status).toBe(200);
    const detail = detailRes.json.data as Json;
    expect(detail.isRead).toBe(false);
    expect('recipientUserIds' in detail).toBe(false);
    expect('unreadBy' in detail).toBe(false);
  });

  it('defaults serializeNotification to redact recipient arrays when role is omitted and handles legacy docs', () => {
    const legacyDoc = {
      _id: '507f1f77bcf86cd799439011',
      title: 'Legacy Notice',
      body: 'Old record without recipient arrays',
      type: 'announcement',
      targetType: 'all',
      targetIds: [],
    } as unknown as INotificationDocument;

    const serializedDefault = serializeNotification(legacyDoc, 'user-1');
    expect(serializedDefault.isRead).toBe(true);
    expect('recipientUserIds' in serializedDefault).toBe(false);
    expect('unreadBy' in serializedDefault).toBe(false);

    const serializedAdmin = serializeNotification(legacyDoc, 'user-1', 'admin');
    expect(serializedAdmin.isRead).toBe(true);
    expect(serializedAdmin.recipientUserIds).toEqual([]);
    expect(serializedAdmin.unreadBy).toEqual([]);
  });
});

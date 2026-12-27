import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { User } from '../models/user.js';
import { NoticePost } from '../models/noticePost.js';
import noticeRoutes from '../routes/notices.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;
const createUser = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/notices', noticeRoutes);
app.route('/', api);

async function req(method: string, path: string, token: string, body?: unknown) {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  let payload: string | undefined;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await app.request(path, { method, headers, body: payload });
  return { status: res.status, json: (await res.json()) as Json };
}

let seq = 0;
async function createTestUser(role: 'admin' | 'tenant' | 'guardian') {
  seq += 1;
  const doc = await createUser({
    name: `Notice ${role} ${seq}`,
    email: `notice-${role}-${seq}@example.com`,
    phone: `+9100${'10'}${String(String(10000000 + seq).slice(-8))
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

describe('notices route hardening', () => {
  describe('GET /notices search escaping', () => {
    it('returns 200 and matches literal regex metacharacters instead of 500', async () => {
      const admin = await createTestUser('admin');
      await NoticePost.create({
        title: '[Urgent] Lift maintenance tonight',
        content: 'The main elevator will be serviced from 10 PM to 11 PM.',
        authorId: new mongoose.Types.ObjectId(admin.id),
        targetType: 'all',
      });
      await NoticePost.create({
        title: 'Regular laundry schedule update',
        content: 'Laundry room hours remain unchanged this weekend.',
        authorId: new mongoose.Types.ObjectId(admin.id),
        targetType: 'all',
      });

      const res = await req('GET', '/api/v1/notices?search=%5B', admin.token);
      expect(res.status).toBe(200);
      const data = res.json.data as AnyDoc[];
      expect(data).toHaveLength(1);
      expect(data[0]?.title).toBe('[Urgent] Lift maintenance tonight');
    });

    it('ignores whitespace-only search queries after trimming', async () => {
      const admin = await createTestUser('admin');
      await NoticePost.create({
        title: 'Water tank cleaning notice',
        content: 'Water supply will pause for 30 minutes tomorrow morning.',
        authorId: new mongoose.Types.ObjectId(admin.id),
        targetType: 'all',
      });

      const res = await req('GET', '/api/v1/notices?search=%20%20', admin.token);
      expect(res.status).toBe(200);
      const data = res.json.data as AnyDoc[];
      expect(data).toHaveLength(1);
      expect(data[0]?.title).toBe('Water tank cleaning notice');
    });
  });

  describe('GET /notices/:id archive access', () => {
    it('returns 404 for non-admin callers on archived notices while keeping 200 for admin', async () => {
      const admin = await createTestUser('admin');
      const tenant = await createTestUser('tenant');
      const guardian = await createTestUser('guardian');

      const notice = await NoticePost.create({
        title: 'Archived roof access notice',
        content: 'Roof access was temporarily closed for waterproofing work.',
        authorId: new mongoose.Types.ObjectId(admin.id),
        targetType: 'all',
        archivedAt: new Date(),
        archivedBy: new mongoose.Types.ObjectId(admin.id),
      });

      const tenantRes = await req('GET', `/api/v1/notices/${notice._id}`, tenant.token);
      expect(tenantRes.status).toBe(404);

      const guardianRes = await req('GET', `/api/v1/notices/${notice._id}`, guardian.token);
      expect(guardianRes.status).toBe(404);

      const adminRes = await req('GET', `/api/v1/notices/${notice._id}`, admin.token);
      expect(adminRes.status).toBe(200);
      expect(String((adminRes.json.data as AnyDoc)._id)).toBe(String(notice._id));
    });
  });

  describe('PUT /notices/:id effective target validation', () => {
    it.each(['floor', 'room', 'individual'] as const)(
      'rejects clearing targetIds with 400 and preserves existing targetIds for %s notices',
      async (targetType) => {
        const admin = await createTestUser('admin');
        const originalTargetId = new mongoose.Types.ObjectId().toString();
        const notice = await NoticePost.create({
          title: `Scoped ${targetType} notice title`,
          content: 'This notice targets a specific non-all audience group.',
          authorId: new mongoose.Types.ObjectId(admin.id),
          targetType,
          targetIds: [originalTargetId],
        });

        const res = await req('PUT', `/api/v1/notices/${notice._id}`, admin.token, {
          targetIds: [],
        });
        expect(res.status).toBe(400);
        expect((res.json.error as Json).message).toBe(
          'At least one target ID is required when audience is not All',
        );

        const stored = await NoticePost.findById(notice._id).lean();
        expect(stored?.targetType).toBe(targetType);
        expect(stored?.targetIds).toEqual([originalTargetId]);
      },
    );

    it('allows partial updates to title, content, or pinned on a room notice without resending targetIds', async () => {
      const admin = await createTestUser('admin');
      const roomId = new mongoose.Types.ObjectId().toString();
      const notice = await NoticePost.create({
        title: 'Room inspection reminder',
        content: 'Routine room inspection is scheduled for Friday afternoon.',
        authorId: new mongoose.Types.ObjectId(admin.id),
        targetType: 'room',
        targetIds: [roomId],
      });

      const res = await req('PUT', `/api/v1/notices/${notice._id}`, admin.token, {
        title: 'Updated room inspection reminder',
        pinned: true,
      });
      expect(res.status).toBe(200);
      const data = res.json.data as AnyDoc;
      expect(data.title).toBe('Updated room inspection reminder');
      expect(data.pinned).toBe(true);
      expect(data.targetIds).toEqual([roomId]);
    });

    it('allows switching targetType to all with empty or omitted targetIds', async () => {
      const admin = await createTestUser('admin');
      const roomId = new mongoose.Types.ObjectId().toString();
      const notice1 = await NoticePost.create({
        title: 'Room notice broadened to all',
        content: 'Originally scoped to one room, now broadcast to everyone.',
        authorId: new mongoose.Types.ObjectId(admin.id),
        targetType: 'room',
        targetIds: [roomId],
      });
      const notice2 = await NoticePost.create({
        title: 'Second room notice broadened to all',
        content: 'Originally scoped to one room, now broadcast without targetIds.',
        authorId: new mongoose.Types.ObjectId(admin.id),
        targetType: 'room',
        targetIds: [roomId],
      });

      const res1 = await req('PUT', `/api/v1/notices/${notice1._id}`, admin.token, {
        targetType: 'all',
        targetIds: [],
      });
      expect(res1.status).toBe(200);
      expect((res1.json.data as AnyDoc).targetType).toBe('all');
      expect((res1.json.data as AnyDoc).targetIds).toEqual([]);

      const res2 = await req('PUT', `/api/v1/notices/${notice2._id}`, admin.token, {
        targetType: 'all',
      });
      expect(res2.status).toBe(200);
      expect((res2.json.data as AnyDoc).targetType).toBe('all');
    });
  });
});

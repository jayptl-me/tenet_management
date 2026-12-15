import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import {
  notFound,
  badRequest,
  parseId,
  parsePagination,
  buildSearchRegex,
} from '../lib/routeUtils.js';
import { NoticePost } from '../models/noticePost.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { Guardian } from '../models/guardian.js';
import { requireFeature, requireGuardianPortal } from '../middleware/featureFlags.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { createNotification } from '../services/notification.service.js';
import { archiveOrDelete } from '../lib/archive-or-delete.js';
import { resolveTargetsBatch } from '../lib/targetResolver.js';

const notices = new Hono();
notices.use('*', requireFeature('noticeBoardEnabled'));

/**
 * N1/N2: Resolve floor/room for portal notice feed from tenant (or guardian ward),
 * not from JWT (JWT only has sub + role).
 */
async function resolvePortalTargetContext(user: {
  sub: string;
  role: string;
}): Promise<{ floorId?: string; roomId?: string; userId: string }> {
  const userId = user.sub;
  if (user.role === 'tenant') {
    const tenant = await Tenant.findOne({ userId, isActive: true } as Record<string, unknown>)
      .select('roomId')
      .lean();
    if (!tenant?.roomId) return { userId };
    const roomId = String(tenant.roomId);
    const room = await Room.findById(tenant.roomId).select('floorId').lean();
    return {
      userId,
      roomId,
      floorId: room?.floorId ? String(room.floorId) : undefined,
    };
  }
  if (user.role === 'guardian') {
    const guardian = await Guardian.findOne({
      userId,
      isActive: true,
    } as Record<string, unknown>)
      .select('tenantId')
      .lean();
    if (!guardian?.tenantId) return { userId };
    const tenant = await Tenant.findById(guardian.tenantId).select('roomId isActive').lean();
    if (!tenant?.roomId || tenant.isActive === false) return { userId };
    const roomId = String(tenant.roomId);
    const room = await Room.findById(tenant.roomId).select('floorId').lean();
    return {
      userId,
      roomId,
      floorId: room?.floorId ? String(room.floorId) : undefined,
    };
  }
  return { userId };
}

// ── Schemas ─────────────────────────────────────────────
const createNoticeSchema = z
  .strictObject({
    title: z
      .string()
      .min(5, 'Title must be at least 5 characters')
      .max(200, 'Title cannot exceed 200 characters')
      .trim(),
    content: z
      .string()
      .min(10, 'Content must be at least 10 characters')
      .max(5000, 'Content cannot exceed 5000 characters')
      .trim(),
    pinned: z.boolean().optional().default(false),
    targetType: z.enum(['all', 'floor', 'room', 'individual']),
    targetIds: z.array(z.string()).optional().default([]),
  })
  .refine((d) => d.targetType === 'all' || (d.targetIds && d.targetIds.length > 0), {
    message: 'At least one target ID is required when audience is not All',
    path: ['targetIds'],
  });

const updateNoticeSchema = z
  .strictObject({
    title: z
      .string()
      .min(5, 'Title must be at least 5 characters')
      .max(200, 'Title cannot exceed 200 characters')
      .trim()
      .optional(),
    content: z
      .string()
      .min(10, 'Content must be at least 10 characters')
      .max(5000, 'Content cannot exceed 5000 characters')
      .trim()
      .optional(),
    pinned: z.boolean().optional(),
    targetType: z.enum(['all', 'floor', 'room', 'individual']).optional(),
    targetIds: z.array(z.string()).optional(),
  })
  .refine(
    (d) => !d.targetType || d.targetType === 'all' || (d.targetIds && d.targetIds.length > 0),
    {
      message: 'At least one target ID is required when audience is not All',
      path: ['targetIds'],
    },
  );

export function buildNoticeFilter(c: Context): {
  filter: Record<string, unknown>;
  empty?: boolean;
} {
  const targetType = c.req.query('targetType');
  const search = c.req.query('search')?.trim();

  const filter: Record<string, unknown> = { archivedAt: null };
  if (targetType && ['all', 'floor', 'room', 'individual'].includes(targetType)) {
    filter.targetType = targetType;
  }
  const searchRegex = buildSearchRegex(search);
  if (searchRegex) {
    filter.title = searchRegex;
  }

  return { filter };
}

// ── GET /notices ────────────────────────────────────────
notices.get('/', authGuard, requireGuardianPortal(), async (c) => {
  const user = c.get('user');

  // Admin list with pagination (admin UI uses this endpoint)
  if (user.role === 'admin') {
    const pagination = parsePagination(c);
    const { filter } = buildNoticeFilter(c);

    const [data, total] = await Promise.all([
      NoticePost.find(filter)
        .sort({ pinned: -1, createdAt: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .populate('author', 'name email')
        .lean(),
      NoticePost.countDocuments(filter),
    ]);

    const resolvedByRow = await resolveTargetsBatch(
      data.map((row) => ({
        targetType: row.targetType,
        targetIds: row.targetIds,
      })),
    );
    const enriched = data.map((row, idx) => ({
      ...row,
      resolvedTargets: resolvedByRow[idx] ?? [],
    }));

    return c.json({
      success: true,
      data: enriched,
      meta: {
        total,
        page: pagination.page,
        limit: pagination.limit,
        totalPages: Math.ceil(total / pagination.limit),
      },
    });
  }

  // Tenant/guardian feed — resolve room/floor from DB (JWT has no floorId)
  const ctx = await resolvePortalTargetContext({ sub: user.sub, role: user.role });
  const orConditions: Record<string, unknown>[] = [{ targetType: 'all' }];

  if (ctx.floorId) {
    orConditions.push({
      targetType: 'floor',
      targetIds: ctx.floorId,
    });
  }

  if (ctx.roomId) {
    orConditions.push({
      targetType: 'room',
      targetIds: ctx.roomId,
    });
  }

  orConditions.push({
    targetType: 'individual',
    targetIds: ctx.userId,
  });

  const { page, limit, skip } = parsePagination(c);
  const [data, total] = await Promise.all([
    NoticePost.find({ $or: orConditions, archivedAt: null })
      .sort({ pinned: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      // F1-22: this branch only serves tenant/guardian feeds — author name, no email.
      .populate('author', 'name')
      .lean(),
    NoticePost.countDocuments({ $or: orConditions, archivedAt: null }),
  ]);

  return c.json({
    success: true,
    data,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

// ── GET /notices/:id ────────────────────────────────────
notices.get('/:id', authGuard, requireGuardianPortal(), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid notice ID');

  const user = c.get('user');
  // F1-22: staff email rides admin payloads only.
  const notice = await NoticePost.findById(id)
    .populate('author', user.role === 'admin' ? 'name email' : 'name')
    .lean();
  if (!notice) return notFound(c, 'Notice');
  if (user.role !== 'admin') {
    if (notice.archivedAt) return notFound(c, 'Notice');
    const ctx = await resolvePortalTargetContext({ sub: user.sub, role: user.role });
    const targetIds = notice.targetIds ?? [];
    const isAudience =
      notice.targetType === 'all' ||
      (notice.targetType === 'floor' && ctx.floorId && targetIds.includes(ctx.floorId)) ||
      (notice.targetType === 'room' && ctx.roomId && targetIds.includes(ctx.roomId)) ||
      (notice.targetType === 'individual' && targetIds.includes(ctx.userId));
    if (!isAudience) return notFound(c, 'Notice');
  }

  if (user.role === 'admin') {
    const [resolvedTargets] = await resolveTargetsBatch([
      {
        targetType: notice.targetType,
        targetIds: notice.targetIds,
      },
    ]);
    return c.json({
      success: true,
      data: { ...notice, resolvedTargets: resolvedTargets ?? [] },
    });
  }

  return c.json({ success: true, data: notice });
});

// ── POST /notices ───────────────────────────────────────
notices.post('/', authGuard, adminOnly, zValidator('json', createNoticeSchema), async (c) => {
  const body = c.req.valid('json');
  const user = c.get('user');

  const notice = await (
    NoticePost as unknown as { create: (doc: Record<string, unknown>) => Promise<{ _id: string }> }
  ).create({
    ...body,
    authorId: user.sub,
  });

  const noticeId = String((notice as { _id: string })._id);
  await writeAuditLog({
    userId: user.sub,
    action: 'create',
    resource: 'notice',
    resourceId: noticeId,
    details: { title: body.title, targetType: body.targetType },
  });

  void createNotification({
    targetType: body.targetType,
    targetIds: body.targetIds ?? [],
    title: body.title,
    body: body.content.length > 120 ? `${body.content.slice(0, 117)}...` : body.content,
    type: 'announcement',
    data: { noticeId },
    sendPush: true,
  }).catch(() => {});

  const populated = await NoticePost.findById(noticeId).populate('author', 'name email').lean();

  return c.json({ success: true, data: populated }, 201);
});

// ── PUT /notices/:id ────────────────────────────────────
notices.put('/:id', authGuard, adminOnly, zValidator('json', updateNoticeSchema), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid notice ID');

  const body = c.req.valid('json');
  const user = c.get('user');

  const existing = await NoticePost.findById(id).select('targetType targetIds').lean();
  if (!existing) return notFound(c, 'Notice');

  const effectiveTargetType = body.targetType ?? existing.targetType;
  const effectiveTargetIds = body.targetIds ?? existing.targetIds ?? [];
  if (effectiveTargetType !== 'all' && effectiveTargetIds.length === 0) {
    return badRequest(c, 'At least one target ID is required when audience is not All');
  }

  const notice = await NoticePost.findByIdAndUpdate(id, body, {
    returnDocument: 'after',
    runValidators: true,
  })
    .populate('author', 'name email')
    .lean();

  if (!notice) return notFound(c, 'Notice');

  await writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'notice',
    resourceId: id,
    details: { fields: Object.keys(body) },
  });

  return c.json({ success: true, data: notice });
});

// ── DELETE /notices/:id ─────────────────────────────────
notices.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid notice ID');

  const user = c.get('user');
  const notice = await NoticePost.findById(id);
  if (!notice) return notFound(c, 'Notice');

  await archiveOrDelete(notice, {
    everPublished: true,
    reason: c.req.query('reason'),
    userId: user.sub,
    resource: 'notice',
  });

  return c.json({ success: true, data: { message: 'Notice archived' } });
});

export default notices;

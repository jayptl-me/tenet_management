import {
  PaginatedResponseSchema,
  bearerSecurity,
  createOpenAPIHono,
  createRoute,
  defaultErrorResponses,
  idParam,
  jsonBody,
  jsonSuccess,
  paginationQuery,
  registerRoute,
  z,
} from '../lib/openapi.js';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { notFound, badRequest, parseId, parsePagination } from '../lib/routeUtils.js';
import { NoticePost } from '../models/noticePost.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { Guardian } from '../models/guardian.js';
import { requireFeature } from '../middleware/featureFlags.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { createNotification } from '../services/notification.service.js';

const notices = createOpenAPIHono();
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

// ── GET /notices ────────────────────────────────────────
registerRoute(
  notices,
  createRoute({
  method: 'get',
  path: '/',
  tags: ['Notices'],
  summary: 'GET Notices',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { query: z.object({ ...paginationQuery, targetType: z.string().optional(), search: z.string().optional() }) },
  responses: { 200: jsonSuccess('GET Notices', PaginatedResponseSchema), ...defaultErrorResponses },
  }),
  async (c) => {
  const user = c.get('user');

  // Admin list with pagination (admin UI uses this endpoint)
  if (user.role === 'admin') {
    const pagination = parsePagination(c);
    const targetType = c.req.query('targetType');
    const search = c.req.query('search');

    const filter: Record<string, unknown> = {};
    if (targetType && ['all', 'floor', 'room', 'individual'].includes(targetType)) {
      filter.targetType = targetType;
    }
    if (search) {
      filter.title = { $regex: search, $options: 'i' };
    }

    const [data, total] = await Promise.all([
      NoticePost.find(filter)
        .sort({ pinned: -1, createdAt: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .populate('author', 'name email')
        .lean(),
      NoticePost.countDocuments(filter),
    ]);

    return c.json({
      success: true,
      data,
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
    NoticePost.find({ $or: orConditions })
      .sort({ pinned: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('author', 'name email')
      .lean(),
    NoticePost.countDocuments({ $or: orConditions }),
  ]);

  return c.json({
    success: true,
    data,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
},
);

// ── GET /notices/:id ────────────────────────────────────
registerRoute(
  notices,
  createRoute({
  method: 'get',
  path: '/{id}',
  tags: ['Notices'],
  summary: 'GET Notices /:id',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('GET Notices /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid notice ID');

  const notice = await NoticePost.findById(id).populate('author', 'name email').lean();
  if (!notice) return notFound(c, 'Notice');

  const user = c.get('user');
  if (user.role !== 'admin') {
    const ctx = await resolvePortalTargetContext({ sub: user.sub, role: user.role });
    const targetIds = notice.targetIds ?? [];
    const isAudience =
      notice.targetType === 'all' ||
      (notice.targetType === 'floor' && ctx.floorId && targetIds.includes(ctx.floorId)) ||
      (notice.targetType === 'room' && ctx.roomId && targetIds.includes(ctx.roomId)) ||
      (notice.targetType === 'individual' && targetIds.includes(ctx.userId));
    if (!isAudience) return notFound(c, 'Notice');
  }

  return c.json({ success: true, data: notice });
},
);

// ── POST /notices ───────────────────────────────────────
registerRoute(
  notices,
  createRoute({
  method: 'post',
  path: '/',
  tags: ['Notices'],
  summary: 'POST Notices',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { ...jsonBody(createNoticeSchema) },
  responses: { 201: jsonSuccess('POST Notices created'), 200: jsonSuccess('POST Notices'), ...defaultErrorResponses },
  }),
  async (c) => {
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
},
);

// ── PUT /notices/:id ────────────────────────────────────
registerRoute(
  notices,
  createRoute({
  method: 'put',
  path: '/{id}',
  tags: ['Notices'],
  summary: 'PUT Notices /:id',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { params: idParam, ...jsonBody(updateNoticeSchema) },
  responses: { 200: jsonSuccess('PUT Notices /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid notice ID');

  const body = c.req.valid('json');
  const user = c.get('user');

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
},
);

// ── DELETE /notices/:id ─────────────────────────────────
registerRoute(
  notices,
  createRoute({
  method: 'delete',
  path: '/{id}',
  tags: ['Notices'],
  summary: 'DELETE Notices /:id',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('DELETE Notices /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid notice ID');

  const user = c.get('user');
  const notice = await NoticePost.findByIdAndDelete(id);
  if (!notice) return notFound(c, 'Notice');

  await writeAuditLog({
    userId: user.sub,
    action: 'delete',
    resource: 'notice',
    resourceId: id,
  });

  return c.json({ success: true, data: { message: 'Notice deleted' } });
},
);

export default notices;

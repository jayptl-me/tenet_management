import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { authGuard } from '../middleware/auth.js';
import { adminOnly, tenantOnly } from '../middleware/roles.js';
import {
  notFound,
  badRequest,
  parseId,
  parsePagination,
  safeFilter,
  buildSearchRegex,
} from '../lib/routeUtils.js';
import {
  aggregateStatusCounts,
  parseIncludeSet,
  type AggregateModel,
} from '../lib/statusCounts.js';
import { Visitor } from '../models/visitor.js';
import { Tenant } from '../models/tenant.js';
import mongoose from 'mongoose';
import { requireFeature } from '../middleware/featureFlags.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { createNotification } from '../services/notification.service.js';
import { logger } from '../lib/logger.js';
import type { INotificationType } from '@pg/types';
import { getActiveRegionalProfile, validateRegionalPhone } from '../lib/regional.js';

const visitors = new Hono();
visitors.use('*', requireFeature('visitorManagementEnabled'));

// ── Schemas ─────────────────────────────────────────────
const createVisitorSchema = z.strictObject({
  tenantId: z.string().optional(),
  visitorName: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name cannot exceed 100 characters'),
  visitorPhone: z.string().trim().min(7, 'Invalid phone number').max(20, 'Invalid phone number'),
  purpose: z.string().min(1, 'Purpose is required').max(200),
  expectedArrival: z.string().min(1, 'Expected arrival is required'),
});

// P1-V1: status transitions only via /arrive, /depart, /approve, /cancel — not free PUT
const updateVisitorSchema = z.strictObject({
  visitorName: z.string().min(2).max(100).optional(),
  visitorPhone: z
    .string()
    .trim()
    .min(7, 'Invalid phone number')
    .max(20, 'Invalid phone number')
    .optional(),
  purpose: z.string().min(1).max(200).optional(),
  expectedArrival: z.string().optional(),
});

/** Normalize lean visitor for FE (name aliases + keep raw fields). */
export function mapVisitor(doc: Record<string, unknown>) {
  return {
    ...doc,
    visitorName: doc.visitorName ?? doc.name,
    visitorPhone: doc.visitorPhone ?? doc.phone,
    name: doc.visitorName ?? doc.name,
    phone: doc.visitorPhone ?? doc.phone,
  };
}

// ── Resident notifications ────────────────────────────────
// A visitor pass is a gate decision the resident is waiting on: they
// registered the visit and they have no other way to learn what the gate did
// with it. The recipient is the tenant who registered the visitor, resolved
// from the visitor record itself, never from a client-supplied id. A failed
// push is logged and never undoes the write it follows.

/**
 * Sends one notification to the user who owns the tenant a visitor belongs to.
 *
 * Failures are logged, never thrown: the gate write already happened and must
 * not be undone by a push that did not go out.
 */
async function notifyTenantOfVisitor(
  tenantId: unknown,
  notification: {
    title: string;
    body: string;
    type: INotificationType;
    data?: Record<string, string>;
  },
): Promise<void> {
  const tenantIdStr = String(tenantId ?? '');
  try {
    if (!parseId(tenantIdStr)) {
      logger.warn({ tenantId: tenantIdStr }, 'Visitor notification skipped: invalid tenant id');
      return;
    }
    const tenantRaw = await Tenant.findById(tenantIdStr).select('userId').lean();
    const userId = (tenantRaw as { userId?: unknown } | null)?.userId;
    if (!tenantRaw || !userId) {
      logger.warn({ tenantId: tenantIdStr }, 'Visitor notification skipped: tenant has no user');
      return;
    }
    await createNotification({
      targetType: 'individual',
      targetIds: [String(userId)],
      title: notification.title,
      body: notification.body,
      type: notification.type,
      data: notification.data ?? {},
      sendPush: true,
    });
  } catch (err) {
    logger.error({ err, tenantId: tenantIdStr }, 'Failed to notify tenant about a visitor');
  }
}

// ── POST /visitors — admin or tenant ────────────────────
visitors.post('/', authGuard, zValidator('json', createVisitorSchema), async (c) => {
  const body = c.req.valid('json');
  const regional = await getActiveRegionalProfile();
  body.visitorPhone = validateRegionalPhone(body.visitorPhone, regional, 'visitorPhone');
  const user = c.get('user');
  const role = user?.role;

  let tenantId = body.tenantId;

  if (role === 'tenant') {
    const tenant = await Tenant.findOne(safeFilter({ userId: user.sub, isActive: true })).lean();
    if (!tenant) {
      return notFound(c, 'Active tenant profile');
    }
    // Tenants can only register visitors against their own profile
    tenantId = String(tenant._id);
  } else if (role === 'admin') {
    if (!body.tenantId) {
      return badRequest(c, 'Tenant ID is required for admin visitor registration');
    }
    const tenant = await Tenant.findById(body.tenantId).lean();
    if (!tenant) return notFound(c, 'Tenant');
    if (tenant.isActive === false) {
      return c.json(
        {
          success: false,
          error: {
            code: 'TENANT_INACTIVE',
            message: 'Cannot register a visitor for a checked-out tenant. Reinstate them first.',
          },
        },
        409,
      );
    }
  } else {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only admins or tenants can register visitors.' },
      },
      403,
    );
  }

  const doc = new Visitor({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    visitorName: body.visitorName,
    visitorPhone: body.visitorPhone,
    purpose: body.purpose,
    expectedArrival: new Date(body.expectedArrival),
    status: 'expected',
  });
  await doc.save();

  const populated = await Visitor.findById(doc._id).populate(visitorTenantPopulate).lean();

  await writeAuditLog({
    userId: user.sub,
    action: 'create',
    resource: 'visitor',
    resourceId: String(doc._id),
    details: {
      visitorName: body.visitorName,
      visitorPhone: body.visitorPhone,
      purpose: body.purpose,
      tenantId,
    },
  });

  return c.json(
    { success: true, data: mapVisitor(populated as unknown as Record<string, unknown>) },
    201,
  );
});

// ── GET /visitors ───────────────────────────────────────
// Populates host tenant identity + room/bed/floor context so admin list, CSV
// export, and detail views render the full tenant -> room -> bed -> tenant
// chain without per-row fetches. bedId rides on the tenant document itself.
export const visitorTenantPopulate = {
  path: 'tenant',
  // A tenant document carries the identity-document and photo fields, so a
  // populate without a projection put every visitor row's host KYC handle in the
  // response. Only the context the list and CSV need is selected.
  select: 'bedId moveInDate isActive userId roomId',
  populate: [
    { path: 'user', select: 'name email phone' },
    {
      path: 'room',
      select: 'roomNumber floor',
      populate: { path: 'floor', select: 'label floorNumber' },
    },
  ],
};

const VISITOR_STATUS_KEYS = ['expected', 'arrived', 'departed', 'cancelled'] as const;

export function buildVisitorFilter(c: Context): {
  filter: Record<string, unknown>;
  baseFilter: Record<string, unknown>;
  empty?: boolean;
} {
  const baseFilter: Record<string, unknown> = { isArchived: { $ne: true }, archivedAt: null };

  const status = c.req.query('status');

  const tenantId = c.req.query('tenantId');
  if (tenantId && mongoose.Types.ObjectId.isValid(tenantId)) {
    baseFilter.tenantId = new mongoose.Types.ObjectId(tenantId);
  }

  const searchRegex = buildSearchRegex(c.req.query('search'));
  if (searchRegex) {
    baseFilter.$or = [{ visitorName: searchRegex }, { visitorPhone: searchRegex }];
  }

  const filter: Record<string, unknown> = status ? { ...baseFilter, status } : { ...baseFilter };

  return { filter, baseFilter };
}

visitors.get('/', authGuard, adminOnly, async (c) => {
  const { filter, baseFilter } = buildVisitorFilter(c);
  const includeStatusCounts = parseIncludeSet(c.req.query('include')).has('statusCounts');

  const pagination = parsePagination(c);
  const { sort, order, skip, limit, page } = pagination;

  const [raw, total, statusCounts] = await Promise.all([
    Visitor.find(safeFilter(filter))
      .sort({ [sort]: order === 'asc' ? 1 : -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .populate(visitorTenantPopulate)
      .lean(),
    Visitor.countDocuments(safeFilter(filter)),
    includeStatusCounts
      ? aggregateStatusCounts(
          Visitor as unknown as AggregateModel,
          baseFilter,
          'status',
          VISITOR_STATUS_KEYS,
        )
      : Promise.resolve(undefined),
  ]);

  const data = (raw as unknown[]).map((d) => mapVisitor(d as Record<string, unknown>));

  return c.json({
    success: true,
    data,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      ...(statusCounts ? { statusCounts } : {}),
    },
  });
});

// ── GET /visitors/my — static before /:id ────────────────
visitors.get('/my', authGuard, tenantOnly, async (c) => {
  const user = c.get('user');
  const tenant = await Tenant.findOne(safeFilter({ userId: user.sub, isActive: true })).lean();

  if (!tenant) {
    return notFound(c, 'Active tenant profile');
  }

  const raw = await Visitor.find(
    safeFilter({ tenantId: tenant._id, isArchived: { $ne: true }, archivedAt: null }),
  )
    .sort({ createdAt: -1 })
    .lean();

  const data = (raw as unknown[]).map((d) => mapVisitor(d as Record<string, unknown>));

  return c.json({ success: true, data });
});

// ── GET /visitors/:id ─────────────────────────────────
visitors.get('/:id', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid visitor ID');

  const visitor = await Visitor.findById(id)
    .populate({
      path: 'tenant',
      populate: [
        { path: 'user', select: 'name email phone' },
        {
          path: 'room',
          select: 'roomNumber floor',
          populate: { path: 'floor', select: 'label floorNumber' },
        },
      ],
    })
    .populate('approvedBy', 'name')
    .lean();

  if (!visitor) return notFound(c, 'Visitor');

  // Ownership: admin any; tenant only own visitors
  const user = c.get('user');
  const role = user?.role;
  if (role === 'tenant') {
    const tenant = await Tenant.findOne(safeFilter({ userId: user.sub, isActive: true })).lean();
    if (!tenant || String(tenant._id) !== String(visitor.tenantId)) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only view your own visitors.' },
        },
        403,
      );
    }
  } else if (role !== 'admin') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only admins or tenants can view visitors.' },
      },
      403,
    );
  }

  return c.json({
    success: true,
    data: mapVisitor(visitor as unknown as Record<string, unknown>),
  });
});

// ── POST /visitors/:id/approve ──────────────────────────
visitors.post('/:id/approve', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid visitor ID');

  const user = c.get('user');
  const visitor = await Visitor.findById(id).lean();
  if (!visitor) return notFound(c, 'Visitor');

  // Transition state machine: only 'cancelled' visitors can be re-approved
  if (visitor.status !== 'cancelled') {
    return c.json(
      {
        success: false,
        error: {
          code: 'INVALID_TRANSITION',
          message: `Cannot approve a visitor with status '${visitor.status}'. Only cancelled visitors can be re-approved.`,
        },
      },
      409,
    );
  }

  const updated = await Visitor.findByIdAndUpdate(
    id,
    {
      status: 'expected',
      approvedBy: new mongoose.Types.ObjectId(user.sub),
    },
    { returnDocument: 'after' },
  ).lean();

  if (!updated) return notFound(c, 'Visitor');

  await writeAuditLog({
    userId: user.sub,
    action: 'visitor_approve',
    resource: 'visitor',
    resourceId: id,
    details: { previousStatus: 'cancelled', status: 'expected' },
  });

  // The resident registered this visit and is waiting at the gate for the
  // verdict. The gate allowed it in, so they must hear it from the server.
  const visitorName = String(
    (visitor as unknown as Record<string, unknown>).visitorName ?? 'your visitor',
  );
  await notifyTenantOfVisitor(visitor.tenantId, {
    title: 'Visitor approved',
    body: `Your visitor ${visitorName} has been approved and is expected at the gate.`,
    type: 'service_update',
    data: { visitorId: id },
  });

  return c.json({
    success: true,
    data: mapVisitor(updated as unknown as Record<string, unknown>),
  });
});

// ── POST /visitors/:id/arrive ───────────────────────────
visitors.post('/:id/arrive', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid visitor ID');

  const user = c.get('user');
  const role = user?.role;

  const visitor = await Visitor.findById(id).lean();
  if (!visitor) return notFound(c, 'Visitor');

  // Ownership: admin can act on any visitor; tenant can only act on their own
  if (role === 'tenant') {
    const tenant = await Tenant.findOne(safeFilter({ userId: user.sub, isActive: true })).lean();
    if (!tenant || String(tenant._id) !== String(visitor.tenantId)) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only manage your own visitors.' },
        },
        403,
      );
    }
  } else if (role !== 'admin') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only admins or tenants can manage visitors.' },
      },
      403,
    );
  }

  // Transition state machine: only 'expected' visitors can arrive
  if (visitor.status !== 'expected') {
    return c.json(
      {
        success: false,
        error: {
          code: 'INVALID_TRANSITION',
          message: `Cannot arrive a visitor with status '${visitor.status}'. Visitor must be in 'expected' state.`,
        },
      },
      409,
    );
  }

  const updated = await Visitor.findByIdAndUpdate(
    id,
    {
      status: 'arrived',
      actualArrival: new Date(),
    },
    { returnDocument: 'after' },
  ).lean();

  await writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'visitor',
    resourceId: id,
    details: { transition: 'arrive', previousStatus: 'expected', status: 'arrived' },
  });

  // The resident registered this visit and is waiting to hear what the gate
  // did with it. The gate says the guest is here, so they must hear it from
  // the server and not from the gate keeping a list.
  const visitorName = String(
    (visitor as unknown as Record<string, unknown>).visitorName ?? 'your visitor',
  );
  await notifyTenantOfVisitor(visitor.tenantId, {
    title: 'Visitor arrived',
    body: `Your visitor ${visitorName} has arrived at the gate.`,
    type: 'service_update',
    data: { visitorId: id },
  });

  return c.json({ success: true, data: mapVisitor(updated as unknown as Record<string, unknown>) });
});

// ── POST /visitors/:id/depart ───────────────────────────
visitors.post('/:id/depart', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid visitor ID');

  const user = c.get('user');
  const role = user?.role;

  const visitor = await Visitor.findById(id).lean();
  if (!visitor) return notFound(c, 'Visitor');

  // Ownership: admin can act on any visitor; tenant can only act on their own
  if (role === 'tenant') {
    const tenant = await Tenant.findOne(safeFilter({ userId: user.sub, isActive: true })).lean();
    if (!tenant || String(tenant._id) !== String(visitor.tenantId)) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only manage your own visitors.' },
        },
        403,
      );
    }
  } else if (role !== 'admin') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only admins or tenants can manage visitors.' },
      },
      403,
    );
  }

  // Transition state machine: only 'arrived' visitors can depart
  if (visitor.status !== 'arrived') {
    return c.json(
      {
        success: false,
        error: {
          code: 'INVALID_TRANSITION',
          message: `Cannot depart a visitor with status '${visitor.status}'. Visitor must be in 'arrived' state.`,
        },
      },
      409,
    );
  }

  const updated = await Visitor.findByIdAndUpdate(
    id,
    {
      status: 'departed',
      actualDeparture: new Date(),
    },
    { returnDocument: 'after' },
  ).lean();

  await writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'visitor',
    resourceId: id,
    details: { transition: 'depart', previousStatus: 'arrived', status: 'departed' },
  });

  // The guest is gone. The resident registered the visit and is the one who
  // has to know that the visit is over.
  const visitorName = String(
    (visitor as unknown as Record<string, unknown>).visitorName ?? 'your visitor',
  );
  await notifyTenantOfVisitor(visitor.tenantId, {
    title: 'Visitor departed',
    body: `Your visitor ${visitorName} has left the gate.`,
    type: 'service_update',
    data: { visitorId: id },
  });

  return c.json({ success: true, data: mapVisitor(updated as unknown as Record<string, unknown>) });
});

// ── POST /visitors/:id/cancel ───────────────────────────
// FSM: expected -> cancelled (only). Re-open via /approve.
visitors.post('/:id/cancel', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid visitor ID');

  const user = c.get('user');
  const role = user?.role;

  const visitor = await Visitor.findById(id).lean();
  if (!visitor) return notFound(c, 'Visitor');

  if (role === 'tenant') {
    const tenant = await Tenant.findOne(safeFilter({ userId: user.sub, isActive: true })).lean();
    if (!tenant || String(tenant._id) !== String(visitor.tenantId)) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only manage your own visitors.' },
        },
        403,
      );
    }
  } else if (role !== 'admin') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only admins or tenants can manage visitors.' },
      },
      403,
    );
  }

  if (visitor.status !== 'expected') {
    return c.json(
      {
        success: false,
        error: {
          code: 'INVALID_TRANSITION',
          message: `Cannot cancel a visitor with status '${visitor.status}'. Only expected visitors can be cancelled.`,
        },
      },
      409,
    );
  }

  const updated = await Visitor.findByIdAndUpdate(
    id,
    { status: 'cancelled' },
    { returnDocument: 'after' },
  ).lean();

  if (!updated) return notFound(c, 'Visitor');

  await writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'visitor',
    resourceId: id,
    details: { transition: 'cancel', previousStatus: 'expected', status: 'cancelled' },
  });

  return c.json({ success: true, data: mapVisitor(updated as unknown as Record<string, unknown>) });
});

// ── PUT /visitors/:id ───────────────────────────────────
visitors.put('/:id', authGuard, adminOnly, zValidator('json', updateVisitorSchema), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid visitor ID');

  const body = c.req.valid('json');
  if (body.visitorPhone !== undefined) {
    const regional = await getActiveRegionalProfile();
    body.visitorPhone = validateRegionalPhone(body.visitorPhone, regional, 'visitorPhone');
  }

  const updateData: Record<string, unknown> = {};
  if (body.visitorName !== undefined) updateData.visitorName = body.visitorName;
  if (body.visitorPhone !== undefined) updateData.visitorPhone = body.visitorPhone;
  if (body.purpose !== undefined) updateData.purpose = body.purpose;
  if (body.expectedArrival !== undefined)
    updateData.expectedArrival = new Date(body.expectedArrival);
  // status intentionally omitted — use arrive/depart/approve/cancel endpoints

  const visitor = await Visitor.findByIdAndUpdate(id, updateData, {
    returnDocument: 'after',
    runValidators: true,
  }).lean();
  if (!visitor) return notFound(c, 'Visitor');

  const user = c.get('user');
  await writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'visitor',
    resourceId: id,
    details: updateData,
  });

  return c.json({
    success: true,
    data: mapVisitor(visitor as unknown as Record<string, unknown>),
  });
});

// ── DELETE /visitors/:id — archive visitor pass ─────────
visitors.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid visitor ID');
  const user = c.get('user');
  const visitor = await Visitor.findById(id);
  if (!visitor) return notFound(c, 'Visitor');

  const archiveReason = c.req.query('reason')?.trim().slice(0, 500) || 'Archived by admin';

  if (!visitor.isArchived) {
    visitor.isArchived = true;
    visitor.archivedAt = new Date();
    visitor.archivedBy = user.sub as unknown as typeof visitor.archivedBy;
    visitor.archiveReason = archiveReason;
    await visitor.save();
  }

  await writeAuditLog({
    userId: user.sub,
    action: 'archive',
    resource: 'visitor',
    resourceId: id,
    details: {
      visitorName: visitor.visitorName,
      phone: visitor.visitorPhone,
      status: visitor.status,
      reason: archiveReason,
    },
  });

  return c.json({
    success: true,
    data: { message: 'Visitor pass archived', archived: true },
  });
});

export default visitors;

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
import { adminOnly, tenantOnly } from '../middleware/roles.js';
import { notFound, badRequest, parseId, parsePagination, safeFilter } from '../lib/routeUtils.js';
import { Visitor } from '../models/visitor.js';
import { Tenant } from '../models/tenant.js';
import mongoose from 'mongoose';
import { requireFeature } from '../middleware/featureFlags.js';
import { writeAuditLog } from '../lib/write-audit-log.js';

const visitors = createOpenAPIHono();
visitors.use('*', requireFeature('visitorManagementEnabled'));

// ── Schemas ─────────────────────────────────────────────
const createVisitorSchema = z.strictObject({
  tenantId: z.string().optional(),
  visitorName: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name cannot exceed 100 characters'),
  visitorPhone: z.string().regex(/^\+91[6-9]\d{9}$/, 'Must be +91 format Indian mobile number'),
  purpose: z.string().min(1, 'Purpose is required').max(200),
  expectedArrival: z.string().min(1, 'Expected arrival is required'),
});

// P1-V1: status transitions only via /arrive, /depart, /approve, /cancel — not free PUT
const updateVisitorSchema = z.strictObject({
  visitorName: z.string().min(2).max(100).optional(),
  visitorPhone: z
    .string()
    .regex(/^\+91[6-9]\d{9}$/, 'Must be +91 format Indian mobile number')
    .optional(),
  purpose: z.string().min(1).max(200).optional(),
  expectedArrival: z.string().optional(),
});

/** Normalize lean visitor for FE (name aliases + keep raw fields). */
function mapVisitor(doc: Record<string, unknown>) {
  return {
    ...doc,
    visitorName: doc.visitorName ?? doc.name,
    visitorPhone: doc.visitorPhone ?? doc.phone,
    name: doc.visitorName ?? doc.name,
    phone: doc.visitorPhone ?? doc.phone,
  };
}

// ── POST /visitors — admin or tenant ────────────────────
registerRoute(
  visitors,
  createRoute({
  method: 'post',
  path: '/',
  tags: ['Visitors'],
  summary: 'POST Visitors',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { ...jsonBody(createVisitorSchema) },
  responses: { 200: jsonSuccess('POST Visitors'), ...defaultErrorResponses },
  }),
  async (c) => {
  const body = c.req.valid('json');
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
},
);

// ── GET /visitors ───────────────────────────────────────
// Populates host tenant identity + room/bed/floor context so admin list, CSV
// export, and detail views render the full tenant -> room -> bed -> tenant
// chain without per-row fetches. bedId rides on the tenant document itself.
const visitorTenantPopulate = {
  path: 'tenant',
  populate: [
    { path: 'user', select: 'name email phone' },
    {
      path: 'room',
      select: 'roomNumber floor',
      populate: { path: 'floor', select: 'label floorNumber' },
    },
  ],
};

registerRoute(
  visitors,
  createRoute({
  method: 'get',
  path: '/',
  tags: ['Visitors'],
  summary: 'GET Visitors',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { query: z.object({ ...paginationQuery, status: z.string().optional(), tenantId: z.string().optional(), search: z.string().optional() }) },
  responses: { 200: jsonSuccess('GET Visitors', PaginatedResponseSchema), ...defaultErrorResponses },
  }),
  async (c) => {
  const filter: Record<string, unknown> = {};

  const status = c.req.query('status');
  if (status) filter.status = status;

  const tenantId = c.req.query('tenantId');
  if (tenantId && mongoose.Types.ObjectId.isValid(tenantId)) filter.tenantId = tenantId;

  const search = c.req.query('search')?.trim();
  if (search) {
    filter.$or = [
      { visitorName: { $regex: search, $options: 'i' } },
      { visitorPhone: { $regex: search, $options: 'i' } },
    ];
  }

  const pagination = parsePagination(c);
  const { sort, order, skip, limit, page } = pagination;

  const [raw, total] = await Promise.all([
    Visitor.find(safeFilter(filter))
      .sort({ [sort]: order === 'asc' ? 1 : -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .populate(visitorTenantPopulate)
      .lean(),
    Visitor.countDocuments(safeFilter(filter)),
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
    },
  });
},
);

// ── GET /visitors/my — static before /:id ────────────────
registerRoute(
  visitors,
  createRoute({
  method: 'get',
  path: '/my',
  tags: ['Visitors'],
  summary: 'GET Visitors /my',
  security: bearerSecurity,
  middleware: [authGuard, tenantOnly] as const,
  responses: { 200: jsonSuccess('GET Visitors /my'), ...defaultErrorResponses },
  }),
  async (c) => {
  const user = c.get('user');
  const tenant = await Tenant.findOne(safeFilter({ userId: user.sub, isActive: true })).lean();

  if (!tenant) {
    return notFound(c, 'Active tenant profile');
  }

  const raw = await Visitor.find(safeFilter({ tenantId: tenant._id }))
    .sort({ createdAt: -1 })
    .lean();

  const data = (raw as unknown[]).map((d) => mapVisitor(d as Record<string, unknown>));

  return c.json({ success: true, data });
},
);

// ── GET /visitors/:id ─────────────────────────────────
registerRoute(
  visitors,
  createRoute({
  method: 'get',
  path: '/{id}',
  tags: ['Visitors'],
  summary: 'GET Visitors /:id',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('GET Visitors /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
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
},
);

// ── POST /visitors/:id/approve ──────────────────────────
registerRoute(
  visitors,
  createRoute({
  method: 'post',
  path: '/{id}/approve',
  tags: ['Visitors'],
  summary: 'POST Visitors /:id/approve',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('POST Visitors /:id/approve'), ...defaultErrorResponses },
  }),
  async (c) => {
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

  return c.json({
    success: true,
    data: mapVisitor(updated as unknown as Record<string, unknown>),
  });
},
);

// ── POST /visitors/:id/arrive ───────────────────────────
registerRoute(
  visitors,
  createRoute({
  method: 'post',
  path: '/{id}/arrive',
  tags: ['Visitors'],
  summary: 'POST Visitors /:id/arrive',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('POST Visitors /:id/arrive'), ...defaultErrorResponses },
  }),
  async (c) => {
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

  return c.json({ success: true, data: mapVisitor(updated as unknown as Record<string, unknown>) });
},
);

// ── POST /visitors/:id/depart ───────────────────────────
registerRoute(
  visitors,
  createRoute({
  method: 'post',
  path: '/{id}/depart',
  tags: ['Visitors'],
  summary: 'POST Visitors /:id/depart',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('POST Visitors /:id/depart'), ...defaultErrorResponses },
  }),
  async (c) => {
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

  return c.json({ success: true, data: mapVisitor(updated as unknown as Record<string, unknown>) });
},
);

// ── POST /visitors/:id/cancel ───────────────────────────
// FSM: expected -> cancelled (only). Re-open via /approve.
registerRoute(
  visitors,
  createRoute({
  method: 'post',
  path: '/{id}/cancel',
  tags: ['Visitors'],
  summary: 'POST Visitors /:id/cancel',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('POST Visitors /:id/cancel'), ...defaultErrorResponses },
  }),
  async (c) => {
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
},
);

// ── PUT /visitors/:id ───────────────────────────────────
registerRoute(
  visitors,
  createRoute({
  method: 'put',
  path: '/{id}',
  tags: ['Visitors'],
  summary: 'PUT Visitors /:id',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { params: idParam, ...jsonBody(updateVisitorSchema) },
  responses: { 200: jsonSuccess('PUT Visitors /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid visitor ID');

  const body = c.req.valid('json');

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
},
);

// ── DELETE /visitors/:id ────────────────────────────────
registerRoute(
  visitors,
  createRoute({
  method: 'delete',
  path: '/{id}',
  tags: ['Visitors'],
  summary: 'DELETE Visitors /:id',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('DELETE Visitors /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
  const id = c.req.param('id');
  if (!/^[a-f\d]{24}$/i.test(id)) return badRequest(c, 'Invalid visitor ID');
  const user = c.get('user');
  const visitor = await Visitor.findByIdAndDelete(id);
  if (!visitor) return notFound(c, 'Visitor');

  await writeAuditLog({
    userId: user.sub,
    action: 'delete',
    resource: 'visitor',
    resourceId: id,
    details: { visitorName: visitor.visitorName, phone: visitor.visitorPhone },
  });

  return c.json({ success: true, data: { message: 'Visitor deleted' } });
},
);

export default visitors;

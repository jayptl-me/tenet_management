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
import { Asset } from '../models/asset.js';
import '../models/floor.js';
import '../models/room.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import mongoose from 'mongoose';

const assets = createOpenAPIHono();

// ── Cast helper for Mongoose 9 ──────────────────────────
type CreateFn = (doc: Record<string, unknown>) => Promise<unknown>;
const assetCreate = Asset.create.bind(Asset) as unknown as CreateFn;

// ── Schemas ─────────────────────────────────────────────
/** Accept ISO datetime or YYYY-MM-DD; store as Date. */
const optionalDateString = z
  .string()
  .optional()
  .refine((v) => !v || !Number.isNaN(Date.parse(v)), { message: 'Invalid date' });

const createAssetSchema = z.strictObject({
  name: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(120, 'Name cannot exceed 120 characters'),
  category: z.enum(['furniture', 'appliance', 'electronics', 'cleaning', 'other']),
  location: z
    .string()
    .min(1, 'Location is required')
    .max(160, 'Location cannot exceed 160 characters'),
  quantity: z.number().int().min(0, 'Quantity cannot be negative'),
  lowStockThreshold: z.number().int().min(0, 'Threshold cannot be negative').default(0),
  status: z
    .enum(['available', 'in_use', 'under_maintenance', 'damaged', 'retired'])
    .default('available'),
  purchasedDate: optionalDateString,
  lastServicedDate: optionalDateString,
  nextServiceDate: optionalDateString,
  notes: z.string().max(500, 'Notes cannot exceed 500 characters').optional(),
  floorId: z.string().min(1).optional().or(z.literal('')),
  roomId: z.string().min(1).optional().or(z.literal('')),
});

const updateAssetSchema = createAssetSchema.partial();

function toDateOrUndefined(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// ── GET /assets ─────────────────────────────────────────
registerRoute(
  assets,
  createRoute({
  method: 'get',
  path: '/',
  tags: ['Assets'],
  summary: 'GET Assets',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { query: z.object({ ...paginationQuery, category: z.string().optional(), status: z.string().optional(), search: z.string().optional() }) },
  responses: { 200: jsonSuccess('GET Assets', PaginatedResponseSchema), ...defaultErrorResponses },
  }),
  async (c) => {
  const { page, limit, skip } = parsePagination(c);
  const category = c.req.query('category');
  const status = c.req.query('status');
  const search = c.req.query('search');

  const filter: Record<string, unknown> = {};
  if (category) {
    if (!['furniture', 'appliance', 'electronics', 'cleaning', 'other'].includes(category)) {
      return badRequest(c, 'Invalid category filter', 'INVALID_CATEGORY');
    }
    filter.category = category;
  }
  if (status) {
    if (!['available', 'in_use', 'under_maintenance', 'damaged', 'retired'].includes(status)) {
      return badRequest(c, 'Invalid status filter', 'INVALID_STATUS');
    }
    filter.status = status;
  }
  if (search) {
    const escaped = String(search)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { location: { $regex: escaped, $options: 'i' } },
      { notes: { $regex: escaped, $options: 'i' } },
    ];
  }

  const [data, total] = await Promise.all([
    Asset.find(filter)
      .sort({ category: 1, name: 1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .populate('floorId', 'label floorNumber')
      .populate('roomId', 'roomNumber')
      .lean(),
    Asset.countDocuments(filter as Record<string, unknown>),
  ]);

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

// ── GET /assets/low-stock ───────────────────────────────
registerRoute(
  assets,
  createRoute({
  method: 'get',
  path: '/low-stock',
  tags: ['Assets'],
  summary: 'GET Assets /low-stock',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  responses: { 200: jsonSuccess('GET Assets /low-stock'), ...defaultErrorResponses },
  }),
  async (c) => {
  const data = await Asset.find({
    lowStockThreshold: { $gt: 0 },
    $expr: { $lte: ['$quantity', '$lowStockThreshold'] },
  })
    .sort({ category: 1, name: 1 } as Record<string, 1 | -1>)
    .lean();

  return c.json({ success: true, data });
},
);

// ── GET /assets/service-due ──────────────────────────────
registerRoute(
  assets,
  createRoute({
  method: 'get',
  path: '/service-due',
  tags: ['Assets'],
  summary: 'GET Assets /service-due',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  responses: { 200: jsonSuccess('GET Assets /service-due'), ...defaultErrorResponses },
  }),
  async (c) => {
  const now = new Date();
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const data = await Asset.find({
    nextServiceDate: { $ne: null, $lte: thirtyDaysFromNow },
    status: { $ne: 'retired' },
  } as Record<string, unknown>)
    .sort({ nextServiceDate: 1 } as Record<string, 1 | -1>)
    .lean();

  return c.json({ success: true, data });
},
);

// ── GET /assets/:id ─────────────────────────────────────
registerRoute(
  assets,
  createRoute({
  method: 'get',
  path: '/{id}',
  tags: ['Assets'],
  summary: 'GET Assets /:id',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('GET Assets /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid asset ID');

  const asset = await Asset.findById(id)
    .populate('floorId', 'label floorNumber')
    .populate('roomId', 'roomNumber')
    .lean();
  if (!asset) return notFound(c, 'Asset');

  return c.json({ success: true, data: asset });
},
);

// ── POST /assets ────────────────────────────────────────
registerRoute(
  assets,
  createRoute({
  method: 'post',
  path: '/',
  tags: ['Assets'],
  summary: 'POST Assets',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { ...jsonBody(createAssetSchema) },
  responses: { 201: jsonSuccess('POST Assets created'), 200: jsonSuccess('POST Assets'), ...defaultErrorResponses },
  }),
  async (c) => {
  const body = c.req.valid('json');
  const user = c.get('user');

  const created = await assetCreate({
    name: body.name,
    category: body.category,
    location: body.location,
    floorId: body.floorId ? new mongoose.Types.ObjectId(body.floorId) : null,
    roomId: body.roomId ? new mongoose.Types.ObjectId(body.roomId) : null,
    quantity: body.quantity,
    lowStockThreshold: body.lowStockThreshold,
    status: body.status,
    purchasedDate: toDateOrUndefined(body.purchasedDate) ?? null,
    lastServicedDate: toDateOrUndefined(body.lastServicedDate) ?? null,
    nextServiceDate: toDateOrUndefined(body.nextServiceDate) ?? null,
    notes: body.notes ?? '',
  });
  const asset = created as unknown as Record<string, unknown> & {
    name: string;
    category: string;
    quantity: number;
  };

  void writeAuditLog({
    userId: user.sub,
    action: 'create',
    resource: 'asset',
    resourceId: String((created as unknown as Record<string, unknown>)._id),
    details: {
      name: asset.name,
      category: asset.category,
      quantity: asset.quantity,
    },
  });

  return c.json({ success: true, data: asset }, 201);
},
);

// ── PUT /assets/:id ─────────────────────────────────────
registerRoute(
  assets,
  createRoute({
  method: 'put',
  path: '/{id}',
  tags: ['Assets'],
  summary: 'PUT Assets /:id',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { params: idParam, ...jsonBody(updateAssetSchema) },
  responses: { 200: jsonSuccess('PUT Assets /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid asset ID');

  const body = c.req.valid('json');
  const user = c.get('user');
  const update: Record<string, unknown> = { ...body };
  if (body.floorId !== undefined) {
    update.floorId = body.floorId ? new mongoose.Types.ObjectId(body.floorId) : null;
  }
  if (body.roomId !== undefined) {
    update.roomId = body.roomId ? new mongoose.Types.ObjectId(body.roomId) : null;
  }
  if (body.purchasedDate !== undefined) {
    update.purchasedDate = toDateOrUndefined(body.purchasedDate) ?? null;
  }
  if (body.lastServicedDate !== undefined) {
    update.lastServicedDate = toDateOrUndefined(body.lastServicedDate) ?? null;
  }
  if (body.nextServiceDate !== undefined) {
    update.nextServiceDate = toDateOrUndefined(body.nextServiceDate) ?? null;
  }

  const asset = await Asset.findByIdAndUpdate(id, update, {
    returnDocument: 'after',
    runValidators: true,
  }).lean();

  if (!asset) return notFound(c, 'Asset');

  void writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'asset',
    resourceId: id,
    details: {
      updatedFields: Object.keys(body),
    },
  });

  return c.json({ success: true, data: asset });
},
);

// ── DELETE /assets/:id ──────────────────────────────────
registerRoute(
  assets,
  createRoute({
  method: 'delete',
  path: '/{id}',
  tags: ['Assets'],
  summary: 'DELETE Assets /:id',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('DELETE Assets /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid asset ID');
  const user = c.get('user');

  const asset = await Asset.findByIdAndUpdate(
    id,
    { status: 'retired' },
    { returnDocument: 'after' },
  ).lean();

  if (!asset) return notFound(c, 'Asset');

  void writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'asset',
    resourceId: id,
    details: {
      name: asset.name,
      retired: true,
      previousStatus: 'active',
      status: 'retired',
    },
  });

  return c.json({ success: true, data: { message: 'Asset retired' } });
},
);

export default assets;

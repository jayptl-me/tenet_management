import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { parsePagination, safeFilter } from '../lib/routeUtils.js';
import { AuditLog } from '../models/auditLog.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import {
  createOpenAPIHono,
  createRoute,
  registerRoute,
  z,
  bearerSecurity,
  paginationQuery,
  jsonBody,
  jsonSuccess,
  PaginatedResponseSchema,
  defaultErrorResponses,
} from '../lib/openapi.js';

const audit = createOpenAPIHono();

// ── GET /audit-logs — paginated audit trail (admin only)
const listAuditLogsRoute = createRoute({
  method: 'get',
  path: '/',
  tags: ['AuditLogs'],
  summary: 'List paginated audit logs',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: {
    query: z.object({
      ...paginationQuery,
      action: z.string().optional(),
      resource: z.string().optional(),
      userId: z.string().optional(),
      fromDate: z.string().optional(),
      toDate: z.string().optional(),
    }),
  },
  responses: {
    200: jsonSuccess('Paginated audit logs', PaginatedResponseSchema),
    ...defaultErrorResponses,
  },
});

registerRoute(audit, listAuditLogsRoute, async (c) => {
  const { page, limit, skip } = parsePagination(c);
  const action = c.req.query('action');
  const resource = c.req.query('resource');
  const userId = c.req.query('userId');
  const fromDate = c.req.query('fromDate');
  const toDate = c.req.query('toDate');

  const filter: Record<string, unknown> = {};
  if (action) filter.action = action;
  if (resource) filter.resource = resource;
  if (userId) filter.userId = userId;

  if (fromDate || toDate) {
    const timestampFilter: Record<string, unknown> = {};
    if (fromDate) timestampFilter.$gte = new Date(fromDate);
    if (toDate) timestampFilter.$lte = new Date(toDate);
    filter.timestamp = timestampFilter;
  }

  const [data, total] = await Promise.all([
    AuditLog.find(safeFilter(filter))
      .sort({ timestamp: -1 } as Record<string, -1>)
      .skip(skip)
      .limit(limit)
      .populate('userId', 'name email role')
      .lean(),
    AuditLog.countDocuments(safeFilter(filter)),
  ]);

  return c.json({
    success: true,
    data,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

// ── GET /audit-logs/actions — list of distinct actions for filter dropdown
const listAuditActionsRoute = createRoute({
  method: 'get',
  path: '/actions',
  tags: ['AuditLogs'],
  summary: 'List distinct audit log actions',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  responses: {
    200: jsonSuccess('Distinct audit action names'),
    ...defaultErrorResponses,
  },
});

registerRoute(audit, listAuditActionsRoute, async (_c) => {
  const actions = await AuditLog.distinct('action');
  return _c.json({ success: true, data: actions });
});

// ── POST /audit-logs/log-export — log client-side export action
const logExportSchema = z.strictObject({
  resource: z.string().min(1),
  recordCount: z.number().int().min(0).optional(),
  format: z.enum(['csv', 'json']).optional(),
});

const logExportRoute = createRoute({
  method: 'post',
  path: '/log-export',
  tags: ['AuditLogs'],
  summary: 'Record a client-side data export event',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: {
    ...jsonBody(logExportSchema),
  },
  responses: {
    200: jsonSuccess('Export logged'),
    ...defaultErrorResponses,
  },
});

registerRoute(audit, logExportRoute, async (c) => {
  const { resource, recordCount, format } = c.req.valid('json');
  const user = c.get('user');

  await writeAuditLog({
    userId: user.sub,
    action: 'export',
    resource,
    details: { resource, recordCount: recordCount ?? 0, format: format ?? 'csv' },
  });

  return c.json({ success: true, message: 'Export logged successfully' });
});

export default audit;

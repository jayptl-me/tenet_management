import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { parsePagination, safeFilter } from '../lib/routeUtils.js';
import { AuditLog } from '../models/auditLog.js';
import { User } from '../models/user.js';
import { writeAuditLog } from '../lib/write-audit-log.js';

const audit = new Hono();

export async function buildAuditLogFilter(c: Context): Promise<{
  filter: Record<string, unknown>;
  empty?: boolean;
}> {
  const action = c.req.query('action');
  const resource = c.req.query('resource');
  // The record the entry is about. A trail that says "everything that ever
  // happened to any payment" is not the trail of one payment.
  const resourceId = c.req.query('resourceId');
  const userId = c.req.query('userId');
  const fromDate = c.req.query('fromDate');
  const toDate = c.req.query('toDate');
  const search = c.req.query('search')?.trim();

  const filter: Record<string, unknown> = {};
  if (action) filter.action = action;
  if (resource) filter.resource = resource;
  if (resourceId) filter.resourceId = resourceId;
  if (userId) filter.userId = userId;

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = { $regex: escaped, $options: 'i' };
    const users = await User.find({
      $or: [{ name: regex }, { email: regex }],
    })
      .select('_id')
      .lean();
    filter.$or = [
      { action: regex },
      { resource: regex },
      { resourceId: regex },
      { ip: regex },
      { userId: { $in: users.map((user) => user._id) } },
    ];
  }

  if (fromDate || toDate) {
    const timestampFilter: Record<string, unknown> = {};
    if (fromDate) timestampFilter.$gte = new Date(fromDate);
    if (toDate) timestampFilter.$lte = new Date(toDate);
    filter.timestamp = timestampFilter;
  }

  return { filter };
}

// ── GET /audit-logs — paginated audit trail (admin only)
audit.get('/', authGuard, adminOnly, async (c) => {
  const { page, limit, skip } = parsePagination(c);
  const { filter } = await buildAuditLogFilter(c);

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
audit.get('/actions', authGuard, adminOnly, async (_c) => {
  const actions = await AuditLog.distinct('action');
  return _c.json({ success: true, data: actions });
});

// ── POST /audit-logs/log-export — log client-side export action
const logExportSchema = z.strictObject({
  resource: z.string().min(1),
  recordCount: z.number().int().min(0).optional(),
  format: z.enum(['csv', 'json']).optional(),
});

audit.post('/log-export', authGuard, adminOnly, zValidator('json', logExportSchema), async (c) => {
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

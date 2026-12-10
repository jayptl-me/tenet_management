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
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { User } from '../models/user.js';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { parsePagination, parseId, notFound, badRequest, safeFilter } from '../lib/routeUtils.js';
import { requireFeature } from '../middleware/featureFlags.js';
import { todayInTZ, currentHourInTZ } from '../lib/dates.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import type mongoose from 'mongoose';

// ── Cast helpers for Mongoose 9 ─────────────────────────
type CreateOneFn = (doc: Record<string, unknown>) => Promise<unknown>;
const attendanceCreate = AttendanceRecord.create.bind(AttendanceRecord) as unknown as CreateOneFn;

// ── Zod Schemas ──────────────────────────────────────────

const checkInSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  method: z.enum(['manual', 'qr', 'app']).default('app'),
});

const checkOutSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
});

const timeString = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm (24-hour)')
  .optional();

const manualSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  status: z.enum(['present', 'absent', 'on_leave', 'not_returned']),
  checkIn: timeString,
  checkOut: timeString,
  method: z.enum(['manual', 'qr', 'app']).default('manual'),
  notes: z.string().max(500).optional(),
});

// ── Helper: get today's date string in YYYY-MM-DD (PG timezone) ──
function today(): string {
  return todayInTZ();
}

// ── Helper: map lean doc to frontend-friendly shape ─────
function mapRecord(doc: Record<string, unknown>) {
  const tenant = doc.tenantId as Record<string, unknown> | undefined;
  const tenantUser = tenant?.userId as Record<string, unknown> | undefined;
  const room = tenant?.roomId as Record<string, unknown> | undefined;
  const recordedBy = doc.recordedBy as Record<string, unknown> | undefined;

  return {
    ...doc,
    tenant: tenant
      ? {
          _id: String(tenant._id ?? ''),
          user: tenantUser
            ? {
                _id: String(tenantUser._id ?? ''),
                name: tenantUser.name,
                email: tenantUser.email,
                phone: tenantUser.phone,
              }
            : null,
          room: room ? { _id: String(room._id ?? ''), roomNumber: room.roomNumber } : null,
        }
      : null,
    checkInTime: doc.checkIn,
    checkOutTime: doc.checkOut,
    recordedBy: recordedBy ? { _id: String(recordedBy._id ?? ''), name: recordedBy.name } : null,
  };
}

// ── Router ───────────────────────────────────────────────

const attendance = createOpenAPIHono();
attendance.use('*', requireFeature('attendanceEnabled'));

// ── POST /attendance/check-in — tenant self check-in ────
registerRoute(
  attendance,
  createRoute({
  method: 'post',
  path: '/check-in',
  tags: ['Attendance'],
  summary: 'POST Attendance /check-in',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { ...jsonBody(checkInSchema) },
  responses: { 200: jsonSuccess('POST Attendance /check-in'), ...defaultErrorResponses },
  }),
  async (c) => {
  const body = c.req.valid('json');
  const authUser = c.get('user');

  const tenant = await Tenant.findById(body.tenantId).lean();
  if (!tenant) return badRequest(c, 'Tenant not found', 'TENANT_NOT_FOUND');

  // If tenant self, enforce they can only check-in themselves.
  // Admins may check-in any tenant; every other role is rejected.
  if (authUser?.role === 'tenant') {
    const tenantUserId = (
      tenant as unknown as { userId: { toString: () => string } }
    ).userId.toString();
    if (tenantUserId !== authUser.sub) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only check-in yourself.' },
        },
        403,
      );
    }
  } else if (authUser?.role !== 'admin') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only admins or tenants can check-in.' },
      },
      403,
    );
  }

  const date = today();

  // Check-in window: 5 AM to 11 PM in PG timezone (not server UTC)
  const currentHour = currentHourInTZ();
  if (currentHour < 5 || currentHour >= 23) {
    return c.json(
      {
        success: false,
        error: {
          code: 'CHECKIN_WINDOW_CLOSED',
          message: 'Check-in is only available between 5 AM and 11 PM.',
        },
      },
      400,
    );
  }

  // Check if already recorded today
  const existing = await AttendanceRecord.findOne(safeFilter({ tenantId: body.tenantId, date }));
  if (existing) {
    return badRequest(c, 'Attendance already recorded for today', 'ALREADY_RECORDED');
  }

  try {
    const record = await attendanceCreate({
      tenantId: body.tenantId,
      date,
      checkIn: new Date(),
      checkOut: null,
      status: 'present',
      method: body.method,
      recordedBy: authUser?.role === 'admin' ? authUser.sub : null,
    });

    return c.json(
      { success: true, data: mapRecord(record as unknown as Record<string, unknown>) },
      201,
    );
  } catch (err: unknown) {
    const code = (err as { code?: number }).code;
    if (code === 11000) {
      return badRequest(
        c,
        'Attendance already recorded for today (concurrent request).',
        'ALREADY_RECORDED',
      );
    }
    throw err;
  }
},
);

// ── POST /attendance/check-out — tenant self check-out ──
registerRoute(
  attendance,
  createRoute({
  method: 'post',
  path: '/check-out',
  tags: ['Attendance'],
  summary: 'POST Attendance /check-out',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { ...jsonBody(checkOutSchema) },
  responses: { 200: jsonSuccess('POST Attendance /check-out'), ...defaultErrorResponses },
  }),
  async (c) => {
  const body = c.req.valid('json');
  const authUser = c.get('user');

  const tenant = await Tenant.findById(body.tenantId).lean();
  if (!tenant) return badRequest(c, 'Tenant not found', 'TENANT_NOT_FOUND');

  // If tenant self, enforce they can only check-out themselves.
  // Admins may check-out any tenant; every other role is rejected.
  if (authUser?.role === 'tenant') {
    const tenantUserId = (
      tenant as unknown as { userId: { toString: () => string } }
    ).userId.toString();
    if (tenantUserId !== authUser.sub) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only check-out yourself.' },
        },
        403,
      );
    }
  } else if (authUser?.role !== 'admin') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only admins or tenants can check-out.' },
      },
      403,
    );
  }

  const date = today();

  const record = await AttendanceRecord.findOne(safeFilter({ tenantId: body.tenantId, date }));

  if (!record) {
    return badRequest(
      c,
      'No check-in record found for today. Please check-in first.',
      'NO_CHECKIN',
    );
  }

  if (record.checkOut) {
    return badRequest(c, 'Already checked out for today', 'ALREADY_CHECKED_OUT');
  }

  record.checkOut = new Date();
  record.status = 'present';
  await record.save();

  const updated = await AttendanceRecord.findById(record._id)
    .populate({ path: 'tenantId', populate: { path: 'userId', select: 'name email phone' } })
    .populate({ path: 'tenantId', populate: { path: 'roomId', select: 'roomNumber' } })
    .populate('recordedBy', 'name')
    .lean();

  return c.json({ success: true, data: mapRecord(updated as unknown as Record<string, unknown>) });
},
);

// ── POST /attendance/manual — admin manual marking ──────
registerRoute(
  attendance,
  createRoute({
  method: 'post',
  path: '/manual',
  tags: ['Attendance'],
  summary: 'POST Attendance /manual',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { ...jsonBody(manualSchema) },
  responses: { 200: jsonSuccess('POST Attendance /manual'), ...defaultErrorResponses },
  }),
  async (c) => {
  const body = c.req.valid('json');
  const authUser = c.get('user');

  const tenant = await Tenant.findById(body.tenantId).lean();
  if (!tenant) return badRequest(c, 'Tenant not found', 'TENANT_NOT_FOUND');

  // Check if already recorded for this date
  const existing = await AttendanceRecord.findOne(
    safeFilter({ tenantId: body.tenantId, date: body.date }),
  );
  if (existing) {
    return badRequest(c, 'Attendance already recorded for this date', 'ALREADY_RECORDED');
  }

  try {
    const record = await attendanceCreate({
      tenantId: body.tenantId,
      date: body.date,
      checkIn: body.checkIn ? new Date(`${body.date}T${body.checkIn}:00`) : null,
      checkOut: body.checkOut ? new Date(`${body.date}T${body.checkOut}:00`) : null,
      status: body.status,
      method: body.method,
      notes: body.notes ?? '',
      recordedBy: authUser.sub,
    });

    writeAuditLog({
      userId: authUser.sub,
      action: 'create',
      resource: 'attendance',
      resourceId: (record as { _id: mongoose.Types.ObjectId })._id.toString(),
      details: {
        tenantId: body.tenantId,
        date: body.date,
        status: body.status,
        method: body.method,
      },
    });

    return c.json(
      { success: true, data: mapRecord(record as unknown as Record<string, unknown>) },
      201,
    );
  } catch (err: unknown) {
    if ((err as { code?: number }).code === 11000) {
      return c.json(
        {
          success: false,
          error: {
            code: 'ALREADY_RECORDED',
            message: 'Attendance already recorded for this date (concurrent request).',
          },
        },
        400,
      );
    }
    throw err;
  }
},
);

const ymdRegex = /^\d{4}-\d{2}-\d{2}$/;

// ── GET /attendance — admin paginated list ──────────────
registerRoute(
  attendance,
  createRoute({
  method: 'get',
  path: '/',
  tags: ['Attendance'],
  summary: 'GET Attendance',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { query: z.object({ ...paginationQuery, status: z.string().optional(), date: z.string().optional(), fromDate: z.string().optional(), toDate: z.string().optional(), method: z.string().optional(), tenantId: z.string().optional(), search: z.string().optional() }) },
  responses: { 200: jsonSuccess('GET Attendance', PaginatedResponseSchema), ...defaultErrorResponses },
  }),
  async (c) => {
  const { page, limit } = parsePagination(c);
  const status = c.req.query('status');
  const date = c.req.query('date');
  const fromDate = c.req.query('fromDate');
  const toDate = c.req.query('toDate');
  const method = c.req.query('method');
  const tenantId = c.req.query('tenantId');
  const search = c.req.query('search')?.trim();

  if (fromDate !== undefined && !ymdRegex.test(fromDate)) {
    return badRequest(c, 'fromDate must be YYYY-MM-DD');
  }
  if (toDate !== undefined && !ymdRegex.test(toDate)) {
    return badRequest(c, 'toDate must be YYYY-MM-DD');
  }

  const filter: Record<string, unknown> = {};
  if (status) {
    if (!['present', 'absent', 'on_leave', 'not_returned'].includes(status)) {
      return badRequest(c, 'Invalid status filter', 'INVALID_STATUS');
    }
    filter.status = status;
  }
  if (method) {
    if (!['manual', 'qr', 'app'].includes(method)) {
      return badRequest(c, 'Invalid method filter', 'INVALID_METHOD');
    }
    filter.method = method;
  }
  if (date) {
    if (!ymdRegex.test(date)) return badRequest(c, 'date must be YYYY-MM-DD');
    filter.date = date;
  }
  if (!date && (fromDate !== undefined || toDate !== undefined)) {
    const range: Record<string, string> = {};
    if (fromDate !== undefined) range.$gte = fromDate;
    if (toDate !== undefined) range.$lte = toDate;
    filter.date = range;
  }
  if (tenantId) filter.tenantId = tenantId;

  // Resolve search by tenant name (same pattern as meals feedback / tenants)
  if (search) {
    const users = await User.find(safeFilter({ name: { $regex: search, $options: 'i' } }))
      .select('_id')
      .lean();
    const userIds = users.map((u) => u._id);

    if (userIds.length === 0) {
      return c.json({
        success: true,
        data: [],
        meta: { total: 0, page, limit, totalPages: 0 },
      });
    }

    const tenants = await Tenant.find(safeFilter({ userId: { $in: userIds } }))
      .select('_id')
      .lean();
    const tenantIds = tenants.map((t) => String(t._id));

    if (tenantIds.length === 0) {
      return c.json({
        success: true,
        data: [],
        meta: { total: 0, page, limit, totalPages: 0 },
      });
    }

    if (tenantId) {
      // Intersect explicit tenantId with name matches
      if (!tenantIds.includes(tenantId)) {
        return c.json({
          success: true,
          data: [],
          meta: { total: 0, page, limit, totalPages: 0 },
        });
      }
      filter.tenantId = tenantId;
    } else {
      filter.tenantId = { $in: tenantIds };
    }
  }

  const skip = (page - 1) * limit;

  const [data, total] = await Promise.all([
    AttendanceRecord.find(safeFilter(filter))
      .sort({ date: -1, createdAt: -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .populate({ path: 'tenantId', populate: { path: 'userId', select: 'name email phone' } })
      .populate({ path: 'tenantId', populate: { path: 'roomId', select: 'roomNumber' } })
      .populate('recordedBy', 'name')
      .lean(),
    AttendanceRecord.countDocuments(safeFilter(filter)),
  ]);

  const mapped = (data as unknown[]).map((doc) => mapRecord(doc as Record<string, unknown>));

  return c.json({
    success: true,
    data: mapped,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
},
);

// ── GET /attendance/today — today's summary ─────────────
registerRoute(
  attendance,
  createRoute({
  method: 'get',
  path: '/today',
  tags: ['Attendance'],
  summary: 'GET Attendance /today',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  responses: { 200: jsonSuccess('GET Attendance /today'), ...defaultErrorResponses },
  }),
  async (c) => {
  const date = today();

  const records = await AttendanceRecord.find(safeFilter({ date }))
    .populate({ path: 'tenantId', populate: { path: 'userId', select: 'name' } })
    .populate({ path: 'tenantId', populate: { path: 'roomId', select: 'roomNumber' } })
    .populate('recordedBy', 'name')
    .lean();

  const allActiveTenants = await Tenant.countDocuments({ isActive: true });
  const present = records.filter(
    (r) => (r as unknown as Record<string, unknown>).status === 'present',
  ).length;
  const absent = records.filter(
    (r) => (r as unknown as Record<string, unknown>).status === 'absent',
  ).length;
  const onLeave = records.filter(
    (r) => (r as unknown as Record<string, unknown>).status === 'on_leave',
  ).length;
  const notReturned = allActiveTenants - records.length;

  const mapped = (records as unknown[]).map((doc) => mapRecord(doc as Record<string, unknown>));

  return c.json({
    success: true,
    data: {
      date,
      summary: { total: allActiveTenants, present, absent, onLeave, notReturned },
      records: mapped,
    },
  });
},
);

// ── GET /attendance/my — tenant's own attendance history ─
registerRoute(
  attendance,
  createRoute({
  method: 'get',
  path: '/my',
  tags: ['Attendance'],
  summary: 'GET Attendance /my',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { query: z.object({ ...paginationQuery, fromDate: z.string().optional(), toDate: z.string().optional(), status: z.string().optional() }) },
  responses: { 200: jsonSuccess('GET Attendance /my', PaginatedResponseSchema), ...defaultErrorResponses },
  }),
  async (c) => {
  const authUser = c.get('user');
  const { page, limit } = parsePagination(c);
  const fromDate = c.req.query('fromDate');
  const toDate = c.req.query('toDate');
  const status = c.req.query('status');

  if (fromDate !== undefined && !ymdRegex.test(fromDate)) {
    return badRequest(c, 'fromDate must be YYYY-MM-DD');
  }
  if (toDate !== undefined && !ymdRegex.test(toDate)) {
    return badRequest(c, 'toDate must be YYYY-MM-DD');
  }

  const tenant = await Tenant.findOne(safeFilter({ userId: authUser.sub })).lean();
  if (!tenant) {
    return c.json({ success: true, data: [], meta: { total: 0, page: 1, limit, totalPages: 0 } });
  }

  const tenantId = (tenant as unknown as Record<string, unknown>)._id?.toString();
  const skip = (page - 1) * limit;

  const filterBase: Record<string, unknown> = { tenantId };
  if (status) filterBase.status = status;
  if (fromDate !== undefined || toDate !== undefined) {
    const range: Record<string, string> = {};
    if (fromDate !== undefined) range.$gte = fromDate;
    if (toDate !== undefined) range.$lte = toDate;
    filterBase.date = range;
  }
  const filter = safeFilter(filterBase);

  const [data, total] = await Promise.all([
    AttendanceRecord.find(filter)
      .sort({ date: -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .lean(),
    AttendanceRecord.countDocuments(filter),
  ]);

  const mapped = (data as unknown[]).map((doc) => {
    const d = doc as Record<string, unknown>;
    return { ...d, checkInTime: d.checkIn, checkOutTime: d.checkOut };
  });

  return c.json({
    success: true,
    data: mapped,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
},
);

// ── GET /attendance/summary — per-day status counts for calendar ─
registerRoute(
  attendance,
  createRoute({
  method: 'get',
  path: '/summary',
  tags: ['Attendance'],
  summary: 'GET Attendance /summary',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { query: z.object({ fromDate: z.string().optional(), toDate: z.string().optional(), tenantId: z.string().optional() }) },
  responses: { 200: jsonSuccess('GET Attendance /summary'), ...defaultErrorResponses },
  }),
  async (c) => {
  const authUser = c.get('user');
  const fromDate = c.req.query('fromDate');
  const toDate = c.req.query('toDate');
  const tenantIdQuery = c.req.query('tenantId');

  if (!fromDate || !ymdRegex.test(fromDate)) {
    return badRequest(c, 'fromDate must be YYYY-MM-DD');
  }
  if (!toDate || !ymdRegex.test(toDate)) {
    return badRequest(c, 'toDate must be YYYY-MM-DD');
  }
  if (fromDate > toDate) {
    return badRequest(c, 'fromDate must be on or before toDate');
  }

  let tenantId: string | undefined;
  if (authUser?.role === 'tenant') {
    const tenant = await Tenant.findOne(safeFilter({ userId: authUser.sub })).lean();
    if (!tenant) return c.json({ success: true, data: { days: {} } });
    tenantId = (tenant as unknown as Record<string, unknown>)._id?.toString();
  } else if (authUser?.role === 'guardian') {
    const guardian = await Guardian.findOne(
      safeFilter({ userId: authUser.sub, isActive: true }),
    ).lean();
    if (!guardian) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'Guardian record not found.' },
        },
        403,
      );
    }
    tenantId = (guardian as unknown as Record<string, unknown>).tenantId?.toString();
  } else {
    tenantId = tenantIdQuery;
  }

  const filterBase: Record<string, unknown> = {
    date: { $gte: fromDate, $lte: toDate },
  };
  if (tenantId) filterBase.tenantId = tenantId;
  const rows = await AttendanceRecord.find(safeFilter(filterBase))
    .select('date status tenantId')
    .lean();

  const days: Record<
    string,
    { present: number; absent: number; on_leave: number; not_returned: number; total: number }
  > = {};
  for (const row of rows as unknown as Array<{ date: string; status: string }>) {
    const entry = days[row.date] ?? {
      present: 0,
      absent: 0,
      on_leave: 0,
      not_returned: 0,
      total: 0,
    };
    if (row.status === 'present') entry.present += 1;
    else if (row.status === 'absent') entry.absent += 1;
    else if (row.status === 'on_leave') entry.on_leave += 1;
    else if (row.status === 'not_returned') entry.not_returned += 1;
    entry.total += 1;
    days[row.date] = entry;
  }

  return c.json({ success: true, data: { fromDate, toDate, tenantId: tenantId ?? null, days } });
},
);

// ── GET /attendance/:id — single record ─────────────────
registerRoute(
  attendance,
  createRoute({
  method: 'get',
  path: '/{id}',
  tags: ['Attendance'],
  summary: 'GET Attendance /:id',
  security: bearerSecurity,
  middleware: [authGuard] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('GET Attendance /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid attendance ID');

  const record = await AttendanceRecord.findById(id)
    .populate({ path: 'tenantId', populate: { path: 'userId', select: 'name email phone' } })
    .populate({ path: 'tenantId', populate: { path: 'roomId', select: 'roomNumber' } })
    .populate('recordedBy', 'name')
    .lean();

  if (!record) return notFound(c, 'Attendance record');

  const authUser = c.get('user');
  if (authUser.role === 'tenant') {
    const recTenant = record.tenantId as unknown as {
      userId?: { _id?: unknown; id?: unknown } | string;
    } | null;
    const recUserId =
      typeof recTenant?.userId === 'object' && recTenant?.userId !== null
        ? ((recTenant.userId._id ?? recTenant.userId.id)?.toString() ?? '')
        : (recTenant?.userId?.toString() ?? '');
    if (!recUserId || recUserId !== authUser.sub) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only view your own attendance records.' },
        },
        403,
      );
    }
  } else if (authUser.role === 'guardian') {
    const guardian = await Guardian.findOne(
      safeFilter({ userId: authUser.sub, isActive: true }),
    ).lean();
    const wardTenantId = (guardian as unknown as Record<string, unknown>)?.tenantId?.toString();
    const recTenantId =
      (record.tenantId as unknown as { _id?: unknown })?._id?.toString() ??
      record.tenantId?.toString() ??
      '';
    if (!wardTenantId || wardTenantId !== recTenantId) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only view your ward attendance records.' },
        },
        403,
      );
    }
  }

  return c.json({ success: true, data: mapRecord(record as unknown as Record<string, unknown>) });
},
);

const updateAttendanceSchema = z.strictObject({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  status: z.enum(['present', 'absent', 'on_leave', 'not_returned']).optional(),
  // FE sends HH:mm; also accept ISO
  checkInTime: z.string().optional(),
  checkOutTime: z.string().optional(),
  checkIn: z.string().optional(),
  checkOut: z.string().optional(),
  notes: z.string().max(500).optional(),
});

function parseTimeOnDate(dateStr: string, timeStr: string): Date | null {
  if (!timeStr) return null;
  // ISO datetime
  if (timeStr.includes('T') || timeStr.length > 8) {
    const d = new Date(timeStr);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  // HH:mm or HH:mm:ss
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] ?? 0);
  const d = new Date(`${dateStr}T00:00:00`);
  d.setHours(hours, minutes, seconds, 0);
  return d;
}

// ── PUT /attendance/:id — admin correction ──────────────
registerRoute(
  attendance,
  createRoute({
  method: 'put',
  path: '/{id}',
  tags: ['Attendance'],
  summary: 'PUT Attendance /:id',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { params: idParam, ...jsonBody(updateAttendanceSchema) },
  responses: { 200: jsonSuccess('PUT Attendance /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid attendance ID');

    const body = c.req.valid('json');
    const existing = await AttendanceRecord.findById(id);
    if (!existing) return notFound(c, 'Attendance record');

    const dateStr = body.date ?? existing.date;
    if (body.date !== undefined) existing.date = body.date;
    if (body.status !== undefined) existing.status = body.status;
    if (body.notes !== undefined) existing.notes = body.notes;

    const checkInRaw = body.checkInTime ?? body.checkIn;
    const checkOutRaw = body.checkOutTime ?? body.checkOut;
    if (checkInRaw !== undefined) {
      existing.checkIn =
        checkInRaw === '' || checkInRaw === null ? null : parseTimeOnDate(dateStr, checkInRaw);
    }
    if (checkOutRaw !== undefined) {
      existing.checkOut =
        checkOutRaw === '' || checkOutRaw === null ? null : parseTimeOnDate(dateStr, checkOutRaw);
    }

    await existing.save();

    const authUser = c.get('user');
    writeAuditLog({
      userId: authUser.sub,
      action: 'update',
      resource: 'attendance',
      resourceId: id,
      details: {
        tenantId: existing.tenantId.toString(),
        date: dateStr,
        status: existing.status,
      },
    });

    const populated = await AttendanceRecord.findById(id)
      .populate({ path: 'tenantId', populate: { path: 'userId', select: 'name email phone' } })
      .populate({ path: 'tenantId', populate: { path: 'roomId', select: 'roomNumber' } })
      .populate('recordedBy', 'name')
      .lean();

    return c.json({
      success: true,
      data: mapRecord(populated as unknown as Record<string, unknown>),
    });
  },
);

// ── DELETE /attendance/:id — admin deletes a record ─────
registerRoute(
  attendance,
  createRoute({
  method: 'delete',
  path: '/{id}',
  tags: ['Attendance'],
  summary: 'DELETE Attendance /:id',
  security: bearerSecurity,
  middleware: [authGuard, adminOnly] as const,
  request: { params: idParam },
  responses: { 200: jsonSuccess('DELETE Attendance /:id'), ...defaultErrorResponses },
  }),
  async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid attendance ID');
  const authUser = c.get('user');

  const record = await AttendanceRecord.findById(id);
  if (!record) return notFound(c, 'Attendance record');

  await AttendanceRecord.findByIdAndDelete(id);

  writeAuditLog({
    userId: authUser.sub,
    action: 'delete',
    resource: 'attendance',
    resourceId: id,
    details: {
      tenantId: record.tenantId.toString(),
      date: record.date,
    },
  });

  return c.json({ success: true, data: { message: 'Attendance record deleted' } });
},
);

export default attendance;

import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { Guardian } from '../models/guardian.js';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import {
  parsePagination,
  parseId,
  notFound,
  badRequest,
  safeFilter,
  buildSearchRegex,
} from '../lib/routeUtils.js';
import { AppError } from '../lib/errors.js';
import { requireFeature } from '../middleware/featureFlags.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { archiveOrDelete } from '../lib/archive-or-delete.js';
import { createNotification } from '../services/notification.service.js';
import { logger } from '../lib/logger.js';
import { getActiveRegionalProfile, validateRegionalPhone } from '../lib/regional.js';
import { buildDuesSummary, buildDuesSummariesForTenants } from './tenants.js';
import {
  guardianLeaveLevel,
  guardianDuesLevel,
  guardianAttendanceLevel,
  isMinorWard,
} from '../lib/guardian-sharing.js';

// ── Cast helpers for Mongoose 9 ─────────────────────────
type CreateArrFn = (
  docs: Record<string, unknown>[],
  opts?: Record<string, unknown>,
) => Promise<unknown[]>;

const userCreate = User.create.bind(User) as unknown as CreateArrFn;
const guardianCreate = Guardian.create.bind(Guardian) as unknown as CreateArrFn;

// ── Zod Schemas ──────────────────────────────────────────

const createGuardianSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  name: z.string().trim().min(1, 'Name is required').max(100),
  phone: z.string().trim().min(7, 'Invalid phone number').max(20, 'Invalid phone number'),
  /** Required so the guardian User can log in and reset password. */
  email: z.email().max(255).toLowerCase().trim(),
  relation: z.enum(['father', 'mother', 'guardian', 'other']),
});

const updateGuardianSchema = z.strictObject({
  name: z.string().trim().min(1).max(100).optional(),
  phone: z
    .string()
    .trim()
    .min(7, 'Invalid phone number')
    .max(20, 'Invalid phone number')
    .optional(),
  email: z.email().max(255).toLowerCase().trim().optional(),
  relation: z.enum(['father', 'mother', 'guardian', 'other']).optional(),
  isActive: z.boolean().optional(),
});

// ── Helper: map lean doc to frontend-friendly shape ─────
function floorOfRoom(room: Record<string, unknown>) {
  const f = room?.floor as Record<string, unknown> | undefined;
  return f && typeof f === 'object' && 'label' in f
    ? { _id: String(f._id ?? ''), label: f.label, floorNumber: f.floorNumber }
    : null;
}

export function mapGuardian(doc: Record<string, unknown>) {
  const tenantRaw = doc.tenantId;
  const tenant =
    tenantRaw && typeof tenantRaw === 'object' ? (tenantRaw as Record<string, unknown>) : undefined;
  const tenantUser = tenant?.userId as Record<string, unknown> | undefined;
  const room = tenant?.roomId as Record<string, unknown> | undefined;
  const tenantIdStr = tenant ? String(tenant._id ?? '') : tenantRaw ? String(tenantRaw) : '';

  return {
    ...doc,
    // Flat string for ResourceSelect / form reset
    tenantId: tenantIdStr,
    tenant: tenant
      ? {
          _id: tenantIdStr,
          bedId: (tenant.bedId as string | undefined) ?? null,
          moveInDate: tenant.moveInDate ?? null,
          isActive: (tenant.isActive as boolean | undefined) ?? null,
          user: tenantUser
            ? {
                _id: String(tenantUser._id ?? ''),
                name: tenantUser.name,
                email: tenantUser.email,
                phone: tenantUser.phone,
              }
            : null,
          room: room
            ? {
                _id: String(room._id ?? ''),
                roomNumber: room.roomNumber,
                floor: floorOfRoom(room),
              }
            : null,
          // U3: effective sharing the office must not promise past (minor
          // override applied). Sanitized projection only — no raw privacy.
          sharing: {
            leave: guardianLeaveLevel(tenant),
            dues: guardianDuesLevel(tenant),
            attendance: guardianAttendanceLevel(tenant),
            isMinor: isMinorWard(tenant),
          },
        }
      : null,
    isEmergencyContact: doc.relation === 'father' || doc.relation === 'mother',
  };
}

// ── Router ───────────────────────────────────────────────

const guardians = new Hono();
guardians.use('/me/*', requireFeature('guardianPortalEnabled'));

// ── POST /guardians — create guardian (admin only) ──────
guardians.post('/', authGuard, adminOnly, zValidator('json', createGuardianSchema), async (c) => {
  const body = c.req.valid('json');
  const regional = await getActiveRegionalProfile();
  body.phone = validateRegionalPhone(body.phone, regional, 'phone');
  // Plain temporary password — User pre-save hashes passwordHash field
  const temporaryPassword = crypto.randomBytes(4).toString('hex') + 'A1!';
  const session = await mongoose.startSession();

  try {
    let result: unknown;
    let userId: mongoose.Types.ObjectId | undefined;

    await session.withTransaction(async () => {
      // Validate tenant exists
      const tenant = await Tenant.findById(body.tenantId).session(session);
      if (!tenant) throw new AppError('Tenant not found', 400, 'TENANT_NOT_FOUND');

      // Create guardian user account
      const [createdUser] = await userCreate(
        [
          {
            name: body.name,
            phone: body.phone,
            email: body.email,
            passwordHash: temporaryPassword,
            role: 'guardian',
            isActive: true,
          },
        ],
        { session },
      );

      if (!createdUser)
        throw new AppError('Failed to create guardian user', 500, 'USER_CREATE_FAILED');
      const u = createdUser as { _id: mongoose.Types.ObjectId };
      userId = u._id;

      // Create guardian record
      const [createdGuardian] = await guardianCreate(
        [
          {
            userId: u._id,
            tenantId: body.tenantId,
            name: body.name,
            phone: body.phone,
            email: body.email,
            relation: body.relation,
            isActive: true,
          },
        ],
        { session },
      );

      if (!createdGuardian)
        throw new AppError('Failed to create guardian', 500, 'GUARDIAN_CREATE_FAILED');

      const g = createdGuardian as { _id: mongoose.Types.ObjectId };
      await User.findByIdAndUpdate(u._id, { guardianId: String(g._id) }, { session });

      result = createdGuardian;
    });

    // Re-fetch with populates outside transaction
    const guardian = result as { _id: mongoose.Types.ObjectId };
    const populated = await Guardian.findById(guardian._id)
      .populate({
        path: 'tenantId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate({
        path: 'tenantId',
        populate: {
          path: 'roomId',
          select: 'roomNumber floorId',
          populate: { path: 'floor', select: 'label floorNumber' },
        },
      })
      .lean();

    const authUser = c.get('user');
    writeAuditLog({
      userId: authUser.sub,
      action: 'create',
      resource: 'guardian',
      resourceId: String(guardian._id),
      details: {
        name: body.name,
        tenantId: body.tenantId,
        relation: body.relation,
      },
    });

    const mappedCreated = mapGuardian(populated as unknown as Record<string, unknown>);
    const wardUserId = mappedCreated.tenant?.user?._id;
    const wardName = String(mappedCreated.tenant?.user?.name ?? 'your ward');

    if (userId) {
      try {
        await createNotification({
          targetType: 'individual',
          targetIds: [String(userId)],
          title: 'Guardian access enabled',
          body: `Your guardian account for ${wardName} is active. Use the temporary password from the PG office to sign in.`,
          type: 'welcome',
          data: { guardianId: String(guardian._id), tenantId: body.tenantId },
        });
      } catch (notifErr) {
        logger.error(
          { err: notifErr, guardianId: String(guardian._id) },
          'Failed to notify guardian on creation',
        );
      }
    }

    if (wardUserId) {
      try {
        await createNotification({
          targetType: 'individual',
          targetIds: [wardUserId],
          title: 'Guardian contact added',
          body: `${body.name} (${body.relation}) was added as your guardian contact.`,
          type: 'service_update',
          data: { guardianId: String(guardian._id), tenantId: body.tenantId },
        });
      } catch (notifErr) {
        logger.error(
          { err: notifErr, guardianId: String(guardian._id) },
          'Failed to notify resident on guardian creation',
        );
      }
    }

    return c.json(
      {
        success: true,
        data: {
          ...mappedCreated,
          // One-time credential for admin to share — never stored as plain text after create
          temporaryPassword,
          userId: userId ? String(userId) : undefined,
        },
      },
      201,
    );
  } catch (err: unknown) {
    if (err instanceof AppError) {
      return c.json(
        { success: false, error: { code: err.code, message: err.message } },
        err.status as 400 | 404,
      );
    }
    // Duplicate phone/email
    if ((err as { code?: number })?.code === 11000) {
      return c.json(
        {
          success: false,
          error: {
            code: 'DUPLICATE_USER',
            message: 'A user with this phone or email already exists.',
          },
        },
        409,
      );
    }
    throw err;
  } finally {
    session.endSession();
  }
});

export function buildGuardianFilter(c: Context): {
  filter: Record<string, unknown>;
  empty?: boolean;
} {
  const search = c.req.query('search');
  const tenantIdQ = c.req.query('tenantId');

  const filter: Record<string, unknown> = { archivedAt: null };
  const searchRegex = buildSearchRegex(search);
  if (searchRegex) {
    filter.name = searchRegex;
  }
  if (tenantIdQ) {
    const tid = parseId(tenantIdQ);
    if (!tid) badRequest(c, 'Invalid tenantId');
    filter.tenantId = tid;
  }

  return { filter };
}

// ── GET /guardians — admin paginated list ───────────────
guardians.get('/', authGuard, adminOnly, async (c) => {
  const { page, limit } = parsePagination(c);
  const { filter } = buildGuardianFilter(c);
  const includeWardDues = (c.req.query('include') ?? '')
    .split(',')
    .map((part) => part.trim())
    .includes('wardDues');

  const skip = (page - 1) * limit;

  const [data, total] = await Promise.all([
    Guardian.find(safeFilter(filter))
      .sort({ createdAt: -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'tenantId',
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate({
        path: 'tenantId',
        populate: {
          path: 'roomId',
          select: 'roomNumber floorId',
          populate: { path: 'floor', select: 'label floorNumber' },
        },
      })
      .lean(),
    Guardian.countDocuments(safeFilter(filter)),
  ]);

  const mapped = (data as unknown[]).map((doc) => mapGuardian(doc as Record<string, unknown>));

  if (includeWardDues && mapped.length > 0) {
    const wardTenantsById = new Map<string, Record<string, unknown>>();
    for (const doc of data as unknown as Array<Record<string, unknown>>) {
      const tenantRaw = doc.tenantId;
      if (tenantRaw && typeof tenantRaw === 'object' && '_id' in tenantRaw) {
        const tenantObj = tenantRaw as Record<string, unknown>;
        const tid = String(tenantObj._id ?? '');
        if (tid && !wardTenantsById.has(tid)) {
          wardTenantsById.set(tid, tenantObj);
        }
      }
    }
    const duesByWardId = await buildDuesSummariesForTenants(Array.from(wardTenantsById.values()));
    const enriched = mapped.map((row) => ({
      ...row,
      wardDues: row.tenantId ? (duesByWardId.get(row.tenantId) ?? null) : null,
    }));
    return c.json({
      success: true,
      data: enriched,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  }

  return c.json({
    success: true,
    data: mapped,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

// ── GET /guardians/me/ward — guardian views linked tenant
// Static paths MUST be registered before /:id
guardians.get('/me/ward', authGuard, async (c) => {
  const authUser = c.get('user');

  if (authUser?.role !== 'guardian') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only guardians can access this endpoint.' },
      },
      403,
    );
  }

  const guardian = await Guardian.findOne(safeFilter({ userId: authUser.sub, isActive: true }))
    .populate({
      path: 'tenantId',
      populate: { path: 'userId', select: 'name email phone' },
    })
    .populate({
      path: 'tenantId',
      populate: {
        path: 'roomId',
        select: 'roomNumber floorId',
        populate: { path: 'floor', select: 'label floorNumber' },
      },
    })
    .lean();

  if (!guardian) return notFound(c, 'Guardian record');

  const tenantRecord = guardian.tenantId as unknown as Record<string, unknown> | null;
  const tenantId = tenantRecord?._id ? String(tenantRecord._id) : null;

  let duesSummary = {
    totalDue: 0,
    unpaidCount: 0,
    isClear: true,
    latestMonth: null as string | null,
    unknownBalanceInvoices: 0,
    electricityDues: 0,
    pendingPayments: 0,
    checkedOut: false,
  };

  // U3 row 1: the resident's dues sharing level gates money-shaped reads.
  // Hidden returns duesSummary:null (never the zero shape, which would read
  // as "nothing owed"); summary/full compute via buildDuesSummary (U2 semantics).
  const duesLevel = tenantRecord ? guardianDuesLevel(tenantRecord) : 'hidden';

  if (tenantRecord && tenantId && duesLevel !== 'hidden') {
    const summary = await buildDuesSummary(tenantRecord);
    const openMonths = summary.unpaidInvoices
      .map((inv) => (typeof inv.month === 'string' ? inv.month : null))
      .filter((m): m is string => Boolean(m))
      .sort();

    duesSummary = {
      totalDue: summary.totalDue,
      unpaidCount: summary.unpaidInvoices.length,
      isClear: summary.totalDue <= 0.001 && summary.unknownBalanceInvoices === 0,
      latestMonth: openMonths[0] ?? null,
      unknownBalanceInvoices: summary.unknownBalanceInvoices,
      electricityDues: summary.electricityDues,
      pendingPayments: summary.pendingPayments,
      checkedOut: summary.checkedOut,
    };
  }

  const mapped = mapGuardian(guardian as unknown as Record<string, unknown>);

  return c.json({
    success: true,
    data: {
      ...mapped,
      duesSummary: duesLevel === 'hidden' ? null : duesSummary,
    },
    meta: { sharingLevel: duesLevel },
  });
});

// ── GET /guardians/me/ward/attendance ───────────────────
guardians.get('/me/ward/attendance', authGuard, requireFeature('attendanceEnabled'), async (c) => {
  const authUser = c.get('user');
  const { page, limit } = parsePagination(c);

  if (authUser?.role !== 'guardian') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only guardians can access this endpoint.' },
      },
      403,
    );
  }

  const guardian = await Guardian.findOne(
    safeFilter({ userId: authUser.sub, isActive: true }),
  ).lean();
  if (!guardian) return notFound(c, 'Guardian record');

  const tenantId = (guardian as unknown as Record<string, unknown>).tenantId?.toString();

  // U3 row 2 (G8): attendance follows the resident's attendance sharing
  // level, like leave already did — hidden returns empty + meta (leaves
  // precedent), dates_status strips times/notes below.
  const wardTenant = tenantId
    ? ((await Tenant.findById(tenantId)
        .select('privacy verificationProfile')
        .lean()) as unknown as Record<string, unknown> | null)
    : null;
  const attendanceLevel = wardTenant ? guardianAttendanceLevel(wardTenant) : 'hidden';
  if (attendanceLevel === 'hidden') {
    return c.json({
      success: true,
      data: [],
      meta: {
        total: 0,
        page,
        limit,
        totalPages: 0,
        sharingLevel: attendanceLevel,
        message: 'The resident has chosen not to share attendance details.',
      },
    });
  }

  const skip = (page - 1) * limit;
  const fromDate = c.req.query('fromDate');
  const toDate = c.req.query('toDate');
  const ymd = /^\d{4}-\d{2}-\d{2}$/;
  if (fromDate !== undefined && !ymd.test(fromDate)) {
    return badRequest(c, 'fromDate must be YYYY-MM-DD');
  }
  if (toDate !== undefined && !ymd.test(toDate)) {
    return badRequest(c, 'toDate must be YYYY-MM-DD');
  }

  const filterBase: Record<string, unknown> = { tenantId };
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
    if (attendanceLevel === 'dates_status') {
      return { _id: String(d._id ?? ''), date: d.date, status: d.status };
    }
    // A4 (L-91): office-internal fields never ride guardian payloads, even
    // at full sharing (same strip as attendance mapRecord non-staff view).
    const copy: Record<string, unknown> = { ...d };
    delete copy.verificationNotes;
    delete copy.archiveReason;
    delete copy.verifiedBy;
    return { ...copy, checkInTime: d.checkIn, checkOutTime: d.checkOut };
  });

  return c.json({
    success: true,
    data: mapped,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      sharingLevel: attendanceLevel,
    },
  });
});

// ── GET /guardians/me/ward/leaves — age-aware leave visibility ──
guardians.get('/me/ward/leaves', authGuard, async (c) => {
  const authUser = c.get('user');
  const { page, limit } = parsePagination(c);

  if (authUser?.role !== 'guardian') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only guardians can access this endpoint.' },
      },
      403,
    );
  }

  const guardian = await Guardian.findOne(
    safeFilter({ userId: authUser.sub, isActive: true }),
  ).lean();
  if (!guardian) return notFound(c, 'Guardian record');

  const tenantId = (guardian as unknown as Record<string, unknown>).tenantId?.toString();
  const tenant = await Tenant.findById(tenantId).select('verificationProfile privacy').lean();
  if (!tenant) return notFound(c, 'Ward tenant');

  const tenantRecord = tenant as unknown as Record<string, unknown>;
  const sharingLevel = guardianLeaveLevel(tenantRecord);

  if (sharingLevel === 'hidden') {
    return c.json({
      success: true,
      data: [],
      meta: {
        total: 0,
        page,
        limit,
        totalPages: 0,
        sharingLevel,
        message: 'The resident has chosen not to share leave details.',
      },
    });
  }

  const skip = (page - 1) * limit;
  const filter = safeFilter({ tenantId });
  const [rows, total] = await Promise.all([
    LeaveApplication.find(filter)
      .sort({ createdAt: -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .select('fromDate toDate reason status approvedAt createdAt')
      .lean(),
    LeaveApplication.countDocuments(filter),
  ]);

  const data = (rows as unknown[]).map((row) => {
    const leave = row as Record<string, unknown>;
    return {
      _id: String(leave._id ?? ''),
      fromDate: leave.fromDate,
      toDate: leave.toDate,
      status: leave.status,
      approvedAt: leave.approvedAt ?? null,
      createdAt: leave.createdAt,
      reason: sharingLevel === 'full' ? leave.reason : undefined,
    };
  });

  return c.json({
    success: true,
    data,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit), sharingLevel },
  });
});

// ── GET /guardians/:id — single guardian ────────────────
guardians.get('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid guardian ID');

  const guardian = await Guardian.findById(id)
    .populate({
      path: 'tenantId',
      populate: { path: 'userId', select: 'name email phone' },
    })
    .populate({
      path: 'tenantId',
      populate: {
        path: 'roomId',
        select: 'roomNumber floorId',
        populate: { path: 'floor', select: 'label floorNumber' },
      },
    })
    .lean();

  if (!guardian) return notFound(c, 'Guardian');

  return c.json({
    success: true,
    data: mapGuardian(guardian as unknown as Record<string, unknown>),
  });
});

// ── PUT /guardians/:id — update guardian ────────────────
guardians.put('/:id', authGuard, adminOnly, zValidator('json', updateGuardianSchema), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid guardian ID');

  const body = c.req.valid('json');
  if (body.phone !== undefined) {
    const regional = await getActiveRegionalProfile();
    body.phone = validateRegionalPhone(body.phone, regional, 'phone');
  }
  const previous = (await Guardian.findById(id).select('isActive').lean()) as {
    isActive?: boolean;
  } | null;
  if (!previous) return notFound(c, 'Guardian');

  const guardian = await Guardian.findByIdAndUpdate(id, body, {
    returnDocument: 'after',
    runValidators: true,
  })
    .populate({
      path: 'tenantId',
      populate: { path: 'userId', select: 'name email phone' },
    })
    .populate({
      path: 'tenantId',
      populate: {
        path: 'roomId',
        select: 'roomNumber floorId',
        populate: { path: 'floor', select: 'label floorNumber' },
      },
    })
    .lean();

  if (!guardian) return notFound(c, 'Guardian');

  // Keep linked User identity + active flag in sync
  const g = guardian as unknown as { userId?: unknown; name?: string };
  const userId = g.userId;
  const mappedUpdated = mapGuardian(guardian as unknown as Record<string, unknown>);
  const wardUserId = mappedUpdated.tenant?.user?._id;
  const wardName = String(mappedUpdated.tenant?.user?.name ?? 'your ward');
  const guardianName = String(g.name ?? 'Guardian');

  const wasDeactivated = body.isActive === false && previous.isActive !== false;
  const wasReactivated = body.isActive === true && previous.isActive === false;

  if (
    userId &&
    (body.name || body.phone || body.email !== undefined || body.isActive !== undefined)
  ) {
    const userUpdate: Record<string, unknown> = {};
    if (body.name) userUpdate.name = body.name;
    if (body.phone) userUpdate.phone = body.phone;
    if (body.email !== undefined) userUpdate.email = body.email;
    if (body.isActive !== undefined) userUpdate.isActive = body.isActive;
    await User.findByIdAndUpdate(userId, userUpdate);
  }

  const authUser = c.get('user');
  writeAuditLog({
    userId: authUser.sub,
    action: 'update',
    resource: 'guardian',
    resourceId: id,
    details: {
      updatedFields: Object.keys(body),
    },
  });

  const guardianTitle = wasDeactivated
    ? 'Guardian access deactivated'
    : wasReactivated
      ? 'Guardian access reactivated'
      : 'Guardian contact updated';
  const guardianBody = wasDeactivated
    ? `Your guardian access for ${wardName} has been deactivated by the PG office.`
    : wasReactivated
      ? `Your guardian access for ${wardName} has been reactivated.`
      : `Your guardian contact details for ${wardName} were updated by the PG office.`;

  const residentTitle = wasDeactivated
    ? 'Guardian contact deactivated'
    : wasReactivated
      ? 'Guardian contact reactivated'
      : 'Guardian contact updated';
  const residentBody = wasDeactivated
    ? `${guardianName} was deactivated as your guardian contact.`
    : wasReactivated
      ? `${guardianName} was reactivated as your guardian contact.`
      : `Contact details for your guardian ${guardianName} were updated.`;

  if (userId) {
    try {
      await createNotification({
        targetType: 'individual',
        targetIds: [String(userId)],
        includeInactive: true,
        title: guardianTitle,
        body: guardianBody,
        type: 'service_update',
        data: { guardianId: id, tenantId: mappedUpdated.tenantId },
      });
    } catch (notifErr) {
      logger.error({ err: notifErr, guardianId: id }, 'Failed to notify guardian on update');
    }
  }

  if (wardUserId) {
    try {
      await createNotification({
        targetType: 'individual',
        targetIds: [wardUserId],
        title: residentTitle,
        body: residentBody,
        type: 'service_update',
        data: { guardianId: id, tenantId: mappedUpdated.tenantId },
      });
    } catch (notifErr) {
      logger.error(
        { err: notifErr, guardianId: id },
        'Failed to notify resident on guardian update',
      );
    }
  }

  return c.json({
    success: true,
    data: mappedUpdated,
  });
});

// ── DELETE /guardians/:id — deactivate guardian and User ─
guardians.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid guardian ID');
  const authUser = c.get('user');

  const guardian = await Guardian.findById(id);
  if (!guardian) return notFound(c, 'Guardian');

  const wardTenant = (await Tenant.findById(guardian.tenantId)
    .select('userId')
    .populate({ path: 'userId', select: 'name' })
    .lean()) as { userId?: { _id?: unknown; name?: string } | unknown } | null;
  const wardUser =
    wardTenant?.userId && typeof wardTenant.userId === 'object'
      ? (wardTenant.userId as { _id?: unknown; name?: string })
      : null;
  const wardUserId = wardUser?._id
    ? String(wardUser._id)
    : wardTenant?.userId
      ? String(wardTenant.userId)
      : null;
  const wardName = wardUser?.name ?? 'your ward';

  if (guardian.userId) {
    try {
      await createNotification({
        targetType: 'individual',
        targetIds: [String(guardian.userId)],
        includeInactive: true,
        title: 'Guardian access deactivated',
        body: `Your guardian access for ${wardName} has been deactivated by the PG office.`,
        type: 'service_update',
        data: { guardianId: id, tenantId: guardian.tenantId.toString() },
      });
    } catch (notifErr) {
      logger.error({ err: notifErr, guardianId: id }, 'Failed to notify guardian on deactivation');
    }
  }

  if (wardUserId) {
    try {
      await createNotification({
        targetType: 'individual',
        targetIds: [wardUserId],
        title: 'Guardian contact deactivated',
        body: `${guardian.name} was deactivated as your guardian contact.`,
        type: 'service_update',
        data: { guardianId: id, tenantId: guardian.tenantId.toString() },
      });
    } catch (notifErr) {
      logger.error(
        { err: notifErr, guardianId: id },
        'Failed to notify resident on guardian deactivation',
      );
    }
  }

  guardian.isActive = false;
  await guardian.save();

  const userResult = await User.findByIdAndUpdate(
    guardian.userId,
    { isActive: false },
    { returnDocument: 'after' },
  );

  await archiveOrDelete(guardian, {
    userId: authUser.sub,
    resource: 'guardian',
    reason: c.req.query('reason'),
    details: {
      name: guardian.name,
      tenantId: guardian.tenantId.toString(),
    },
  });

  return c.json({
    success: true,
    data: {
      message: 'Guardian archived',
      userDeactivated: !!userResult,
    },
  });
});

export default guardians;

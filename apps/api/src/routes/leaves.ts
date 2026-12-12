import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { LeaveApplication } from '../models/leaveApplication.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { User } from '../models/user.js';
import { authGuard } from '../middleware/auth.js';
import { adminOnly, tenantOnly } from '../middleware/roles.js';
import { parsePagination, parseId, notFound, badRequest, safeFilter } from '../lib/routeUtils.js';
import { requireFeature } from '../middleware/featureFlags.js';
import { createNotification } from '../services/notification.service.js';
import { logger } from '../lib/logger.js';
import { formatHumanDate } from '../lib/presentation.js';
import { todayInTZ } from '../lib/dates.js';

/** Inclusive YYYY-MM-DD range as calendar strings (no timezone shift). */
function eachDateInclusive(fromDate: string, toDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(`${fromDate}T00:00:00.000Z`);
  const end = new Date(`${toDate}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return dates;
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

/**
 * Mark attendance as on_leave for each day of an approved leave.
 * Skips days already present with a check-in (tenant was on-site).
 * Updates absent / not_returned / bare present-without-checkIn; upserts missing rows.
 */
async function markAttendanceOnLeave(
  tenantId: string,
  fromDate: string,
  toDate: string,
  adminId: string,
): Promise<void> {
  for (const date of eachDateInclusive(fromDate, toDate)) {
    const existing = await AttendanceRecord.findOne(safeFilter({ tenantId, date })).lean();
    const row = existing as { status?: string; checkIn?: unknown } | null;
    // Do not overwrite a real on-site present record
    if (row?.status === 'present' && row.checkIn) {
      continue;
    }

    try {
      // Cast update: Mongoose 9 strict typing rejects string ObjectId fields on $set
      await (
        AttendanceRecord.findOneAndUpdate as (
          filter: Record<string, unknown>,
          update: Record<string, unknown>,
          options: Record<string, unknown>,
        ) => Promise<unknown>
      )(
        safeFilter({ tenantId, date }),
        {
          $set: {
            status: 'on_leave',
            method: 'manual',
            notes: 'Leave approved',
            recordedBy: adminId,
          },
          $setOnInsert: {
            tenantId,
            date,
            checkIn: null,
            checkOut: null,
          },
        },
        { upsert: true, runValidators: true },
      );
    } catch (err: unknown) {
      // Concurrent write on unique tenantId+date — leave as-is
      if ((err as { code?: number }).code === 11000) continue;
      throw err;
    }
  }
}

// ── Cast helpers for Mongoose 9 ─────────────────────────
type CreateOneFn = (doc: Record<string, unknown>) => Promise<unknown>;
const leaveCreate = LeaveApplication.create.bind(LeaveApplication) as unknown as CreateOneFn;

// ── Zod Schemas ──────────────────────────────────────────

const createLeaveSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  reason: z
    .string()
    .trim()
    .min(1, 'Reason is required')
    .max(500, 'Reason cannot exceed 500 characters'),
});

// ── Helper: map lean doc to frontend-friendly shape ─────
// Exposes the full host stay chain (tenant -> user + room -> floor + bedId)
// so admin list/detail/review render occupancy without extra fetches.
function mapLeave(doc: Record<string, unknown>) {
  const tenant = doc.tenantId as Record<string, unknown> | undefined;
  const tenantUser = tenant?.userId as Record<string, unknown> | undefined;
  const room = tenant?.roomId as Record<string, unknown> | undefined;
  const roomFloor = room?.floor as Record<string, unknown> | undefined;
  const approver = doc.approvedBy as Record<string, unknown> | undefined;

  return {
    ...doc,
    tenant: tenant
      ? {
          _id: String(tenant._id ?? ''),
          bedId: (tenant.bedId as string | undefined) ?? null,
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
                floor:
                  roomFloor && typeof roomFloor === 'object' && 'label' in roomFloor
                    ? {
                        _id: String(roomFloor._id ?? ''),
                        label: roomFloor.label,
                        floorNumber: roomFloor.floorNumber,
                      }
                    : null,
              }
            : null,
        }
      : null,
    startDate: doc.fromDate,
    endDate: doc.toDate,
    approvedByName: approver?.name ?? null,
  };
}

// Shared host-tenancy populate for list, detail, and decision refetches.
const leaveTenantPopulate = [
  {
    path: 'tenantId',
    populate: { path: 'userId', select: 'name email phone' },
  },
  {
    path: 'tenantId',
    populate: {
      path: 'roomId',
      select: 'roomNumber floor',
      populate: { path: 'floor', select: 'label floorNumber' },
    },
  },
];

// ── Helper: notify the resident of a leave decision ─────
// The resident has no other way to learn the outcome: the API returns
// adminNotes but no portal screen renders it, so the reason travels in the
// notification body. The recipient is the tenant's own user, resolved from the
// tenant record. A failed push never blocks the decision.

interface LeaveDecisionNotice {
  leaveId: string;
  tenantId: string;
  fromDate: string;
  toDate: string;
  /** The reason the resident gave when applying. */
  leaveReason: string;
  outcome: 'approved' | 'rejected' | 'cancelled';
  /** The admin's reason, when there is one. */
  decisionReason?: string;
  /** True when the office withdrew the request, not the resident. */
  cancelledByOffice?: boolean;
}

async function notifyLeaveDecision(notice: LeaveDecisionNotice): Promise<void> {
  try {
    const tenantRaw = await Tenant.findById(notice.tenantId)
      .select('userId verificationProfile privacy')
      .lean();
    const userId = (tenantRaw as { userId?: unknown } | null)?.userId;
    if (!tenantRaw || !userId) {
      logger.warn(
        { leaveId: notice.leaveId, tenantId: notice.tenantId },
        'Leave notification skipped: tenant has no user',
      );
      return;
    }

    const reason = notice.decisionReason?.trim();
    const fromDate = formatHumanDate(notice.fromDate);
    const toDate = formatHumanDate(notice.toDate);
    const title =
      notice.outcome === 'approved'
        ? 'Leave approved'
        : notice.outcome === 'rejected'
          ? 'Leave rejected'
          : 'Leave cancelled';
    const body =
      notice.outcome === 'approved'
        ? `Your leave from ${fromDate} to ${toDate} (${notice.leaveReason}) was approved.` +
          (reason ? ` Note: ${reason}` : '')
        : notice.outcome === 'rejected'
          ? `Your leave from ${fromDate} to ${toDate} (${notice.leaveReason}) was rejected.` +
            ` Reason: ${reason && reason.length > 0 ? reason : 'no reason was given'}.`
          : `Your leave from ${fromDate} to ${toDate} (${notice.leaveReason}) was cancelled` +
            (notice.cancelledByOffice ? ' by the PG office.' : '.');

    await createNotification({
      targetType: 'individual',
      targetIds: [String(userId)],
      title,
      body,
      type: 'service_update',
      data: { leaveId: notice.leaveId, status: notice.outcome },
    });

    // Notify active linked guardians according to ward age and leave-sharing consent.
    // Never include private adminNotes or hidden leave reasons in guardian notifications.
    try {
      const sharingLevel = guardianLeaveSharingLevel(
        tenantRaw as unknown as Record<string, unknown>,
      );
      if (sharingLevel === 'full' || sharingLevel === 'dates_status') {
        const activeGuardians = await Guardian.find(
          safeFilter({ tenantId: notice.tenantId, isActive: true }),
        )
          .select('userId')
          .lean();
        const guardianUserIds = (activeGuardians as Array<{ userId?: unknown }>)
          .map((g) => (g.userId ? String(g.userId) : ''))
          .filter(Boolean);

        if (guardianUserIds.length > 0) {
          const reasonPart =
            sharingLevel === 'full' && notice.leaveReason.trim().length > 0
              ? ` (${notice.leaveReason.trim()})`
              : '';
          const guardianBody =
            notice.outcome === 'approved'
              ? `Your ward's leave from ${fromDate} to ${toDate}${reasonPart} was approved.`
              : notice.outcome === 'rejected'
                ? `Your ward's leave from ${fromDate} to ${toDate}${reasonPart} was rejected.`
                : `Your ward's leave from ${fromDate} to ${toDate}${reasonPart} was cancelled` +
                  (notice.cancelledByOffice ? ' by the PG office.' : '.');

          await createNotification({
            targetType: 'individual',
            targetIds: guardianUserIds,
            title: `Ward ${title.toLowerCase()}`,
            body: guardianBody,
            type: 'service_update',
            data: { leaveId: notice.leaveId, status: notice.outcome, sharingLevel },
          });
        }
      }
    } catch (guardianErr) {
      logger.error(
        { err: guardianErr, leaveId: notice.leaveId },
        'Failed to notify guardian of leave decision',
      );
    }
  } catch (err) {
    logger.error({ err, leaveId: notice.leaveId }, 'Failed to notify tenant of leave decision');
  }
}

// ── Router ───────────────────────────────────────────────
// FLAG-leaves: nav couples Leaves to attendanceEnabled; gate API the same way.

const leaves = new Hono();
leaves.use('*', requireFeature('attendanceEnabled'));

// ── POST /leaves — create leave application (admin or tenant only) ─────
leaves.post('/', authGuard, zValidator('json', createLeaveSchema), async (c) => {
  const body = c.req.valid('json');
  const authUser = c.get('user');

  if (authUser?.role !== 'admin' && authUser?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Only admins or tenants can create leave applications.',
        },
      },
      403,
    );
  }

  if (body.fromDate > body.toDate) {
    return c.json(
      {
        success: false,
        error: {
          code: 'LEAVE_INVALID_RANGE',
          message: 'From date must be on or before To date.',
        },
      },
      400,
    );
  }

  // Validate tenant exists and is active
  const tenant = await Tenant.findById(body.tenantId).lean();
  if (!tenant) return badRequest(c, 'Tenant not found', 'TENANT_NOT_FOUND');
  if (!(tenant as unknown as Record<string, unknown>).isActive) {
    return badRequest(c, 'Tenant is not active', 'TENANT_INACTIVE');
  }

  // Check for overlapping leave applications
  const existingOverlap = await LeaveApplication.findOne(
    safeFilter({
      tenantId: body.tenantId,
      status: { $in: ['pending', 'approved'] },
      $or: [{ fromDate: { $lte: body.toDate }, toDate: { $gte: body.fromDate } }],
    }),
  );
  if (existingOverlap) {
    return c.json(
      {
        success: false,
        error: {
          code: 'OVERLAPPING_LEAVE',
          message: `You already have a ${existingOverlap.status} leave from ${existingOverlap.fromDate} to ${existingOverlap.toDate}. Please cancel it first before creating a new one.`,
        },
      },
      409,
    );
  }

  // If user is a tenant, they can only create leaves for themselves
  if (authUser?.role === 'tenant') {
    const tenantUserId = (
      tenant as unknown as { userId: { toString: () => string } }
    ).userId.toString();
    if (tenantUserId !== authUser.sub) {
      return c.json(
        {
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: 'You can only create leave applications for yourself.',
          },
        },
        403,
      );
    }
  }

  const leave = await leaveCreate({
    ...body,
    status: 'pending',
  });

  try {
    const { writeAuditLog } = await import('../lib/write-audit-log.js');
    await writeAuditLog({
      userId: authUser.sub,
      action: 'create',
      resource: 'leave_application',
      resourceId: String((leave as unknown as Record<string, unknown>)._id),
      details: { fromDate: body.fromDate, toDate: body.toDate, reason: body.reason },
      ip: c.req.header('x-forwarded-for') || undefined,
      userAgent: c.req.header('user-agent') || undefined,
    });
  } catch {
    // Non-blocking audit log
  }

  return c.json({ success: true, data: leave }, 201);
});

// ── GET /leaves — paginated list (admin) ────────────────
leaves.get('/', authGuard, adminOnly, async (c) => {
  const { page, limit } = parsePagination(c);
  const status = c.req.query('status');
  const tenantId = c.req.query('tenantId');
  const search = c.req.query('search')?.trim();
  const fromDate = c.req.query('fromDate');
  const toDate = c.req.query('toDate');

  const filter: Record<string, unknown> = { archivedAt: null };
  if (status) filter.status = status;
  if (tenantId) filter.tenantId = tenantId;
  if (fromDate && toDate) {
    filter.fromDate = { $lte: toDate };
    filter.toDate = { $gte: fromDate };
  } else if (fromDate) {
    filter.toDate = { $gte: fromDate };
  } else if (toDate) {
    filter.fromDate = { $lte: toDate };
  }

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
    LeaveApplication.find(safeFilter(filter))
      .sort({ createdAt: -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .populate(leaveTenantPopulate)
      .populate('approvedBy', 'name')
      .lean(),
    LeaveApplication.countDocuments(safeFilter(filter)),
  ]);

  const mapped = (data as unknown[]).map((doc) => mapLeave(doc as Record<string, unknown>));

  return c.json({
    success: true,
    data: mapped,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

// ── GET /leaves/my — tenant's own applications ──────────
leaves.get('/my', authGuard, tenantOnly, async (c) => {
  const authUser = c.get('user');
  const { page, limit } = parsePagination(c);

  const tenant = await Tenant.findOne(safeFilter({ userId: authUser.sub })).lean();
  if (!tenant) {
    return c.json({ success: true, data: [], meta: { total: 0, page: 1, limit, totalPages: 0 } });
  }

  const tenantId = (tenant as unknown as Record<string, unknown>)._id?.toString();
  const skip = (page - 1) * limit;

  const filter = safeFilter({ tenantId, archivedAt: null });

  const [data, total] = await Promise.all([
    LeaveApplication.find(filter)
      .sort({ createdAt: -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .lean(),
    LeaveApplication.countDocuments(filter),
  ]);

  const mapped = (data as unknown[]).map((doc) => {
    const d = doc as Record<string, unknown>;
    return { ...d, startDate: d.fromDate, endDate: d.toDate };
  });

  return c.json({
    success: true,
    data: mapped,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

function tenantIsMinorForLeavePrivacy(tenant: Record<string, unknown>): boolean {
  const profile = tenant.verificationProfile as { dob?: Date | string } | undefined;
  if (!profile?.dob) return false;
  const dob = new Date(profile.dob);
  if (Number.isNaN(dob.getTime())) return false;
  const [year, month, day] = todayInTZ().split('-').map(Number);
  let age = (year ?? 0) - dob.getUTCFullYear();
  const monthDelta = (month ?? 1) - (dob.getUTCMonth() + 1);
  if (monthDelta < 0 || (monthDelta === 0 && (day ?? 1) < dob.getUTCDate())) age -= 1;
  return age < 18;
}

function guardianLeaveSharingLevel(
  tenant: Record<string, unknown>,
): 'hidden' | 'dates_status' | 'full' {
  if (tenantIsMinorForLeavePrivacy(tenant)) return 'full';
  return (
    ((tenant.privacy as { guardianLeaveSharing?: string } | undefined)?.guardianLeaveSharing as
      'hidden' | 'dates_status' | 'full' | undefined) ?? 'hidden'
  );
}

function forbiddenLeaveAccess(message = 'You cannot view this leave application.') {
  return {
    success: false,
    error: { code: 'FORBIDDEN', message },
  };
}

// ── GET /leaves/:id — single leave application ──────────
leaves.get('/:id', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid leave ID');

  const leave = await LeaveApplication.findById(id)
    .populate(leaveTenantPopulate)
    .populate('approvedBy', 'name')
    .lean();

  if (!leave) return notFound(c, 'Leave application');

  const authUser = c.get('user');
  if (authUser.role === 'tenant') {
    const tenant = await Tenant.findOne(safeFilter({ userId: authUser.sub })).lean();
    const leaveTenantId = (leave.tenantId as { _id?: unknown })?._id ?? leave.tenantId;
    if (!tenant || String((tenant as { _id: unknown })._id) !== String(leaveTenantId)) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only view your own leave applications.' },
        },
        403,
      );
    }
  } else if (authUser.role === 'guardian') {
    const leaveTenantId = (leave.tenantId as { _id?: unknown })?._id ?? leave.tenantId;
    const guardian = await Guardian.findOne(
      safeFilter({ userId: authUser.sub, tenantId: leaveTenantId, isActive: true }),
    ).lean();
    if (!guardian) {
      return c.json(forbiddenLeaveAccess("You can only view your ward's leave applications."), 403);
    }
    const tenant = await Tenant.findById(leaveTenantId)
      .select('verificationProfile privacy')
      .lean();
    if (!tenant) return notFound(c, 'Tenant');
    const sharingLevel = guardianLeaveSharingLevel(tenant as unknown as Record<string, unknown>);
    if (sharingLevel === 'hidden') {
      return c.json(
        forbiddenLeaveAccess('The resident has chosen not to share leave details.'),
        403,
      );
    }
    const mapped = mapLeave(leave as unknown as Record<string, unknown>);
    if (sharingLevel === 'dates_status') {
      delete (mapped as Record<string, unknown>).reason;
    }
    return c.json({ success: true, data: mapped });
  } else if (authUser.role !== 'admin') {
    return c.json(forbiddenLeaveAccess('Access denied.'), 403);
  }

  return c.json({ success: true, data: mapLeave(leave as unknown as Record<string, unknown>) });
});

// ── POST /leaves/:id/cancel — tenant owner or admin withdraws pending leave
leaves.post('/:id/cancel', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid leave ID');

  const authUser = c.get('user');
  const leave = await LeaveApplication.findById(id);
  if (!leave) return notFound(c, 'Leave application');
  if (leave.status !== 'pending') {
    return c.json(
      {
        success: false,
        error: {
          code: 'LEAVE_NOT_PENDING',
          message: `Only pending leaves can be cancelled (current: ${leave.status}).`,
        },
      },
      400,
    );
  }

  if (authUser.role === 'tenant') {
    const tenant = await Tenant.findOne(safeFilter({ userId: authUser.sub })).lean();
    if (!tenant || String((tenant as { _id: unknown })._id) !== String(leave.tenantId)) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only cancel your own leave applications.' },
        },
        403,
      );
    }
  } else if (authUser.role !== 'admin') {
    return c.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Not allowed to cancel leaves.' } },
      403,
    );
  }

  leave.status = 'cancelled';
  await leave.save();

  try {
    const { writeAuditLog } = await import('../lib/write-audit-log.js');
    await writeAuditLog({
      userId: authUser.sub,
      action: 'update',
      resource: 'leave_application',
      resourceId: String(leave._id),
      details: { status: 'cancelled', cancelledBy: authUser.role },
      ip: c.req.header('x-forwarded-for') || undefined,
      userAgent: c.req.header('user-agent') || undefined,
    });
  } catch {
    // Non-blocking audit log
  }

  // Whoever asked for the leave has to learn that it is gone: when the office
  // withdraws the request, the resident is the one still planning to leave.
  await notifyLeaveDecision({
    leaveId: String(leave._id),
    tenantId: String(leave.tenantId),
    fromDate: leave.fromDate,
    toDate: leave.toDate,
    leaveReason: leave.reason,
    outcome: 'cancelled',
    cancelledByOffice: authUser.role !== 'tenant',
  });

  const updated = await LeaveApplication.findById(id)
    .populate(leaveTenantPopulate)
    .populate('approvedBy', 'name')
    .lean();

  return c.json({
    success: true,
    data: mapLeave(updated as unknown as Record<string, unknown>),
  });
});

// ── DELETE /leaves/:id — admin withdraws pending leave ────
leaves.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid leave ID');

  const leave = await LeaveApplication.findById(id);
  if (!leave) return notFound(c, 'Leave application');
  if (leave.status !== 'pending' && leave.status !== 'cancelled') {
    return badRequest(c, `Leave is already ${leave.status}`, 'LEAVE_NOT_PENDING');
  }

  const previousStatus = leave.status;
  if (leave.status !== 'cancelled') {
    leave.status = 'cancelled';
    await leave.save();
  }

  try {
    const { writeAuditLog } = await import('../lib/write-audit-log.js');
    await writeAuditLog({
      userId: (c.get('user') as { sub?: string } | undefined)?.sub ?? 'system',
      action: 'withdraw',
      resource: 'leave_application',
      resourceId: String(leave._id),
      details: {
        fromDate: leave.fromDate,
        toDate: leave.toDate,
        previousStatus,
        status: leave.status,
      },
      ip: c.req.header('x-forwarded-for') || undefined,
      userAgent: c.req.header('user-agent') || undefined,
    });
  } catch {
    // Non-blocking audit log
  }

  return c.json({
    success: true,
    data: { message: 'Leave application withdrawn', status: leave.status },
  });
});

// ── PUT /leaves/:id/approve — admin approves ───────────
leaves.put('/:id/approve', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid leave ID');

  const authUser = c.get('user');

  const leave = await LeaveApplication.findById(id);
  if (!leave) return notFound(c, 'Leave application');
  if (leave.status !== 'pending') {
    return badRequest(c, `Leave is already ${leave.status}`, 'LEAVE_NOT_PENDING');
  }

  // Re-check overlap at decision time: a sibling pending leave may have been
  // approved since this one was created (create-time guard is not enough).
  const clash = await LeaveApplication.findOne(
    safeFilter({
      _id: { $ne: leave._id },
      tenantId: String(leave.tenantId),
      status: 'approved',
      $or: [{ fromDate: { $lte: leave.toDate }, toDate: { $gte: leave.fromDate } }],
    }),
  ).lean();
  if (clash) {
    const clashDoc = clash as unknown as { fromDate?: string; toDate?: string };
    return c.json(
      {
        success: false,
        error: {
          code: 'OVERLAPPING_LEAVE',
          message: `Tenant already has an approved leave from ${clashDoc.fromDate} to ${clashDoc.toDate}. Reject or cancel one of them first.`,
        },
      },
      409,
    );
  }

  leave.status = 'approved';
  (leave as unknown as Record<string, unknown>).approvedBy = authUser.sub;
  leave.approvedAt = new Date();
  await leave.save();

  // Side-effect: mark each leave day as on_leave on the attendance board
  await markAttendanceOnLeave(String(leave.tenantId), leave.fromDate, leave.toDate, authUser.sub);

  try {
    const { writeAuditLog } = await import('../lib/write-audit-log.js');
    await writeAuditLog({
      userId: authUser.sub,
      action: 'update',
      resource: 'leave_application',
      resourceId: String(leave._id),
      details: { status: 'approved', fromDate: leave.fromDate, toDate: leave.toDate },
      ip: c.req.header('x-forwarded-for') || undefined,
      userAgent: c.req.header('user-agent') || undefined,
    });
  } catch {
    // Non-blocking audit log
  }

  await notifyLeaveDecision({
    leaveId: String(leave._id),
    tenantId: String(leave.tenantId),
    fromDate: leave.fromDate,
    toDate: leave.toDate,
    leaveReason: leave.reason,
    outcome: 'approved',
    decisionReason: leave.adminNotes,
  });

  const updated = await LeaveApplication.findById(id)
    .populate(leaveTenantPopulate)
    .populate('approvedBy', 'name')
    .lean();

  return c.json({ success: true, data: mapLeave(updated as unknown as Record<string, unknown>) });
});

// ── PUT /leaves/:id/reject — admin rejects ─────────────
leaves.put(
  '/:id/reject',
  authGuard,
  adminOnly,
  zValidator(
    'json',
    z.strictObject({
      adminNotes: z.string().max(500).optional(),
    }),
  ),
  async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid leave ID');

    const authUser = c.get('user');
    const body = c.req.valid('json');

    const leave = await LeaveApplication.findById(id);
    if (!leave) return notFound(c, 'Leave application');
    if (leave.status !== 'pending') {
      return badRequest(c, `Leave is already ${leave.status}`, 'LEAVE_NOT_PENDING');
    }

    leave.status = 'rejected';
    (leave as unknown as Record<string, unknown>).approvedBy = authUser.sub;
    leave.approvedAt = new Date();

    if (body.adminNotes) {
      leave.adminNotes = body.adminNotes;
    }

    await leave.save();

    try {
      const { writeAuditLog } = await import('../lib/write-audit-log.js');
      await writeAuditLog({
        userId: authUser.sub,
        action: 'update',
        resource: 'leave_application',
        resourceId: String(leave._id),
        details: { status: 'rejected', adminNotes: body.adminNotes },
        ip: c.req.header('x-forwarded-for') || undefined,
        userAgent: c.req.header('user-agent') || undefined,
      });
    } catch {
      // Non-blocking audit log
    }

    await notifyLeaveDecision({
      leaveId: String(leave._id),
      tenantId: String(leave.tenantId),
      fromDate: leave.fromDate,
      toDate: leave.toDate,
      leaveReason: leave.reason,
      outcome: 'rejected',
      decisionReason: body.adminNotes ?? leave.adminNotes,
    });

    const updated = await LeaveApplication.findById(id)
      .populate(leaveTenantPopulate)
      .populate('approvedBy', 'name')
      .lean();

    return c.json({ success: true, data: mapLeave(updated as unknown as Record<string, unknown>) });
  },
);

export default leaves;

import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { User } from '../models/user.js';
import { AppConfig } from '../models/appConfig.js';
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
import {
  aggregateStatusCounts,
  buildZeroStatusCounts,
  parseIncludeSet,
  type AggregateModel,
} from '../lib/statusCounts.js';
import { requireFeature, requireGuardianPortal } from '../middleware/featureFlags.js';
import {
  guardianAttendanceLevel,
  guardianSharingHiddenBody,
  type GuardianAttendanceLevel,
} from '../lib/guardian-sharing.js';
import { todayInTZ, currentHourInTZ, makeDateInTZ } from '../lib/dates.js';
import { residentClassForTenant, type ResidentClass } from '../lib/resident-age.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import mongoose from 'mongoose';

// ── Cast helpers for Mongoose 9 ─────────────────────────
type CreateOneFn = (doc: Record<string, unknown>) => Promise<unknown>;
const attendanceCreate = AttendanceRecord.create.bind(AttendanceRecord) as unknown as CreateOneFn;

/**
 * The only tenant fields an attendance row may carry. A populate with no `select`
 * returns the whole tenant document, which includes `documents` (photo and ID
 * handles) and `verificationProfile`, so every attendance list, detail and export
 * shipped a resident's KYC handles to any admin screen that read it.
 */
export const ATTENDANCE_TENANT_SELECT = 'userId roomId bedId moveInDate isActive';

// ── Zod Schemas ──────────────────────────────────────────

const locationProofSchema = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(10000000),
  isMocked: z.boolean().optional(),
  capturedAt: z.iso.datetime().optional(),
});

const checkInSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  method: z.enum(['manual', 'qr', 'app']).default('app'),
  location: locationProofSchema.optional(),
});

const checkOutSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  location: locationProofSchema.optional(),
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

type LocationProofInput = z.infer<typeof locationProofSchema>;

function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const earthRadius = 6371000;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function validateStrictLocationProof(
  location: LocationProofInput | undefined,
): Promise<
  | { ok: true; proof: Record<string, unknown> }
  | { ok: false; status: number; code: string; message: string }
> {
  if (!location) {
    return {
      ok: false,
      status: 400,
      code: 'LOCATION_REQUIRED',
      message:
        'Location verification is required for this resident. Allow location access and try again, or contact the front desk.',
    };
  }
  if (location.isMocked === true) {
    return {
      ok: false,
      status: 403,
      code: 'MOCK_LOCATION_DETECTED',
      message:
        'Mock location was detected. Turn off mock/fake location and try again, or contact the front desk.',
    };
  }

  const config = await AppConfig.findOne().select('attendanceGeofence').lean();
  const geofence = config?.attendanceGeofence;
  const centerLatitude = geofence?.latitude;
  const centerLongitude = geofence?.longitude;
  const radius = geofence?.radiusMeters ?? 150;
  const maxAccuracy = geofence?.maxAccuracyMeters ?? 100;
  if (
    typeof centerLatitude !== 'number' ||
    typeof centerLongitude !== 'number' ||
    !Number.isFinite(centerLatitude) ||
    !Number.isFinite(centerLongitude)
  ) {
    return {
      ok: false,
      status: 409,
      code: 'GEOFENCE_NOT_CONFIGURED',
      message:
        'Attendance geofence is not configured for this PG yet. Please contact the front desk to mark attendance.',
    };
  }
  if (location.accuracyMeters <= 0 || location.accuracyMeters > maxAccuracy) {
    return {
      ok: false,
      status: 400,
      code: 'LOCATION_ACCURACY_TOO_LOW',
      message: `Location accuracy is too low (${Math.round(location.accuracyMeters)}m). Move to an open area and try again, or contact the front desk.`,
    };
  }

  const distance = distanceMeters(
    centerLatitude,
    centerLongitude,
    location.latitude,
    location.longitude,
  );
  if (distance > radius) {
    return {
      ok: false,
      status: 403,
      code: 'OUTSIDE_ATTENDANCE_GEOFENCE',
      message: `You appear to be outside the PG attendance area (${Math.round(distance)}m away). If you are actually on premises, contact the front desk.`,
    };
  }

  return {
    ok: true,
    proof: {
      distanceMeters: Math.round(distance * 10) / 10,
      accuracyMeters: Math.round(location.accuracyMeters * 10) / 10,
      insideGeofence: true,
      isMocked: false,
      capturedAt: new Date(),
    },
  };
}

function hasAttendanceLocationConsent(tenant: Record<string, unknown>): boolean {
  const consent = tenant.attendanceLocationConsent as { givenAt?: Date | string } | undefined;
  return Boolean(consent?.givenAt);
}

function locationConsentRequiredResponse(c: ContextLike) {
  return c.json(
    {
      success: false,
      error: {
        code: 'LOCATION_CONSENT_REQUIRED',
        message:
          'Review and accept the one-time attendance location privacy notice, then try again. You can also contact the front desk.',
      },
    },
    403,
  );
}

type ContextLike = {
  json: (body: unknown, status?: number) => Response | Promise<Response>;
};

function verificationStateForActor(
  role: string | undefined,
  residentClass: ResidentClass,
): 'not_required' | 'pending_review' | 'verified' {
  if (role === 'admin') return 'verified';
  return residentClass === 'adult' ? 'not_required' : 'pending_review';
}

// ── Helper: get today's date string in YYYY-MM-DD (PG timezone) ──
function today(): string {
  return todayInTZ();
}

// ── Helper: map lean doc to frontend-friendly shape ─────
export function mapRecord(doc: Record<string, unknown>, opts?: { staffView?: boolean }) {
  const source = (doc._doc as Record<string, unknown> | undefined) ?? doc;
  const objectId = String(source._id ?? doc._id ?? '');
  const tenant = source.tenantId as Record<string, unknown> | undefined;
  const tenantUser = tenant?.userId as Record<string, unknown> | undefined;
  const room = tenant?.roomId as Record<string, unknown> | undefined;
  const recordedBy = source.recordedBy as Record<string, unknown> | undefined;
  const verifiedBy = source.verifiedBy as Record<string, unknown> | undefined;
  const locationProof = source.locationProof as Record<string, unknown> | undefined;
  const checkOutLocationProof = source.checkOutLocationProof as Record<string, unknown> | undefined;

  const mappedRecordBase: Record<string, unknown> = {
    ...source,
    _id: objectId,
    id: objectId,
    verificationStatus: source.verificationStatus ?? 'not_required',
    verifiedAt: source.verifiedAt ?? null,
    verificationNotes: source.verificationNotes ?? '',
    locationProof:
      locationProof && typeof locationProof.insideGeofence === 'boolean'
        ? { ...locationProof }
        : undefined,
    checkOutLocationProof:
      checkOutLocationProof && typeof checkOutLocationProof.insideGeofence === 'boolean'
        ? { ...checkOutLocationProof }
        : undefined,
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
    checkInTime: source.checkIn,
    checkOutTime: source.checkOut,
    recordedBy: recordedBy ? { _id: String(recordedBy._id ?? ''), name: recordedBy.name } : null,
    verifiedBy: verifiedBy ? { _id: String(verifiedBy._id ?? ''), name: verifiedBy.name } : null,
  };

  // A4 (L-91): office-internal fields never ride tenant/guardian payloads.
  // Admin surfaces (web attendance detail) opt in with staffView.
  if (!opts?.staffView) {
    delete mappedRecordBase.verificationNotes;
    delete mappedRecordBase.archiveReason;
    delete mappedRecordBase.verifiedBy;
  }
  return mappedRecordBase;
}
// ── Router ───────────────────────────────────────────────

const attendance = new Hono();
attendance.use('*', requireFeature('attendanceEnabled'));

// ── POST /attendance/check-in — tenant self check-in ────
attendance.post('/check-in', authGuard, zValidator('json', checkInSchema), async (c) => {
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
      // G4: mirror the missing-tenant response above exactly.
      return badRequest(c, 'Tenant not found', 'TENANT_NOT_FOUND');
    }
  } else if (authUser?.role !== 'admin') {
    return badRequest(c, 'Tenant not found', 'TENANT_NOT_FOUND');
  }

  const residentClass = residentClassForTenant(tenant as unknown as Record<string, unknown>);
  let locationProof: Record<string, unknown> | undefined;
  if (authUser?.role === 'tenant' && residentClass !== 'adult') {
    if (!hasAttendanceLocationConsent(tenant as unknown as Record<string, unknown>)) {
      return locationConsentRequiredResponse(c);
    }
    const validation = await validateStrictLocationProof(body.location);
    if (!validation.ok) {
      return c.json(
        { success: false, error: { code: validation.code, message: validation.message } },
        validation.status as 400 | 403 | 409,
      );
    }
    locationProof = validation.proof;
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

  // Check if already recorded today. A completed earlier outing is not a dead
  // end: the resident may come back, so a return opens a new session on the
  // same day while the first stamp of the day remains the day's first check-in.
  const existing = await AttendanceRecord.findOne(safeFilter({ tenantId: body.tenantId, date }));
  if (existing) {
    if (!existing.checkOut) {
      return badRequest(c, 'Attendance already recorded for today', 'ALREADY_RECORDED');
    }
    const returnedAt = new Date();
    existing.sessions = [
      ...(existing.sessions ?? []),
      {
        checkIn: returnedAt,
        checkOut: null,
        method: body.method,
        locationProof,
      },
    ];
    existing.checkOut = null;
    existing.method = body.method;
    existing.verificationStatus = verificationStateForActor(authUser?.role, residentClass);
    existing.verifiedBy =
      authUser?.role === 'admin' ? (authUser.sub as unknown as typeof existing.verifiedBy) : null;
    existing.verifiedAt = authUser?.role === 'admin' ? new Date() : null;
    if (locationProof) existing.locationProof = locationProof as typeof existing.locationProof;
    await existing.save();
    return c.json(
      {
        success: true,
        data: mapRecord(existing as unknown as Record<string, unknown>, {
          staffView: authUser?.role === 'admin',
        }),
      },
      200,
    );
  }

  try {
    const firstCheckIn = new Date();
    const record = await attendanceCreate({
      tenantId: body.tenantId,
      date,
      checkIn: firstCheckIn,
      checkOut: null,
      status: 'present',
      method: body.method,
      recordedBy: authUser?.role === 'admin' ? authUser.sub : null,
      verificationStatus: verificationStateForActor(authUser?.role, residentClass),
      verifiedBy: authUser?.role === 'admin' ? authUser.sub : null,
      verifiedAt: authUser?.role === 'admin' ? new Date() : null,
      locationProof,
      sessions: [
        {
          checkIn: firstCheckIn,
          checkOut: null,
          method: body.method,
          locationProof,
        },
      ],
    });

    return c.json(
      {
        success: true,
        data: mapRecord(record as unknown as Record<string, unknown>, {
          staffView: authUser?.role === 'admin',
        }),
      },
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
});

// ── POST /attendance/check-out — tenant self check-out ──
attendance.post('/check-out', authGuard, zValidator('json', checkOutSchema), async (c) => {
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
      // G4: mirror the missing-tenant response above exactly.
      return badRequest(c, 'Tenant not found', 'TENANT_NOT_FOUND');
    }
  } else if (authUser?.role !== 'admin') {
    return badRequest(c, 'Tenant not found', 'TENANT_NOT_FOUND');
  }

  const residentClass = residentClassForTenant(tenant as unknown as Record<string, unknown>);
  let locationProof: Record<string, unknown> | undefined;
  if (authUser?.role === 'tenant' && residentClass !== 'adult') {
    if (!hasAttendanceLocationConsent(tenant as unknown as Record<string, unknown>)) {
      return locationConsentRequiredResponse(c);
    }
    const validation = await validateStrictLocationProof(body.location);
    if (!validation.ok) {
      return c.json(
        { success: false, error: { code: validation.code, message: validation.message } },
        validation.status as 400 | 403 | 409,
      );
    }
    locationProof = validation.proof;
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

  const checkedOutAt = new Date();
  const activeSession = [...(record.sessions ?? [])]
    .reverse()
    .find((session) => session.checkIn && !session.checkOut);
  const sessionCheckIn = activeSession?.checkIn ? new Date(activeSession.checkIn) : null;
  if (sessionCheckIn && checkedOutAt.getTime() < sessionCheckIn.getTime()) {
    return badRequest(
      c,
      'Check-out cannot be earlier than the active check-in.',
      'CHECKOUT_BEFORE_CHECKIN',
    );
  }
  record.checkOut = checkedOutAt;
  record.status = 'present';
  const openSession = [...(record.sessions ?? [])]
    .reverse()
    .find((session) => session.checkIn && !session.checkOut);
  if (openSession) {
    openSession.checkOut = checkedOutAt;
    if (locationProof) openSession.checkOutLocationProof = locationProof;
  }
  if (locationProof)
    record.checkOutLocationProof = locationProof as typeof record.checkOutLocationProof;
  if (authUser?.role === 'admin') {
    record.verificationStatus = 'verified';
    record.verifiedBy = authUser.sub as unknown as typeof record.verifiedBy;
    record.verifiedAt = new Date();
  } else if (residentClass !== 'adult') {
    record.verificationStatus = 'pending_review';
  } else if (!record.verificationStatus) {
    record.verificationStatus = 'not_required';
  }
  await record.save();

  const updated = await AttendanceRecord.findById(record._id)
    .populate({ path: 'tenantId', populate: { path: 'userId', select: 'name email phone' } })
    .populate({ path: 'tenantId', populate: { path: 'roomId', select: 'roomNumber' } })
    .populate('recordedBy', 'name')
    .lean();

  return c.json({
    success: true,
    data: mapRecord(updated as unknown as Record<string, unknown>, {
      staffView: authUser?.role === 'admin',
    }),
  });
});

// ── POST /attendance/manual — admin manual marking ──────
attendance.post('/manual', authGuard, adminOnly, zValidator('json', manualSchema), async (c) => {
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

  const parsedCheckIn = body.checkIn ? parseTimeOnDate(body.date, body.checkIn) : null;
  const parsedCheckOut = body.checkOut ? parseTimeOnDate(body.date, body.checkOut) : null;
  if ((body.checkIn && !parsedCheckIn) || (body.checkOut && !parsedCheckOut)) {
    return badRequest(c, 'Attendance time could not be parsed.', 'INVALID_ATTENDANCE_TIME');
  }

  try {
    const record = await attendanceCreate({
      tenantId: body.tenantId,
      date: body.date,
      checkIn: parsedCheckIn,
      checkOut: parsedCheckOut,
      status: body.status,
      method: body.method,
      notes: body.notes ?? '',
      recordedBy: authUser.sub,
      verificationStatus: 'verified',
      verifiedBy: authUser.sub,
      verifiedAt: new Date(),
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
      {
        success: true,
        data: mapRecord(record as unknown as Record<string, unknown>, { staffView: true }),
      },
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
});

const ymdRegex = /^\d{4}-\d{2}-\d{2}$/;

const ATTENDANCE_STATUS_KEYS = ['present', 'absent', 'on_leave', 'not_returned'] as const;

export async function buildAttendanceFilter(c: Context): Promise<{
  filter: Record<string, unknown>;
  baseFilter: Record<string, unknown>;
  empty?: boolean;
}> {
  const status = c.req.query('status');
  const date = c.req.query('date');
  const fromDate = c.req.query('fromDate');
  const toDate = c.req.query('toDate');
  const method = c.req.query('method');
  const verificationStatus = c.req.query('verificationStatus');
  const tenantId = c.req.query('tenantId');
  const search = c.req.query('search')?.trim();

  if (fromDate !== undefined && !ymdRegex.test(fromDate)) {
    badRequest(c, 'fromDate must be YYYY-MM-DD');
  }
  if (toDate !== undefined && !ymdRegex.test(toDate)) {
    badRequest(c, 'toDate must be YYYY-MM-DD');
  }

  const baseFilter: Record<string, unknown> = { isArchived: { $ne: true }, archivedAt: null };
  if (status) {
    if (!['present', 'absent', 'on_leave', 'not_returned'].includes(status)) {
      badRequest(c, 'Invalid status filter', 'INVALID_STATUS');
    }
  }
  if (method) {
    if (!['manual', 'qr', 'app'].includes(method)) {
      badRequest(c, 'Invalid method filter', 'INVALID_METHOD');
    }
    baseFilter.method = method;
  }
  if (verificationStatus) {
    if (!['not_required', 'pending_review', 'verified', 'rejected'].includes(verificationStatus)) {
      badRequest(c, 'Invalid verification status filter', 'INVALID_VERIFICATION_STATUS');
    }
    baseFilter.verificationStatus = verificationStatus;
  }
  if (date) {
    if (!ymdRegex.test(date)) badRequest(c, 'date must be YYYY-MM-DD');
    baseFilter.date = date;
  }
  if (!date && (fromDate !== undefined || toDate !== undefined)) {
    const range: Record<string, string> = {};
    if (fromDate !== undefined) range.$gte = fromDate;
    if (toDate !== undefined) range.$lte = toDate;
    baseFilter.date = range;
  }
  if (tenantId) {
    baseFilter.tenantId = mongoose.Types.ObjectId.isValid(tenantId)
      ? new mongoose.Types.ObjectId(tenantId)
      : tenantId;
  }

  // Resolve search by tenant name (same pattern as meals feedback / tenants)
  const searchRegex = buildSearchRegex(search);
  if (searchRegex) {
    const users = await User.find(safeFilter({ name: searchRegex }))
      .select('_id')
      .lean();
    const userIds = users.map((u) => u._id);

    if (userIds.length === 0) {
      return { filter: baseFilter, baseFilter, empty: true };
    }

    const tenants = await Tenant.find(safeFilter({ userId: { $in: userIds } }))
      .select('_id')
      .lean();
    const tenantIdStrings = tenants.map((t) => String(t._id));

    if (tenantIdStrings.length === 0) {
      return { filter: baseFilter, baseFilter, empty: true };
    }

    if (tenantId) {
      // Intersect explicit tenantId with name matches
      if (!tenantIdStrings.includes(tenantId)) {
        return { filter: baseFilter, baseFilter, empty: true };
      }
      baseFilter.tenantId = mongoose.Types.ObjectId.isValid(tenantId)
        ? new mongoose.Types.ObjectId(tenantId)
        : tenantId;
    } else {
      baseFilter.tenantId = { $in: tenants.map((t) => t._id) };
    }
  }

  const filter: Record<string, unknown> = status ? { ...baseFilter, status } : { ...baseFilter };

  return { filter, baseFilter };
}

// ── GET /attendance — admin paginated list ──────────────
attendance.get('/', authGuard, adminOnly, async (c) => {
  const { page, limit } = parsePagination(c);
  const { filter, baseFilter, empty } = await buildAttendanceFilter(c);
  const includeStatusCounts = parseIncludeSet(c.req.query('include')).has('statusCounts');
  if (empty) {
    return c.json({
      success: true,
      data: [],
      meta: {
        total: 0,
        page,
        limit,
        totalPages: 0,
        ...(includeStatusCounts
          ? { statusCounts: buildZeroStatusCounts(ATTENDANCE_STATUS_KEYS) }
          : {}),
      },
    });
  }

  const skip = (page - 1) * limit;

  const [data, total, statusCounts] = await Promise.all([
    AttendanceRecord.find(safeFilter(filter))
      .sort({ date: -1, createdAt: -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'tenantId',
        select: ATTENDANCE_TENANT_SELECT,
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate({
        path: 'tenantId',
        select: ATTENDANCE_TENANT_SELECT,
        populate: { path: 'roomId', select: 'roomNumber' },
      })
      .populate('recordedBy', 'name')
      .lean(),
    AttendanceRecord.countDocuments(safeFilter(filter)),
    includeStatusCounts
      ? aggregateStatusCounts(
          AttendanceRecord as unknown as AggregateModel,
          baseFilter,
          'status',
          ATTENDANCE_STATUS_KEYS,
        )
      : Promise.resolve(undefined),
  ]);

  const mapped = (data as unknown[]).map((doc) =>
    mapRecord(doc as Record<string, unknown>, { staffView: true }),
  );

  return c.json({
    success: true,
    data: mapped,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      ...(statusCounts ? { statusCounts } : {}),
    },
  });
});

// ── GET /attendance/today — today's summary ─────────────
attendance.get('/today', authGuard, adminOnly, async (c) => {
  const date = today();

  const records = await AttendanceRecord.find(
    safeFilter({ date, isArchived: { $ne: true }, archivedAt: null }),
  )
    .populate({ path: 'tenantId', populate: { path: 'userId', select: 'name' } })
    .populate({ path: 'tenantId', populate: { path: 'roomId', select: 'roomNumber' } })
    .populate('recordedBy', 'name')
    .lean();

  const allActiveTenants = await Tenant.countDocuments({ isActive: true });
  const finalVerification = (r: unknown) =>
    ['verified', 'not_required'].includes(
      String((r as unknown as Record<string, unknown>).verificationStatus ?? 'not_required'),
    );
  const present = records.filter(
    (r) => (r as unknown as Record<string, unknown>).status === 'present' && finalVerification(r),
  ).length;
  const absent = records.filter(
    (r) => (r as unknown as Record<string, unknown>).status === 'absent',
  ).length;
  const onLeave = records.filter(
    (r) => (r as unknown as Record<string, unknown>).status === 'on_leave',
  ).length;
  const pendingReview = records.filter(
    (r) =>
      (r as unknown as Record<string, unknown>).status === 'present' &&
      (r as unknown as Record<string, unknown>).verificationStatus === 'pending_review',
  ).length;
  const notReturned = allActiveTenants - records.length;

  const mapped = (records as unknown[]).map((doc) =>
    mapRecord(doc as Record<string, unknown>, { staffView: true }),
  );

  return c.json({
    success: true,
    data: {
      date,
      summary: { total: allActiveTenants, present, absent, onLeave, notReturned, pendingReview },
      records: mapped,
    },
  });
});

// ── GET /attendance/my — tenant's own attendance history ─
attendance.get('/my', authGuard, async (c) => {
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

  const filterBase: Record<string, unknown> = {
    tenantId,
    isArchived: { $ne: true },
    archivedAt: null,
  };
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

  // B1 (fix-back): self lists go through mapRecord like every other
  // attendance payload — the raw spread leaked verificationNotes,
  // archiveReason and verifiedBy into the tenant's own history.
  const mapped = (data as unknown[]).map((doc) => mapRecord(doc as Record<string, unknown>));

  return c.json({
    success: true,
    data: mapped,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

// ── GET /attendance/summary — per-day status counts for calendar ─
attendance.get('/summary', authGuard, requireGuardianPortal(), async (c) => {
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
    // U3 row 5 (G8): summary counts are still attendance details — hidden
    // refuses; dates_status/full serve them (payload carries no times).
    const wardTenant = tenantId
      ? await Tenant.findById(tenantId).select('privacy verificationProfile').lean()
      : null;
    if (
      !wardTenant ||
      guardianAttendanceLevel(wardTenant as unknown as Record<string, unknown>) === 'hidden'
    ) {
      return c.json(
        guardianSharingHiddenBody('The resident has chosen not to share attendance details.'),
        403,
      );
    }
  } else {
    tenantId = tenantIdQuery;
  }

  const filterBase: Record<string, unknown> = {
    date: { $gte: fromDate, $lte: toDate },
    isArchived: { $ne: true },
    archivedAt: null,
  };
  if (tenantId) filterBase.tenantId = tenantId;
  const rows = await AttendanceRecord.find(safeFilter(filterBase))
    .select('date status tenantId verificationStatus')
    .lean();

  const days: Record<
    string,
    {
      present: number;
      absent: number;
      on_leave: number;
      not_returned: number;
      pending_review: number;
      total: number;
    }
  > = {};
  for (const row of rows as unknown as Array<{
    date: string;
    status: string;
    verificationStatus?: string;
  }>) {
    const entry = days[row.date] ?? {
      present: 0,
      absent: 0,
      on_leave: 0,
      not_returned: 0,
      pending_review: 0,
      total: 0,
    };
    const finalVerification =
      row.verificationStatus === undefined ||
      row.verificationStatus === 'verified' ||
      row.verificationStatus === 'not_required';
    if (row.status === 'present' && row.verificationStatus === 'pending_review')
      entry.pending_review += 1;
    else if (row.status === 'present' && finalVerification) entry.present += 1;
    else if (row.status === 'absent') entry.absent += 1;
    else if (row.status === 'on_leave') entry.on_leave += 1;
    else if (row.status === 'not_returned') entry.not_returned += 1;
    entry.total += 1;
    days[row.date] = entry;
  }

  return c.json({ success: true, data: { fromDate, toDate, tenantId: tenantId ?? null, days } });
});

// ── GET /attendance/:id — single record ─────────────────
attendance.get('/:id', authGuard, requireGuardianPortal(), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid attendance ID');

  const record = await AttendanceRecord.findById(id)
    .populate({ path: 'tenantId', populate: { path: 'userId', select: 'name email phone' } })
    .populate({ path: 'tenantId', populate: { path: 'roomId', select: 'roomNumber' } })
    .populate('recordedBy', 'name')
    .lean();

  if (!record) return notFound(c, 'Attendance record');

  const authUser = c.get('user');
  let attendanceLevel: GuardianAttendanceLevel | null = null;
  if (authUser.role === 'tenant') {
    const recTenant = record.tenantId as unknown as {
      userId?: { _id?: unknown; id?: unknown } | string;
    } | null;
    const recUserId =
      typeof recTenant?.userId === 'object' && recTenant?.userId !== null
        ? ((recTenant.userId._id ?? recTenant.userId.id)?.toString() ?? '')
        : (recTenant?.userId?.toString() ?? '');
    if (!recUserId || recUserId !== authUser.sub) {
      // G4: a neighbour's record answers like a missing one.
      return notFound(c, 'Attendance record');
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
      // G4: not this guardian's ward — indistinguishable from missing.
      // (Own ward but hidden keeps the U3 sharing 403 below.)
      return notFound(c, 'Attendance record');
    }
    // U3 row 6 (G8): hidden refuses; dates_status serves date+status with
    // times/notes stripped below; full serves today.
    const wardTenant = await Tenant.findById(wardTenantId)
      .select('privacy verificationProfile')
      .lean();
    attendanceLevel = wardTenant
      ? guardianAttendanceLevel(wardTenant as unknown as Record<string, unknown>)
      : 'hidden';
    if (attendanceLevel === 'hidden') {
      return c.json(
        guardianSharingHiddenBody('The resident has chosen not to share attendance details.'),
        403,
      );
    }
  }

  // B1: dates_status is a whitelist, exactly like the ward list — a
  // blacklist strip leaks locationProof timestamps and every other key
  // mapRecord spreads from the stored document.
  if (attendanceLevel === 'dates_status') {
    const source = record as unknown as Record<string, unknown>;
    return c.json({
      success: true,
      data: { _id: String(source._id ?? ''), date: source.date, status: source.status },
    });
  }
  return c.json({
    success: true,
    data: mapRecord(record as unknown as Record<string, unknown>, {
      staffView: authUser.role === 'admin',
    }),
  });
});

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
  // HH:mm or HH:mm:ss is a resident-facing wall clock in the business timezone,
  // never the host's own zone.
  return makeDateInTZ(dateStr, timeStr);
}

// ── POST /attendance/:id/verify — admin verifies or rejects self-reported proof ──
attendance.post(
  '/:id/verify',
  authGuard,
  adminOnly,
  zValidator(
    'json',
    z.strictObject({
      decision: z.enum(['verified', 'rejected']),
      notes: z.string().trim().max(500).optional(),
    }),
  ),
  async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid attendance ID');
    const body = c.req.valid('json');
    const authUser = c.get('user');

    if (body.decision === 'rejected' && !body.notes?.trim()) {
      return badRequest(c, 'Rejection notes are required.', 'VERIFICATION_NOTES_REQUIRED');
    }

    const record = await AttendanceRecord.findById(id);
    if (!record) return notFound(c, 'Attendance record');
    if (record.verificationStatus !== 'pending_review') {
      return badRequest(
        c,
        'Only pending self-reported attendance can be reviewed.',
        'ATTENDANCE_NOT_PENDING_REVIEW',
      );
    }

    record.verificationStatus = body.decision;
    record.verifiedBy = authUser.sub as unknown as typeof record.verifiedBy;
    record.verifiedAt = new Date();
    record.verificationNotes = body.notes?.trim() ?? '';
    await record.save();

    writeAuditLog({
      userId: authUser.sub,
      action: 'update',
      resource: 'attendance_verification',
      resourceId: id,
      details: {
        tenantId: record.tenantId.toString(),
        date: record.date,
        decision: body.decision,
      },
    });

    const populated = await AttendanceRecord.findById(id)
      .populate({
        path: 'tenantId',
        select: ATTENDANCE_TENANT_SELECT,
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate({
        path: 'tenantId',
        select: ATTENDANCE_TENANT_SELECT,
        populate: { path: 'roomId', select: 'roomNumber' },
      })
      .populate('recordedBy', 'name')
      .populate('verifiedBy', 'name')
      .lean();

    return c.json({
      success: true,
      data: mapRecord(populated as unknown as Record<string, unknown>, { staffView: true }),
    });
  },
);

// ── PUT /attendance/:id — admin correction ──────────────
attendance.put(
  '/:id',
  authGuard,
  adminOnly,
  zValidator('json', updateAttendanceSchema),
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
      const parsed = parseTimeOnDate(dateStr, checkInRaw);
      if (checkInRaw !== '' && checkInRaw !== null && !parsed) {
        return badRequest(c, 'Check-in time could not be parsed.', 'INVALID_ATTENDANCE_TIME');
      }
      existing.checkIn = checkInRaw === '' || checkInRaw === null ? null : parsed;
    }
    if (checkOutRaw !== undefined) {
      const parsed = parseTimeOnDate(dateStr, checkOutRaw);
      if (checkOutRaw !== '' && checkOutRaw !== null && !parsed) {
        return badRequest(c, 'Check-out time could not be parsed.', 'INVALID_ATTENDANCE_TIME');
      }
      existing.checkOut = checkOutRaw === '' || checkOutRaw === null ? null : parsed;
    }

    existing.verificationStatus = 'verified';
    existing.verifiedBy = c.get('user').sub as unknown as typeof existing.verifiedBy;
    existing.verifiedAt = new Date();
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
      .populate({
        path: 'tenantId',
        select: ATTENDANCE_TENANT_SELECT,
        populate: { path: 'userId', select: 'name email phone' },
      })
      .populate({
        path: 'tenantId',
        select: ATTENDANCE_TENANT_SELECT,
        populate: { path: 'roomId', select: 'roomNumber' },
      })
      .populate('recordedBy', 'name')
      .lean();

    return c.json({
      success: true,
      data: mapRecord(populated as unknown as Record<string, unknown>, { staffView: true }),
    });
  },
);

// ── DELETE /attendance/:id — admin archives a record ─────
attendance.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid attendance ID');
  const authUser = c.get('user');

  const record = await AttendanceRecord.findById(id);
  if (!record) return notFound(c, 'Attendance record');

  const archiveReason = c.req.query('reason')?.trim().slice(0, 500) || 'Archived by admin';

  if (!record.isArchived) {
    record.isArchived = true;
    record.archivedAt = new Date();
    record.archivedBy = authUser.sub as unknown as typeof record.archivedBy;
    record.archiveReason = archiveReason;
    await record.save();
  }

  await writeAuditLog({
    userId: authUser.sub,
    action: 'archive',
    resource: 'attendance',
    resourceId: id,
    details: {
      tenantId: record.tenantId.toString(),
      date: record.date,
      alreadyArchived: record.archivedAt !== null,
      reason: archiveReason,
    },
  });

  return c.json({
    success: true,
    data: { message: 'Attendance record archived', archived: true },
  });
});

export default attendance;

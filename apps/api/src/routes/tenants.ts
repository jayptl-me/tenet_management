import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import mongoose, { Schema } from 'mongoose';
import crypto from 'node:crypto';
import React from 'react';
import ReactPDF, { renderToBuffer } from '@react-pdf/renderer';
import { StatementPdf, type StatementData } from '../templates/StatementPdf.js';

import { PoliceVerificationPdf } from '../templates/PoliceVerificationPdf.js';
import {
  uploadKycDocument,
  generatePrivateDocumentUrl,
  deleteKycDocument,
} from '../services/storage.service.js';
import { Tenant, type ITenantDocument } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { User } from '../models/user.js';
import { Payment } from '../models/payment.js';
import { Complaint } from '../models/complaint.js';
import { Invoice } from '../models/invoice.js';
import { Notification } from '../models/notification.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { Guardian } from '../models/guardian.js';
import {
  guardianLeaveLevel,
  guardianDuesLevel,
  guardianAttendanceLevel,
  isMinorWard,
} from '../lib/guardian-sharing.js';
import { stripPaymentInternals } from '../lib/payment-internals.js';

import { Enquiry } from '../models/enquiry.js';
import { AuditLog } from '../models/auditLog.js';
import { broadcastBadgesUpdate } from '../lib/broadcast-badges.js';
import { logger } from '../lib/logger.js';
import { authGuard } from '../middleware/auth.js';
import { adminOnly, tenantOnly } from '../middleware/roles.js';
import { statementDownloadLimiter } from '../middleware/rateLimiter.js';
import { verifyStatementToken } from '../lib/jwt.js';
import {
  parsePagination,
  parseId,
  notFound,
  badRequest,
  safeFilter,
  buildSearchRegex,
  parseIncludeParam,
  computeStatusCounts,
  emptyStatusCounts,
} from '../lib/routeUtils.js';
import { isServiceAvailable } from '../lib/serviceAvailability.js';
import {
  IDENTITY_CONSENT_TEXT,
  IDENTITY_CONSENT_VERSION,
  hasCurrentIdentityConsent,
  recordIdentityConsent,
} from '../lib/identity-consent.js';
import {
  PRIVATE_PHOTO_TTL_SECONDS,
  photoAccess,
  publicIdFromUrl,
  redactTenantPhoto,
} from '../lib/tenant-documents.js';
import { isOwnImageUrl } from '../lib/evidence-url.js';
import { getPgUpiConfig } from '../lib/upi.js';
import { AppConfig } from '../models/appConfig.js';
import {
  getActiveRegionalProfile,
  validateRegionalPhone,
  validateRegionalPostalCode,
} from '../lib/regional.js';
import {
  ALL_IDENTITY_DOC_TYPES,
  formatRegionalDate,
  resolveRegionalProfile,
  type IdentityDocType,
} from '@pg/types';
import { AppError, ServiceUnavailableError, ValidationError } from '../lib/errors.js';
import {
  MAX_SETTLEMENT_IDS,
  getInvoiceSettlement,
  getInvoiceSettlements,
  withInvoiceMoneyFields,
  roundMoney,
  type InvoiceSettlement,
} from '../services/payment-status.service.js';
import { statementInvoiceRow, statementTotals } from '../services/statement.service.js';
import {
  dispatchCheckoutAlert,
  dispatchReinstatementAlert,
  dispatchStatementLinkResend,
  dispatchStayUpdatedAlert,
  resolveRequestOrigin,
} from '../services/tenant-lifecycle-alerts.service.js';

// ── Cast helpers for Mongoose 9 ─────────────────────────
type CreateArrFn = (
  docs: Record<string, unknown>[],
  opts?: Record<string, unknown>,
) => Promise<unknown[]>;

const userCreate = User.create.bind(User) as unknown as CreateArrFn;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as CreateArrFn;

// ── Zod Schemas ──────────────────────────────────────────

const emergencyContactSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(7, 'Invalid phone number').max(20, 'Invalid phone number'),
  relation: z.string().trim().min(1).max(50),
});

const addressSchema = z.strictObject({
  street: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  district: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(20).optional().or(z.literal('')),
  policeStation: z.string().trim().max(100).optional(),
});

const localReferenceSchema = z.strictObject({
  name: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  relation: z.string().trim().max(50).optional(),
  address: z.string().trim().max(250).optional(),
});

const verificationProfileSchema = z.strictObject({
  fatherOrSpouseName: z.string().trim().max(100).optional(),
  dob: z.string().optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  bloodGroup: z.string().trim().max(10).optional(),
  identificationMark: z.string().trim().max(200).optional(),
  permanentAddress: addressSchema.optional(),
  occupation: z
    .strictObject({
      category: z.enum(['salaried', 'student', 'business', 'other']).optional(),
      organizationName: z.string().trim().max(150).optional(),
      officeAddress: z.string().trim().max(250).optional(),
      idNumber: z.string().trim().max(100).optional(),
      contactPhone: z.string().trim().max(20).optional(),
    })
    .optional(),
  localReferences: z.array(localReferenceSchema).max(2).optional(),
  stayPurpose: z.string().trim().max(200).optional(),
});

const createTenantSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  email: z.email().max(255).toLowerCase().trim(),
  phone: z.string().trim().min(7, 'Invalid phone number').max(20, 'Invalid phone number'),
  roomId: z.string().min(1, 'Room ID is required'),
  bedId: z.string().min(1, 'Bed ID is required'),
  moveInDate: z.iso.datetime('Must be ISO 8601 date string'),
  monthlyRent: z.number().min(1).max(500000),
  depositPaid: z.number().min(0).optional(),
  emergencyContact: emergencyContactSchema.optional(),
  // No `aadhaarUrl` or `photoUrl` here on purpose. A tenant created with an
  // arbitrary external "Aadhaar" or photo URL had no storage review and no consent
  // record, and the read routes then served that raw URL. Both enter through
  // POST /:id/documents (admin) or /me/documents (resident), which store them
  // privately and serve only a signed link.
  enquiryId: z.string().optional(),
  verificationProfile: verificationProfileSchema.optional(),
});

const updateTenantSchema = z.strictObject({
  monthlyRent: z.number().min(1).max(500000).optional(),
  depositPaid: z.number().min(0).optional(),
  bedId: z.enum(['A', 'B', 'C', 'D']).optional(),
  roomId: z.string().min(1).optional(),
  moveInDate: z.string().optional(),
  emergencyContact: emergencyContactSchema.optional(),
  verificationProfile: verificationProfileSchema.optional(),
  user: z
    .strictObject({
      name: z.string().trim().min(2).max(100).optional(),
      email: z.email().max(255).toLowerCase().trim().optional(),
      phone: z
        .string()
        .trim()
        .min(7, 'Invalid phone number')
        .max(20, 'Invalid phone number')
        .optional(),
    })
    .optional(),
});

// ── Router ───────────────────────────────────────────────

const router = new Hono();

/**
 * Admin any tenant; tenant only own profile; optionally active linked guardian
 * (used for ward statement PDF access); all other roles 403.
 */
async function assertAdminOrTenantOwner(
  c: Context,
  tenantId: string,
  options?: { allowLinkedGuardian?: boolean },
) {
  const user = c.get('user');
  if (user?.role === 'admin') return null;
  if (user?.role === 'tenant') {
    const tenant = await Tenant.findById(tenantId).select('userId').lean();
    if (!tenant) return notFound(c, 'Tenant');
    if (String(tenant.userId) !== user.sub) {
      // G4: a neighbour's tenant id answers exactly like a missing one.
      return notFound(c, 'Tenant');
    }
    return null;
  }
  if (user?.role === 'guardian' && options?.allowLinkedGuardian) {
    const [linkedGuardian, activeUser] = await Promise.all([
      Guardian.findOne(
        safeFilter({
          userId: user.sub,
          tenantId,
          isActive: true,
          archivedAt: null,
        }),
      )
        .select('_id')
        .lean(),
      User.findOne(safeFilter({ _id: user.sub, isActive: true }))
        .select('_id')
        .lean(),
    ]);
    if (!linkedGuardian || !activeUser) {
      return c.json(
        { success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } },
        403,
      );
    }
    return null;
  }
  return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } }, 403);
}

// ── POST / — create tenant with full transaction (admin only)
router.post('/', authGuard, adminOnly, zValidator('json', createTenantSchema), async (c) => {
  const body = c.req.valid('json');
  const regional = await getActiveRegionalProfile();

  body.phone = validateRegionalPhone(body.phone, regional, 'phone');
  if (body.emergencyContact?.phone) {
    body.emergencyContact.phone = validateRegionalPhone(
      body.emergencyContact.phone,
      regional,
      'emergencyContact.phone',
    );
  }
  if (body.verificationProfile?.permanentAddress?.pincode) {
    validateRegionalPostalCode(
      body.verificationProfile.permanentAddress.pincode,
      regional,
      'permanentAddress.pincode',
    );
  }
  if (body.verificationProfile?.localReferences) {
    for (const ref of body.verificationProfile.localReferences) {
      if (ref.phone && ref.phone.trim()) {
        ref.phone = validateRegionalPhone(ref.phone, regional, 'localReferences.phone');
      }
    }
  }

  // Pre-check duplicate email/phone for friendly errors
  const [emailExists, phoneExists] = await Promise.all([
    User.exists({ email: body.email }),
    User.exists({ phone: body.phone }),
  ]);
  if (emailExists) {
    return c.json(
      {
        success: false,
        error: { code: 'DUPLICATE_EMAIL', message: 'A user with this email already exists.' },
      },
      409,
    );
  }
  if (phoneExists) {
    return c.json(
      {
        success: false,
        error: {
          code: 'DUPLICATE_PHONE',
          message: 'A user with this phone number already exists.',
        },
      },
      409,
    );
  }

  const temporaryPassword = crypto.randomBytes(4).toString('hex') + 'A1!';
  const session = await mongoose.startSession();

  try {
    let result: unknown;

    await session.withTransaction(async () => {
      const room = await Room.findById(body.roomId).session(session);
      if (!room) throw new AppError('Room not found', 400, 'ROOM_NOT_FOUND');
      if (!room.isActive) throw new AppError('Room is not active', 400, 'ROOM_INACTIVE');

      const bed = room.beds.find((b) => b.bedId === body.bedId);
      if (!bed) throw new AppError('Bed not found in this room', 400, 'BED_NOT_FOUND');
      if (bed.isOccupied) throw new AppError('Bed is already occupied', 400, 'BED_OCCUPIED');

      const [createdUser] = await userCreate(
        [
          {
            name: body.name,
            email: body.email,
            phone: body.phone,
            passwordHash: temporaryPassword,
            role: 'tenant',
            isActive: true,
          },
        ],
        { session },
      );

      if (!createdUser) throw new AppError('Failed to create user', 500, 'USER_CREATE_FAILED');
      const u = createdUser as { _id: mongoose.Types.ObjectId };

      const [createdTenant] = await tenantCreate(
        [
          {
            userId: u._id,
            roomId: body.roomId,
            bedId: body.bedId,
            moveInDate: body.moveInDate,
            monthlyRent: body.monthlyRent,
            depositPaid: body.depositPaid ?? 0,
            emergencyContact: body.emergencyContact,
            verificationProfile: body.verificationProfile
              ? {
                  ...body.verificationProfile,
                  dob: body.verificationProfile.dob
                    ? new Date(body.verificationProfile.dob)
                    : undefined,
                }
              : undefined,
            isActive: true,
          },
        ],
        { session },
      );

      if (!createdTenant)
        throw new AppError('Failed to create tenant', 500, 'TENANT_CREATE_FAILED');
      const t = createdTenant as { _id: mongoose.Types.ObjectId; bedId: string };

      // Update bed
      const targetBed = room.beds.find((b) => b.bedId === body.bedId);
      if (targetBed) {
        targetBed.isOccupied = true;
        targetBed.tenantId = t._id as unknown as Schema.Types.ObjectId;
      }
      room.occupancyCount = room.beds.filter((b) => b.isOccupied).length;
      await room.save({ session });

      await User.findByIdAndUpdate(u._id, { tenantId: t._id }, { session });

      if (body.enquiryId) {
        if (!mongoose.Types.ObjectId.isValid(body.enquiryId)) {
          throw new AppError('Invalid enquiry ID', 400, 'ENQUIRY_NOT_FOUND');
        }
        const linked = await Enquiry.findByIdAndUpdate(
          body.enquiryId,
          { status: 'converted', convertedTenantId: t._id },
          { session },
        );
        if (!linked) throw new AppError('Enquiry not found', 400, 'ENQUIRY_NOT_FOUND');
      }

      result = { tenantId: String(t._id), userId: String(u._id) };
    });

    if (body.enquiryId) {
      void broadcastBadgesUpdate();
    }

    // Re-fetch lean document AFTER the session ends so JSON response has no
    // circular Mongo session refs (c.json on a session-bound doc throws 500).
    const ids = result as { tenantId: string; userId: string };
    const populated = await Tenant.findById(ids.tenantId)
      .populate('user')
      .populate({ path: 'room', populate: { path: 'floor', select: 'label floorNumber' } })
      .lean();

    try {
      const { writeAuditLog } = await import('../lib/write-audit-log.js');
      await writeAuditLog({
        userId: (c.get('user') as { sub?: string } | undefined)?.sub ?? 'system',
        action: 'create',
        resource: 'tenant',
        resourceId: ids.tenantId,
        details: { userId: ids.userId, roomId: body.roomId, bedId: body.bedId },
      });
    } catch {
      // Non-fatal
    }

    return c.json(
      {
        success: true,
        data: {
          ...(populated as unknown as Record<string, unknown>),
          temporaryPassword,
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
    // P1-T1: concurrent double-book of active bed
    const mongoCode = (err as { code?: number }).code;
    if (mongoCode === 11000) {
      return c.json(
        {
          success: false,
          error: {
            code: 'BED_OCCUPIED',
            message: 'This bed is already occupied by an active tenant.',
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

export async function buildTenantFilter(c: Context): Promise<{
  filter: Record<string, unknown>;
  empty?: boolean;
}> {
  const isActive = c.req.query('isActive');
  const roomId = c.req.query('roomId');
  const floorId = c.req.query('floorId');
  const searchRegex = buildSearchRegex(c.req.query('search'));

  const filter: Record<string, unknown> = { archivedAt: null };
  if (isActive !== undefined) filter.isActive = isActive === 'true';

  if (floorId) {
    const floorRooms = await Room.find(safeFilter({ floorId, isActive: true }))
      .select('_id')
      .lean();
    const roomIds = floorRooms.map((r) => r._id.toString());
    if (roomIds.length === 0) {
      return { filter, empty: true };
    }
    filter.roomId = { $in: roomIds };
  } else if (roomId) {
    filter.roomId = roomId;
  }

  if (searchRegex) {
    const users = await User.find({ name: searchRegex }).select('_id').lean();
    const userIds = users.map((u) => u._id);
    if (userIds.length === 0) {
      return { filter, empty: true };
    }
    filter.userId = { $in: userIds };
  }

  return { filter };
}

const TENANT_ACTIVE_STATUSES = ['true', 'false'] as const;

// ── GET / — paginated list with filters (admin only)
router.get('/', authGuard, adminOnly, async (c) => {
  const { page, limit } = parsePagination(c);
  const sortParam = c.req.query('sort') ?? '-createdAt';
  const order = sortParam.startsWith('-') ? -1 : 1;
  const sortField = sortParam.startsWith('-') ? sortParam.slice(1) : sortParam;
  const sortObj: Record<string, 1 | -1> = { [sortField]: order };
  const skip = (page - 1) * limit;

  const { filter, empty } = await buildTenantFilter(c);
  const includes = parseIncludeParam(c);
  const includeDues = includes.has('dues');
  const includeCounts = includes.has('counts');
  if (empty) {
    return c.json({
      success: true,
      data: [],
      meta: {
        total: 0,
        page,
        limit,
        totalPages: 0,
        ...(includeCounts ? { statusCounts: emptyStatusCounts(TENANT_ACTIVE_STATUSES) } : {}),
      },
    });
  }

  const [data, total, statusCounts] = await Promise.all([
    Tenant.find(safeFilter(filter))
      .sort(sortObj)
      .skip(skip)
      .limit(limit)
      .populate('user')
      .populate({ path: 'room', populate: { path: 'floor', select: 'label floorNumber' } })
      .lean(),
    Tenant.countDocuments(safeFilter(filter)),
    includeCounts
      ? computeStatusCounts(Tenant, filter, TENANT_ACTIVE_STATUSES, 'isActive')
      : Promise.resolve(null),
  ]);

  // Every row carries a signed photo link (private photos) or no photo URL at
  // all (legacy public assets awaiting re-upload), never the stored URL.
  const rows = data
    .map((row) => redactTenantPhoto(row as unknown as Record<string, unknown>))
    .filter((row): row is Record<string, unknown> => row != null);
  const meta = {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    ...(statusCounts ? { statusCounts } : {}),
  };
  if (includeDues && rows.length > 0) {
    const duesById = await buildDuesSummariesForTenants(rows);
    const enrichedRows = rows.map((row) =>
      row.isActive ? { ...row, dues: duesById.get(String(row._id)) } : row,
    );
    return c.json({
      success: true,
      data: enrichedRows,
      meta,
    });
  }
  return c.json({
    success: true,
    data: rows,
    meta,
  });
});

// ── GET /statement.pdf — Public signed Statement of Account download (no Bearer token) ──
router.get('/statement.pdf', statementDownloadLimiter, async (c) => {
  const token = c.req.query('token')?.trim();
  if (!token) {
    return c.json(
      {
        success: false,
        error: {
          code: 'INVALID_STATEMENT_TOKEN',
          message: 'Missing or invalid statement download token.',
        },
      },
      401,
    );
  }

  let tenantId: string | null = null;
  try {
    const payload = await verifyStatementToken(token);
    tenantId = parseId(payload.tenantId);
  } catch {
    tenantId = null;
  }

  if (!tenantId) {
    return c.json(
      {
        success: false,
        error: {
          code: 'INVALID_STATEMENT_TOKEN',
          message: 'Invalid or expired statement download token.',
        },
      },
      401,
    );
  }

  return renderTenantStatementPdf(c, tenantId, { includeDrafts: false });
});

// ── GET /:id — single tenant (admin or self)
router.get('/:id', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const denied = await assertAdminOrTenantOwner(c, id);
  if (denied) return denied;

  const includeSummary = parseIncludeParam(c).has('summary');

  const tenant = await Tenant.findById(id)
    .populate('user')
    .populate({ path: 'room', populate: { path: 'floor', select: 'label floorNumber' } })
    .lean();
  if (!tenant) return notFound(c, 'Tenant');

  // Replace the stored photo URL with a fresh signed link, or nothing when the
  // photo is a legacy public asset. The stored URL never leaves the server.
  const tenantRecord = tenant as unknown as Record<string, unknown>;
  const redacted = redactTenantPhoto(tenantRecord);

  if (!includeSummary) {
    return c.json({
      success: true,
      data: redacted,
    });
  }

  const user = c.get('user');
  const invoiceFilter =
    user?.role === 'admin' ? { tenantId: id } : { tenantId: id, status: { $ne: 'draft' } };

  const [dues, guardians, payments, invoicesRaw, complaints, leaves, notifications] =
    await Promise.all([
      buildDuesSummary(tenantRecord),
      Guardian.find(safeFilter({ tenantId: id, archivedAt: null }))
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      Payment.find(safeFilter({ tenantId: id }))
        .sort({ createdAt: -1 })
        .lean(),
      Invoice.find(safeFilter(invoiceFilter)).sort({ month: -1, createdAt: -1 }).lean(),
      Complaint.find(safeFilter({ tenantId: id, archivedAt: null }))
        .sort({ createdAt: -1 })
        .lean(),
      LeaveApplication.find(safeFilter({ tenantId: id }))
        .select('fromDate toDate status createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      Notification.find({
        $or: [{ targetType: 'all' }, { targetIds: id }],
        type: { $in: ['announcement', 'welcome'] },
      })
        .select('title body sentAt type')
        .sort({ sentAt: -1 })
        .limit(20)
        .lean(),
    ]);

  const invoiceRows = invoicesRaw as unknown as Array<Record<string, unknown>>;
  const invoiceIds = invoiceRows
    .map((inv) => (inv._id ? String(inv._id) : ''))
    .filter((value) => value.length > 0);
  const invoiceTotals: Record<string, number | undefined> = {};
  for (const inv of invoiceRows) {
    const key = inv._id ? String(inv._id) : '';
    if (!key) continue;
    const rawTotal = inv.totalAmount;
    invoiceTotals[key] =
      typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : undefined;
  }
  const settlements = await getInvoiceSettlements(invoiceIds, invoiceTotals);
  const invoices = withInvoiceMoneyFields(invoiceRows, settlements);

  const paymentRows = payments as unknown as Array<Record<string, unknown>>;
  for (const row of paymentRows) {
    stripPaymentInternals(user.role, row);
  }

  const activity = buildTenantActivityEvents(
    tenantRecord,
    paymentRows,
    complaints as unknown as Array<Record<string, unknown>>,
    leaves as unknown as Array<Record<string, unknown>>,
    notifications as unknown as Array<Record<string, unknown>>,
  );

  return c.json({
    success: true,
    data: {
      ...redacted,
      summary: {
        dues,
        guardians,
        payments,
        invoices,
        complaints,
        activity,
      },
    },
  });
});

// ── PUT /:id — update (admin only) — atomic room/bed transfer
router.put('/:id', authGuard, adminOnly, zValidator('json', updateTenantSchema), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const body = c.req.valid('json');
  const regional = await getActiveRegionalProfile();
  if (body.user?.phone) {
    body.user.phone = validateRegionalPhone(body.user.phone, regional, 'user.phone');
  }
  if (body.emergencyContact?.phone) {
    body.emergencyContact.phone = validateRegionalPhone(
      body.emergencyContact.phone,
      regional,
      'emergencyContact.phone',
    );
  }
  if (body.verificationProfile?.permanentAddress?.pincode) {
    validateRegionalPostalCode(
      body.verificationProfile.permanentAddress.pincode,
      regional,
      'permanentAddress.pincode',
    );
  }
  if (body.verificationProfile?.localReferences) {
    for (const ref of body.verificationProfile.localReferences) {
      if (ref.phone && ref.phone.trim()) {
        ref.phone = validateRegionalPhone(ref.phone, regional, 'localReferences.phone');
      }
    }
  }
  const adminId = c.get('user').sub;

  const tenant = await Tenant.findById(id);
  if (!tenant) return notFound(c, 'Tenant');

  const oldRoomId = String(tenant.roomId);
  const oldBedId = tenant.bedId;
  const oldMonthlyRent = tenant.monthlyRent;
  const residentUserId = String(tenant.userId);
  const changingRoom = Boolean(body.roomId && body.roomId !== String(tenant.roomId));
  const changingBed = Boolean(body.bedId && body.bedId !== tenant.bedId);
  const changingRent = body.monthlyRent !== undefined && body.monthlyRent !== oldMonthlyRent;
  const oldRoomDoc =
    changingRoom || changingBed
      ? ((await Room.findById(oldRoomId).select('roomNumber').lean()) as {
          roomNumber?: string;
        } | null)
      : null;

  // Inactive tenants must not occupy beds via transfer. Use reinstate (and optional
  // reassignment) instead of PUT room/bed mutations.
  if ((changingRoom || changingBed) && !tenant.isActive) {
    return c.json(
      {
        success: false,
        error: {
          code: 'TENANT_INACTIVE',
          message:
            'Cannot change room or bed for a checked-out tenant. Reinstate them first (or reinstate to a free bed).',
        },
      },
      409,
    );
  }

  // ── Validate target bed BEFORE freeing old (P0-T1 fix) ──
  let targetRoom: unknown = null;

  if (changingRoom || changingBed) {
    const roomIdToCheck = body.roomId ?? String(tenant.roomId);
    targetRoom = await Room.findById(roomIdToCheck);
    const roomDoc = targetRoom as Record<string, unknown> | null;
    if (!roomDoc) return badRequest(c, 'Target room not found', 'ROOM_NOT_FOUND');
    if (!roomDoc.isActive) return badRequest(c, 'Target room is not active', 'ROOM_INACTIVE');

    const beds = roomDoc.beds as Array<Record<string, unknown>> | undefined;
    const newBedId = body.bedId ?? tenant.bedId;
    const newBed = beds?.find((b) => b.bedId === newBedId);
    if (!newBed) return badRequest(c, 'Bed not found in target room', 'BED_NOT_FOUND');

    const currentlyOwned = newBed.isOccupied && String(newBed.tenantId ?? '') === id;
    if (newBed.isOccupied && !currentlyOwned) {
      return c.json(
        {
          success: false,
          error: {
            code: 'BED_OCCUPIED',
            message: 'Target bed is already occupied by another tenant.',
          },
        },
        409,
      );
    }
  }

  // ── Apply updates inside a transaction ──
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const sessionTenant = await Tenant.findById(id).session(session);
      if (!sessionTenant)
        throw new AppError('Tenant not found after reload', 404, 'TENANT_NOT_FOUND');

      // Update scalar fields
      const typedTenant = sessionTenant as unknown as Record<string, unknown>;
      const scalarFields = ['monthlyRent', 'depositPaid'] as const;
      for (const field of scalarFields) {
        if (body[field] !== undefined) typedTenant[field] = body[field];
      }
      // bedId is handled separately below
      if (body.bedId !== undefined && !changingRoom) typedTenant.bedId = body.bedId;

      if (body.moveInDate !== undefined) {
        sessionTenant.moveInDate = new Date(body.moveInDate);
      }
      if (body.emergencyContact !== undefined) {
        sessionTenant.emergencyContact = {
          ...sessionTenant.emergencyContact,
          ...body.emergencyContact,
        };
      }
      if (body.verificationProfile !== undefined) {
        sessionTenant.verificationProfile = {
          ...sessionTenant.verificationProfile,
          ...body.verificationProfile,
          dob: body.verificationProfile.dob
            ? new Date(body.verificationProfile.dob)
            : sessionTenant.verificationProfile?.dob,
        };
      }

      // ── Transfer to new room ──
      if (changingRoom && targetRoom) {
        const targetRoomObj = targetRoom as Record<string, unknown>;
        const newRoom = await Room.findById(targetRoomObj._id).session(session);
        if (!newRoom) throw new AppError('Target room vanished', 500, 'ROOM_VANISHED');

        const newBedId = body.bedId ?? sessionTenant.bedId;
        const newBed = newRoom.beds.find((b) => b.bedId === newBedId);
        if (!newBed) throw new AppError('Target bed disappeared', 500, 'BED_VANISHED');

        // Validate target bed is free BEFORE freeing old bed (P0-T1 atomicity fix)
        if (newBed.isOccupied && String(newBed.tenantId ?? '') !== String(sessionTenant._id)) {
          throw new AppError('Bed is already occupied', 409, 'BED_OCCUPIED');
        }

        // Free old bed
        const oldRoom = await Room.findById(sessionTenant.roomId).session(session);
        if (oldRoom) {
          const oldBed = oldRoom.beds.find((b) => b.bedId === sessionTenant.bedId);
          if (oldBed) {
            oldBed.isOccupied = false;
            oldBed.tenantId = null;
          }
          oldRoom.occupancyCount = oldRoom.beds.filter((b) => b.isOccupied).length;
          await oldRoom.save({ session });
        }

        // Occupy new bed
        newBed.isOccupied = true;
        newBed.tenantId = sessionTenant._id as unknown as Schema.Types.ObjectId;
        newRoom.markModified('beds');
        newRoom.occupancyCount = newRoom.beds.filter((b) => b.isOccupied).length;
        await newRoom.save({ session });

        sessionTenant.roomId = newRoom._id as unknown as Schema.Types.ObjectId;
        sessionTenant.bedId = newBedId;
      }

      // ── Bed swap within same room ──
      if (!changingRoom && changingBed && targetRoom) {
        const currentRoom = await Room.findById(sessionTenant.roomId).session(session);
        if (currentRoom) {
          // Validate target bed is free BEFORE freeing old bed (P0-T1 atomicity fix)
          const targetBed = currentRoom.beds.find((b) => b.bedId === body.bedId);
          if (!targetBed) throw new AppError('Target bed disappeared', 500, 'BED_VANISHED');
          if (
            targetBed.isOccupied &&
            String(targetBed.tenantId ?? '') !== String(sessionTenant._id)
          ) {
            throw new AppError('Bed is already occupied', 409, 'BED_OCCUPIED');
          }

          const oldBed = currentRoom.beds.find((b) => b.bedId === sessionTenant.bedId);
          if (oldBed) {
            oldBed.isOccupied = false;
            oldBed.tenantId = null;
          }
          targetBed.isOccupied = true;
          targetBed.tenantId = sessionTenant._id as unknown as Schema.Types.ObjectId;
          currentRoom.occupancyCount = currentRoom.beds.filter((b) => b.isOccupied).length;
          await currentRoom.save({ session });
        }
        sessionTenant.bedId = body.bedId!;
      }

      // Update user details
      if (body.user) {
        const userFields: Record<string, string | undefined> = {};
        if (body.user.name) userFields.name = body.user.name;
        if (body.user.email) userFields.email = body.user.email;
        if (body.user.phone) userFields.phone = body.user.phone;
        if (Object.keys(userFields).length > 0) {
          await (
            User as unknown as { findByIdAndUpdate: (...args: unknown[]) => Promise<unknown> }
          ).findByIdAndUpdate(String(sessionTenant.userId), userFields, { session });
        }
      }

      await sessionTenant.save({ session });
    });

    // Write audit log for room/bed transfers and monthly rent edits (outside transaction — best-effort)
    if (changingRoom || changingBed) {
      try {
        const { writeAuditLog } = await import('../lib/write-audit-log.js');
        await writeAuditLog({
          userId: adminId,
          action: 'tenant_transfer',
          resource: 'tenant',
          resourceId: id,
          details: {
            roomTransfer: changingRoom,
            bedSwap: changingBed,
            fromRoomId: oldRoomId,
            toRoomId: body.roomId ?? oldRoomId,
            fromBedId: oldBedId,
            toBedId: body.bedId ?? oldBedId,
          },
        });
      } catch {
        // Non-fatal
      }
    }

    if (changingRent) {
      try {
        const { writeAuditLog } = await import('../lib/write-audit-log.js');
        await writeAuditLog({
          userId: adminId,
          action: 'update',
          resource: 'tenant',
          resourceId: id,
          details: {
            rentChange: true,
            fromMonthlyRent: oldMonthlyRent,
            toMonthlyRent: body.monthlyRent,
          },
        });
      } catch {
        // Non-fatal
      }
    }

    const populatedTenant = await Tenant.findById(id).populate('user').populate('room').lean();

    if (changingRoom || changingBed || changingRent) {
      const updatedRoom = (populatedTenant as { room?: { roomNumber?: string } } | null)?.room;
      await dispatchStayUpdatedAlert({
        tenantId: id,
        residentUserId,
        roomChanged: changingRoom,
        bedChanged: changingBed,
        rentChanged: changingRent,
        fromRoomLabel: oldRoomDoc?.roomNumber,
        toRoomLabel: updatedRoom?.roomNumber,
        fromBedId: oldBedId,
        toBedId: body.bedId ?? oldBedId,
        fromMonthlyRent: oldMonthlyRent,
        toMonthlyRent: body.monthlyRent,
      });
    }

    // Every tenant payload goes through the same redaction as GET /:id: this handler
    // used to return the stored `documents.photoUrl` (the legacy public URL) and the
    // document URLs verbatim.
    return c.json({ success: true, data: redactTenantPhoto(populatedTenant) });
  } catch (err: unknown) {
    if (err instanceof AppError) {
      return c.json(
        { success: false, error: { code: err.code, message: err.message } },
        err.status as 400 | 404 | 409,
      );
    }
    const mongoCode = (err as { code?: number }).code;
    if (mongoCode === 11000) {
      return c.json(
        {
          success: false,
          error: {
            code: 'BED_OCCUPIED',
            message: 'Target bed is already occupied by an active tenant.',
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

// ── POST /:id/checkout — checkout tenant (admin only)
router.post('/:id/checkout', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  // Block when any open invoice still has remaining balance (not just gross status)
  const openInvoices = await Invoice.find(
    safeFilter({
      tenantId: id,
      status: { $in: ['sent', 'partial', 'overdue'] },
    }),
  )
    .select('_id totalAmount')
    .lean();

  // One query for every open invoice, not one per invoice.
  const openRows = openInvoices as unknown as Array<Record<string, unknown>>;
  const openIds = openRows.map((inv) => String(inv._id));
  const openTotals: Record<string, number | undefined> = {};
  for (const inv of openRows) {
    const rawTotal = inv.totalAmount;
    openTotals[String(inv._id)] =
      typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : undefined;
  }
  const openSettlements = await getInvoiceSettlements(openIds, openTotals);
  let unpaidWithBalance = 0;
  for (const invoiceId of openIds) {
    const balance = openSettlements.get(invoiceId)?.balance;
    // An unknown balance means the amount is still outstanding, never zero:
    // the tenant still owes it, so the checkout stays blocked.
    if (balance == null || balance > 0.001) unpaidWithBalance += 1;
  }
  if (unpaidWithBalance > 0) {
    return c.json(
      {
        success: false,
        error: {
          code: 'UNPAID_INVOICES',
          message: `Tenant has ${unpaidWithBalance} unpaid invoice(s). Please clear all dues before checkout.`,
        },
      },
      409,
    );
  }

  // Check for unverified/overdue payments that would block checkout
  const unresolvedPayments = await Payment.countDocuments(
    safeFilter({
      tenantId: id,
      status: { $in: ['pending', 'pending_verification', 'overdue'] },
    }),
  );
  if (unresolvedPayments > 0) {
    return c.json(
      {
        success: false,
        error: {
          code: 'UNRESOLVED_PAYMENTS',
          message: `Tenant has ${unresolvedPayments} unresolved payment(s). Please verify or cancel them before checkout.`,
        },
      },
      409,
    );
  }

  const session = await mongoose.startSession();
  let checkoutResidentUserId = '';
  let checkoutRoomNumber: string | undefined;
  let checkoutDate: Date = new Date();
  let activeGuardianUserIds: string[] = [];

  try {
    await session.withTransaction(async () => {
      const tenant = await Tenant.findById(id).session(session);
      if (!tenant) throw new AppError('Tenant not found', 404, 'TENANT_NOT_FOUND');
      if (!tenant.isActive) throw new AppError('Already checked out', 400, 'ALREADY_CHECKED_OUT');

      checkoutResidentUserId = String(tenant.userId);
      checkoutDate = new Date();
      tenant.moveOutDate = checkoutDate;
      tenant.isActive = false;
      await tenant.save({ session });

      const room = await Room.findById(tenant.roomId).session(session);
      if (room) {
        checkoutRoomNumber = room.roomNumber;
        const bed = room.beds.find((b) => b.bedId === tenant.bedId);
        if (bed) {
          bed.isOccupied = false;
          bed.tenantId = null;
        }
        room.occupancyCount = room.beds.filter((b) => b.isOccupied).length;
        await room.save({ session });
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (User as any).findByIdAndUpdate(
        String(tenant.userId),
        { isActive: false },
        { session },
      );

      // Deactivate guardian portal users so they cannot access after move-out.
      // Guardian docs flip too: /guardians/me/ward filters Guardian.isActive.
      const guardians = await Guardian.find(safeFilter({ tenantId: id }))
        .session(session)
        .lean();
      activeGuardianUserIds = [];
      for (const g of guardians) {
        const gDoc = g as {
          _id?: unknown;
          userId?: unknown;
          isActive?: boolean;
          archivedAt?: unknown;
        };
        const gUserId = gDoc.userId;
        if (gDoc.isActive !== false && !gDoc.archivedAt && gUserId) {
          activeGuardianUserIds.push(String(gUserId));
        }
        await Guardian.findByIdAndUpdate(gDoc._id as string, { isActive: false }, { session });
        if (gUserId) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await (User as any).findByIdAndUpdate(String(gUserId), { isActive: false }, { session });
        }
      }
    });

    // Write audit log for tenant checkout (outside transaction — best-effort)
    try {
      const { writeAuditLog } = await import('../lib/write-audit-log.js');
      const adminId = c.get('user').sub;
      await writeAuditLog({
        userId: adminId,
        action: 'tenant_checkout',
        resource: 'tenant',
        resourceId: id,
        details: {
          checkoutDate,
        },
      });
    } catch {
      // Non-fatal
    }

    if (checkoutResidentUserId) {
      const origin = resolveRequestOrigin(
        c.req.url,
        c.req.header('x-forwarded-proto'),
        c.req.header('x-forwarded-host'),
      );
      await dispatchCheckoutAlert({
        tenantId: id,
        residentUserId: checkoutResidentUserId,
        activeGuardianUserIds,
        roomLabel: checkoutRoomNumber ? `Room ${checkoutRoomNumber}` : undefined,
        moveOutDate: checkoutDate,
        origin,
      });
    }

    const updatedTenant = await Tenant.findById(id).populate('user').populate('room').lean();
    return c.json({ success: true, data: redactTenantPhoto(updatedTenant) });
  } catch (err: unknown) {
    if (err instanceof AppError) {
      return c.json(
        { success: false, error: { code: err.code, message: err.message } },
        err.status as 400 | 404,
      );
    }
    throw err;
  } finally {
    session.endSession();
  }
});

const reinstateSchema = z
  .object({
    roomId: z.string().min(1).optional(),
    bedId: z.enum(['A', 'B', 'C', 'D']).optional(),
  })
  .optional()
  .default({});

// ── POST /:id/reinstate — reinstate a checked-out tenant (admin only)
// Optional body { roomId, bedId } places on an alternate free bed when original is taken.
router.post(
  '/:id/reinstate',
  authGuard,
  adminOnly,
  zValidator('json', reinstateSchema),
  async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid tenant ID');

    const body = c.req.valid('json');
    const session = await mongoose.startSession();

    try {
      await session.withTransaction(async () => {
        const tenant = await Tenant.findById(id).session(session);
        if (!tenant) throw new AppError('Tenant not found', 404, 'TENANT_NOT_FOUND');
        if (tenant.isActive) throw new AppError('Tenant is already active', 400, 'ALREADY_ACTIVE');

        const targetRoomId = body.roomId ? String(body.roomId) : String(tenant.roomId);
        const targetBedId = body.bedId ?? tenant.bedId;

        const room = await Room.findById(targetRoomId).session(session);
        if (!room) throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
        if (!room.isActive) throw new AppError('Room is no longer active', 400, 'ROOM_INACTIVE');

        const bed = room.beds.find((b) => b.bedId === targetBedId);
        if (!bed) throw new AppError(`Bed ${targetBedId} not found in room`, 404, 'BED_NOT_FOUND');
        // Allow reclaim if the bed is free OR still marked occupied by this same tenant
        const occupiedBySelf = bed.isOccupied && String(bed.tenantId ?? '') === String(tenant._id);
        if (bed.isOccupied && !occupiedBySelf) {
          throw new AppError(
            `Bed ${targetBedId} is occupied by another tenant. Choose a free bed when reinstating.`,
            409,
            'BED_OCCUPIED',
          );
        }

        // If relocating from a different room/bed that still shows this tenant, free it
        const originalRoomId = String(tenant.roomId);
        if (originalRoomId !== targetRoomId || tenant.bedId !== targetBedId) {
          const oldRoom = await Room.findById(tenant.roomId).session(session);
          if (oldRoom) {
            const oldBed = oldRoom.beds.find((b) => b.bedId === tenant.bedId);
            if (oldBed && String(oldBed.tenantId ?? '') === String(tenant._id)) {
              oldBed.isOccupied = false;
              oldBed.tenantId = null;
              oldRoom.occupancyCount = oldRoom.beds.filter((b) => b.isOccupied).length;
              await oldRoom.save({ session });
            }
          }
        }

        bed.isOccupied = true;
        bed.tenantId = tenant._id as unknown as Schema.Types.ObjectId;
        room.markModified('beds');
        room.occupancyCount = room.beds.filter((b) => b.isOccupied).length;
        await room.save({ session });

        tenant.roomId = room._id as unknown as Schema.Types.ObjectId;
        tenant.bedId = targetBedId;
        tenant.isActive = true;
        tenant.moveOutDate = null;
        await tenant.save({ session });

        await User.findByIdAndUpdate(String(tenant.userId), { isActive: true }, { session });

        // Re-enable guardian portal users linked to this tenant (docs + logins).
        const guardians = await Guardian.find(safeFilter({ tenantId: id }))
          .session(session)
          .lean();
        for (const g of guardians) {
          const gUserId = (g as { userId?: unknown }).userId;
          await Guardian.findByIdAndUpdate(
            (g as { _id?: unknown })._id as string,
            { isActive: true },
            { session },
          );
          if (gUserId) {
            await User.findByIdAndUpdate(String(gUserId), { isActive: true }, { session });
          }
        }
      });

      const updatedTenant = await Tenant.findById(id).populate('user').populate('room').lean();

      try {
        const { writeAuditLog } = await import('../lib/write-audit-log.js');
        await writeAuditLog({
          userId: (c.get('user') as { sub?: string } | undefined)?.sub ?? 'system',
          action: 'update',
          resource: 'tenant',
          resourceId: id,
          details: { reinstated: true },
        });
      } catch {
        // Non-fatal
      }

      if (updatedTenant) {
        const reinstated = updatedTenant as unknown as {
          userId?: unknown;
          bedId?: string;
          room?: { roomNumber?: string } | null;
        };
        const residentUserId = reinstated.userId ? String(reinstated.userId) : '';
        if (residentUserId) {
          await dispatchReinstatementAlert({
            tenantId: id,
            residentUserId,
            roomLabel: reinstated.room?.roomNumber
              ? `Room ${reinstated.room.roomNumber}`
              : 'Assigned room',
            bedId: reinstated.bedId ?? 'A',
          });
        }
      }

      return c.json({ success: true, data: redactTenantPhoto(updatedTenant) });
    } catch (err: unknown) {
      console.error('REINSTATE_ERROR:', err);
      if (err instanceof AppError) {
        return c.json(
          { success: false, error: { code: err.code, message: err.message } },
          err.status as 400 | 404 | 409,
        );
      }
      throw err;
    } finally {
      session.endSession();
    }
  },
);

// ── Shared KYC document upload pipeline (admin + tenant self-service) ──
// Validates multipart fields, uploads private authenticated documents to Cloudinary,
// overwrites previous assets without leaks, and writes an audit entry.
//
// The consent gate, its notice and its re-consent record live in
// `lib/identity-consent.ts`. A stamp counts only when it names the current notice
// version, so the old body-flag stamps no longer open an identity upload.

/** Documents sub-document, created lazily the same way for every write below. */
function ensureDocuments(tenant: ITenantDocument): NonNullable<ITenantDocument['documents']> {
  if (!tenant.documents) {
    (tenant as unknown as Record<string, unknown>).documents = {};
  }
  return tenant.documents;
}

async function handleKycUpload(
  c: Context,
  tenant: ITenantDocument,
  auditUserId: string,
  isSelfService: boolean,
): Promise<Response> {
  const tenantId = String(tenant._id);

  try {
    const regional = await getActiveRegionalProfile();
    const body = await c.req.parseBody();
    const docType = (body?.docType as string) || regional.defaultIdentityDocType;

    const allowedDocTypes: string[] = [...regional.allowedIdentityDocTypes, 'photo'];
    if (!allowedDocTypes.includes(docType)) {
      const formattedList = allowedDocTypes.map((t) => `"${t}"`).join(', ');
      throw new ValidationError(`docType must be one of: ${formattedList}`);
    }

    const file = body?.file as File | undefined;
    if (!file || !(file instanceof File)) {
      throw new ValidationError(
        'A file is required. Use multipart/form-data with field name "file".',
      );
    }

    const idNumberMasked =
      typeof body?.idNumberMasked === 'string' && body.idNumberMasked.trim()
        ? body.idNumberMasked.trim()
        : undefined;

    // Validate file type and size
    const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    const MAX_SIZE = 5 * 1024 * 1024; // 5MB

    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new ValidationError('Invalid file type. Allowed: JPEG, PNG, WebP, PDF.');
    }

    if (file.size > MAX_SIZE) {
      throw new ValidationError('File size must be under 5MB.');
    }

    // The record is the resident's stored consent, never a client body flag.
    // Identity documents need it; a profile photo is not an identity document.
    // A stamp counts only under the current notice, so a resident re-consents
    // once after the notice version changes. This runs before any previous asset
    // is deleted, so a refusal writes nothing.
    if (docType !== 'photo' && !hasCurrentIdentityConsent(tenant.documents)) {
      throw new AppError(
        'Identity verification consent has not been recorded for this resident under the current notice.',
        409,
        'IDENTITY_CONSENT_REQUIRED',
        { docType, consentVersionRequired: IDENTITY_CONSENT_VERSION },
        'Identity verification consent must be recorded again under the current notice before uploading an identity document.',
      );
    }

    // Every KYC asset is private: an identity document or a profile photo is
    // served only through a short-lived signed link, never a public URL.
    const isPrivate = true;

    // Delete previous asset if overwriting to prevent storage leaks.
    if (docType === 'photo') {
      const previousPublicId = tenant.documents?.photoPublicId;
      if (previousPublicId) {
        // A photo uploaded before private storage lives under type: 'upload'.
        // Deleting it as authenticated would leave the public asset in place.
        await deleteKycDocument(previousPublicId, false, tenant.documents?.photoPrivate === true);
      } else if (tenant.documents?.photoUrl) {
        // The normal legacy shape is a public URL with no private id. Deleting
        // nothing would leave the public image live at the very URL this unit stops
        // serving, so the id is derived from the URL and the asset destroyed.
        const legacyPublicId = publicIdFromUrl(tenant.documents.photoUrl);
        if (legacyPublicId) {
          await deleteKycDocument(legacyPublicId, false, false);
        } else {
          logger.warn(
            { tenantId },
            'Legacy photo URL was not a Cloudinary upload; the public asset was not deleted',
          );
        }
      }
    } else {
      if (tenant.documents?.idPublicId) {
        await deleteKycDocument(
          tenant.documents.idPublicId,
          tenant.documents.idUrl?.endsWith('.pdf') ?? false,
          true,
        );
      } else if (tenant.documents?.aadhaarPublicId) {
        await deleteKycDocument(tenant.documents.aadhaarPublicId, false, false);
      }
    }

    const result = await uploadKycDocument(tenantId, docType, file, isPrivate);

    // Update tenant with document metadata
    const docs = ensureDocuments(tenant);

    if (docType === 'photo') {
      docs.photoPublicId = result.public_id;
      docs.photoFormat = result.format;
      docs.photoPrivate = true;
      // No URL is stored: the asset is private and every client gets a fresh
      // signed link at read time. A stored URL would be either the public leak
      // this unit removes or a raw private URL that does not open.
      docs.photoUrl = undefined;
    } else {
      docs.idType = docType as IdentityDocType;
      docs.idUrl = result.secure_url;
      docs.idPublicId = result.public_id;
      if (idNumberMasked) {
        docs.idNumberMasked = idNumberMasked;
      }
      // Backward compatibility for aadhaar
      if (docType === 'aadhaar') {
        docs.aadhaarUrl = result.secure_url;
        docs.aadhaarPublicId = result.public_id;
      }
    }
    // A successful fresh upload needs the office to review it again. Set here,
    // with the rest of the document mutation, so a refused upload writes nothing.
    if (isSelfService) {
      docs.isVerified = false;
      docs.verifiedAt = undefined;
    }
    await tenant.save();

    // `docs.photoUrl = undefined` relies on Mongoose turning the assignment into an
    // `$unset`, which is easy to lose. A stale public URL left in the record is the
    // exact leak this unit closes, so the removal is explicit and atomic.
    if (docType === 'photo') {
      await Tenant.updateOne({ _id: tenant._id }, { $unset: { 'documents.photoUrl': '' } });
    }

    // The signed link is the only thing a client may be given; `secure_url` for a
    // private asset does not open, so a notification must carry the signed one.
    const viewUrl = isPrivate
      ? generatePrivateDocumentUrl(result.public_id, result.format, 600)
      : result.secure_url;

    // Notify all active admins so uploaded KYC documents get reviewed
    if (isSelfService) {
      try {
        const { createNotification } = await import('../services/notification.service.js');
        const adminUsers = await User.find({ role: 'admin', isActive: true }).select('_id').lean();
        const adminIds = adminUsers.map((a) => String(a._id));
        if (adminIds.length > 0) {
          const docLabel =
            docType === 'photo'
              ? 'profile photo'
              : `${docType.replace('_', ' ').toUpperCase()} document`;
          const tenantName =
            (
              (await User.findById(tenant.userId).select('name').lean()) as {
                name?: string;
              } | null
            )?.name ?? 'A tenant';
          await createNotification({
            targetType: 'individual',
            targetIds: adminIds,
            title: 'KYC document uploaded',
            body: `${tenantName} uploaded a new ${docLabel}. Review it on the tenant page.`,
            type: 'kyc_uploaded',
            data: {
              tenantId,
              docType,
              // A signed, expiring link; never the raw stored URL.
              url: viewUrl,
            },
            sendPush: true,
          });
        }
      } catch (notifyErr) {
        logger.warn({ err: notifyErr }, 'Failed to notify admins of KYC upload');
      }
    }

    try {
      const { writeAuditLog } = await import('../lib/write-audit-log.js');
      await writeAuditLog({
        userId: auditUserId,
        action: 'update',
        resource: 'tenant',
        resourceId: tenantId,
        details: {
          documentUploaded: docType,
          isPrivate,
          selfService: auditUserId === String(tenant.userId),
        },
        ip: c.req.header('x-forwarded-for') || undefined,
        userAgent: c.req.header('user-agent') || undefined,
      });
    } catch (auditErr) {
      logger.warn({ auditErr }, 'Failed to write audit log for document upload');
    }

    logger.info({ tenantId, docType, isPrivate }, 'Tenant document uploaded');

    return c.json({
      success: true,
      data: {
        docType,
        url: viewUrl,
        idNumberMasked: tenant.documents.idNumberMasked,
        message: `${docType === 'photo' ? 'Photo' : docType.replace('_', ' ').toUpperCase()} uploaded successfully.`,
      },
    });
  } catch (err: unknown) {
    if (err instanceof AppError) {
      return c.json(
        { success: false, error: { code: err.code, message: err.publicMessage } },
        err.status as 200,
      );
    }
    throw err;
  }
}

// ── Identity-verification consent: notice, state and recording ──
const CONSENT_NOTICE = { version: IDENTITY_CONSENT_VERSION, text: IDENTITY_CONSENT_TEXT } as const;

/** What a client shows and what it needs to do before an identity upload. */
function consentState(docs: ITenantDocument['documents'] | undefined) {
  const current = hasCurrentIdentityConsent(docs);
  return {
    notice: CONSENT_NOTICE,
    consentGiven: current,
    consentTimestamp: docs?.consentTimestamp ?? null,
    consentVersion: docs?.consentVersion ?? null,
    needsConsent: !current,
  };
}

/**
 * Record consent under the current notice and audit it. A repeat under the same
 * version is a no-op (the first timestamp stands); a version change re-records.
 */
async function recordConsentForTenant(
  tenant: ITenantDocument,
  recordedBy: string,
  recordedVia: 'resident' | 'office',
) {
  const docs = ensureDocuments(tenant);
  const result = recordIdentityConsent(docs, { recordedBy, recordedVia });
  if (result.changed) {
    await tenant.save();
    try {
      const { writeAuditLog } = await import('../lib/write-audit-log.js');
      await writeAuditLog({
        userId: recordedBy,
        action: 'update',
        resource: 'tenant_identity_consent',
        resourceId: String(tenant._id),
        details: {
          version: result.consentVersion,
          via: recordedVia,
          reconsented: result.reconsented,
        },
      });
    } catch (err) {
      // The consent record is saved; the audit trail for it is not allowed to
      // fail silently, because it is the evidence that the consent happened.
      logger.warn(
        { err, tenantId: String(tenant._id) },
        'identity consent recorded but its audit entry failed',
      );
    }
  }
  return {
    notice: CONSENT_NOTICE,
    consentGiven: true,
    consentTimestamp: result.consentTimestamp,
    consentVersion: result.consentVersion,
    needsConsent: false,
    reconsented: result.reconsented,
  };
}

// ── POST /me/documents/consent — resident re-consents under the current notice ──
router.post('/me/documents/consent', authGuard, async (c) => {
  const user = c.get('user');
  if (user?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only tenants can record document consent.' },
      },
      403,
    );
  }

  // A checked-out resident keeps a live access token for its lifetime, so the
  // record itself has to be active: re-consenting on a closed tenancy would stamp
  // a notice against someone who no longer lives there.
  const tenant = await Tenant.findOne(safeFilter({ userId: String(user.sub), isActive: true }));
  if (!tenant) return notFound(c, 'Tenant profile');

  const data = await recordConsentForTenant(tenant, String(user.sub), 'resident');
  return c.json({ success: true, data });
});

// ── GET /me/documents/consent — the notice and this resident's consent state ──
router.get('/me/documents/consent', authGuard, async (c) => {
  const user = c.get('user');
  if (user?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only tenants can read document consent.' },
      },
      403,
    );
  }

  const tenant = await Tenant.findOne(safeFilter({ userId: String(user.sub) }));
  if (!tenant) return notFound(c, 'Tenant profile');

  return c.json({ success: true, data: consentState(tenant.documents) });
});

// ── POST /:id/documents/consent — office records the resident's consent ──
// The office attests on the resident's behalf at the desk; the server still owns
// the timestamp and version, and a version change re-records rather than
// silently upgrading an old stamp.
router.post('/:id/documents/consent', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) throw new ValidationError('Invalid tenant ID');

  const tenant = await Tenant.findById(id);
  if (!tenant) throw new AppError('Tenant not found', 404, 'TENANT_NOT_FOUND');

  const recordedBy = (c.get('user') as { sub?: string } | undefined)?.sub ?? 'system';
  const data = await recordConsentForTenant(tenant, recordedBy, 'office');
  return c.json({ success: true, data });
});

// ── GET /:id/documents/consent — the notice and this resident's consent state ──
router.get('/:id/documents/consent', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) throw new ValidationError('Invalid tenant ID');

  const tenant = await Tenant.findById(id);
  if (!tenant) return notFound(c, 'Tenant');

  return c.json({ success: true, data: consentState(tenant.documents) });
});

// ── POST /me/documents — tenant self-service KYC upload ──
// Tenants can upload/replace their own Aadhaar and photo. A fresh upload flips
// documents.isVerified back to false so the admin must re-review. Registered
// before /:id/documents.
router.post('/me/documents', authGuard, async (c) => {
  const user = c.get('user');
  if (user?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only tenants can upload documents here.' },
      },
      403,
    );
  }

  if (!isServiceAvailable('cloudinary')) {
    throw new ServiceUnavailableError(
      'Cloudinary',
      'Document uploads are not available. Please contact the PG office.',
    );
  }

  const tenant = await Tenant.findOne(safeFilter({ userId: String(user.sub), isActive: true }));
  if (!tenant) return notFound(c, 'Tenant profile');

  return handleKycUpload(c, tenant, String(user.sub), true);
});

// ── POST /:id/documents — upload KYC documents (Aadhaar, photo; admin only)
router.post('/:id/documents', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) throw new ValidationError('Invalid tenant ID');

  if (!isServiceAvailable('cloudinary')) {
    throw new ServiceUnavailableError(
      'Cloudinary',
      'Document uploads are not available because Cloudinary is not configured. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your environment variables.',
    );
  }

  const tenant = await Tenant.findById(id);
  if (!tenant) throw new AppError('Tenant not found', 404, 'TENANT_NOT_FOUND');

  return handleKycUpload(c, tenant, (c.get('user') as { sub?: string }).sub ?? 'system', false);
});

// ── POST /:id/verify-kyc — admin marks tenant KYC documents as verified
router.post('/:id/verify-kyc', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const tenant = await Tenant.findById(id);
  if (!tenant) throw new AppError('Tenant not found', 404, 'TENANT_NOT_FOUND');

  if (!tenant.documents) {
    (tenant as unknown as Record<string, unknown>).documents = {};
  }
  tenant.documents.isVerified = true;
  tenant.documents.verifiedAt = new Date();
  await tenant.save();

  try {
    const { writeAuditLog } = await import('../lib/write-audit-log.js');
    await writeAuditLog({
      userId: (c.get('user') as { sub?: string } | undefined)?.sub ?? 'system',
      action: 'update',
      resource: 'tenant',
      resourceId: String(tenant._id),
      details: { kycVerified: true, verifiedAt: tenant.documents.verifiedAt },
      ip: c.req.header('x-forwarded-for') || undefined,
      userAgent: c.req.header('user-agent') || undefined,
    });
  } catch (auditErr) {
    logger.warn({ auditErr }, 'Failed to write audit log for KYC verification');
  }

  // The resident uploaded documents and is waiting for the verdict. The
  // recipient is the tenant's own user, not the admin who verified it.
  try {
    const { createNotification } = await import('../services/notification.service.js');
    await createNotification({
      targetType: 'individual',
      targetIds: [String(tenant.userId)],
      title: 'KYC documents verified',
      body: 'Your identity documents have been verified by the PG office.',
      type: 'kyc_uploaded',
      data: { tenantId: String(tenant._id) },
      sendPush: true,
    });
  } catch (notifyErr) {
    logger.warn({ notifyErr }, 'Failed to notify tenant of KYC verification');
  }

  return c.json({
    success: true,
    data: {
      isVerified: true,
      verifiedAt: tenant.documents.verifiedAt,
      message: 'Tenant KYC marked as verified.',
    },
  });
});

// ── GET /:id/documents/:docType — retrieve a private signed URL for a KYC document
router.get('/:id/documents/:docType', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const denied = await assertAdminOrTenantOwner(c, id);
  if (denied) return denied;

  const docType = c.req.param('docType');
  // Only the named slots exist. Without this, any unknown segment fell through to
  // the identity-document branch and returned a working signed link.
  const DOC_TYPES: string[] = [...ALL_IDENTITY_DOC_TYPES, 'id', 'photo'];
  if (!DOC_TYPES.includes(docType)) return notFound(c, 'Identity document');

  const tenant = await Tenant.findById(id);
  if (!tenant) return notFound(c, 'Tenant');

  if (docType === 'photo') {
    const access = photoAccess(tenant.documents);
    if (access.state === 'none') {
      return notFound(c, 'Profile photo');
    }
    // A photo uploaded before private storage is a public asset. It is never
    // served and its stored URL is never returned; the resident re-uploads it into
    // the private pipeline instead.
    if (access.state === 'legacy-public') {
      return c.json(
        {
          success: false,
          error: {
            code: 'PHOTO_REUPLOAD_REQUIRED',
            message:
              'This photo was stored before private photo storage. Upload it again to view it here; the old public link is no longer served.',
          },
        },
        409,
      );
    }
    // The photo is private but this server cannot mint a link (storage not
    // configured). That is a temporary outage, not a reason to re-upload.
    if (access.state === 'signing-unavailable' || !access.signedUrl) {
      return c.json(
        {
          success: false,
          error: {
            code: 'STORAGE_UNAVAILABLE',
            message: 'The private photo link is temporarily unavailable. Please try again later.',
          },
        },
        503,
      );
    }
    if (c.req.query('redirect') === 'true') {
      // A live signed link is not cacheable material: an intermediary that stores
      // the 302 would keep handing out a link that should have died in 600 s.
      c.header('Cache-Control', 'no-store');
      return c.redirect(access.signedUrl);
    }
    return c.json({
      success: true,
      data: {
        docType: 'photo',
        url: access.signedUrl,
        expiresInSeconds: PRIVATE_PHOTO_TTL_SECONDS,
        isVerified: tenant.documents?.isVerified ?? false,
      },
    });
  }

  // Identity document (aadhaar, passport, voter_id, driving_license, or general 'id')
  const publicId = tenant.documents?.idPublicId || tenant.documents?.aadhaarPublicId;
  const rawUrl = tenant.documents?.idUrl || tenant.documents?.aadhaarUrl;
  if (!publicId && !rawUrl) {
    return notFound(c, 'Identity document');
  }

  // An identity document stored before private storage has only a public
  // `idUrl`/`aadhaarUrl` and no public id. That URL is permanent and unsigned, so
  // it is never served and never redirected to: the caller is asked to re-upload,
  // the same answer the legacy photo gets. Only a public id can mint a signed,
  // short-lived link.
  if (!publicId) {
    return c.json(
      {
        success: false,
        error: {
          code: 'DOCUMENT_REUPLOAD_REQUIRED',
          message:
            'This identity document was stored before private document storage. Upload it again to view it here; the old public link is no longer served.',
        },
      },
      409,
    );
  }

  const isPdf = rawUrl ? rawUrl.toLowerCase().endsWith('.pdf') : false;
  const format = isPdf ? 'pdf' : 'jpg';

  const signedUrl = generatePrivateDocumentUrl(publicId, format, 600);

  if (!signedUrl) {
    return c.json(
      {
        success: false,
        error: {
          code: 'SIGNED_URL_FAILED',
          message: 'Failed to generate secure access URL for document.',
        },
      },
      500,
    );
  }

  if (c.req.query('redirect') === 'true') {
    c.header('Cache-Control', 'no-store');
    return c.redirect(signedUrl);
  }

  const regionalForDoc = await getActiveRegionalProfile();
  return c.json({
    success: true,
    data: {
      docType: tenant.documents?.idType || regionalForDoc.defaultIdentityDocType,
      url: signedUrl,
      expiresInSeconds: 600,
      idNumberMasked: tenant.documents?.idNumberMasked,
      isVerified: tenant.documents?.isVerified ?? false,
      // The route must not report an old stamp as today's consent: the same rule
      // the upload gate uses, so an admin reads "consent recorded" only when the
      // resident agreed to the current notice.
      consentGiven: hasCurrentIdentityConsent(tenant.documents),
      consentTimestamp: tenant.documents?.consentTimestamp,
    },
  });
});

// ── GET /:id/police-verification.pdf — generate and download police verification form
router.get('/:id/police-verification.pdf', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const denied = await assertAdminOrTenantOwner(c, id);
  if (denied) return denied;

  const tenant = await Tenant.findById(id)
    .populate({ path: 'userId', select: 'name email phone' })
    .populate({
      path: 'roomId',
      select: 'roomNumber floorId',
      populate: { path: 'floorId', select: 'label floorNumber' },
    })
    .lean();
  if (!tenant) return notFound(c, 'Tenant');

  const t = tenant as unknown as {
    _id: unknown;
    bedId: string;
    moveInDate: Date;
    monthlyRent: number;
    depositPaid: number;
    userId?: { name?: string; phone?: string; email?: string };
    roomId?: {
      roomNumber?: string;
      floorId?: { label?: string; floorNumber?: number };
    };
    documents?: ITenantDocument['documents'];
    emergencyContact?: ITenantDocument['emergencyContact'];
    verificationProfile?: ITenantDocument['verificationProfile'];
  };

  const tenantUser = t.userId;
  const tenantRoom = t.roomId;

  const appConfigDoc = await AppConfig.findOne().lean();
  const regional = resolveRegionalProfile(appConfigDoc?.regional);
  const pgAddress = appConfigDoc?.address
    ? [
        appConfigDoc.address.line1,
        appConfigDoc.address.line2,
        appConfigDoc.address.city,
        appConfigDoc.address.state,
        appConfigDoc.address.pincode,
      ]
        .filter(Boolean)
        .join(', ')
    : '';
  const pgName = appConfigDoc?.pgName || 'PG Management';

  // A private photo is signed for this one-hour document; a legacy public photo
  // is left out rather than embedding a public URL in a generated PDF.
  const photoUrl =
    t.documents?.photoPrivate === true && t.documents?.photoPublicId
      ? generatePrivateDocumentUrl(
          t.documents.photoPublicId,
          t.documents.photoFormat || 'jpg',
          3600,
        )
      : undefined;

  const pdfProps = {
    generatedOnLabel: formatRegionalDate(new Date(), regional),
    regional,
    tenant: {
      name: tenantUser?.name || 'Resident',
      phone: tenantUser?.phone || '',
      email: tenantUser?.email || '',
      roomNumber: tenantRoom?.roomNumber || 'N/A',
      floorLabel:
        tenantRoom?.floorId?.floorNumber !== undefined
          ? `Floor ${tenantRoom.floorId.floorNumber}`
          : 'N/A',
      bedId: t.bedId,
      moveInDate: t.moveInDate ? new Date(t.moveInDate).toISOString() : new Date().toISOString(),
      monthlyRent: t.monthlyRent || 0,
      depositPaid: t.depositPaid || 0,
      photoUrl: photoUrl && isOwnImageUrl(photoUrl) ? photoUrl : undefined,
    },
    pg: {
      name: pgName,
      address: pgAddress,
      phone: appConfigDoc?.phone || '',
      email: appConfigDoc?.email || '',
      ownerName: appConfigDoc?.upiPayeeName || pgName,
      policeStation: regional.localAuthority.authorityName || undefined,
    },
    profile: t.verificationProfile
      ? {
          fatherOrSpouseName: t.verificationProfile.fatherOrSpouseName,
          dob: t.verificationProfile.dob
            ? new Date(t.verificationProfile.dob).toISOString()
            : undefined,
          gender: t.verificationProfile.gender,
          bloodGroup: t.verificationProfile.bloodGroup,
          identificationMark: t.verificationProfile.identificationMark,
          permanentAddress: t.verificationProfile.permanentAddress,
          occupation: t.verificationProfile.occupation,
          localReferences: t.verificationProfile.localReferences,
          stayPurpose: t.verificationProfile.stayPurpose,
        }
      : undefined,
    emergencyContact: t.emergencyContact,
    documentInfo: {
      type: t.documents?.idType || (t.documents?.aadhaarUrl ? 'aadhaar' : 'None'),
      numberMasked:
        t.documents?.idNumberMasked ||
        (t.documents?.aadhaarUrl ? 'XXXX-XXXX-Verified' : 'Pending Verification'),
      isVerified: Boolean(t.documents?.isVerified),
    },
  };

  try {
    const pdfBuffer = await (
      ReactPDF as never as {
        renderToBuffer: (el: unknown) => Promise<Buffer>;
      }
    ).renderToBuffer(React.createElement(PoliceVerificationPdf as never, pdfProps));

    const safeTenantName = (tenantUser?.name || 'resident')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-');
    const fileName = `police-verification-${safeTenantName}-${String(tenant._id).slice(-4)}.pdf`;

    return new Response(new Uint8Array(pdfBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${fileName}"`,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (err) {
    logger.error({ err, tenantId: id }, 'Failed to render police verification PDF');
    return c.json(
      {
        success: false,
        error: {
          code: 'PDF_GENERATION_FAILED',
          message: 'Failed to generate police verification PDF.',
        },
      },
      500,
    );
  }
});

// ── GET /:id/payments
router.get('/:id/payments', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const denied = await assertAdminOrTenantOwner(c, id);
  if (denied) return denied;

  const payments = await Payment.find(safeFilter({ tenantId: id })).lean();
  // Fix-back 2: same internals strip as payments/invoices surfaces —
  // tenant-self never receives idempotencyKey/voidReason/verifiedBy.
  const callerRole = c.get('user').role;
  for (const row of payments as unknown as Array<Record<string, unknown>>) {
    stripPaymentInternals(callerRole, row);
  }
  return c.json({ success: true, data: payments });
});

// ── GET /:id/complaints
router.get('/:id/complaints', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const denied = await assertAdminOrTenantOwner(c, id);
  if (denied) return denied;

  const complaints = await Complaint.find(safeFilter({ tenantId: id, archivedAt: null })).lean();
  return c.json({ success: true, data: complaints });
});

// ── DELETE /:id — archive tenant and close access (admin only)
router.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const session = await mongoose.startSession();
  try {
    const archivedCounts: Record<string, number> = {};
    const archiveReason = c.req.query('reason')?.trim().slice(0, 500) || 'Archived by admin';
    const actorObjectId = new mongoose.Types.ObjectId(
      (c.get('user') as { sub?: string } | undefined)?.sub ?? undefined,
    );

    await session.withTransaction(async () => {
      const tenant = await Tenant.findById(id).session(session);
      if (!tenant) throw new AppError('Tenant not found', 404, 'TENANT_NOT_FOUND');

      const tenantIdStr = String(tenant._id);
      if (!tenant.isActive) {
        archivedCounts.tenant = 0;
        return;
      }

      // Records with financial or operational history stay readable. Archival
      // closes current access and occupancy only; it never cascades into the
      // money ledger, attendance, leaves, visitors or complaints.
      if (tenant.roomId) {
        const room = await Room.findById(tenant.roomId).session(session);
        if (room) {
          const bed = room.beds.find((b) => b.bedId === tenant.bedId);
          if (bed) {
            bed.isOccupied = false;
            bed.tenantId = null;
          }
          room.occupancyCount = room.beds.filter((b) => b.isOccupied).length;
          await room.save({ session });
        }
      }

      const linkedGuardians = await Guardian.find(safeFilter({ tenantId: tenantIdStr }))
        .select('userId isActive')
        .session(session);
      const guardianUserIds = linkedGuardians
        .map((g) => g.userId)
        .filter((guardianUserId): guardianUserId is NonNullable<typeof guardianUserId> =>
          Boolean(guardianUserId),
        );

      let guardiansArchived = 0;
      for (const guardian of linkedGuardians) {
        if (guardian.isActive !== false) {
          guardian.isActive = false;
          guardian.archivedAt = new Date();
          (guardian as unknown as { archivedBy?: mongoose.Types.ObjectId }).archivedBy =
            actorObjectId;
          guardian.archiveReason = archiveReason;
          await guardian.save({ session });
          guardiansArchived += 1;
        }
      }
      archivedCounts.guardians = guardiansArchived;

      let guardianUsersDeactivated = 0;
      for (const guardianUserId of guardianUserIds) {
        const res = await User.findByIdAndUpdate(guardianUserId, { isActive: false }, { session });
        if (res) guardianUsersDeactivated += 1;
      }
      archivedCounts.guardianUsers = guardianUsersDeactivated;

      const userResult = await User.findByIdAndUpdate(
        tenant.userId,
        { isActive: false },
        { session },
      );
      archivedCounts.user = userResult ? 1 : 0;

      tenant.isActive = false;
      tenant.moveOutDate = tenant.moveOutDate ?? new Date();
      tenant.archivedAt = new Date();
      (tenant as unknown as { archivedBy?: mongoose.Types.ObjectId }).archivedBy = actorObjectId;
      tenant.archiveReason = archiveReason;
      await tenant.save({ session });
      archivedCounts.tenant = 1;
      archivedCounts.preservedHistory = 1;

      const auditCreate = AuditLog.create.bind(AuditLog) as unknown as (
        docs: Record<string, unknown>[],
        opts?: Record<string, unknown>,
      ) => Promise<unknown>;
      await auditCreate(
        [
          {
            userId: new mongoose.Types.ObjectId(
              (c.get('user') as { sub?: string } | undefined)?.sub ?? undefined,
            ),
            action: 'archive',
            resource: 'tenant',
            resourceId: id,
            details: { archivedCounts, reason: archiveReason },
            timestamp: new Date(),
          },
        ],
        { session },
      );

      logger.info({ tenantId: id, archivedCounts }, 'Tenant archived with history preserved');
    });

    return c.json({
      success: true,
      data: {
        message: 'Tenant archived and access closed; historical records preserved',
        archivedCounts,
      },
    });
  } catch (err: unknown) {
    if (err instanceof AppError) {
      return c.json(
        { success: false, error: { code: err.code, message: err.message } },
        err.status as 400 | 404,
      );
    }
    throw err;
  } finally {
    session.endSession();
  }
});

// ── POST /me/attendance-location-consent — privacy acknowledgement for strict attendance ──
router.post('/me/attendance-location-consent', authGuard, async (c) => {
  const user = c.get('user');
  if (user?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Only tenants can record attendance privacy consent.',
        },
      },
      403,
    );
  }
  const tenant = await Tenant.findOne(safeFilter({ userId: String(user.sub) }));
  if (!tenant) return notFound(c, 'Tenant profile');
  tenant.attendanceLocationConsent = {
    version: 'attendance-geofence-v1',
    givenAt: new Date(),
  };
  await tenant.save();

  try {
    const { writeAuditLog } = await import('../lib/write-audit-log.js');
    await writeAuditLog({
      userId: user.sub,
      action: 'update',
      resource: 'tenant_attendance_location_consent',
      resourceId: String(tenant._id),
      details: { version: 'attendance-geofence-v1' },
    });
  } catch {
    // Non-fatal
  }

  return c.json({
    success: true,
    data: {
      version: 'attendance-geofence-v1',
      givenAt: tenant.attendanceLocationConsent.givenAt,
    },
  });
});

// ── GET/PATCH /me/privacy — tenant-controlled guardian sharing (U3) ───────
// Partial PATCH by design: every field optional, only supplied fields are
// written. Old mobile sends the leave field alone and must keep working
// without resetting dues/attendance to defaults.
const privacySchema = z.strictObject({
  guardianLeaveSharing: z.enum(['hidden', 'dates_status', 'full']).optional(),
  guardianDuesSharing: z.enum(['hidden', 'summary', 'full']).optional(),
  guardianAttendanceSharing: z.enum(['hidden', 'dates_status', 'full']).optional(),
});

function privacyResponseData(tenant: Record<string, unknown>) {
  const privacy = (tenant.privacy as Record<string, unknown> | undefined) ?? {};
  return {
    guardianLeaveSharing: (privacy.guardianLeaveSharing as string | undefined) ?? 'hidden',
    guardianDuesSharing: (privacy.guardianDuesSharing as string | undefined) ?? 'hidden',
    guardianAttendanceSharing:
      (privacy.guardianAttendanceSharing as string | undefined) ?? 'hidden',
    legacySharingReviewNeeded: privacy.legacySharingReviewNeeded === true,
    isMinor: isMinorWard(tenant),
  };
}

router.get('/me/privacy', authGuard, async (c) => {
  const user = c.get('user');
  if (user?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only tenants can view privacy settings.' },
      },
      403,
    );
  }
  const tenant = await Tenant.findOne(safeFilter({ userId: String(user.sub) }))
    .select('privacy verificationProfile')
    .lean();
  if (!tenant) return notFound(c, 'Tenant profile');
  return c.json({
    success: true,
    data: privacyResponseData(tenant as unknown as Record<string, unknown>),
  });
});

router.patch('/me/privacy', authGuard, zValidator('json', privacySchema), async (c) => {
  const user = c.get('user');
  if (user?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only tenants can update privacy settings.' },
      },
      403,
    );
  }
  const tenant = await Tenant.findOne(safeFilter({ userId: String(user.sub) }));
  if (!tenant) return notFound(c, 'Tenant profile');
  const body = c.req.valid('json');
  const changed: Record<string, string> = {};
  const nextPrivacy = { ...tenant.privacy } as Record<string, unknown>;
  if (body.guardianLeaveSharing !== undefined) {
    nextPrivacy.guardianLeaveSharing = body.guardianLeaveSharing;
    changed.guardianLeaveSharing = body.guardianLeaveSharing;
  }
  if (body.guardianDuesSharing !== undefined) {
    nextPrivacy.guardianDuesSharing = body.guardianDuesSharing;
    changed.guardianDuesSharing = body.guardianDuesSharing;
  }
  if (body.guardianAttendanceSharing !== undefined) {
    nextPrivacy.guardianAttendanceSharing = body.guardianAttendanceSharing;
    changed.guardianAttendanceSharing = body.guardianAttendanceSharing;
  }
  // Any sharing save answers the grandfathering review prompt (A-028 A).
  if (Object.keys(changed).length > 0) {
    nextPrivacy.legacySharingReviewNeeded = false;
  }
  tenant.privacy = nextPrivacy as typeof tenant.privacy;
  await tenant.save();

  try {
    const { writeAuditLog } = await import('../lib/write-audit-log.js');
    await writeAuditLog({
      userId: user.sub,
      action: 'update',
      resource: 'tenant_privacy',
      resourceId: String(tenant._id),
      details: changed,
    });
  } catch {
    // Non-fatal
  }

  return c.json({
    success: true,
    data: privacyResponseData(tenant as unknown as Record<string, unknown>),
  });
});

// ── GET/DELETE /me/guardians — resident-visible link lifecycle (U3 S2) ────
router.get('/me/guardians', authGuard, async (c) => {
  const user = c.get('user');
  if (user?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only tenants can view linked guardians.' },
      },
      403,
    );
  }
  const tenant = await Tenant.findOne(safeFilter({ userId: String(user.sub) }))
    .select('_id privacy verificationProfile')
    .lean();
  if (!tenant) return notFound(c, 'Tenant profile');
  const tenantRecord = tenant as unknown as Record<string, unknown>;
  const guardians = await Guardian.find(safeFilter({ tenantId: tenant._id }))
    .sort({ createdAt: 1 } as Record<string, 1 | -1>)
    .lean();
  return c.json({
    success: true,
    data: {
      guardians: (guardians as unknown as Array<Record<string, unknown>>).map((g) => ({
        _id: String(g._id ?? ''),
        name: g.name,
        relation: g.relation,
        isActive: g.isActive === true,
        linkedSince: g.createdAt ?? null,
      })),
      sharing: {
        leave: guardianLeaveLevel(tenantRecord),
        dues: guardianDuesLevel(tenantRecord),
        attendance: guardianAttendanceLevel(tenantRecord),
        isMinor: isMinorWard(tenantRecord),
      },
    },
  });
});

router.delete('/me/guardians/:guardianId', authGuard, async (c) => {
  const user = c.get('user');
  if (user?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only tenants can remove a linked guardian.' },
      },
      403,
    );
  }
  const guardianId = parseId(c.req.param('guardianId'));
  if (!guardianId) return badRequest(c, 'Invalid guardian ID');
  const tenant = await Tenant.findOne(safeFilter({ userId: String(user.sub) }))
    .select('_id')
    .lean();
  if (!tenant) return notFound(c, 'Tenant profile');
  const guardian = await Guardian.findOne(
    safeFilter({
      _id: new mongoose.Types.ObjectId(guardianId),
      tenantId: tenant._id,
      isActive: true,
    }),
  ).lean();
  if (!guardian) return notFound(c, 'Guardian record');

  await Guardian.findByIdAndUpdate(guardian._id, { isActive: false });
  await User.findByIdAndUpdate((guardian as unknown as Record<string, unknown>).userId, {
    isActive: false,
  });

  try {
    const { writeAuditLog } = await import('../lib/write-audit-log.js');
    await writeAuditLog({
      userId: user.sub,
      action: 'delete',
      resource: 'guardian',
      resourceId: String(guardian._id),
      details: { by: 'resident', tenantId: String(tenant._id) },
    });
  } catch {
    // Non-fatal
  }

  return c.json({ success: true, data: { _id: String(guardian._id), isActive: false } });
});

// ── PATCH /me/profile — tenant self-service profile update ──
// Allows an authenticated tenant to update their own emergency contact and
// phone. Name/email/room/rent stay admin-controlled. Static path registered
// before /:id routes.
const selfProfileSchema = z.strictObject({
  phone: z
    .string()
    .trim()
    .min(7, 'Invalid phone number')
    .max(20, 'Invalid phone number')
    .optional(),
  emergencyContact: emergencyContactSchema.optional(),
});

router.patch('/me/profile', authGuard, zValidator('json', selfProfileSchema), async (c) => {
  const user = c.get('user');
  if (user?.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only tenants can update their profile here.' },
      },
      403,
    );
  }

  const body = c.req.valid('json');
  const regional = await getActiveRegionalProfile();
  if (body.phone) {
    body.phone = validateRegionalPhone(body.phone, regional, 'phone');
  }
  if (body.emergencyContact?.phone) {
    body.emergencyContact.phone = validateRegionalPhone(
      body.emergencyContact.phone,
      regional,
      'emergencyContact.phone',
    );
  }
  const tenant = await Tenant.findOne(safeFilter({ userId: String(user.sub) }));
  if (!tenant) return notFound(c, 'Tenant profile');

  // Duplicate phone check (exclude own account)
  if (body.phone) {
    const phoneOwner = await User.findOne({ phone: body.phone }).select('_id').lean();
    if (phoneOwner && String(phoneOwner._id) !== String(user.sub)) {
      return c.json(
        {
          success: false,
          error: {
            code: 'DUPLICATE_PHONE',
            message: 'A user with this phone number already exists.',
          },
        },
        409,
      );
    }
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      if (body.phone) {
        await User.findByIdAndUpdate(user.sub, { phone: body.phone }, { session });
      }
      if (body.emergencyContact) {
        tenant.emergencyContact = { ...tenant.emergencyContact, ...body.emergencyContact };
      }
      await tenant.save({ session });
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Profile update failed';
    return c.json({ success: false, error: { code: 'PROFILE_UPDATE_FAILED', message: msg } }, 400);
  } finally {
    session.endSession();
  }

  try {
    const { writeAuditLog } = await import('../lib/write-audit-log.js');
    await writeAuditLog({
      userId: user.sub,
      action: 'update',
      resource: 'tenant',
      resourceId: String(tenant._id),
      details: {
        selfService: true,
        fields: [
          ...(body.phone ? ['phone'] : []),
          ...(body.emergencyContact ? ['emergencyContact'] : []),
        ],
      },
    });
  } catch {
    // Non-fatal
  }

  const populated = await Tenant.findById(tenant._id)
    .populate('user')
    .populate({ path: 'room', populate: { path: 'floor', select: 'label floorNumber' } })
    .lean();

  return c.json({ success: true, data: redactTenantPhoto(populated) });
});

// ── GET /:id/invoices
router.get('/:id/invoices', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const denied = await assertAdminOrTenantOwner(c, id);
  if (denied) return denied;

  const user = c.get('user');
  const invoiceFilter =
    user?.role === 'admin' ? { tenantId: id } : { tenantId: id, status: { $ne: 'draft' } };
  const invoices = await Invoice.find(safeFilter(invoiceFilter)).lean();
  const invoiceRows = invoices as unknown as Array<Record<string, unknown>>;
  const ids = invoiceRows
    .map((inv) => (inv._id ? String(inv._id) : ''))
    .filter((value) => value.length > 0);
  const totals: Record<string, number | undefined> = {};
  for (const inv of invoiceRows) {
    const key = inv._id ? String(inv._id) : '';
    if (!key) continue;
    const rawTotal = inv.totalAmount;
    totals[key] = typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : undefined;
  }
  const settlements = await getInvoiceSettlements(ids, totals);
  return c.json({ success: true, data: withInvoiceMoneyFields(invoiceRows, settlements) });
});

// ── Dues summary ─────────────────────────────────────────
/**
 * Builds the dues summary of one tenant.
 *
 * The admin view (GET /tenants/:id/dues) and the resident view
 * (GET /tenants/me/dues) call this one function, so the resident and the
 * office can never disagree about what is owed. The remaining balance and
 * the settled sum per invoice come from the shared money helper, the same
 * helper the invoice list, the payment routes and the checkout guard use.
 */
export interface DuesSummary {
  totalDue: number;
  unknownBalanceInvoices: number;
  unpaidInvoices: Array<{
    _id: unknown;
    invoiceNumber: unknown;
    month: unknown;
    // D5: an unknown invoice total reaches the client as null, never 0.
    totalAmount: number | null;
    paidAmount: number;
    remaining: number | null;
    status: unknown;
    dueDate: unknown;
  }>;
  electricityDues: number;
  depositHeld: number;
  pendingPayments: number;
  checkedOut: boolean;
}

function summarizeTenantDues(
  tenant: Record<string, unknown>,
  unpaidRows: Array<Record<string, unknown>>,
  unpaidSettlements: Map<string, InvoiceSettlement>,
  pendingPaymentsCount: number,
): DuesSummary {
  const depositHeld = (tenant.depositPaid as number) ?? 0;
  // D9: the checkedOut label stays in the response, but the money is
  // computed for inactive tenants too. Archival deactivates without the
  // checkout balance gate, so zeroing here would hide real dues from the
  // office while every other surface still shows them. A tenant who
  // checked out through the gate genuinely owes nothing, and the computed
  // summary says so on its own.
  const checkedOut = !tenant.isActive;

  const invoiceRows = unpaidRows.map((inv) => {
    const invId = String(inv._id);
    const settlement = unpaidSettlements.get(invId);
    const rawTotal = inv.totalAmount;
    // D5: an unknown total stays null all the way to the client. Printing 0
    // would read as a settled bill next to its null remaining balance.
    const totalAmount = typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : null;
    // A null balance means the invoice total is unknown: the amount is still
    // outstanding, never zero, so the invoice stays in the dues list.
    const remaining = settlement?.balance ?? null;
    const invDoc = inv as unknown as {
      electricityAmount?: number;
      lineItems?: Array<{ description: string; amount: number; type?: string }>;
    };
    const lineElec = (invDoc.lineItems || [])
      .filter((li) => li.type === 'electricity')
      .reduce((s, li) => s + (li.amount || 0), 0);
    // F1-31: the stored field defaults to 0, so `??` never fell through to
    // the line-item sum on legacy electricity-only-in-lines invoices.
    const electricityAmount = invDoc.electricityAmount || lineElec;
    // Pro-rate electricity portion of remaining balance
    const electricityRemaining =
      remaining != null && totalAmount != null && totalAmount > 0
        ? roundMoney(remaining * (electricityAmount / totalAmount))
        : 0;
    return {
      _id: inv._id,
      invoiceNumber: inv.invoiceNumber,
      month: inv.month,
      totalAmount,
      // The REAL settled sum of the paid rows, never capped at the total.
      paidAmount: settlement?.paidAmount ?? 0,
      remaining,
      electricityAmount,
      electricityRemaining,
      status: inv.status,
      dueDate: inv.dueDate ?? null,
    };
  });

  // Only open invoices that still have balance matter for checkout. An
  // unknown balance counts as open: the tenant still owes it.
  const openWithBalance = invoiceRows.filter((r) => r.remaining == null || r.remaining > 0.001);
  const totalDue = openWithBalance.reduce((sum, r) => sum + (r.remaining ?? 0), 0);
  // A null balance is an unknown total, never zero. It is excluded from the
  // money total and reported as a count, so a client can say the amount is
  // unavailable instead of reading the invoice as settled.
  const unknownBalanceInvoices = openWithBalance.filter((r) => r.remaining == null).length;
  const electricityDues = openWithBalance.reduce((sum, r) => sum + r.electricityRemaining, 0);

  return {
    totalDue: roundMoney(totalDue),
    // Open invoices whose total (and therefore balance) is not known. They
    // are not part of totalDue; the amount is outstanding, not zero.
    unknownBalanceInvoices,
    unpaidInvoices: openWithBalance.map((inv) => ({
      _id: inv._id,
      invoiceNumber: inv.invoiceNumber,
      month: inv.month,
      totalAmount: inv.totalAmount,
      paidAmount: inv.paidAmount,
      remaining: inv.remaining,
      status: inv.status,
      dueDate: inv.dueDate,
    })),
    electricityDues: roundMoney(electricityDues),
    depositHeld,
    pendingPayments: pendingPaymentsCount,
    checkedOut,
  };
}

export async function buildDuesSummary(tenant: Record<string, unknown>): Promise<DuesSummary> {
  const tenantId = String(tenant._id ?? '');

  // Find unpaid/partial/overdue invoices (include electricity for breakdown).
  // D9: query inactive tenants too — summarizeTenantDues labels them
  // checkedOut but still reports the money owed.
  const unpaidInvoices: unknown[] = await Invoice.find(
    safeFilter({ tenantId, status: { $in: ['sent', 'partial', 'overdue'] } }),
  )
    .select('invoiceNumber month totalAmount status electricityAmount lineItems dueDate')
    .lean();

  // Remaining balance per invoice (after paid payments), not gross totals.
  // One query for the whole set, not one per invoice.
  const unpaidRows = unpaidInvoices as unknown as Array<Record<string, unknown>>;
  const unpaidIds = unpaidRows.map((inv) => String(inv._id));
  const unpaidTotals: Record<string, number | undefined> = {};
  for (const inv of unpaidRows) {
    const rawTotal = inv.totalAmount;
    unpaidTotals[String(inv._id)] =
      typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : undefined;
  }
  const unpaidSettlements = await getInvoiceSettlements(unpaidIds, unpaidTotals);

  const pendingPayments: unknown[] = await Payment.find(
    safeFilter({ tenantId, status: { $in: ['pending', 'pending_verification', 'overdue'] } }),
  )
    .select('amount type status month')
    .lean();

  return summarizeTenantDues(tenant, unpaidRows, unpaidSettlements, pendingPayments.length);
}

/**
 * Batch form of buildDuesSummary for list endpoints (?include=dues and
 * ?include=wardDues). Runs one Invoice.find for all tenants (D9: inactive
 * included and labelled checkedOut by the summarizer), chunks
 * getInvoiceSettlements in groups of MAX_SETTLEMENT_IDS (500) so invoices past
 * 500 are never silently reported as unknown, and runs one Payment.aggregate
 * to count pending payments per tenant.
 */
export async function buildDuesSummariesForTenants(
  tenants: Array<Record<string, unknown>>,
): Promise<Map<string, DuesSummary>> {
  const summaries = new Map<string, DuesSummary>();
  if (tenants.length === 0) return summaries;

  const queriedTenants: Array<Record<string, unknown>> = [];
  for (const tenant of tenants) {
    const tenantId = String(tenant._id ?? '');
    if (!tenantId) continue;
    queriedTenants.push(tenant);
  }

  if (queriedTenants.length === 0) return summaries;

  const queriedTenantIds = Array.from(
    new Set(queriedTenants.map((tenant) => String(tenant._id ?? '')).filter(Boolean)),
  );
  const queriedTenantObjectIds = queriedTenantIds
    .filter((id) => mongoose.isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const [unpaidInvoices, pendingAggRows] = await Promise.all([
    Invoice.find(
      safeFilter({
        tenantId: { $in: queriedTenantIds },
        status: { $in: ['sent', 'partial', 'overdue'] },
      }),
    )
      .select('tenantId invoiceNumber month totalAmount status electricityAmount lineItems dueDate')
      .lean(),
    queriedTenantObjectIds.length > 0
      ? Payment.aggregate([
          {
            $match: {
              tenantId: { $in: queriedTenantObjectIds },
              status: { $in: ['pending', 'pending_verification', 'overdue'] },
            },
          },
          { $group: { _id: '$tenantId', count: { $sum: 1 } } },
        ])
      : Promise.resolve([]),
  ]);

  const unpaidRows = unpaidInvoices as unknown as Array<Record<string, unknown>>;
  const unpaidByTenant = new Map<string, Array<Record<string, unknown>>>();
  const unpaidIds: string[] = [];
  const unpaidTotals: Record<string, number | undefined> = {};

  for (const inv of unpaidRows) {
    const tid = String(inv.tenantId ?? '');
    const invId = String(inv._id);
    unpaidIds.push(invId);
    const rawTotal = inv.totalAmount;
    unpaidTotals[invId] =
      typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : undefined;
    const list = unpaidByTenant.get(tid);
    if (list) list.push(inv);
    else unpaidByTenant.set(tid, [inv]);
  }

  // Never silently hit the MAX_SETTLEMENT_IDS cap: chunk into groups of 500.
  const unpaidSettlements = new Map<string, InvoiceSettlement>();
  for (let i = 0; i < unpaidIds.length; i += MAX_SETTLEMENT_IDS) {
    const chunk = unpaidIds.slice(i, i + MAX_SETTLEMENT_IDS);
    const chunkSettlements = await getInvoiceSettlements(chunk, unpaidTotals);
    for (const [id, settlement] of chunkSettlements) {
      unpaidSettlements.set(id, settlement);
    }
  }

  const pendingCountByTenant = new Map<string, number>();
  for (const row of pendingAggRows as Array<{ _id: unknown; count?: number }>) {
    pendingCountByTenant.set(String(row._id), row.count ?? 0);
  }

  for (const tenant of queriedTenants) {
    const tenantId = String(tenant._id ?? '');
    summaries.set(
      tenantId,
      summarizeTenantDues(
        tenant,
        unpaidByTenant.get(tenantId) ?? [],
        unpaidSettlements,
        pendingCountByTenant.get(tenantId) ?? 0,
      ),
    );
  }

  return summaries;
}

// ── GET /me/dues — the resident's own dues (tenant only) ──
// The tenant is resolved from the signed-in user, never from the URL, so a
// resident can only ever read their own dues. The numbers come from the same
// helper as the admin view, so the two can never disagree.
router.get('/me/dues', authGuard, tenantOnly, async (c) => {
  const user = c.get('user');
  const tenant = await Tenant.findOne(safeFilter({ userId: user.sub })).lean();
  if (!tenant) return notFound(c, 'Tenant profile');

  const data = await buildDuesSummary(tenant as unknown as Record<string, unknown>);
  return c.json({ success: true, data });
});

// ── GET /:id/dues — checkout dues summary (admin only)
router.get('/:id/dues', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const tenant = await Tenant.findById(id).lean();
  if (!tenant) return notFound(c, 'Tenant');

  const data = await buildDuesSummary(tenant as unknown as Record<string, unknown>);
  return c.json({ success: true, data });
});

// ── Shared Statement of Account PDF renderer ──
async function renderTenantStatementPdf(
  c: Context,
  id: string,
  options: { includeDrafts: boolean },
) {
  const tenant = await Tenant.findById(id)
    .populate({ path: 'userId', select: 'name email phone' })
    .populate({
      path: 'roomId',
      select: 'roomNumber floorId',
      populate: { path: 'floorId', select: 'label floorNumber' },
    })
    .lean();
  if (!tenant) return notFound(c, 'Tenant');

  const tenantIdStr = String((tenant as { _id: unknown })._id);

  const invoiceFilter = options.includeDrafts
    ? { tenantId: id }
    : { tenantId: id, status: { $ne: 'draft' } };
  const visibleInvoices = await Invoice.find(safeFilter(invoiceFilter)).select('_id').lean();
  const visibleInvoiceIds = visibleInvoices.map((invoice) => invoice._id);
  const paymentFilter = options.includeDrafts
    ? { tenantId: id }
    : { tenantId: id, invoiceId: { $in: visibleInvoiceIds } };

  const [invoices, payments, upiConfig] = await Promise.all([
    Invoice.find(safeFilter(invoiceFilter))
      .select('invoiceNumber month totalAmount status')
      .sort({ month: 1 })
      .lean(),
    Payment.find(safeFilter(paymentFilter))
      .select('amount method status paidAt month createdAt')
      .sort({ createdAt: 1 })
      .lean(),
    getPgUpiConfig().catch(() => ({})),
  ]);

  // Money per invoice from the shared money helper: the settled sum and the
  // balance are the same numbers the ledger, the invoice row and the dues
  // summary report, so the statement can never disagree with them. An
  // unknown balance stays null here; the PDF marks the row instead of
  // printing a zero that would read as "nothing due".
  const invoiceRows = await Promise.all(
    (invoices as unknown as Array<Record<string, unknown>>).map(async (inv) => {
      const rawTotal = inv.totalAmount;
      const invoiceTotal =
        typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : undefined;
      const settlement = await getInvoiceSettlement(String(inv._id), invoiceTotal);
      if (settlement.balance == null) {
        logger.warn(
          { invoiceId: String(inv._id) },
          'Statement: the invoice total is unknown, the outstanding amount cannot be printed',
        );
      }
      return statementInvoiceRow(inv, invoiceTotal, settlement);
    }),
  );

  const paymentRows = (payments as unknown as Array<Record<string, unknown>>).map((p) => ({
    amount: (p.amount as number) || 0,
    method: (p.method as string) ?? 'unknown',
    status: (p.status as string) ?? 'unknown',
    paidAt: (p.paidAt as string | null) ?? (p.createdAt as string | null) ?? null,
    month: (p.month as string | null) ?? null,
  }));

  const t = tenant as unknown as {
    monthlyRent?: number;
    depositPaid?: number;
    moveInDate?: string;
    moveOutDate?: string | null;
    isActive?: boolean;
  };

  const totals = statementTotals(invoiceRows, t.depositPaid || 0);

  const statement: StatementData = {
    tenant: tenant as unknown as Record<string, unknown>,
    stay: {
      moveInDate: t.moveInDate ?? null,
      moveOutDate: t.moveOutDate ?? null,
      isActive: t.isActive ?? false,
    },
    monthlyRent: t.monthlyRent || 0,
    depositPaid: t.depositPaid || 0,
    invoices: invoiceRows,
    payments: paymentRows,
    totals: {
      invoiced: roundMoney(totals.invoiced),
      paid: roundMoney(totals.paid),
      outstanding: roundMoney(totals.outstanding),
      unknownInvoices: totals.unknownInvoices,
      draftInvoices: totals.draftInvoices,
      depositHeld: totals.depositHeld,
    },
    generatedAt: new Date(),
  };

  try {
    const pdfBuffer = await (renderToBuffer as unknown as (el: unknown) => Promise<Buffer>)(
      React.createElement(StatementPdf as never, { statement, appConfig: upiConfig }),
    );

    const fileName = `statement-${tenantIdStr.slice(-6)}.pdf`;
    return new Response(new Uint8Array(pdfBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${fileName}"`,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (err) {
    logger.error({ err, tenantId: id }, 'Failed to render statement PDF');
    return c.json(
      {
        success: false,
        error: { code: 'PDF_GENERATION_FAILED', message: 'Failed to generate statement PDF.' },
      },
      500,
    );
  }
}

// ── GET /:id/statement.pdf — Statement of Account (admin, tenant self, or active linked guardian) ──
router.get('/:id/statement.pdf', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const denied = await assertAdminOrTenantOwner(c, id, { allowLinkedGuardian: true });
  if (denied) return denied;

  const user = c.get('user');
  return renderTenantStatementPdf(c, id, { includeDrafts: user?.role === 'admin' });
});

// ── POST /:id/statement-link — Regenerate and email a 30-day signed statement link (admin only) ──
router.post('/:id/statement-link', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const tenant = (await Tenant.findById(id).select('userId isActive').lean()) as {
    userId?: unknown;
    isActive?: boolean;
  } | null;
  if (!tenant) return notFound(c, 'Tenant');

  const origin = resolveRequestOrigin(
    c.req.url,
    c.req.header('x-forwarded-proto'),
    c.req.header('x-forwarded-host'),
  );

  const result = await dispatchStatementLinkResend({
    tenantId: id,
    residentUserId: String(tenant.userId ?? ''),
    tenantIsActive: tenant.isActive === true,
    origin,
  });

  try {
    const { writeAuditLog } = await import('../lib/write-audit-log.js');
    await writeAuditLog({
      userId: c.get('user').sub,
      action: 'export',
      resource: 'tenant',
      resourceId: id,
      details: {
        statementLinkIssued: true,
        expiresInDays: result.expiresInDays,
        recipientsSent: result.recipientsSent,
        recipientsFallback: result.recipientsFallback,
      },
    });
  } catch {
    // Non-fatal
  }

  return c.json({ success: true, data: result });
});

function buildTenantActivityEvents(
  tenant: Record<string, unknown> | null,
  payments: Array<Record<string, unknown>>,
  complaints: Array<Record<string, unknown>>,
  leaves: Array<Record<string, unknown>>,
  notifications: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  const events: Array<Record<string, unknown>> = [];

  if (tenant) {
    events.push({
      id: `movein-${String(tenant._id)}`,
      type: 'move_in',
      title: 'Moved in',
      date: tenant.moveInDate || tenant.createdAt,
    });

    if (tenant.moveOutDate) {
      events.push({
        id: `checkout-${String(tenant._id)}`,
        type: 'checkout',
        title: 'Checked out',
        date: tenant.moveOutDate,
      });
    }
  }

  for (const p of payments) {
    events.push({
      id: `payment-${String(p._id)}`,
      type: p.status === 'paid' ? 'payment_verified' : 'payment',
      title: `Payment ${p.status === 'paid' ? 'verified' : 'received'}`,
      subtitle: `Via ${String(p.method ?? '')}`,
      amount: p.amount,
      date: p.paidAt || p.createdAt,
      status: p.status,
    });
  }

  for (const complaint of complaints) {
    events.push({
      id: `complaint-${String(complaint._id)}`,
      type: complaint.status === 'resolved' ? 'complaint_resolved' : 'complaint_filed',
      title: complaint.title || 'Complaint',
      subtitle: complaint.status === 'resolved' ? 'Resolved' : complaint.status,
      date: complaint.createdAt,
      status: complaint.status,
    });
  }

  for (const leave of leaves) {
    events.push({
      id: `leave-${String(leave._id)}`,
      type: 'leave',
      title: `Leave: ${String(leave.fromDate ?? '')} → ${String(leave.toDate ?? '')}`,
      subtitle: leave.status,
      date: leave.createdAt,
      status: leave.status,
    });
  }

  for (const n of notifications) {
    events.push({
      id: `notice-${String(n._id)}`,
      type: 'notice',
      title: n.title || 'Notice',
      subtitle: typeof n.body === 'string' ? n.body.slice(0, 80) : undefined,
      date: n.sentAt,
    });
  }

  events.sort((a, b) => {
    const da = new Date(a.date as string).getTime();
    const db = new Date(b.date as string).getTime();
    return db - da;
  });

  return events;
}

// ── GET /:id/activity — aggregated tenant activity timeline
router.get('/:id/activity', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');

  const denied = await assertAdminOrTenantOwner(c, id);
  if (denied) return denied;

  const [tenant, payments, complaints, leaves, notifications] = await Promise.all([
    Tenant.findById(id).select('moveInDate createdAt isActive moveOutDate').lean(),
    Payment.find(safeFilter({ tenantId: id }))
      .select('amount type status paidAt createdAt method')
      .sort({ createdAt: -1 })
      .lean(),
    Complaint.find(safeFilter({ tenantId: id, archivedAt: null }))
      .select('title status createdAt')
      .sort({ createdAt: -1 })
      .lean(),
    LeaveApplication.find(safeFilter({ tenantId: id }))
      .select('fromDate toDate status createdAt')
      .sort({ createdAt: -1 })
      .lean(),
    Notification.find({
      $or: [{ targetType: 'all' }, { targetIds: id }],
      type: { $in: ['announcement', 'welcome'] },
    })
      .select('title body sentAt type')
      .sort({ sentAt: -1 })
      .limit(20)
      .lean(),
  ]);

  const events = buildTenantActivityEvents(
    tenant as unknown as Record<string, unknown> | null,
    payments as unknown as Array<Record<string, unknown>>,
    complaints as unknown as Array<Record<string, unknown>>,
    leaves as unknown as Array<Record<string, unknown>>,
    notifications as unknown as Array<Record<string, unknown>>,
  );

  return c.json({ success: true, data: events });
});

export default router;

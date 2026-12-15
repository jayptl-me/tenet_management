import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import mongoose from 'mongoose';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { requireGuardianPortal } from '../middleware/featureFlags.js';
import { notFound, badRequest, parseId, parsePagination, safeFilter } from '../lib/routeUtils.js';
import {
  aggregateStatusCounts,
  parseIncludeSet,
  type AggregateModel,
} from '../lib/statusCounts.js';
import { AppError, ValidationError } from '../lib/errors.js';
import { isServiceAvailable } from '../lib/serviceAvailability.js';
import { env } from '../lib/env.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import {
  generateInvoicesBatch,
  prepareBatchInvoiceDocuments,
  type BatchInvoiceInput,
} from '../services/invoice.service.js';
import {
  computeInvoicePaymentSync,
  fetchNonCancelledPaymentsByInvoices,
  findEarliestOpenPayment,
  invoiceKey,
  MAX_SETTLEMENT_IDS,
  settleInvoiceMoney,
} from '../services/payment-status.service.js';
import {
  createNotificationsBatch,
  type CreateNotificationOptions,
} from '../services/notification.service.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { logger } from '../lib/logger.js';
import { formatHumanMonth, formatMoney } from '../lib/presentation.js';
import { getActiveRegionalProfile } from '../lib/regional.js';
import type { IRegionalProfile } from '@pg/types';
import { allocateExactShares, invoicePaymentType } from '../lib/money.js';

import {
  projectElectricityBillForCaller,
  projectElectricityBillsForCaller,
} from '../lib/electricity-privacy.js';

// ── Domain error helpers (real codes so FE errorParser can map them) ──
function billLockedError(): AppError {
  return new AppError(
    'Finalized and distributed bills cannot be edited',
    400,
    'BILL_LOCKED',
    undefined,
    'Finalized and distributed bills cannot be edited',
  );
}

function billNotFinalizedError(): AppError {
  return new AppError(
    'Bill must be finalized before distribution',
    400,
    'BILL_NOT_FINALIZED',
    undefined,
    'Bill must be finalized before distribution',
  );
}

function invalidReadingError(): ValidationError {
  return new ValidationError('Current reading must be greater than or equal to previous reading');
}

function invalidBillStatusError(current: string): AppError {
  return new AppError(
    `Cannot finalize a bill with status "${current}". Only draft bills can be finalized.`,
    400,
    'INVALID_BILL_STATUS',
    undefined,
    `Cannot finalize a bill with status "${current}". Only draft bills can be finalized.`,
  );
}

// The admin screen calls a bill "not adding up" when the variance is more
// than half a rupee and the office has not written down why. The server
// refuses the same bills with the same rule, so a direct API call cannot slip
// past a screen that refuses.
const VARIANCE_TOLERANCE = 0.5;

/**
 * The numbers of a bill that disagree: what the utility total says against
 * what the room readings add up to.
 *
 * The bill stores that snapshot when it is saved. A row written before the
 * snapshot existed is recomputed with the model's own formula.
 */
function billVarianceNumbers(bill: Record<string, unknown>): {
  variance: number;
  totalBillAmount: number;
  computedRoomTotal: number;
} {
  const totalBillAmount = Number(bill.totalBillAmount ?? 0);
  const storedVariance = Number(bill.variance);
  const storedRoomTotal = Number(bill.computedRoomTotal);
  if (Number.isFinite(storedVariance) && Number.isFinite(storedRoomTotal)) {
    return { variance: storedVariance, totalBillAmount, computedRoomTotal: storedRoomTotal };
  }

  const entries = (bill.roomEntries as Array<Record<string, unknown>>) ?? [];
  let computedRoomTotal = 0;
  for (const entry of entries) {
    const units = Math.max(
      0,
      Number(entry.currentReading ?? 0) - Number(entry.previousReading ?? 0),
    );
    computedRoomTotal += Math.round(units * Number(entry.ratePerUnit ?? 0) * 100) / 100;
  }
  computedRoomTotal = Math.round(computedRoomTotal * 100) / 100;

  return {
    variance: Math.round((totalBillAmount - computedRoomTotal) * 100) / 100,
    totalBillAmount,
    computedRoomTotal,
  };
}

/**
 * The office cannot finalize a bill whose readings do not add up.
 *
 * The bill is refused, never altered: the numbers stay as they were read.
 * The message names the numbers that disagree so the office can fix the
 * readings or write down the reason.
 */
function formatVarianceAmount(amount: number, regional?: IRegionalProfile): string {
  if (!regional || regional.currency === 'INR') {
    const locale = regional?.locale ?? 'en-IN';
    return `Rs ${amount.toLocaleString(locale)}`;
  }
  return formatMoney(amount, regional);
}

function billVarianceUnresolvedError(
  numbers: {
    variance: number;
    totalBillAmount: number;
    computedRoomTotal: number;
  },
  regional?: IRegionalProfile,
): AppError {
  const message =
    `This bill's readings do not add up: the utility total is ${formatVarianceAmount(numbers.totalBillAmount, regional)}, ` +
    `the room readings add up to ${formatVarianceAmount(numbers.computedRoomTotal, regional)}, ` +
    `a difference of ${formatVarianceAmount(Math.abs(numbers.variance), regional)}. ` +
    `Correct the readings or write the reason in the variance reason before finalizing.`;
  return new AppError(message, 400, 'BILL_VARIANCE_UNRESOLVED', {
    variance: numbers.variance,
    totalBillAmount: numbers.totalBillAmount,
    computedRoomTotal: numbers.computedRoomTotal,
  });
}

// ELEC-P1-2: server-side reconcile gate. Room-sum vs bill-total drift beyond
// this threshold is rejected at the API layer so direct API callers cannot
// bypass the FE hard block.
const RECONCILE_BLOCK_THRESHOLD = 10000;

function assertReconcile(
  totalBillAmount: number,
  roomEntries: Array<{ previousReading: number; currentReading: number; ratePerUnit: number }>,
  regional?: IRegionalProfile,
): void {
  const roomSum = roomEntries.reduce(
    (sum, e) =>
      sum + Math.max(0, (e.currentReading ?? 0) - (e.previousReading ?? 0)) * (e.ratePerUnit ?? 0),
    0,
  );
  const diff = Math.abs((totalBillAmount ?? 0) - roomSum);
  if (diff > RECONCILE_BLOCK_THRESHOLD) {
    throw new ValidationError(
      `Room amounts (${formatMoney(roomSum, regional)}) and total bill (${formatMoney(totalBillAmount ?? 0, regional)}) differ by ${formatMoney(diff, regional)}. Fix the readings or total before saving.`,
    );
  }
}

// ── Distribution skip reporting ──────────────────────────
// A share that was not charged is a decision the office has to see, and the
// resident whose share was left out must not go on believing they owe it.

/** One invoice the distribution left alone, with the reason why. */
type DistributionSkip = {
  invoiceId: string;
  invoiceNumber: string;
  tenantId: string;
  roomNumber: string;
  code: 'INVOICE_CANCELLED' | 'ALREADY_PAID_WITH_ELECTRICITY';
  reason: string;
};

const BATCH_CHUNK_SIZE = MAX_SETTLEMENT_IDS;

function chunkArray<T>(items: T[], size: number = BATCH_CHUNK_SIZE): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Builds the operator notification payload listing which invoices the
 * distribution left alone and why.
 */
function buildSkippedSharesOperatorNotification(
  operatorId: string,
  month: string,
  billId: string,
  skipped: DistributionSkip[],
): CreateNotificationOptions | null {
  if (skipped.length === 0) return null;
  // The body has a length limit, so the office gets the first skips in full
  // and the count of the rest. The response carries every one of them.
  const MAX_LISTED_SKIPS = 20;
  const lines: string[] = [];
  for (const skip of skipped.slice(0, MAX_LISTED_SKIPS)) {
    const where = skip.roomNumber ? ` (room ${skip.roomNumber})` : '';
    lines.push(`- ${skip.invoiceNumber || skip.invoiceId}${where}: ${skip.reason}`);
  }
  if (skipped.length > MAX_LISTED_SKIPS) {
    lines.push(`- and ${skipped.length - MAX_LISTED_SKIPS} more`);
  }
  return {
    targetType: 'individual',
    targetIds: [operatorId],
    title: 'Electricity distribution left charges out',
    body:
      `The electricity bill for ${formatHumanMonth(month)} was distributed, but ${skipped.length} invoice(s) ` +
      `did not receive a charge:\n${lines.join('\n')}`,
    type: 'electricity_bill',
    data: { month, billId, skippedCount: String(skipped.length) },
    sendPush: true,
  };
}

/**
 * Builds the resident notification payload telling the resident that their
 * share was not charged, so nobody is left believing they owe a charge that
 * was never added to their invoice.
 */
function buildSkippedShareResidentNotification(
  userId: unknown,
  payload: {
    month: string;
    billId: string;
    invoiceNumber: string;
    roomNumber: string;
    reason: string;
  },
): CreateNotificationOptions | null {
  const userIdStr = String(userId ?? '');
  if (!userIdStr) {
    logger.warn(
      { billId: payload.billId },
      'Skipped electricity share notification skipped: tenant has no user',
    );
    return null;
  }
  const { month, billId, invoiceNumber, roomNumber, reason } = payload;
  return {
    targetType: 'individual',
    targetIds: [userIdStr],
    title: `Electricity bill for ${formatHumanMonth(month)}`,
    body:
      `Your electricity charge for ${formatHumanMonth(month)} was not added to your invoice ` +
      `${invoiceNumber}${roomNumber ? ` (room ${roomNumber})` : ''} ` +
      `because ${reason}. You do not owe an electricity charge for ${formatHumanMonth(month)}.`,
    type: 'electricity_bill',
    data: { month, billId, invoiceNumber },
    sendPush: true,
  };
}

// ── Cast helpers ────────────────────────────────────────
type CountFn = (filter: Record<string, unknown>) => Promise<number>;
const billCountDocs = ElectricityBill.countDocuments.bind(ElectricityBill) as unknown as CountFn;

const electricity = new Hono();

// ── Schemas ─────────────────────────────────────────────

const roomReadingSchema = z.strictObject({
  roomId: z.string().min(1, 'Room ID is required'),
  previousReading: z.number().min(0, 'Previous reading cannot be negative'),
  currentReading: z.number().min(0, 'Current reading cannot be negative'),
  ratePerUnit: z.number().min(0, 'Rate per unit cannot be negative'),
});

const createBillSchema = z.strictObject({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM format'),
  totalBillAmount: z.number().min(0, 'Total bill amount cannot be negative'),
  billImageUrl: z.url().optional(),
  varianceReason: z.string().trim().max(500).optional(),
  roomEntries: z.array(roomReadingSchema).min(1, 'At least one room entry is required'),
  notes: z.string().max(500).optional(),
});

const updateBillSchema = createBillSchema.partial();

// Bill image status payload (embedded in bill JSON)
interface BillImageInfo {
  billImageUrl?: string | null;
  billImagePublicId?: string | null;
  previousBillImages?: Array<{
    url: string;
    publicId?: string | null;
    archivedAt: Date;
    archiveReason: string;
  }>;
}

function billImagePayload(bill: {
  billImageUrl?: string | null;
  billImagePublicId?: string | null;
  previousBillImages?: BillImageInfo['previousBillImages'];
}): BillImageInfo {
  return {
    billImageUrl: bill.billImageUrl ?? null,
    billImagePublicId: bill.billImagePublicId ?? null,
    previousBillImages: bill.previousBillImages ?? [],
  };
}

const ELECTRICITY_STATUS_KEYS = ['draft', 'finalized', 'distributed', 'voided'] as const;

export function buildElectricityFilter(c: Context): {
  filter: Record<string, unknown>;
  baseFilter: Record<string, unknown>;
  empty?: boolean;
} {
  const month = c.req.query('month');
  const status = c.req.query('status');

  const baseFilter: Record<string, unknown> = { archivedAt: null };
  if (month) baseFilter.month = month;

  const filter: Record<string, unknown> = status ? { ...baseFilter, status } : { ...baseFilter };

  return { filter, baseFilter };
}

// ── GET /electricity ────────────────────────────────────
electricity.get('/', authGuard, adminOnly, async (c) => {
  const { page, limit, sort, order, skip } = parsePagination(c);
  const { filter, baseFilter } = buildElectricityFilter(c);
  const includes = parseIncludeSet(c.req.query('include'));
  const includeLinkedInvoices = includes.has('linkedInvoices');
  const includeStatusCounts = includes.has('statusCounts');

  const [data, total, statusCounts] = await Promise.all([
    ElectricityBill.find(safeFilter(filter))
      .sort({ [sort]: order === 'asc' ? 1 : -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'roomEntries.roomId',
        select: 'roomNumber sharingType floorId',
        populate: { path: 'floorId', select: 'label floorNumber' },
      })
      .lean() as unknown,
    billCountDocs(safeFilter(filter)),
    includeStatusCounts
      ? aggregateStatusCounts(
          ElectricityBill as unknown as AggregateModel,
          baseFilter,
          'status',
          ELECTRICITY_STATUS_KEYS,
        )
      : Promise.resolve(undefined),
  ]);

  const meta = {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    ...(statusCounts ? { statusCounts } : {}),
  };

  const projected = await projectElectricityBillsForCaller(c.get('user'), data as unknown[]);

  if (includeLinkedInvoices && projected.length > 0) {
    const distributedBills = projected.filter((bill) => bill.status === 'distributed');
    const distributedBillObjIds = distributedBills
      .map((bill) => String(bill._id ?? ''))
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    const roomNumberById = new Map<string, string>();
    for (const bill of distributedBills) {
      const entries = (bill.roomEntries as Array<Record<string, unknown>> | undefined) ?? [];
      for (const entry of entries) {
        const room = entry.roomId;
        if (room && typeof room === 'object' && '_id' in room) {
          const r = room as { _id?: unknown; roomNumber?: string };
          if (r._id && r.roomNumber) {
            roomNumberById.set(String(r._id), r.roomNumber);
          }
        }
      }
    }

    const linkedByBillId = new Map<string, Array<Record<string, unknown>>>();
    if (distributedBillObjIds.length > 0) {
      const invoices = (await Invoice.find(
        safeFilter({ electricityBillId: { $in: distributedBillObjIds } }),
      )
        .select(
          '_id invoiceNumber tenantId electricityBillId electricityAmount totalAmount status dueDate',
        )
        .lean()) as unknown as Array<Record<string, unknown>>;

      const tenantIds = Array.from(
        new Set(invoices.map((inv) => String(inv.tenantId ?? '')).filter(Boolean)),
      );
      const tenantMap = new Map<string, Record<string, unknown>>();
      if (tenantIds.length > 0) {
        const tenants = (await Tenant.find(safeFilter({ _id: { $in: tenantIds } }))
          .select('_id userId roomId')
          .populate('userId', 'name phone')
          .lean()) as unknown as Array<Record<string, unknown>>;
        for (const t of tenants) {
          tenantMap.set(String(t._id), t);
        }
      }

      for (const inv of invoices) {
        const billId = String(inv.electricityBillId ?? '');
        if (!billId) continue;
        const t = tenantMap.get(String(inv.tenantId));
        const user = t?.userId as { name?: string; phone?: string } | undefined;
        const tenantRoomId = t?.roomId ? String(t.roomId) : '';
        const item = {
          _id: String(inv._id),
          invoiceNumber: inv.invoiceNumber,
          tenantId: String(inv.tenantId),
          tenantName: user?.name ?? 'Unknown',
          tenantPhone: user?.phone ?? '',
          roomNumber: roomNumberById.get(tenantRoomId) ?? '',
          electricityAmount: inv.electricityAmount ?? 0,
          totalAmount: inv.totalAmount ?? 0,
          status: inv.status,
          dueDate: inv.dueDate ? new Date(inv.dueDate as string | Date).toISOString() : undefined,
        };
        const list = linkedByBillId.get(billId);
        if (list) list.push(item);
        else linkedByBillId.set(billId, [item]);
      }
    }

    const enriched = projected.map((bill) =>
      bill.status === 'distributed'
        ? { ...bill, linkedInvoices: linkedByBillId.get(String(bill._id)) ?? [] }
        : bill,
    );

    return c.json({
      success: true,
      data: enriched,
      meta,
    });
  }

  return c.json({
    success: true,
    data: projected,
    meta,
  });
});

// -- GET /electricity/my ----------------------------------
// Returns room submeter readings and calculation for the authenticated
// tenant, or for a guardian's ward room (parity with invoices/payments).
electricity.get('/my', authGuard, requireGuardianPortal(), async (c) => {
  const authUser = c.get('user');
  const month = c.req.query('month');

  let tenant: Record<string, unknown> | null = null;
  if (authUser.role === 'tenant') {
    tenant = (await Tenant.findOne(safeFilter({ userId: authUser.sub, isActive: true }))
      .populate('roomId', 'roomNumber sharingType')
      .lean()) as unknown as Record<string, unknown> | null;
  } else if (authUser.role === 'guardian') {
    const { Guardian } = await import('../models/guardian.js');
    const ward = await Guardian.findOne(
      safeFilter({ userId: authUser.sub, isActive: true }),
    ).lean();
    const wardTenantId = (ward as unknown as Record<string, unknown> | null)?.tenantId;
    if (wardTenantId) {
      tenant = (await Tenant.findById(wardTenantId)
        .populate('roomId', 'roomNumber sharingType')
        .lean()) as unknown as Record<string, unknown> | null;
    }
  } else {
    return c.json(
      {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only tenants or guardians can view readings.' },
      },
      403,
    );
  }

  if (!tenant) {
    return notFound(c, 'Tenant profile');
  }

  const roomId = tenant.roomId
    ? typeof tenant.roomId === 'object' && '_id' in tenant.roomId
      ? String(tenant.roomId._id)
      : String(tenant.roomId)
    : null;

  if (!roomId) {
    return c.json({
      success: true,
      data: {
        roomNumber: null,
        readings: [],
      },
    });
  }

  const billFilter: Record<string, unknown> = {
    status: { $in: ['finalized', 'distributed'] },
  };
  if (month) billFilter.month = month;

  const bills = await ElectricityBill.find(safeFilter(billFilter))
    .sort({ month: -1 })
    .limit(month ? 1 : 12)
    .lean();

  const roomObjId = new mongoose.Types.ObjectId(roomId);
  const tenantRoom = tenant.roomId as { roomNumber?: unknown } | null | undefined;
  const roomNumber =
    typeof tenantRoom === 'object' && tenantRoom !== null && 'roomNumber' in tenantRoom
      ? String(tenantRoom.roomNumber ?? '')
      : '';

  const readings = [];
  for (const bill of bills) {
    const projected = await projectElectricityBillForCaller(authUser, bill);
    const projectedEntries = (projected?.roomEntries as typeof bill.roomEntries | undefined) ?? [];
    const entry = projectedEntries.find((e) => String(e.roomId) === roomId);
    if (entry) {
      const [year, monthNum] = String(bill.month).split('-').map(Number);
      const lastDayOfMonth = new Date(year!, monthNum!, 0).getDate();
      const monthEnd = new Date(`${bill.month}-${String(lastDayOfMonth).padStart(2, '0')}`);
      const monthStart = new Date(`${bill.month}-01`);

      const occupants = await Tenant.countDocuments(
        safeFilter({
          roomId: roomObjId,
          isActive: true,
          moveInDate: { $lte: monthEnd },
          $or: [{ moveOutDate: { $gte: monthStart } }, { moveOutDate: null }],
        }),
      );

      const occupantCount = occupants > 0 ? occupants : 1;
      const tenantShare = Math.round(((entry.amount ?? 0) / occupantCount) * 100) / 100;

      readings.push({
        month: bill.month,
        status: bill.status,
        previousReading: entry.previousReading,
        currentReading: entry.currentReading,
        unitsConsumed: entry.unitsConsumed,
        ratePerUnit: entry.ratePerUnit,
        roomTotalAmount: entry.amount,
        occupantCount,
        tenantShare,
        billImageUrl: bill.billImageUrl ?? null,
        computedRoomTotal: bill.computedRoomTotal ?? null,
        variance: bill.variance ?? null,
        varianceReason: bill.varianceReason ?? null,
      });
    }
  }

  return c.json({
    success: true,
    data: {
      roomNumber,
      readings,
    },
  });
});

// ── GET /electricity/share ──────────────────────────────
// Allows admin (e.g. invoice builder) to look up the electricity share
// for a tenant in a given month.
electricity.get('/share', authGuard, adminOnly, async (c) => {
  const tenantId = c.req.query('tenantId');
  const month = c.req.query('month');
  if (!tenantId || !month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return badRequest(c, 'tenantId and month (YYYY-MM) are required');
  }

  const parsedTenantId = parseId(tenantId);
  if (!parsedTenantId) return badRequest(c, 'Invalid tenantId');

  const tenant = (await Tenant.findById(parsedTenantId)
    .populate('roomId', 'roomNumber sharingType')
    .lean()) as unknown as Record<string, unknown> | null;

  if (!tenant) return notFound(c, 'Tenant');

  const room = tenant.roomId as Record<string, unknown> | null;
  const roomId = room?._id ? String(room._id) : null;
  if (!roomId) {
    return c.json({ success: true, data: null });
  }

  const bill = (await ElectricityBill.findOne(
    safeFilter({ month, status: { $in: ['finalized', 'distributed'] } }),
  ).lean()) as Record<string, unknown> | null;

  if (!bill) {
    return c.json({ success: true, data: null });
  }

  const roomEntries = (bill.roomEntries as Array<Record<string, unknown>>) ?? [];
  const entry = roomEntries.find((e) => {
    const rId =
      typeof e.roomId === 'object' && e.roomId !== null && '_id' in e.roomId
        ? String((e.roomId as { _id: unknown })._id)
        : String(e.roomId ?? '');
    return rId === roomId;
  });

  if (!entry) {
    return c.json({ success: true, data: null });
  }

  const [year, monthNum] = String(bill.month).split('-').map(Number);
  const lastDayOfMonth = new Date(year!, monthNum!, 0).getDate();
  const monthEnd = new Date(`${bill.month}-${String(lastDayOfMonth).padStart(2, '0')}`);
  const monthStart = new Date(`${bill.month}-01`);

  const occupants = await Tenant.countDocuments(
    safeFilter({
      roomId: new mongoose.Types.ObjectId(roomId),
      isActive: true,
      moveInDate: { $lte: monthEnd },
      $or: [{ moveOutDate: { $gte: monthStart } }, { moveOutDate: null }],
    }),
  );

  const occupantCount = occupants > 0 ? occupants : 1;
  const tenantShare = Math.round((((entry.amount as number) ?? 0) / occupantCount) * 100) / 100;
  const unitsConsumed =
    (entry.unitsConsumed as number) ??
    Math.max(0, ((entry.currentReading as number) ?? 0) - ((entry.previousReading as number) ?? 0));

  return c.json({
    success: true,
    data: {
      billId: String(bill._id),
      month: bill.month,
      status: bill.status,
      roomNumber: (room?.roomNumber as string) ?? '',
      previousReading: entry.previousReading,
      currentReading: entry.currentReading,
      unitsConsumed,
      ratePerUnit: entry.ratePerUnit,
      roomTotalAmount: entry.amount,
      occupantCount,
      tenantShare,
    },
  });
});

// ── GET /electricity/:id ────────────────────────────────
// Admins read any bill; tenants/guardians may read bills containing
// their own (or ward's) room entry.
electricity.get('/:id', authGuard, requireGuardianPortal(), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');

  const billRaw = await (ElectricityBill.findById(id)
    .populate({
      path: 'roomEntries.roomId',
      select: 'roomNumber sharingType floorId',
      populate: { path: 'floorId', select: 'label floorNumber' },
    })
    .lean() as unknown);

  if (!billRaw) return notFound(c, 'Electricity bill');

  const authUser = c.get('user');
  // G3: a draft bill is still a working copy. Only admins read drafts;
  // residents/guardians read finalized/distributed bills (as on /my).
  const billStatus = (billRaw as Record<string, unknown>).status;
  // G4: every non-admin denial here (draft bill, another room's bill) is
  // indistinguishable from a missing bill.
  if (authUser.role !== 'admin' && billStatus !== 'finalized' && billStatus !== 'distributed') {
    return notFound(c, 'Electricity bill');
  }
  const projectedBill = await projectElectricityBillForCaller(authUser, billRaw);
  if (!projectedBill) {
    return notFound(c, 'Electricity bill');
  }
  if (authUser.role !== 'admin') {
    return c.json({ success: true, data: projectedBill });
  }

  // Admin view: attach linkedInvoices for this bill's rooms and month
  let linkedInvoices: Array<Record<string, unknown>> = [];
  const bill = projectedBill;
  const roomEntries = (bill.roomEntries as Array<Record<string, unknown>>) ?? [];
  const roomIds = roomEntries
    .map((e) => {
      const r = e.roomId;
      return typeof r === 'object' && r !== null && '_id' in r
        ? String((r as { _id: unknown })._id)
        : String(r ?? '');
    })
    .filter((rId) => mongoose.Types.ObjectId.isValid(rId))
    .map((rId) => new mongoose.Types.ObjectId(rId));

  if (roomIds.length > 0 && bill.month) {
    const tenants = (await Tenant.find(safeFilter({ roomId: { $in: roomIds } }))
      .select('_id userId roomId')
      .populate('userId', 'name phone email')
      .populate('roomId', 'roomNumber')
      .lean()) as unknown as Array<Record<string, unknown>>;

    const tenantMap = new Map(tenants.map((t) => [String(t._id), t]));
    const tenantObjIds = tenants.map((t) => t._id);

    const invoices = (await Invoice.find(
      safeFilter({
        month: bill.month,
        tenantId: { $in: tenantObjIds },
        electricityBillId: new mongoose.Types.ObjectId(id),
      }),
    )
      .select('_id invoiceNumber tenantId electricityAmount totalAmount status dueDate')
      .lean()) as unknown as Array<Record<string, unknown>>;

    linkedInvoices = invoices.map((inv) => {
      const t = tenantMap.get(String(inv.tenantId)) as Record<string, unknown> | undefined;
      const user = t?.userId as { name?: string; phone?: string } | undefined;
      const room = t?.roomId as { roomNumber?: string } | undefined;
      return {
        _id: String(inv._id),
        invoiceNumber: inv.invoiceNumber,
        tenantId: String(inv.tenantId),
        tenantName: user?.name ?? 'Unknown',
        tenantPhone: user?.phone ?? '',
        roomNumber: room?.roomNumber ?? '',
        electricityAmount: inv.electricityAmount ?? 0,
        totalAmount: inv.totalAmount ?? 0,
        status: inv.status,
        dueDate: inv.dueDate ? new Date(inv.dueDate as string | Date).toISOString() : undefined,
      };
    });
  }

  return c.json({ success: true, data: { ...bill, linkedInvoices } });
});

// ── POST /electricity ───────────────────────────────────
electricity.post('/', authGuard, adminOnly, zValidator('json', createBillSchema), async (c) => {
  const body = c.req.valid('json');

  for (const entry of body.roomEntries) {
    if (entry.currentReading < entry.previousReading) {
      throw invalidReadingError();
    }
  }

  // ELEC-P1-2: server-side reconcile hard block (mirrors FE threshold)
  const regional = await getActiveRegionalProfile();
  assertReconcile(body.totalBillAmount, body.roomEntries, regional);

  try {
    // Create via document + save so pre-save derives units/amount
    // and the variance snapshot (computedRoomTotal, variance).
    const doc = new ElectricityBill({
      month: body.month,
      totalBillAmount: body.totalBillAmount,
      billImageUrl: body.billImageUrl,
      varianceReason: body.varianceReason ?? '',
      notes: body.notes ?? '',
      status: 'draft',
      roomEntries: body.roomEntries.map((e) => ({
        roomId: new mongoose.Types.ObjectId(e.roomId),
        previousReading: e.previousReading,
        currentReading: e.currentReading,
        ratePerUnit: e.ratePerUnit,
        unitsConsumed: 0,
        amount: 0,
      })),
    });
    await doc.save();

    const user = c.get('user');
    await writeAuditLog({
      userId: user.sub,
      action: 'create',
      resource: 'electricity',
      resourceId: String(doc._id),
      details: {
        month: body.month,
        totalBillAmount: body.totalBillAmount,
        computedRoomTotal: doc.computedRoomTotal,
        variance: doc.variance,
        roomCount: body.roomEntries.length,
      },
    });

    const populated = await ElectricityBill.findById(doc._id)
      .populate({
        path: 'roomEntries.roomId',
        select: 'roomNumber sharingType floorId',
        populate: { path: 'floorId', select: 'label floorNumber' },
      })
      .lean();
    return c.json(
      { success: true, data: await projectElectricityBillForCaller(c.get('user'), populated) },
      201,
    );
  } catch (err: unknown) {
    const code = (err as { code?: number }).code;
    if (code === 11000) {
      return c.json(
        {
          success: false,
          error: { code: 'DUPLICATE_BILL', message: 'A bill for this month already exists.' },
        },
        409,
      );
    }
    throw err;
  }
});

// ── PUT /electricity/:id ────────────────────────────────
// Must use document.save() so pre-save derives unitsConsumed/amount
electricity.put('/:id', authGuard, adminOnly, zValidator('json', updateBillSchema), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');

  const body = c.req.valid('json');
  const bill = await ElectricityBill.findById(id);
  if (!bill) return notFound(c, 'Electricity bill');

  if (bill.status === 'distributed' || bill.status === 'finalized') {
    throw billLockedError();
  }

  if (body.month !== undefined) bill.month = body.month;
  if (body.totalBillAmount !== undefined) bill.totalBillAmount = body.totalBillAmount;
  if (body.billImageUrl !== undefined) bill.billImageUrl = body.billImageUrl;
  if (body.varianceReason !== undefined) bill.varianceReason = body.varianceReason;
  if (body.notes !== undefined) bill.notes = body.notes;

  if (body.roomEntries !== undefined) {
    for (const entry of body.roomEntries) {
      if (entry.currentReading < entry.previousReading) {
        throw invalidReadingError();
      }
    }
    // ELEC-P1-2: reconcile gate for partial updates. Use the incoming entries
    // with the effective total (body or existing) so every persisted state passes.
    const regional = await getActiveRegionalProfile();
    const effectiveTotal = body.totalBillAmount ?? bill.totalBillAmount;
    assertReconcile(effectiveTotal, body.roomEntries, regional);
    bill.roomEntries = body.roomEntries.map((e) => ({
      roomId: new mongoose.Types.ObjectId(
        e.roomId,
      ) as unknown as (typeof bill.roomEntries)[0]['roomId'],
      previousReading: e.previousReading,
      currentReading: e.currentReading,
      ratePerUnit: e.ratePerUnit,
      unitsConsumed: 0,
      amount: 0,
    }));
    bill.markModified('roomEntries');
  } else if (body.totalBillAmount !== undefined) {
    // Total changed without new entries: re-validate against existing readings.
    const regional = await getActiveRegionalProfile();
    assertReconcile(
      body.totalBillAmount,
      bill.roomEntries.map((e) => ({
        previousReading: e.previousReading,
        currentReading: e.currentReading,
        ratePerUnit: e.ratePerUnit,
      })),
      regional,
    );
  }

  await bill.save();

  const user = c.get('user');
  await writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'electricity',
    resourceId: id,
    details: {
      month: bill.month,
      totalBillAmount: bill.totalBillAmount,
      computedRoomTotal: bill.computedRoomTotal,
      variance: bill.variance,
      roomCount: bill.roomEntries.length,
    },
  });

  const populated = await ElectricityBill.findById(id)
    .populate({
      path: 'roomEntries.roomId',
      select: 'roomNumber sharingType floorId',
      populate: { path: 'floorId', select: 'label floorNumber' },
    })
    .lean();

  return c.json({
    success: true,
    data: await projectElectricityBillForCaller(c.get('user'), populated),
  });
});

// ── POST /electricity/:id/finalize ──────────────────────
electricity.post('/:id/finalize', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');

  const existing = await ElectricityBill.findById(id).lean();
  if (!existing) return notFound(c, 'Electricity bill');

  const currentStatus = String((existing as { status?: string }).status ?? 'draft');
  if (currentStatus !== 'draft') {
    throw invalidBillStatusError(currentStatus);
  }

  // A bill whose readings do not add up cannot be finalized, unless the office
  // wrote down why they do not. This is the rule the admin screen applies;
  // the server applies it too so the two never disagree. The bill is refused,
  // never altered.
  const varianceNumbers = billVarianceNumbers(existing as unknown as Record<string, unknown>);
  const rawVarianceReason = (existing as { varianceReason?: string }).varianceReason ?? '';
  const varianceReason = rawVarianceReason.trim();
  if (Math.abs(varianceNumbers.variance) > VARIANCE_TOLERANCE && varianceReason === '') {
    const regional = await getActiveRegionalProfile();
    throw billVarianceUnresolvedError(varianceNumbers, regional);
  }

  // Atomic finalize: the status guard lives in the update filter itself so two
  // concurrent finalize calls cannot both pass the read-then-act check.
  const billRaw = await (ElectricityBill.findOneAndUpdate(
    { _id: id, status: 'draft' },
    { status: 'finalized' },
    { returnDocument: 'after' },
  )
    .populate('roomEntries.roomId', 'roomNumber sharingType')
    .lean() as unknown);

  if (!billRaw) {
    // Lost the race or status changed between read and write
    throw invalidBillStatusError(currentStatus);
  }

  const user = c.get('user');
  await writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'electricity',
    resourceId: id,
    details: {
      status: 'finalized',
      month: String((existing as { month?: string }).month ?? ''),
      totalBillAmount: (existing as { totalBillAmount?: number }).totalBillAmount,
      computedRoomTotal: (existing as { computedRoomTotal?: number }).computedRoomTotal,
      variance: (existing as { variance?: number }).variance,
    },
  });

  logger.info({ billId: id }, 'Electricity bill finalized');

  return c.json({
    success: true,
    data: await projectElectricityBillForCaller(c.get('user'), billRaw),
  });
});

// ── POST /electricity/:id/distribute ────────────────────
// Attaches per-tenant electricity share to existing monthly invoices when present;
// otherwise generates a new invoice. Also re-syncs open pending payments.
electricity.post('/:id/distribute', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');

  // Atomic distribute claim: flip finalized -> distributed upfront so a second
  // concurrent distribute cannot double-charge invoices. Only fall back to a
  // read when the claim misses so the happy path uses 1 round trip instead of 2.
  const claimRaw = await (ElectricityBill.findOneAndUpdate(
    { _id: id, status: 'finalized' },
    { status: 'distributed' },
  ).lean() as unknown);

  if (!claimRaw) {
    const existingBill = await (ElectricityBill.findById(id)
      .select('_id status')
      .lean() as unknown);
    if (!existingBill) return notFound(c, 'Electricity bill');
    throw billNotFinalizedError();
  }

  const bill = claimRaw as Record<string, unknown>;
  const roomEntries = (bill.roomEntries as Array<Record<string, unknown>>) ?? [];
  const month = bill.month as string;
  const billObjectId = new mongoose.Types.ObjectId(id);
  const regional = await getActiveRegionalProfile();
  const humanMonth = formatHumanMonth(month, regional);
  const elecLabel = `Electricity Charges — ${month}`;
  let distributed = 0;
  let created = 0;
  let updated = 0;
  let errors = 0;
  // Every invoice the distribution left alone, with the reason. A share that
  // was not charged is a decision the office has to see, not a silent gap.
  const skipped: DistributionSkip[] = [];
  const pendingNotifications: CreateNotificationOptions[] = [];

  // Parse room entries and deduplicate valid room IDs upfront.
  const parsedEntries: Array<{ roomId: string; amount: number }> = [];
  const uniqueRoomIdSet = new Set<string>();
  for (const entry of roomEntries) {
    const roomIdRaw = entry.roomId;
    const roomId =
      typeof roomIdRaw === 'object' && roomIdRaw !== null && '_id' in (roomIdRaw as object)
        ? String((roomIdRaw as { _id: unknown })._id)
        : String(roomIdRaw ?? '');

    if (!roomId || !mongoose.Types.ObjectId.isValid(roomId)) {
      errors++;
      continue;
    }

    parsedEntries.push({ roomId, amount: (entry.amount as number) ?? 0 });
    uniqueRoomIdSet.add(roomId);
  }

  const validRoomOids = Array.from(uniqueRoomIdSet).map((rid) => new mongoose.Types.ObjectId(rid));

  // ELEC-P1-1: use same date-windowed room occupants as calculateElectricityShare
  // (not merely isActive today) so distribute and invoice generate stay aligned.
  const [year, monthNum] = String(month).split('-').map(Number);
  const lastDayOfMonth = new Date(year!, monthNum!, 0).getDate();
  const monthEnd = new Date(`${month}-${String(lastDayOfMonth).padStart(2, '0')}`);
  const monthStart = new Date(`${month}-01`);

  // Batch prefetch 1: all valid rooms in one chunked query.
  const roomById = new Map<string, Record<string, unknown>>();
  for (const oidChunk of chunkArray(validRoomOids)) {
    const rooms = (await Room.find({ _id: { $in: oidChunk } })
      .select('roomNumber sharingType')
      .lean()) as unknown as Array<Record<string, unknown>>;
    for (const roomDoc of rooms) {
      roomById.set(String(roomDoc._id ?? ''), roomDoc);
    }
  }

  // Batch prefetch 2: all date-windowed active tenants across those rooms.
  const tenantsByRoom = new Map<string, Array<Record<string, unknown>>>();
  const allTenantOids: mongoose.Types.ObjectId[] = [];
  const seenTenantIds = new Set<string>();
  for (const oidChunk of chunkArray(validRoomOids)) {
    const tenants = (await Tenant.find(
      safeFilter({
        roomId: { $in: oidChunk },
        isActive: true,
        moveInDate: { $lte: monthEnd },
        $or: [{ moveOutDate: { $gte: monthStart } }, { moveOutDate: null }],
      }),
    ).lean()) as unknown as Array<Record<string, unknown>>;
    for (const tenantDoc of tenants) {
      const rKey = String(tenantDoc.roomId ?? '');
      const list = tenantsByRoom.get(rKey);
      if (list) {
        list.push(tenantDoc);
      } else {
        tenantsByRoom.set(rKey, [tenantDoc]);
      }
      const tId = String(tenantDoc._id ?? '');
      if (tId && !seenTenantIds.has(tId)) {
        seenTenantIds.add(tId);
        allTenantOids.push(new mongoose.Types.ObjectId(tId));
      }
    }
  }

  // Batch prefetch 3: all existing invoices for those tenants and month.
  const invoiceByTenant = new Map<string, Record<string, unknown>>();
  for (const oidChunk of chunkArray(allTenantOids)) {
    const invoices = (await Invoice.find(
      safeFilter({
        tenantId: { $in: oidChunk },
        month,
      }),
    ).lean()) as unknown as Array<Record<string, unknown>>;
    for (const invDoc of invoices) {
      invoiceByTenant.set(String(invDoc.tenantId ?? ''), invDoc);
    }
  }

  interface ExistingInvoiceUpdateTask {
    existing: Record<string, unknown>;
    tenantDoc: Record<string, unknown>;
    tenantId: string;
    sharePerTenant: number;
  }

  const existingUpdateTasks: ExistingInvoiceUpdateTask[] = [];
  const newInvoiceInputs: BatchInvoiceInput[] = [];
  const newInvoiceShareByTenant = new Map<string, { userId: string; sharePerTenant: number }>();

  for (const entry of parsedEntries) {
    const roomDoc = roomById.get(entry.roomId);
    const roomNumber = String(roomDoc?.roomNumber ?? '');
    const tenants = tenantsByRoom.get(entry.roomId) ?? [];
    if (tenants.length === 0) continue;

    const shares = allocateExactShares(entry.amount, tenants.length);

    for (const [tenantIndex, tenantDoc] of tenants.entries()) {
      const sharePerTenant = shares[tenantIndex] ?? 0;
      const tenantId = String(tenantDoc._id ?? '');
      const existing = invoiceByTenant.get(tenantId);

      if (existing) {
        const existingLineItems =
          (existing.lineItems as Array<{ description: string; amount: number; type: string }>) ??
          [];
        const alreadyHasElec =
          ((existing.electricityAmount as number) ?? 0) > 0 ||
          existingLineItems.some((li) => li.type === 'electricity');
        const invoiceNumber = String(existing.invoiceNumber ?? '');

        if (existing.status === 'cancelled') {
          skipped.push({
            invoiceId: String(existing._id ?? ''),
            invoiceNumber,
            tenantId,
            roomNumber,
            code: 'INVOICE_CANCELLED',
            reason: 'the invoice was cancelled, so no electricity charge was added to it',
          });
          const skipNotice = buildSkippedShareResidentNotification(tenantDoc.userId, {
            month,
            billId: id,
            invoiceNumber,
            roomNumber,
            reason: 'that invoice was cancelled',
          });
          if (skipNotice) pendingNotifications.push(skipNotice);
          continue;
        }

        if (existing.status === 'paid' && alreadyHasElec) {
          skipped.push({
            invoiceId: String(existing._id ?? ''),
            invoiceNumber,
            tenantId,
            roomNumber,
            code: 'ALREADY_PAID_WITH_ELECTRICITY',
            reason: 'the invoice is already paid and already carries the electricity charge',
          });
          const skipNotice = buildSkippedShareResidentNotification(tenantDoc.userId, {
            month,
            billId: id,
            invoiceNumber,
            roomNumber,
            reason: 'that invoice is already paid and already carries the electricity charge',
          });
          if (skipNotice) pendingNotifications.push(skipNotice);
          continue;
        }

        existingUpdateTasks.push({ existing, tenantDoc, tenantId, sharePerTenant });
      } else {
        newInvoiceInputs.push({
          tenant: tenantDoc,
          room: roomDoc,
          electricityShare: sharePerTenant,
          electricityBillId: id,
        });
        newInvoiceShareByTenant.set(tenantId, {
          userId: tenantDoc.userId ? String(tenantDoc.userId) : '',
          sharePerTenant,
        });
      }
    }
  }

  // Batch prefetch 4: all non-cancelled payment rows for existing invoices to update.
  const existingInvoiceIds = existingUpdateTasks.map((t) => String(t.existing._id ?? ''));
  const paymentsByInvoice =
    existingInvoiceIds.length > 0
      ? await fetchNonCancelledPaymentsByInvoices(existingInvoiceIds)
      : new Map<string, Array<Record<string, unknown>>>();

  // Compute all existing-invoice and payment mutations in memory.
  const now = new Date();
  const invoiceBulkOps: Array<Record<string, unknown>> = [];
  const paymentBulkOps: Array<Record<string, unknown>> = [];
  const updatedNotifications: CreateNotificationOptions[] = [];

  for (const task of existingUpdateTasks) {
    const { existing, tenantDoc, sharePerTenant } = task;
    const invIdStr = String(existing._id ?? '');
    const rentAmount = (existing.rentAmount as number) ?? 0;
    const otherCharges = (existing.otherCharges as number) ?? 0;
    const totalAmount = rentAmount + sharePerTenant + otherCharges;

    const existingLineItems =
      (existing.lineItems as Array<{ description: string; amount: number; type: string }>) ?? [];
    const items = existingLineItems.filter((li) => li.type !== 'electricity');
    if (sharePerTenant > 0) {
      items.push({ description: elecLabel, amount: sharePerTenant, type: 'electricity' });
    }

    const activePayments = [...(paymentsByInvoice.get(invoiceKey(invIdStr)) ?? [])];
    const paidSum = activePayments
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + ((p.amount as number) ?? 0), 0);
    const settlement = settleInvoiceMoney(totalAmount, paidSum);
    const residual = settlement.balance ?? totalAmount;

    const paymentUpdatesById = new Map<string, Record<string, unknown>>();
    const simulatedPayments = activePayments.map((p) => ({ ...p }));

    if (residual > 0.01) {
      const openPending = findEarliestOpenPayment(simulatedPayments);
      if (openPending && openPending._id) {
        const openIdStr = String(openPending._id);
        const targetDueDate = (existing.dueDate as Date | null | undefined) ?? now;
        openPending.amount = residual;
        openPending.month = existing.month;
        openPending.dueDate = targetDueDate;
        paymentUpdatesById.set(openIdStr, {
          amount: residual,
          month: existing.month,
          dueDate: targetDueDate,
        });
      } else {
        // Open residual pending for unpaid/partial invoices, or when paid
        // invoice total grew after electricity was added.
        paymentBulkOps.push({
          insertOne: {
            document: {
              tenantId: existing.tenantId,
              invoiceId: existing._id,
              amount: residual,
              // F1-24: type from the invoice split, like generation does.
              type: invoicePaymentType({
                rentAmount: existing.rentAmount as number | undefined,
                electricityAmount:
                  ((existing.electricityAmount as number | undefined) ?? 0) + sharePerTenant,
                otherCharges: existing.otherCharges as number | undefined,
              }),
              method: 'upi',
              status: 'pending',
              month,
              dueDate: (existing.dueDate as Date | null | undefined) ?? now,
            },
          },
        });
      }
    }

    const sync = computeInvoicePaymentSync({
      totalAmount,
      currentStatus: existing.status as string | undefined,
      dueDate: existing.dueDate as Date | string | null | undefined,
      payments: simulatedPayments,
    });

    for (const { paymentId, reason } of sync.paymentIdsToCancel) {
      paymentUpdatesById.set(paymentId, { status: 'cancelled' });
      logger.info(
        { paymentId, invoiceId: invIdStr, reason },
        'Cancelled excess pending payment row',
      );
    }

    for (const [paymentId, $set] of paymentUpdatesById) {
      paymentBulkOps.push({
        updateOne: {
          filter: { _id: new mongoose.Types.ObjectId(paymentId) },
          update: { $set },
        },
      });
    }

    invoiceBulkOps.push({
      updateOne: {
        filter: { _id: existing._id },
        update: {
          $set: {
            electricityAmount: sharePerTenant,
            electricityBillId: billObjectId,
            lineItems: items,
            totalAmount,
            status: sync.nextStatus,
            outstandingBalance: sync.outstandingBalance,
          },
        },
      },
    });

    if (tenantDoc.userId) {
      updatedNotifications.push({
        targetType: 'individual',
        targetIds: [String(tenantDoc.userId)],
        title: `Electricity bill for ${humanMonth}`,
        body: `Your electricity charge of ${formatMoney(sharePerTenant, regional)} for ${humanMonth} has been added to your monthly invoice.`,
        type: 'electricity_bill',
        data: { month, billId: id, amount: String(sharePerTenant) },
      });
    }
  }

  // Commit mutations: use Invoice.bulkWrite / Payment.bulkWrite for existing
  // invoices and Invoice.insertMany / Payment.insertMany for new-only batches
  // (or combine insertOne into bulkWrite when both exist to stay within O(1)
  // round trips).
  try {
    if (invoiceBulkOps.length > 0 && newInvoiceInputs.length > 0) {
      const preparedNew = await prepareBatchInvoiceDocuments(newInvoiceInputs, month, { regional });
      errors += preparedNew.errors;

      for (const doc of preparedNew.invoiceDocs) {
        invoiceBulkOps.push({ insertOne: { document: doc } });
      }
      for (const doc of preparedNew.paymentDocs) {
        paymentBulkOps.push({ insertOne: { document: doc } });
      }

      for (const chunk of chunkArray(invoiceBulkOps)) {
        await Invoice.bulkWrite(chunk as Parameters<typeof Invoice.bulkWrite>[0]);
      }
      for (const chunk of chunkArray(paymentBulkOps)) {
        await Payment.bulkWrite(chunk as Parameters<typeof Payment.bulkWrite>[0]);
      }

      updated = existingUpdateTasks.length;
      created = preparedNew.invoiceDocs.length;
      distributed = updated + created;

      pendingNotifications.push(...updatedNotifications, ...preparedNew.notifications);
      for (const tenantId of preparedNew.validTenantIds) {
        const shareInfo = newInvoiceShareByTenant.get(tenantId);
        if (shareInfo?.userId) {
          pendingNotifications.push({
            targetType: 'individual',
            targetIds: [shareInfo.userId],
            title: `Electricity bill for ${humanMonth}`,
            body: `Your electricity charge of ${formatMoney(shareInfo.sharePerTenant, regional)} for ${humanMonth} has been added to your monthly invoice.`,
            type: 'electricity_bill',
            data: { month, billId: id, amount: String(shareInfo.sharePerTenant) },
          });
        }
      }
    } else if (invoiceBulkOps.length > 0) {
      for (const chunk of chunkArray(invoiceBulkOps)) {
        await Invoice.bulkWrite(chunk as Parameters<typeof Invoice.bulkWrite>[0]);
      }
      for (const chunk of chunkArray(paymentBulkOps)) {
        await Payment.bulkWrite(chunk as Parameters<typeof Payment.bulkWrite>[0]);
      }

      updated = existingUpdateTasks.length;
      distributed = updated;
      pendingNotifications.push(...updatedNotifications);
    } else if (newInvoiceInputs.length > 0) {
      const batchResult = await generateInvoicesBatch(newInvoiceInputs, month, {
        deferNotifications: true,
        regional,
      });
      errors += batchResult.errors;
      created = batchResult.created;
      distributed = created;
      pendingNotifications.push(...batchResult.notifications);
      for (const tenantId of batchResult.validTenantIds) {
        const shareInfo = newInvoiceShareByTenant.get(tenantId);
        if (shareInfo?.userId) {
          pendingNotifications.push({
            targetType: 'individual',
            targetIds: [shareInfo.userId],
            title: `Electricity bill for ${humanMonth}`,
            body: `Your electricity charge of ${formatMoney(shareInfo.sharePerTenant, regional)} for ${humanMonth} has been added to your monthly invoice.`,
            type: 'electricity_bill',
            data: { month, billId: id, amount: String(shareInfo.sharePerTenant) },
          });
        }
      }
    }
  } catch (err) {
    logger.error({ err, billId: id, month }, 'Electricity distribute batch write failed');
    errors++;
  }

  // A money step that charged nobody is not complete. Roll the status back
  // and refuse the transition so the office can fix the occupants or invoices
  // and distribute again; never render zero movement as a finished charge.
  if (distributed === 0) {
    await ElectricityBill.findByIdAndUpdate(id, { status: 'finalized' });
    const refusingUser = c.get('user');
    const operatorSkipNotice = buildSkippedSharesOperatorNotification(
      refusingUser.sub,
      month,
      id,
      skipped,
    );
    if (operatorSkipNotice) pendingNotifications.push(operatorSkipNotice);
    if (pendingNotifications.length > 0) {
      try {
        await createNotificationsBatch(pendingNotifications);
      } catch (notifErr) {
        logger.error(
          { notifErr, billId: id, month },
          'Failed to dispatch skipped-share notifications',
        );
      }
    }
    await writeAuditLog({
      userId: refusingUser.sub,
      action: 'update',
      resource: 'electricity',
      resourceId: id,
      details: {
        status: 'distribution_refused',
        month,
        distributed,
        errors,
        skippedCount: skipped.length,
      },
    });
    return c.json(
      {
        success: false,
        error: {
          code: 'DISTRIBUTION_CHARGED_NOBODY',
          message:
            'No resident invoice received a share, so the bill was not distributed. Fix the room occupancy or the skipped invoices and distribute it again.',
          details: { skippedCount: skipped.length, skipped },
        },
      },
      409,
    );
  }

  // Roll the claim back when any tenant path failed so admins can retry.
  if (errors > 0) {
    await ElectricityBill.findByIdAndUpdate(id, { status: 'finalized' });
  }

  const user = c.get('user');

  // The office is told which invoices it left alone and why. A charge that
  // was not applied must never be a gap the office only finds in a report.
  const operatorSkipNotice = buildSkippedSharesOperatorNotification(user.sub, month, id, skipped);
  if (operatorSkipNotice) pendingNotifications.push(operatorSkipNotice);

  if (pendingNotifications.length > 0) {
    try {
      await createNotificationsBatch(pendingNotifications);
    } catch (notifErr) {
      logger.error({ notifErr, billId: id, month }, 'Electricity notification batch failed');
    }
  }

  await writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'electricity',
    resourceId: id,
    details: {
      status: errors === 0 ? 'distributed' : 'partially_distributed',
      month,
      distributed,
      created,
      updated,
      errors,
      skippedCount: skipped.length,
    },
  });

  logger.info(
    { billId: id, month, distributed, created, updated, errors, skipped: skipped.length },
    'Electricity bill distributed',
  );

  return c.json({
    success: true,
    data: {
      message:
        errors > 0
          ? `Distribution partial. ${distributed} tenant(s): ${updated} invoices updated, ${created} generated, ${errors} errors. Bill left as finalized.`
          : skipped.length > 0
            ? `Distribution complete. ${distributed} tenant(s): ${updated} invoices updated, ${created} generated, ${skipped.length} skipped. The skipped invoices and the reason are listed under skipped.`
            : `Distribution complete. ${distributed} tenant(s): ${updated} invoices updated, ${created} generated.`,
      distributed,
      created,
      updated,
      errors,
      skipped,
      skippedCount: skipped.length,
      month,
      fullyDistributed: errors === 0,
    },
  });
});

// ── POST /electricity/:id/image — multipart bill image upload ──
electricity.post('/:id/image', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');

  if (!isServiceAvailable('cloudinary')) {
    const { ServiceUnavailableError } = await import('../lib/errors.js');
    throw new ServiceUnavailableError(
      'Cloudinary',
      'Bill image uploads are not available because Cloudinary is not configured. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your environment variables.',
    );
  }

  const bill = await ElectricityBill.findById(id);
  if (!bill) return notFound(c, 'Electricity bill');

  try {
    const body = await c.req.parseBody();
    const file = body?.file as File | undefined;
    if (!file || !(file instanceof File)) {
      throw new ValidationError(
        'A file is required. Use multipart/form-data with field name "file".',
      );
    }

    const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    const MAX_SIZE = 5 * 1024 * 1024; // 5MB

    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new ValidationError('Invalid file type. Allowed: JPEG, PNG, WebP, PDF.');
    }
    if (file.size > MAX_SIZE) {
      throw new ValidationError('File size must be under 5MB.');
    }

    const uploadForm = new FormData();
    uploadForm.append('file', file);
    uploadForm.append('public_id', `electricity/${id}/bill_${Date.now()}`);
    uploadForm.append('folder', 'tenet_pg/electricity');

    const cloudName = env.CLOUDINARY_CLOUD_NAME;
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: 'POST',
      body: uploadForm,
      headers: {
        Authorization: `Basic ${btoa(`${env.CLOUDINARY_API_KEY}:${env.CLOUDINARY_API_SECRET}`)}`,
      },
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const errMsg =
        (errData as { error?: { message?: string } })?.error?.message ?? 'Upload failed';
      logger.error({ billId: id, cloudinaryError: errMsg }, 'Cloudinary bill image upload failed');
      throw new AppError(
        `Bill image upload failed: ${errMsg}`,
        502,
        'UPLOAD_FAILED',
        undefined,
        'The bill image upload could not be completed. Please try again.',
      );
    }

    const result = (await response.json()) as {
      secure_url: string;
      public_id: string;
    };

    const replacedPreviousImage = Boolean(bill.billImageUrl);
    if (bill.billImageUrl) {
      bill.previousBillImages = [
        ...(bill.previousBillImages ?? []),
        {
          url: bill.billImageUrl,
          publicId: bill.billImagePublicId ?? null,
          archivedAt: new Date(),
          archiveReason: 'Replaced by a new bill image',
        },
      ];
    }
    bill.billImageUrl = result.secure_url;
    bill.billImagePublicId = result.public_id;
    await bill.save();

    const user = c.get('user');
    await writeAuditLog({
      userId: user.sub,
      action: replacedPreviousImage ? 'archive' : 'update',
      resource: 'electricity',
      resourceId: id,
      details: {
        billImageUploaded: true,
        url: result.secure_url,
        previousImageArchived: replacedPreviousImage,
        reason: replacedPreviousImage ? 'Replaced by a new bill image' : undefined,
      },
    });

    logger.info({ billId: id, url: result.secure_url }, 'Electricity bill image uploaded');

    return c.json({
      success: true,
      data: {
        url: result.secure_url,
        ...billImagePayload(bill),
        message: 'Bill image uploaded successfully.',
      },
    });
  } catch (err: unknown) {
    if (err instanceof AppError) {
      throw err;
    }
    if (err instanceof ValidationError) {
      throw err;
    }
    logger.error({ err, billId: id }, 'Bill image upload failed');
    throw new AppError(
      err instanceof Error ? err.message : 'Bill image upload failed',
      502,
      'UPLOAD_FAILED',
      undefined,
      'The bill image upload could not be completed. Please try again.',
    );
  }
});

// ── POST /electricity/:id/void ──────────────────────────
// Void the bill without deleting it. Draft/finalized bills are closed. A
// distributed bill can be reversed only while no paid or partial invoice still
// carries its electricity charge; open charges are removed and open payment
// rows are re-synced to the new server balance. The bill remains as evidence.
electricity.post(
  '/:id/void',
  authGuard,
  adminOnly,
  zValidator('json', z.strictObject({ notes: z.string().max(500).optional() })),
  async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid bill ID');
    const body = c.req.valid('json');

    const bill = await ElectricityBill.findById(id);
    if (!bill) return notFound(c, 'Electricity bill');
    if (bill.status === 'voided') {
      return c.json(
        {
          success: false,
          error: {
            code: 'BILL_ALREADY_VOIDED',
            message: 'This electricity bill is already voided.',
          },
        },
        422,
      );
    }

    const month = String(bill.month ?? '');
    let reversedInvoices = 0;
    const residentNotifications: Array<{ userId: string; invoiceNumber: string }> = [];

    if (bill.status === 'distributed') {
      const invoices = (await Invoice.find(
        safeFilter({ month, electricityAmount: { $gt: 0 } }),
      ).lean()) as unknown as Array<Record<string, unknown>>;

      const hasSettled = invoices.some((inv) => inv.status === 'paid' || inv.status === 'partial');
      if (hasSettled) {
        return c.json(
          {
            success: false,
            error: {
              code: 'BILL_HAS_SETTLED_CHARGES',
              message:
                'This distributed electricity bill cannot be reversed because paid or partially paid invoices already carry its charge. Reverse those payments through the payment ledger first.',
            },
          },
          409,
        );
      }

      if (invoices.length > 0) {
        const uniqueTenantOids: mongoose.Types.ObjectId[] = [];
        const seenTenantIds = new Set<string>();
        const invoiceIds: string[] = [];

        for (const inv of invoices) {
          invoiceIds.push(String(inv._id ?? ''));
          const tId = String(inv.tenantId ?? '');
          if (tId && !seenTenantIds.has(tId) && mongoose.isValidObjectId(tId)) {
            seenTenantIds.add(tId);
            uniqueTenantOids.push(new mongoose.Types.ObjectId(tId));
          }
        }

        const tenantUserById = new Map<string, string>();
        for (const oidChunk of chunkArray(uniqueTenantOids)) {
          const tenants = (await Tenant.find({ _id: { $in: oidChunk } })
            .select('_id userId')
            .lean()) as unknown as Array<Record<string, unknown>>;
          for (const tenant of tenants) {
            if (tenant.userId) {
              tenantUserById.set(String(tenant._id ?? ''), String(tenant.userId));
            }
          }
        }

        const paymentsByInvoice = await fetchNonCancelledPaymentsByInvoices(invoiceIds);

        const invoiceBulkOps: Array<Record<string, unknown>> = [];
        const paymentBulkOps: Array<Record<string, unknown>> = [];

        for (const invoice of invoices) {
          const invIdStr = String(invoice._id ?? '');
          const rentAmount = (invoice.rentAmount as number) ?? 0;
          const otherCharges = (invoice.otherCharges as number) ?? 0;
          const newTotalAmount = rentAmount + otherCharges;
          const existingLineItems =
            (invoice.lineItems as Array<{ description: string; amount: number; type: string }>) ??
            [];
          const filteredLineItems = existingLineItems.filter((item) => item.type !== 'electricity');

          const nextPreSyncStatus =
            newTotalAmount <= 0.01 && invoice.status !== 'cancelled'
              ? 'cancelled'
              : String(invoice.status ?? 'sent');

          const activePayments = (paymentsByInvoice.get(invoiceKey(invIdStr)) ?? []).map((p) => ({
            ...p,
          }));
          const paymentUpdatesById = new Map<string, Record<string, unknown>>();

          for (const payment of activePayments) {
            const pStatus = String(payment.status ?? '');
            if (pStatus !== 'pending' && pStatus !== 'pending_verification') continue;
            const pIdStr = String(payment._id ?? '');
            if (!pIdStr) continue;
            if (newTotalAmount <= 0.01 || nextPreSyncStatus === 'cancelled') {
              payment.status = 'cancelled';
              paymentUpdatesById.set(pIdStr, { status: 'cancelled' });
            } else {
              payment.amount = newTotalAmount;
              paymentUpdatesById.set(pIdStr, { amount: newTotalAmount });
            }
          }

          const sync = computeInvoicePaymentSync({
            totalAmount: newTotalAmount,
            currentStatus: nextPreSyncStatus,
            dueDate: invoice.dueDate as Date | string | null | undefined,
            payments: activePayments,
          });

          for (const { paymentId, reason } of sync.paymentIdsToCancel) {
            paymentUpdatesById.set(paymentId, { status: 'cancelled' });
            logger.info(
              { paymentId, invoiceId: invIdStr, reason },
              'Cancelled excess pending payment row',
            );
          }

          for (const [paymentId, $set] of paymentUpdatesById) {
            paymentBulkOps.push({
              updateOne: {
                filter: { _id: new mongoose.Types.ObjectId(paymentId) },
                update: { $set },
              },
            });
          }

          invoiceBulkOps.push({
            updateOne: {
              filter: { _id: invoice._id },
              update: {
                $set: {
                  electricityAmount: 0,
                  lineItems: filteredLineItems,
                  totalAmount: newTotalAmount,
                  status: sync.nextStatus,
                  outstandingBalance: sync.outstandingBalance,
                },
              },
            },
          });

          reversedInvoices++;
          const userId = tenantUserById.get(String(invoice.tenantId ?? ''));
          if (userId) {
            residentNotifications.push({
              userId,
              invoiceNumber: String(invoice.invoiceNumber ?? ''),
            });
          }
        }

        for (const chunk of chunkArray(invoiceBulkOps)) {
          await Invoice.bulkWrite(chunk as Parameters<typeof Invoice.bulkWrite>[0]);
        }
        for (const chunk of chunkArray(paymentBulkOps)) {
          await Payment.bulkWrite(chunk as Parameters<typeof Payment.bulkWrite>[0]);
        }
      }
    }

    const note = body.notes?.trim();
    if (note) {
      const existing = bill.notes?.trim() ?? '';
      bill.notes = existing ? `${existing} | Void: ${note}` : `Void: ${note}`;
    }
    bill.status = 'voided';
    await bill.save();

    const user = c.get('user');
    await writeAuditLog({
      userId: user.sub,
      action: 'update',
      resource: 'electricity',
      resourceId: id,
      details: {
        voided: true,
        month,
        reversedInvoices,
        notes: body.notes,
      },
    });

    if (residentNotifications.length > 0) {
      getActiveRegionalProfile()
        .then((regional) => {
          const humanMonth = formatHumanMonth(month, regional);
          const reversalNotices: CreateNotificationOptions[] = residentNotifications.map(
            (notification) => ({
              targetType: 'individual',
              targetIds: [notification.userId],
              title: `Electricity charge reversed — ${humanMonth}`,
              body: `The electricity charge on invoice ${notification.invoiceNumber} for ${humanMonth} was reversed by the PG office. Check your invoice for the current balance.`,
              type: 'electricity_bill',
              data: { month, billId: id, invoiceNumber: notification.invoiceNumber },
            }),
          );
          return createNotificationsBatch(reversalNotices);
        })
        .catch((err) => {
          logger.error({ err, month, billId: id }, 'Electricity reversal notification failed');
        });
    }

    return c.json({
      success: true,
      data: {
        bill: await projectElectricityBillForCaller(user, bill),
        reversedInvoices,
        message:
          bill.status === 'voided'
            ? `Bill voided. ${reversedInvoices} invoice(s) had the electricity charge reversed; the bill record remains in the ledger.`
            : 'Bill voided; the bill record remains in the ledger.',
      },
    });
  },
);

// ── DELETE /electricity/:id/image — clear the bill image ──
electricity.delete('/:id/image', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');

  const bill = await ElectricityBill.findById(id);
  if (!bill) return notFound(c, 'Electricity bill');

  if (bill.billImageUrl) {
    bill.previousBillImages = [
      ...(bill.previousBillImages ?? []),
      {
        url: bill.billImageUrl,
        publicId: bill.billImagePublicId ?? null,
        archivedAt: new Date(),
        archiveReason: c.req.query('reason')?.trim().slice(0, 500) || 'Bill image link cleared',
      },
    ];
  }

  bill.billImageUrl = null;
  bill.billImagePublicId = null;
  await bill.save();

  const user = c.get('user');
  await writeAuditLog({
    userId: user.sub,
    action: 'archive',
    resource: 'electricity',
    resourceId: id,
    details: {
      billImageRemoved: true,
      billImageLinkCleared: true,
      reason: c.req.query('reason')?.trim().slice(0, 500) || 'Bill image link cleared',
    },
  });

  return c.json({ success: true, data: billImagePayload(bill) });
});

// ── DELETE /electricity/:id ─────────────────────────────
// Hard deletion is disabled for money records. Use POST /electricity/:id/void
// so the bill and its audit trail remain.
electricity.delete('/:id', authGuard, adminOnly, async (c) => {
  return c.json(
    {
      success: false,
      error: {
        code: 'HARD_DELETE_DISABLED',
        message:
          'Electricity bills cannot be deleted. Void the bill instead; the record and audit trail must remain.',
      },
    },
    410,
  );
});

export default electricity;

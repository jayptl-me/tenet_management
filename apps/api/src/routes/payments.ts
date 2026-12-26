import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import mongoose from 'mongoose';
import { authGuard } from '../middleware/auth.js';
import { adminOnly, requireScope, tenantOnly } from '../middleware/roles.js';
import { publishEvent } from '../lib/eventBus.js';
import {
  notFound,
  badRequest,
  parseId,
  parsePagination,
  safeFilter,
  buildSearchRegex,
} from '../lib/routeUtils.js';
import { SAFE_TENANT_POPULATE_SELECT } from '../lib/safe-tenant-populate.js';
import { requireGuardianPortal } from '../middleware/featureFlags.js';
import { guardianDuesLevel, guardianSharingHiddenBody } from '../lib/guardian-sharing.js';
import { stripPaymentInternals } from '../lib/payment-internals.js';
import { Payment } from '../models/payment.js';
import { Invoice } from '../models/invoice.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { User } from '../models/user.js';
import { Room } from '../models/room.js';
import { AppConfig } from '../models/appConfig.js';
import { generateTransactionRef, getPaymentInstructions } from '../lib/upi.js';
import { buildWhatsAppUrl, formatInvoiceShareText } from '../lib/whatsapp.js';
import { logger } from '../lib/logger.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { formatHumanMonth, formatMoney, formatMoneyINR } from '../lib/presentation.js';
import { getActiveRegionalProfile } from '../lib/regional.js';
import { invoicePaymentType } from '../lib/money.js';
import { ownImageUrlSchema } from '../lib/evidence-url.js';
import { uploadEvidenceImage } from '../services/storage.service.js';
import { classifyOverpay, isOverpay } from '../lib/offline-payment-guard.js';
import {
  updateInvoicePaymentStatus,
  findOpenInvoicePaymentRow,
  getInvoiceBalance,
  getInvoicePendingSubmissionAmount,
  getInvoiceSettlement,
  reconcileInvoicePayments,
  roundMoney,
} from '../services/payment-status.service.js';
import { getMonthInvoiceMoney } from '../services/monthly-invoice-money.service.js';
import { monthStringInTZ, monthKeysEndingInTZ, makeDateInTZ } from '../lib/dates.js';
import { createNotification } from '../services/notification.service.js';
import type { INotificationType } from '@pg/types';

/** Default due date: 5th of the invoice billing month. */
function dueDateForMonth(month: string): Date {
  return makeDateInTZ(`${month}-05`, '23:59:59') ?? new Date(`${month}-05T23:59:59+05:30`);
}

/**
 * U3 rows 8–10: payment detail/receipt/QR reads need the ward resident's
 * dues sharing at `full` (summary shows totals only, on the ward endpoint).
 * The portal-flag gate (U1) already ran before this point.
 */
async function guardianDuesIsFull(tenantId: unknown): Promise<boolean> {
  if (!tenantId) return false;
  const wardTenant = await Tenant.findById(String(tenantId))
    .select('privacy verificationProfile')
    .lean();
  return (
    !!wardTenant && guardianDuesLevel(wardTenant as unknown as Record<string, unknown>) === 'full'
  );
}

/** A UTR is a bank reference: logs get the masked last-4 form, never the full value. */
function maskUtrForLog(utr: string): string {
  return utr.length <= 4 ? '****' : `****${utr.slice(-4)}`;
}

/**
 * A draft invoice is invisible to residents (G6): an admin may record a
 * payment against one before it is issued, but a non-admin reading their
 * payments must not receive the embedded draft document. Strip the embed;
 * the payment row itself stays readable.
 */
function stripDraftInvoiceEmbed(role: string | undefined, payment: Record<string, unknown>): void {
  if (role === 'admin') return;
  const inv = payment.invoiceId;
  if (inv && typeof inv === 'object' && (inv as Record<string, unknown>).status === 'draft') {
    payment.invoiceId = null;
  }
}

function resolveInvoiceDueDate(invoice: Record<string, unknown>): Date {
  if (invoice.dueDate) {
    const d = new Date(invoice.dueDate as string | Date);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return dueDateForMonth(String(invoice.month ?? ''));
}

// ── Cast helpers (Mongoose 9) ───────────────────────────
type CreateFn = (doc: Record<string, unknown>) => Promise<unknown>;
type FindOneFn = (filter: Record<string, unknown>) => Promise<unknown>;
type CountFn = (filter: Record<string, unknown>) => Promise<number>;
type AggregateFn = (pipeline: unknown[]) => Promise<unknown[]>;

const paymentFindOne = Payment.findOne.bind(Payment) as unknown as FindOneFn;
const paymentCreate = Payment.create.bind(Payment) as unknown as CreateFn;
const paymentAggregate = Payment.aggregate.bind(Payment) as unknown as AggregateFn;
const paymentCountDocs = Payment.countDocuments.bind(Payment) as unknown as CountFn;
const invoiceFindOne = Invoice.findOne.bind(Invoice) as unknown as FindOneFn;
type UpdateOneFn = (
  filter: Record<string, unknown>,
  update: Record<string, unknown>,
) => Promise<unknown>;
type FindOneAndUpdateFn = (
  filter: Record<string, unknown>,
  update: Record<string, unknown>,
  opts?: Record<string, unknown>,
) => Promise<unknown>;
const invoiceUpdateOne = Invoice.updateOne.bind(Invoice) as unknown as UpdateOneFn;
const invoiceFindOneAndUpdate = Invoice.findOneAndUpdate.bind(
  Invoice,
) as unknown as FindOneAndUpdateFn;
const tenantFindOne = Tenant.findOne.bind(Tenant) as unknown as FindOneFn;

/** Longest idempotency key the payment model accepts. */
const MAX_IDEMPOTENCY_KEY_LENGTH = 100;

/**
 * True when a write was refused because a unique index already holds the
 * value.
 *
 * Two requests carrying the same idempotency key can race: both look the key
 * up before either one writes. The unique index refuses the second write, and
 * that refusal is the race being closed, not a failure.
 */
function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;
}

// ── Resident notifications ────────────────────────────────
// The resident waits on their own money: a UTR they submitted, an invoice they
// owe, a payment the office voided. Every money decision is pushed to the
// tenant's own user, resolved from the tenant record, never to an admin.
// A notification failure never blocks the money write.

/**
 * Sends one notification to the user who owns a tenant record.
 *
 * The recipient is resolved from the tenant, so a payment can never notify the
 * wrong person. Failures are logged, never thrown: the money write already
 * happened and must not be undone by a push that did not go out.
 */
async function notifyTenantOfPayment(
  tenantId: unknown,
  notification: {
    title: string;
    body: string;
    type: INotificationType;
    data?: Record<string, string>;
  },
): Promise<void> {
  const tenantIdStr = String(tenantId ?? '');
  try {
    if (!parseId(tenantIdStr)) {
      logger.warn({ tenantId: tenantIdStr }, 'Payment notification skipped: invalid tenant id');
      return;
    }
    const tenantRaw = await tenantFindOne(
      safeFilter({ _id: new mongoose.Types.ObjectId(tenantIdStr) }),
    );
    const tenant = tenantRaw as Record<string, unknown> | null;
    const userId = tenant?.userId;
    if (!tenant || !userId) {
      logger.warn({ tenantId: tenantIdStr }, 'Payment notification skipped: tenant has no user');
      return;
    }
    await createNotification({
      targetType: 'individual',
      targetIds: [String(userId)],
      title: notification.title,
      body: notification.body,
      type: notification.type,
      data: notification.data ?? {},
      sendPush: true,
    });
  } catch (err) {
    logger.error({ err, tenantId: tenantIdStr }, 'Failed to notify tenant about a payment');
  }
}

const payments = new Hono();

/**
 * Payment month summary (collected / expected / pending).
 * Exported so tests drive the same `paymentAggregate` binding as GET /payments/summary.
 */
export async function getPaymentsMonthSummary(currentMonth: string): Promise<{
  month: string;
  collected: number;
  expected: number;
  pending: number;
  unknownInvoices: number;
}> {
  return getMonthInvoiceMoney(currentMonth);
}

/**
 * Reserve part of an invoice's outstanding balance with one conditional
 * write. The balance field is a reservation ledger, not the public truth:
 * the public balance is still recomputed from paid payment rows. The filter
 * carries the amount so two simultaneous office collections cannot both
 * reserve the same rupees.
 */
async function reserveInvoiceBalance(
  invoiceId: string,
  amount: number,
  computedBalance: number,
): Promise<boolean> {
  const invoiceOid = new mongoose.Types.ObjectId(invoiceId);
  // Legacy invoices predate the reservation field. Initialise it only while
  // absent; the losing concurrent initialiser must not overwrite a live
  // reservation.
  await invoiceUpdateOne(
    safeFilter({
      _id: invoiceOid,
      $or: [{ outstandingBalance: { $exists: false } }, { outstandingBalance: null }],
    }),
    { $set: { outstandingBalance: roundMoney(computedBalance) } },
  );

  const reserved = await invoiceFindOneAndUpdate(
    safeFilter({
      _id: invoiceOid,
      outstandingBalance: { $gte: roundMoney(Math.max(0, amount - 0.001)) },
    }),
    { $inc: { outstandingBalance: -roundMoney(amount) } },
    { returnDocument: 'after' },
  );
  return reserved != null;
}

async function releaseInvoiceBalance(invoiceId: string, amount: number): Promise<void> {
  await invoiceUpdateOne(safeFilter({ _id: new mongoose.Types.ObjectId(invoiceId) }), {
    $inc: { outstandingBalance: roundMoney(amount) },
  });
}

/**
 * The one answer when a collection meets an invoice that already has money
 * against it.
 *
 * One code, one sentence, for every branch below: a settled ledger whose row
 * still reads as payable, an invoice already marked paid, a concurrent
 * collection that moved the balance mid-request, and the atomic reservation
 * losing. Which branch a request reaches depends only on how two requests
 * interleave — or on a status re-sync that lagged — so the answer must not
 * vary with it. The sentence is deliberately cause-neutral: "at the same time"
 * would be a false cause for a stale-status ledger that settled days earlier,
 * and "try again" is not an instruction when the balance has already moved.
 * "Reload" is true in every one of those cases.
 *
 * Deliberate contract change: an invoice marked paid long ago now answers 409
 * here instead of the 400 `INVOICE_NOT_PAYABLE` the generic status guard used
 * to give. A paid invoice has money against it, and "reload" is truer than
 * "cannot record a payment". Cancelled and other non-payable statuses keep
 * their 400.
 */
const PAYMENT_CONFLICT_MESSAGE =
  'This invoice already has a payment recorded against it. Reload it before recording another collection.';

function paymentBalanceConflict(
  c: Context,
  trace: {
    invoiceId: string;
    amount: number;
    /** `null` when the branch reached the refusal before reading the ledger. */
    balance: number | null;
    paidAmount: number | null;
    reason: string;
  },
  message: string = PAYMENT_CONFLICT_MESSAGE,
  logMessage = 'Offline collection refused: the invoice already has a payment against it',
) {
  // This branch answers with `c.json` directly instead of throwing through
  // `globalErrorHandler`, so it has to log for itself: without this a support
  // call ("it told me someone else collected") leaves no trace at all. The
  // numbers are what tell a live race from a lagging status re-sync later.
  const requestId = c.get('requestId') as string | undefined;
  logger.warn(
    {
      requestId,
      invoiceId: trace.invoiceId,
      amount: trace.amount,
      balance: trace.balance,
      paidAmount: trace.paidAmount,
      reason: trace.reason,
    },
    logMessage,
  );
  return c.json(
    {
      success: false,
      error: {
        code: 'PAYMENT_BALANCE_CONFLICT',
        message,
        ...(requestId ? { requestId } : {}),
      },
    },
    409,
  );
}

const VERIFY_BALANCE_CONFLICT_MESSAGE =
  'This invoice balance has changed since this payment was submitted. Reload it before verifying the payment.';

/** The settled state of an invoice at verification time (D8): pending rows never settle, so this balance is current. */
async function settlementForVerify(invoiceId: unknown) {
  const invoice = (await Invoice.findById(String(invoiceId))
    .select('totalAmount')
    .lean()) as unknown as Record<string, unknown> | null;
  const total =
    typeof invoice?.totalAmount === 'number' && Number.isFinite(invoice.totalAmount)
      ? (invoice.totalAmount as number)
      : undefined;
  return getInvoiceSettlement(String(invoiceId), total);
}

/** What a rejection tells the resident is still owed — the current balance, never the submitted amount (D8). */
function stillDueSentence(balance: number | null): string {
  if (balance == null) {
    return 'The amount still due is unavailable right now. Please contact the office.';
  }
  if (balance <= 0.001) {
    return 'Nothing remains due on this invoice.';
  }
  return `The amount still due is ${formatMoneyINR(balance)}. Please submit the payment again.`;
}

// ── Schemas ─────────────────────────────────────────────

export const offlinePaymentSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  invoiceId: z.string().min(1, 'Invoice ID is required'),
  amount: z
    .number()
    .min(0.01, 'Amount must be greater than 0')
    // Money is rupees and paise: a third decimal would pass both the balance
    // pre-check and the reservation while the ledger stored the raw value,
    // driving the reservation field below the ledger (the drift
    // `reconcileInvoicePayments` reports). Refuse it at the edge.
    .multipleOf(0.01, 'Amount can have at most two decimal places'),
  method: z.enum(['cash', 'bank_transfer', 'other', 'upi']),
  type: z.enum(['rent', 'electricity', 'deposit', 'laundry', 'other']).optional(),
  paidAt: z.iso.datetime('Must be ISO 8601 date string'),
  notes: z.string().max(500).optional(),
  /**
   * The balance the operator was SHOWN when they typed the amount, as the
   * office last reported it. Optional. Omitting it does NOT restore the old
   * answer: the settled, already-paid and lagging-status 409s apply to every
   * client; this field only adds the stale-shown-balance 409.
   *
   * It exists to tell two situations apart that the server cannot separate on
   * its own numbers: an operator who saw ₹9,000 due and typed ₹6,000 while a
   * colleague's ₹4,000 landed (a stale view - reload), and an operator who saw
   * ₹5,000 due and still typed ₹6,000 (a genuine overpay - the amount is
   * wrong). Both leave a stable ledger, a `partial` invoice and the same
   * ₹5,000 balance at the office; only what the client displayed differs.
   */
  expectedBalance: z
    .number()
    .min(0, 'Expected balance cannot be negative')
    .multipleOf(0.01, 'Expected balance can have at most two decimal places')
    .optional(),
  /**
   * Optional client-supplied key that makes the write idempotent. The
   * `Idempotency-Key` header wins; this field is the fallback for a client
   * that cannot set a header. Without one, the write behaves exactly as it
   * always did.
   */
  idempotencyKey: z.string().trim().max(100).optional(),
});

const utrSubmitSchema = z.strictObject({
  invoiceId: z.string().min(1, 'Invoice ID is required'),
  utrNumber: z
    .string()
    .min(6, 'UTR must be at least 6 characters')
    .max(22, 'UTR cannot exceed 22 characters')
    .toUpperCase()
    .trim(),
  // Only our own upload origin: an admin opening the receipt must never fetch
  // an image from a host the resident chose (tracking pixel, IP leak, LAN target).
  screenshotUrl: ownImageUrlSchema.optional(),
});

const verifyUtrSchema = z.strictObject({
  status: z.enum(['paid', 'rejected']),
  notes: z.string().max(500).optional(),
});

const updatePaymentSchema = z.strictObject({
  amount: z.number().min(0.01, 'Amount must be greater than 0').optional(),
  method: z.enum(['upi', 'cash', 'bank_transfer', 'other']).optional(),
  type: z.enum(['rent', 'electricity', 'deposit', 'laundry', 'other']).optional(),
  // NOTE: 'paid' is intentionally absent — marking paid must go through the
  // verify flow (/:id/verify or UTR verify) so verifiedBy/paidAt stay truthful.
  // 'pending_verification' is deliberately absent (F1-23): verification
  // state is entered only by a UTR submission, never by this generic editor
  // — otherwise a rejected row could be edited back into the verify queue
  // and approved with no UTR behind it.
  status: z.enum(['pending', 'overdue', 'cancelled']).optional(),
  notes: z.string().max(500).optional(),
});

const verifyPaymentSchema = z.strictObject({
  approved: z.boolean(),
  notes: z.string().max(500).optional(),
});

export async function buildPaymentFilter(c: Context): Promise<{
  filter: Record<string, unknown>;
  empty?: boolean;
}> {
  const status = c.req.query('status');
  const month = c.req.query('month');
  const tenantId = c.req.query('tenantId');
  const roomId = c.req.query('roomId');
  const method = c.req.query('method');
  const type = c.req.query('type');
  const search = c.req.query('search')?.trim();
  const fromDate = c.req.query('fromDate');
  const toDate = c.req.query('toDate');

  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (month) filter.month = month;
  if (method) filter.method = method;
  if (type) filter.type = type;
  if (tenantId) {
    const parsed = parseId(tenantId);
    if (!parsed) badRequest(c, 'Invalid tenantId');
    filter.tenantId = new mongoose.Types.ObjectId(parsed!);
  }
  if (roomId) {
    const parsed = parseId(roomId);
    if (!parsed) badRequest(c, 'Invalid roomId');
    const roomTenants = await Tenant.find(safeFilter({ roomId: parsed, isActive: true })).lean();
    const tenantIds = (roomTenants as unknown as Record<string, unknown>[]).map((t) => t._id);
    filter.tenantId = { $in: tenantIds };
  }

  if (fromDate || toDate) {
    const dateFilter: Record<string, unknown> = {};
    if (fromDate) dateFilter.$gte = new Date(fromDate);
    if (toDate) {
      const end = new Date(toDate);
      end.setHours(23, 59, 59, 999);
      dateFilter.$lte = end;
    }
    filter.createdAt = dateFilter;
  }

  const searchRegex = buildSearchRegex(search);
  if (searchRegex) {
    const [matchingUsers, matchingRooms, matchingInvoices] = await Promise.all([
      User.find({
        $or: [{ name: searchRegex }, { phone: searchRegex }, { email: searchRegex }],
      })
        .select('_id')
        .lean(),
      Room.find({ roomNumber: searchRegex }).select('_id').lean(),
      Invoice.find({ invoiceNumber: searchRegex }).select('_id').lean(),
    ]);

    const userIds = matchingUsers.map((u) => u._id);
    const roomIds = matchingRooms.map((r) => r._id);
    const invoiceIds = matchingInvoices.map((inv) => inv._id);

    const matchingTenants = (await Tenant.find({
      $or: [{ userId: { $in: userIds } }, { roomId: { $in: roomIds } }],
    } as Record<string, unknown>)
      .select('_id')
      .lean()) as unknown as Array<Record<string, unknown>>;

    const tenantIds = matchingTenants.map((t) => t._id);

    filter.$or = [
      { utrNumber: searchRegex },
      ...(tenantIds.length > 0 ? [{ tenantId: { $in: tenantIds } }] : []),
      ...(invoiceIds.length > 0 ? [{ invoiceId: { $in: invoiceIds } }] : []),
    ];
  }

  return { filter };
}

// ── GET /payments ───────────────────────────────────────
payments.get('/', authGuard, requireScope('payments:read'), async (c) => {
  const { page, limit, sort, order, skip } = parsePagination(c);
  const { filter } = await buildPaymentFilter(c);

  const [data, total] = await Promise.all([
    Payment.find(filter as Record<string, unknown>)
      .sort({ [sort]: order === 'asc' ? 1 : -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'tenantId',
        select: SAFE_TENANT_POPULATE_SELECT,
        populate: [
          { path: 'userId', select: 'name email phone' },
          {
            path: 'roomId',
            select: 'roomNumber floor',
            populate: { path: 'floor', select: 'label floorNumber' },
          },
        ],
      })
      .populate('invoiceId')
      .populate('voidedBy', 'name')
      .lean() as unknown,
    paymentCountDocs(filter as Record<string, unknown>),
  ]);

  return c.json({
    success: true,
    data,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  });
});

// ── GET /payments/status-counts ─────────────────────────
// Aggregated count of payments per status (all, pending_verification, paid, pending, overdue, cancelled)
payments.get('/status-counts', authGuard, requireScope('payments:read'), async (c) => {
  const month = c.req.query('month');
  const match: Record<string, unknown> = {};
  if (month) match.month = month;

  const agg = await paymentAggregate([
    ...(Object.keys(match).length > 0 ? [{ $match: match }] : []),
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const counts: Record<string, number> = {
    all: 0,
    pending_verification: 0,
    paid: 0,
    pending: 0,
    overdue: 0,
    cancelled: 0,
  };

  let total = 0;
  for (const item of agg as Array<{ _id: string; count: number }>) {
    if (item._id in counts) {
      counts[item._id] = item.count;
    }
    total += item.count;
  }
  counts.all = total;

  return c.json({ success: true, data: counts });
});

// ── GET /payments/summary ───────────────────────────────
// Optional ?month=YYYY-MM (defaults to current month). Backwards compatible.
payments.get('/summary', authGuard, requireScope('payments:read'), async (c) => {
  const monthParam = c.req.query('month');
  let currentMonth: string;
  if (monthParam) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)) {
      return badRequest(c, 'month must be YYYY-MM format', 'INVALID_MONTH');
    }
    currentMonth = monthParam;
  } else {
    currentMonth = monthStringInTZ(new Date());
  }

  const data = await getPaymentsMonthSummary(currentMonth);
  return c.json({ success: true, data });
});

// ── GET /payments/trend?months=6 ────────────────────────
// Collected vs expected per month for the last N months (default 6, max 12).
payments.get('/trend', authGuard, requireScope('payments:read'), async (c) => {
  const monthsParam = Number(c.req.query('months')) || 6;
  const months = Math.min(12, Math.max(1, Math.floor(monthsParam)));
  const data = await Promise.all(
    monthKeysEndingInTZ(months).map((month) => getMonthInvoiceMoney(month)),
  );
  return c.json({ success: true, data });
});

// ── GET /payments/my ────────────────────────────────────
payments.get('/my', authGuard, tenantOnly, async (c) => {
  const userId = c.get('user').sub;
  const tenantRaw = await tenantFindOne(safeFilter({ userId }));
  if (!tenantRaw) return notFound(c, 'Tenant profile');

  const tenant = tenantRaw as Record<string, unknown>;
  const data = await (Payment.find(safeFilter({ tenantId: tenant._id, status: { $ne: 'pending' } }))
    .sort({ createdAt: -1 } as Record<string, 1 | -1>)
    .populate({
      path: 'tenantId',
      select: SAFE_TENANT_POPULATE_SELECT,
      populate: [
        { path: 'userId', select: 'name email phone' },
        {
          path: 'roomId',
          select: 'roomNumber floor',
          populate: { path: 'floor', select: 'label floorNumber' },
        },
      ],
    })
    .populate('invoiceId')
    .lean() as unknown);

  const myRole = c.get('user').role;
  for (const row of data as Array<Record<string, unknown>>) {
    stripDraftInvoiceEmbed(myRole, row);
    stripPaymentInternals(myRole, row);
  }

  return c.json({ success: true, data });
});

// ── POST /payments/offline ──────────────────────────────
// Records an admin offline payment. Reconciles the pending Payment row
// created by generateSingleInvoice so summary "expected" is not double-counted.
//
// The write is idempotent. The client sends an `Idempotency-Key` header and
// the key is looked up BEFORE anything is written, so two requests carrying
// the same key can never record the same cash twice: the second one replays
// the payment the first one created instead of creating a second payment.
// A request without the key behaves exactly as it always did.
payments.post(
  '/offline',
  authGuard,
  adminOnly,
  zValidator('json', offlinePaymentSchema),
  async (c) => {
    const body = c.req.valid('json');
    const adminId = c.get('user').sub;

    // ── Idempotency key ─────────────────────────────────
    // The header is the contract. The body field is the fallback for a client
    // that cannot set a header; without either, the write behaves exactly as
    // it always did.
    const idempotencyKey =
      c.req.header('Idempotency-Key')?.trim() || body.idempotencyKey?.trim() || undefined;
    if (idempotencyKey && idempotencyKey.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
      return badRequest(
        c,
        `Idempotency-Key cannot exceed ${MAX_IDEMPOTENCY_KEY_LENGTH} characters`,
        'INVALID_IDEMPOTENCY_KEY',
      );
    }

    if (idempotencyKey) {
      // Look the key up FIRST. A replay must not write anything, not even
      // when the invoice has been settled since the first request.
      const existing = await paymentFindOne(safeFilter({ idempotencyKey }));
      if (existing) {
        logger.info(
          { idempotencyKey, paymentId: String((existing as Record<string, unknown>)._id ?? '') },
          'Offline payment replayed: the idempotency key was already recorded',
        );
        return c.json({ success: true, data: existing, idempotent: true }, 200);
      }
    }

    if (!parseId(body.tenantId) || !parseId(body.invoiceId)) {
      return badRequest(c, 'Invalid tenantId or invoiceId');
    }

    const invoiceRaw = await invoiceFindOne(
      safeFilter({ _id: new mongoose.Types.ObjectId(body.invoiceId) }),
    );
    if (!invoiceRaw) return notFound(c, 'Invoice');

    const invoice = invoiceRaw as Record<string, unknown>;
    const invoiceTenantId = String(invoice.tenantId ?? '');

    if (invoiceTenantId !== body.tenantId) {
      return badRequest(c, 'tenantId does not match the invoice tenant', 'TENANT_INVOICE_MISMATCH');
    }

    const invoiceStatus = String(invoice.status ?? '');
    // draft included: admin may collect cash before formal send
    const payableStatuses = new Set(['draft', 'sent', 'partial', 'overdue']);
    if (!payableStatuses.has(invoiceStatus)) {
      // A paid invoice is what the winning request of a race leaves behind:
      // it read the invoice as payable, then a concurrent collection settled
      // it before this request's own read. That is the same conflict the
      // balance and reservation guards below report, not a malformed request,
      // so the office gets "reload" and not "cannot record payment".
      if (invoiceStatus === 'paid') {
        return paymentBalanceConflict(c, {
          invoiceId: body.invoiceId,
          amount: body.amount,
          // The status guard ran before the settlement read, so these are
          // unknown here, not zero: the log says so instead of inventing a 0.
          balance: null,
          paidAmount: null,
          reason: 'paid-status',
        });
      }
      return badRequest(
        c,
        `Cannot record offline payment on invoice with status "${invoiceStatus}"`,
        'INVOICE_NOT_PAYABLE',
      );
    }

    // One balance definition: the shared money helper, the same one the
    // invoice list, the QR, the dues summary and the invoice row use.
    const rawTotal = invoice.totalAmount;
    const invoiceTotal =
      typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : undefined;
    const settlement = await getInvoiceSettlement(body.invoiceId, invoiceTotal);
    const balance = settlement.balance;
    if (balance == null) {
      // An unknown total means the amount is still outstanding, never zero.
      // The server cannot check what was collected, so it refuses instead of
      // recording cash against an unknown balance.
      return badRequest(
        c,
        'Invoice total is unknown, the payment cannot be recorded',
        'INVOICE_TOTAL_UNKNOWN',
      );
    }

    if (isOverpay(body.amount, balance)) {
      const traceBase = {
        invoiceId: body.invoiceId,
        amount: body.amount,
        balance,
        paidAmount: settlement.paidAmount,
      };
      // Re-read both numbers once, because the answer depends on whether
      // another collection landed while this request was open. The re-read runs
      // for every overpay refusal, the settled one included, so that the whole
      // decision lives in one unit-tested function instead of in a call order;
      // refusals are rare and both reads are indexed.
      const [freshSettlement, freshInvoiceRaw] = await Promise.all([
        getInvoiceSettlement(body.invoiceId, invoiceTotal),
        invoiceFindOne(safeFilter({ _id: new mongoose.Types.ObjectId(body.invoiceId) })),
      ]);
      const freshInvoice = freshInvoiceRaw as Record<string, unknown> | null;
      const freshStatus = freshInvoice ? String(freshInvoice.status ?? '') : null;
      const outcome = classifyOverpay({
        balance,
        paidAmount: settlement.paidAmount,
        invoiceStatus,
        expectedBalance: body.expectedBalance,
        reread: { paidAmount: freshSettlement.paidAmount, status: freshStatus },
      });
      if (outcome.kind === 'conflict') {
        return paymentBalanceConflict(c, { ...traceBase, reason: outcome.reason });
      }
      if (outcome.kind === 'not-found') {
        // The invoice was deleted between the two reads: a request arriving a
        // moment later would simply find nothing left to collect against.
        return notFound(c, 'Invoice');
      }
      if (outcome.kind === 'no-longer-payable') {
        // The invoice was cancelled (or otherwise stopped being collectible)
        // while the request was open. The same refusal a request arriving one
        // moment later gets: no claim that money was collected.
        return badRequest(
          c,
          `Cannot record offline payment on invoice with status "${outcome.status}"`,
          'INVOICE_NOT_PAYABLE',
        );
      }

      // A genuine overpay against a partly-due invoice with a STABLE ledger:
      // the office asked for more than this invoice owes. Answer 400 with a
      // code of its own, because `badRequest` throws a ValidationError that
      // discards the code and the web client then replaces the amount sentence
      // with its generic "Please check the highlighted fields..." copy
      // (apps/web/src/lib/errorParser.ts:76,101). Same body shape as
      // paymentBalanceConflict: this returns straight from the route, so it
      // logs for itself.
      const requestId = (c as Context).get('requestId') as string | undefined;
      logger.warn(
        {
          requestId,
          invoiceId: body.invoiceId,
          amount: body.amount,
          balance,
          paidAmount: settlement.paidAmount,
        },
        'Offline collection refused: amount exceeds the remaining balance',
      );
      const regional = await getActiveRegionalProfile();
      return c.json(
        {
          success: false,
          error: {
            code: 'AMOUNT_EXCEEDS_BALANCE',
            message: `Amount exceeds remaining balance of ${formatMoney(balance, regional)}`,
            ...(requestId ? { requestId } : {}),
          },
        },
        400,
      );
    }

    const dueDate = resolveInvoiceDueDate(invoice);
    const paidAt = new Date(body.paidAt);
    if (Number.isNaN(paidAt.getTime())) {
      return badRequest(c, 'paidAt must be a valid ISO 8601 datetime', 'INVALID_PAID_AT');
    }

    const openPayments = (await Payment.find(
      safeFilter({
        invoiceId: new mongoose.Types.ObjectId(body.invoiceId),
        status: { $in: ['pending', 'pending_verification'] },
      }),
    )
      .sort({ createdAt: 1 })
      .exec()) as unknown as Array<{
      _id: mongoose.Types.ObjectId;
      amount: number;
      method: string;
      type?: string;
      status: string;
      paidAt: Date | null;
      verifiedBy: mongoose.Types.ObjectId | null;
      notes?: string;
      dueDate: Date;
      idempotencyKey?: string;
      save: () => Promise<unknown>;
    }>;

    let paymentResult: unknown;
    let paymentId = '';
    let paymentPersisted = false;
    const paymentType = body.type ?? 'rent';
    // What is still due after this collection, from the shared money helper.
    const residual = roundMoney(Math.max(0, balance - body.amount));

    // The office's own obligation row is the only open row the office may
    // adjust. A resident's declared transfer (status pending_verification) is
    // the resident's statement of what they sent: its amount is never
    // rewritten here, only the verification step may change it.
    const officeRow = openPayments.find((row) => row.status === 'pending') ?? null;

    const reserved = await reserveInvoiceBalance(body.invoiceId, body.amount, balance);
    if (!reserved) {
      return paymentBalanceConflict(c, {
        invoiceId: body.invoiceId,
        amount: body.amount,
        balance,
        paidAmount: settlement.paidAmount,
        reason: 'reservation',
      });
    }

    try {
      if (officeRow) {
        officeRow.amount = body.amount;
        officeRow.method = body.method;
        if (body.type !== undefined) officeRow.type = body.type;
        officeRow.status = 'paid';
        officeRow.paidAt = paidAt;
        officeRow.verifiedBy = new mongoose.Types.ObjectId(adminId);
        officeRow.dueDate = dueDate;
        if (body.notes !== undefined) officeRow.notes = body.notes;
        // The key marks the payment that carries the collected cash, so a
        // replay of the same request finds this row and nothing else.
        if (idempotencyKey) officeRow.idempotencyKey = idempotencyKey;
        await officeRow.save();
        paymentPersisted = true;
        paymentResult = officeRow;
      } else {
        // No office row to carry the cash: either there is no open row at all,
        // or the only open row is the resident's declared transfer. The cash is
        // recorded on a row of its own and the resident's row is left alone.
        const paymentDoc: Record<string, unknown> = {
          tenantId: new mongoose.Types.ObjectId(body.tenantId),
          invoiceId: new mongoose.Types.ObjectId(body.invoiceId),
          amount: body.amount,
          type: paymentType,
          method: body.method,
          status: 'paid',
          month: invoice.month,
          dueDate,
          paidAt,
          verifiedBy: new mongoose.Types.ObjectId(adminId),
          notes: body.notes,
        };
        if (idempotencyKey) paymentDoc.idempotencyKey = idempotencyKey;

        try {
          paymentResult = await paymentCreate(paymentDoc);
          paymentPersisted = true;
        } catch (err) {
          // Two requests with the same key raced: both looked the key up before
          // either wrote, so the unique index refused the second write. The
          // first payment is the answer.
          if (idempotencyKey && isDuplicateKeyError(err)) {
            const existing = await paymentFindOne(safeFilter({ idempotencyKey }));
            if (existing) {
              const existingId = String((existing as Record<string, unknown>)._id ?? '');
              logger.info(
                { idempotencyKey, paymentId: existingId },
                'Offline payment replayed: a concurrent write took the idempotency key',
              );
              await releaseInvoiceBalance(body.invoiceId, body.amount);
              return c.json({ success: true, data: existing, idempotent: true }, 200);
            }
          }
          throw err;
        }
      }

      // The office's leftover obligation rows are closed. A resident's declared
      // transfer is left exactly as it is: the verification step decides it.
      for (const extra of openPayments) {
        if (extra === officeRow) continue;
        if (extra.status !== 'pending') continue;
        extra.status = 'cancelled';
        await extra.save();
      }

      if (residual > 0.01) {
        await paymentCreate({
          tenantId: new mongoose.Types.ObjectId(body.tenantId),
          invoiceId: new mongoose.Types.ObjectId(body.invoiceId),
          amount: residual,
          type: (officeRow?.type as string | undefined) ?? paymentType,
          method: 'upi',
          status: 'pending',
          month: invoice.month,
          dueDate,
        });
      }

      // The resident's declared transfer rows, captured before the status
      // recompute: the shared helper closes the open rows that no longer fit
      // the balance, and a resident's transfer is not the office's to void.
      const residentTransferIds = openPayments
        .filter((row) => row.status === 'pending_verification')
        .map((row) => row._id);

      await updateInvoicePaymentStatus(body.invoiceId);

      if (residentTransferIds.length > 0) {
        // The shared helper cancels the open rows that no longer fit the
        // balance. A resident's transfer is not the office's to void: an offline
        // collection leaves it alone and the verification step resolves the
        // mismatch.
        const restored = await Payment.updateMany(
          safeFilter({ _id: { $in: residentTransferIds }, status: 'cancelled' }),
          { $set: { status: 'pending_verification' } },
        );
        if (restored.modifiedCount > 0) {
          logger.warn(
            { invoiceId: body.invoiceId, restored: restored.modifiedCount },
            'Offline collection: restored the resident transfer rows the status recompute had voided',
          );
        }
      }

      paymentId = String(
        (paymentResult as Record<string, unknown>)?._id ??
          (paymentResult as Record<string, unknown>)?.id ??
          '',
      );
    } catch (err) {
      if (paymentPersisted) {
        // The cash is already in the ledger: do not hand the reservation back
        // as if no money arrived. Recompute the public balance instead; the
        // caller still receives the original failure.
        await updateInvoicePaymentStatus(body.invoiceId).catch((syncErr) => {
          logger.error(
            { err: syncErr, invoiceId: body.invoiceId },
            'Offline payment wrote but its balance re-sync failed',
          );
        });
      } else {
        await releaseInvoiceBalance(body.invoiceId, body.amount);
      }
      throw err;
    }

    await writeAuditLog({
      userId: adminId,
      action: 'payment_verify',
      resource: 'payment',
      resourceId: paymentId,
      details: {
        invoiceId: body.invoiceId,
        tenantId: body.tenantId,
        amount: body.amount,
        method: body.method,
        source: 'offline',
        idempotencyKey: idempotencyKey ?? undefined,
      },
    });

    // The money is settled: tell the resident it landed.
    const regional = await getActiveRegionalProfile();
    await notifyTenantOfPayment(body.tenantId, {
      title: 'Payment recorded',
      body: `Your payment of ${formatMoney(body.amount, regional)} for ${formatHumanMonth(invoice.month, regional)} has been recorded.`,
      type: 'payment_verified',
      data: { paymentId, invoiceId: body.invoiceId },
    });

    logger.info(
      { paymentId, tenantId: body.tenantId, invoiceId: body.invoiceId },
      'Offline payment recorded',
    );

    publishEvent('payment_received', {
      paymentId,
      tenantId: body.tenantId,
      invoiceId: body.invoiceId,
      amount: body.amount,
      method: body.method,
      month: invoice.month,
      status: 'paid',
      source: 'offline',
    });

    publishEvent('payment_verified', {
      paymentId,
      tenantId: body.tenantId,
      invoiceId: body.invoiceId,
      amount: body.amount,
      method: body.method,
      month: invoice.month,
      status: 'paid',
      verifiedBy: adminId,
    });

    // `idempotent` tells the client whether this request recorded the cash or
    // handed back the payment an earlier request with the same key recorded.
    return c.json({ success: true, data: paymentResult, idempotent: false }, 201);
  },
);

// ── GET /payments/reconciliation ────────────────────────
// Read-only money reconciliation: compare every recent invoice with the paid
// payment ledger and report drift. It never repairs a row; repair is a
// separate, explicit operator action.
payments.get('/reconciliation', authGuard, requireScope('payments:read'), async (c) => {
  const rawLimit = Number(c.req.query('limit') ?? '500');
  const limit = Number.isFinite(rawLimit) ? rawLimit : 500;
  const report = await reconcileInvoicePayments(limit);

  await writeAuditLog({
    userId: c.get('user').sub,
    action: 'reconcile',
    resource: 'payment',
    resourceId: 'invoice-balances',
    details: {
      checked: report.checked,
      driftCount: report.driftCount,
      limit,
    },
  });

  return c.json({ success: true, data: report });
});

// ── GET /payments/qr-code ───────────────────────────────
payments.get('/qr-code', authGuard, requireGuardianPortal(), async (c) => {
  const invoiceId = c.req.query('invoiceId');
  if (!invoiceId) return badRequest(c, 'invoiceId query param required');

  const invoiceRaw = await invoiceFindOne(
    safeFilter({ _id: new mongoose.Types.ObjectId(invoiceId) }),
  );
  if (!invoiceRaw) return notFound(c, 'Invoice');

  const invoice = invoiceRaw as Record<string, unknown>;
  const user = c.get('user');

  // Tenants may only request QR for their own invoices; guardians for their active linked ward
  if (user.role === 'tenant') {
    const tenantRaw = await tenantFindOne(safeFilter({ userId: user.sub }));
    if (!tenantRaw) return notFound(c, 'Tenant profile');
    if (String((tenantRaw as Record<string, unknown>)._id) !== String(invoice.tenantId)) {
      // G4: a neighbour's invoice answers like a missing one.
      return notFound(c, 'Invoice');
    }
  } else if (user.role === 'guardian') {
    const guardian = await Guardian.findOne(
      safeFilter({ userId: user.sub, tenantId: invoice.tenantId, isActive: true }),
    ).lean();
    if (!guardian) {
      // G4: not this guardian's ward — indistinguishable from missing.
      return notFound(c, 'Invoice');
    }
    if (!(await guardianDuesIsFull(invoice.tenantId))) {
      return c.json(
        guardianSharingHiddenBody('The resident has chosen not to share payment details.'),
        403,
      );
    }
  } else if (user.role !== 'admin') {
    return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } }, 403);
  }

  if (invoice.status === 'draft') {
    return badRequest(c, 'This invoice has not been issued yet.', 'INVOICE_NOT_ISSUED');
  }

  if (invoice.status === 'paid' || invoice.status === 'cancelled') {
    return badRequest(c, 'Invoice is not payable', 'INVOICE_NOT_PAYABLE');
  }

  const balance = await getInvoiceBalance(
    String(invoice._id),
    invoice.totalAmount as number | undefined,
  );
  if (balance == null) {
    // An unknown total means the amount is still outstanding and the amount to
    // collect cannot be computed. A QR for a zero amount would be a lie.
    return badRequest(
      c,
      'Invoice total is unknown, the amount to pay cannot be computed',
      'INVOICE_TOTAL_UNKNOWN',
    );
  }
  if (balance <= 0) {
    return badRequest(c, 'Invoice has no remaining balance', 'INVOICE_PAID');
  }

  const pendingSubmissionAmount = await getInvoicePendingSubmissionAmount(String(invoice._id));
  const payableAmount = roundMoney(Math.max(0, balance - pendingSubmissionAmount));
  if (payableAmount <= 0) {
    return badRequest(
      c,
      'The submitted payment is waiting for office verification. Nothing more is due unless it is rejected.',
      'INVOICE_AWAITING_VERIFICATION',
    );
  }

  const tenantRaw = await Tenant.findById(invoice.tenantId).populate('user').lean();
  if (!tenantRaw) return notFound(c, 'Tenant');

  const tenant = tenantRaw as unknown as Record<string, unknown>;
  const userInfo = (tenant.userId as unknown as Record<string, unknown> | null) ?? {};
  const roomInfo = (tenant.roomId as unknown as Record<string, unknown> | null) ?? {};

  const config = await AppConfig.findOne().lean();
  const regional = await getActiveRegionalProfile();
  const txnRef = generateTransactionRef(invoice.invoiceNumber as string);
  const paymentInstructions = await getPaymentInstructions({
    amount: payableAmount,
    invoiceNumber: invoice.invoiceNumber as string,
    config,
  });

  const shareText = formatInvoiceShareText({
    tenantName: (userInfo.name as string) ?? 'Tenant',
    roomNumber: (roomInfo.roomNumber as string) ?? 'Unknown',
    month: invoice.month as string,
    totalAmount: payableAmount,
    invoiceNumber: invoice.invoiceNumber as string,
    upiId: paymentInstructions.upiEnabled ? (paymentInstructions.upiId ?? undefined) : undefined,
    paymentInstructions: paymentInstructions.instructionsText,
    regional,
  });

  const tenantPhone = typeof userInfo.phone === 'string' ? userInfo.phone : '';
  const whatsAppUrl = tenantPhone ? buildWhatsAppUrl(tenantPhone, shareText) : '';

  return c.json({
    success: true,
    data: {
      railType: paymentInstructions.railType,
      upiEnabled: paymentInstructions.upiEnabled,
      qrDataUrl: paymentInstructions.qrDataUrl,
      upiDeepLink: paymentInstructions.upiDeepLink,
      amount: payableAmount,
      invoiceTotal: invoice.totalAmount,
      invoiceBalance: balance,
      pendingSubmissionAmount,
      upiId: paymentInstructions.upiId,
      payeeName: paymentInstructions.payeeName,
      bankDetails: paymentInstructions.bankDetails,
      paymentLinkUrl: paymentInstructions.paymentLinkUrl,
      paymentInstructions: paymentInstructions.instructionsText,
      invoiceNumber: invoice.invoiceNumber,
      transactionRef: txnRef,
      whatsAppUrl,
      shareText,
    },
  });
});

// ── POST /payments/upload-screenshot — multipart receipt upload ──
// The supported way to attach a receipt image: the URL handed back is on our
// own storage origin, which is the only origin utrSubmitSchema accepts.
payments.post('/upload-screenshot', authGuard, async (c) => {
  const authUser = c.get('user');
  if (authUser.role !== 'admin' && authUser.role !== 'tenant') {
    return c.json(
      {
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Only admins or residents can upload a payment receipt.',
        },
      },
      403,
    );
  }

  const body = await c.req.parseBody();
  const file = body?.file as File | undefined;
  if (!file || !(file instanceof File)) {
    return badRequest(c, 'Choose a receipt image to upload', 'FILE_REQUIRED');
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return badRequest(c, 'The receipt must be a JPEG, PNG or WebP image', 'INVALID_FILE_TYPE');
  }
  if (file.size > 5 * 1024 * 1024) {
    return badRequest(c, 'The receipt must be under 5MB', 'FILE_TOO_LARGE');
  }

  const uploaded = await uploadEvidenceImage('payments', file);
  return c.json({ success: true, data: { url: uploaded.secure_url } }, 201);
});

// ── POST /payments/submit-utr ───────────────────────────
payments.post(
  '/submit-utr',
  authGuard,
  tenantOnly,
  zValidator('json', utrSubmitSchema),
  async (c) => {
    const body = c.req.valid('json');
    const userId = c.get('user').sub;

    const invoiceRaw = await invoiceFindOne(
      safeFilter({ _id: new mongoose.Types.ObjectId(body.invoiceId) }),
    );
    if (!invoiceRaw) return notFound(c, 'Invoice');

    const invoice = invoiceRaw as Record<string, unknown>;

    const tenantRaw = await tenantFindOne(safeFilter({ userId }));
    if (!tenantRaw) return notFound(c, 'Tenant profile');
    const tenant = tenantRaw as Record<string, unknown>;

    if (String(invoice.tenantId) !== String(tenant._id)) {
      // G4 (B1 fix-back): a neighbour's invoice answers like a missing one.
      return notFound(c, 'Invoice');
    }

    if (invoice.status === 'draft') {
      return badRequest(c, 'This invoice has not been issued yet.', 'INVOICE_NOT_ISSUED');
    }

    if (invoice.status === 'paid' || invoice.status === 'cancelled') {
      return badRequest(c, 'Invoice is not payable', 'INVOICE_NOT_PAYABLE');
    }

    const balance = await getInvoiceBalance(
      String(invoice._id),
      invoice.totalAmount as number | undefined,
    );
    if (balance == null) {
      // An unknown total means the amount is still outstanding and the amount
      // to collect cannot be computed. A UTR for an unknown amount is a guess.
      return badRequest(
        c,
        'Invoice total is unknown, the amount to pay cannot be computed',
        'INVOICE_TOTAL_UNKNOWN',
      );
    }
    if (balance <= 0) {
      return badRequest(c, 'Invoice has no remaining balance', 'INVOICE_PAID');
    }

    // A UTR may not be re-used across residents (fraud signal), but the refusal
    // must not tell one resident that another resident's bank reference exists.
    // The resident's own duplicate keeps the plain message; any other match is
    // logged for an admin and answered with a message that names no record.
    const utrLock = safeFilter({
      utrNumber: body.utrNumber,
      status: { $nin: ['cancelled', 'rejected'] },
    });

    const ownDuplicate = await paymentFindOne(safeFilter({ ...utrLock, tenantId: tenant._id }));
    if (ownDuplicate) {
      return c.json(
        {
          success: false,
          error: { code: 'DUPLICATE_UTR', message: 'This UTR number has already been submitted.' },
        },
        409,
      );
    }

    const otherResidentDuplicate = await paymentFindOne(
      safeFilter({ ...utrLock, tenantId: { $ne: tenant._id } }),
    );
    if (otherResidentDuplicate) {
      logger.warn(
        {
          tenantId: tenant._id,
          invoiceId: body.invoiceId,
          matchedPaymentId: (otherResidentDuplicate as Record<string, unknown>)._id,
          utrLast4: maskUtrForLog(body.utrNumber),
        },
        'UTR reuse attempt across residents refused; reference matched another resident',
      );
      return c.json(
        {
          success: false,
          error: {
            code: 'UTR_NOT_ACCEPTED',
            message:
              'This payment reference could not be accepted. Please check the reference number and try again.',
          },
        },
        409,
      );
    }

    // Only open (pending / pending_verification) rows may receive a UTR.
    // Never mutate a paid row (would reopen a settled payment).
    const openRow = (await Payment.findOne(
      safeFilter({
        invoiceId: new mongoose.Types.ObjectId(body.invoiceId),
        status: { $in: ['pending', 'pending_verification'] },
      }),
    )
      .sort({ createdAt: 1 })
      .lean()) as unknown as Record<string, unknown> | null;

    if (!openRow) {
      const newPayment = await paymentCreate({
        tenantId: tenant._id,
        invoiceId: new mongoose.Types.ObjectId(body.invoiceId),
        amount: balance,
        type: invoicePaymentType({
          rentAmount: invoice.rentAmount as number | undefined,
          electricityAmount: invoice.electricityAmount as number | undefined,
          otherCharges: invoice.otherCharges as number | undefined,
        }),
        method: 'upi',
        status: 'pending_verification',
        month: invoice.month,
        dueDate: resolveInvoiceDueDate(invoice as unknown as Record<string, unknown>),
        utrNumber: body.utrNumber,
        screenshotUrl: body.screenshotUrl ?? null,
      });

      logger.info(
        {
          paymentId: (newPayment as Record<string, unknown>)._id,
          utrLast4: maskUtrForLog(body.utrNumber),
        },
        'UTR submitted',
      );

      publishEvent('payment_received', {
        paymentId: String((newPayment as Record<string, unknown>)._id ?? ''),
        tenantId: String(tenant._id),
        invoiceId: body.invoiceId,
        amount: balance,
        method: 'upi',
        month: invoice.month,
        status: 'pending_verification',
        utrNumber: body.utrNumber,
      });

      return c.json({ success: true, data: newPayment }, 201);
    }

    const updated = await (Payment.findByIdAndUpdate(
      openRow._id,
      {
        utrNumber: body.utrNumber,
        screenshotUrl: body.screenshotUrl ?? openRow.screenshotUrl ?? null,
        status: 'pending_verification',
        // Align open obligation to remaining balance when submitting UTR.
        amount: balance,
      },
      { returnDocument: 'after' },
    ).lean() as unknown);

    logger.info(
      { paymentId: openRow._id, utrLast4: maskUtrForLog(body.utrNumber) },
      'UTR submitted (existing payment updated)',
    );

    publishEvent('payment_received', {
      paymentId: String(openRow._id),
      tenantId: String(tenant._id),
      invoiceId: body.invoiceId,
      amount: balance,
      method: 'upi',
      month: invoice.month,
      status: 'pending_verification',
      utrNumber: body.utrNumber,
    });

    return c.json({ success: true, data: updated });
  },
);

// ── POST /payments/verify-utr/:paymentId ────────────────
payments.post(
  '/verify-utr/:paymentId',
  authGuard,
  adminOnly,
  zValidator('json', verifyUtrSchema),
  async (c) => {
    const paymentId = parseId(c.req.param('paymentId'));
    if (!paymentId) return badRequest(c, 'Invalid payment ID');

    const body = c.req.valid('json');
    const adminId = c.get('user').sub;

    const existing = (await Payment.findById(paymentId).lean()) as unknown as Record<
      string,
      unknown
    > | null;
    if (!existing) return notFound(c, 'Payment');
    if (existing.status !== 'pending_verification') {
      return c.json(
        {
          success: false,
          error: {
            code: 'PAYMENT_NOT_PENDING_VERIFICATION',
            message: `Only pending verification payments can be verified (current: ${String(existing.status)}).`,
          },
        },
        422,
      );
    }

    const setData: Record<string, unknown> = {
      verifiedBy: new mongoose.Types.ObjectId(adminId),
    };

    if (body.notes) {
      const existingNotes = (existing.notes as string) ?? '';
      setData.notes = existingNotes
        ? `${existingNotes} | Admin: ${body.notes}`
        : `Admin: ${body.notes}`;
    }

    if (body.status === 'paid') {
      // D8: the submitted amount was the balance at submission time. If the
      // office has since collected against this invoice, approving would
      // settle the same rupees twice — refuse like the offline path does
      // (409, row untouched) and let the office reject with current numbers.
      const submittedAmount = roundMoney((existing.amount as number) ?? 0);
      const settlement = await settlementForVerify(existing.invoiceId);
      if (settlement.balance == null || submittedAmount > roundMoney(settlement.balance)) {
        return paymentBalanceConflict(
          c,
          {
            invoiceId: String(existing.invoiceId ?? ''),
            amount: submittedAmount,
            balance: settlement.balance,
            paidAmount: settlement.paidAmount,
            reason: settlement.balance == null ? 'verify_balance_unknown' : 'verify_balance_moved',
          },
          VERIFY_BALANCE_CONFLICT_MESSAGE,
          'UTR verification refused: the balance moved since submission',
        );
      }
      setData.status = 'paid';
      setData.paidAt = new Date();
    } else {
      // Rejection preserves the submitted UTR evidence; it is never erased.
      setData.status = 'rejected';
    }
    const updateDoc: Record<string, unknown> = { $set: setData };

    const paymentRaw = await (Payment.findOneAndUpdate(
      safeFilter({ _id: paymentId, status: 'pending_verification' }),
      updateDoc,
      { returnDocument: 'after' },
    ).lean() as unknown);
    if (!paymentRaw) {
      return c.json(
        {
          success: false,
          error: {
            code: 'PAYMENT_VERIFICATION_CONFLICT',
            message: 'Payment verification state changed before this decision could be saved.',
          },
        },
        422,
      );
    }

    const payment = paymentRaw as Record<string, unknown>;
    await updateInvoicePaymentStatus(String(payment.invoiceId));

    logger.info({ paymentId, status: body.status, adminId }, 'UTR verification processed');

    await writeAuditLog({
      userId: adminId,
      action: 'payment_verify',
      resource: 'payment',
      resourceId: paymentId,
      details: {
        invoiceId: payment.invoiceId,
        tenantId: payment.tenantId,
        status: body.status,
        method: 'utr',
        notes: body.notes,
      },
    });

    // The resident submitted this UTR and is waiting for the verdict.
    const regional = await getActiveRegionalProfile();
    const amount = (payment.amount as number) ?? 0;
    const month = String(payment.month ?? '');
    const invoiceId = String(payment.invoiceId ?? '');
    if (body.status === 'paid') {
      await notifyTenantOfPayment(payment.tenantId, {
        title: 'Payment verified',
        body: `Your payment of ${formatMoney(amount, regional)} for ${formatHumanMonth(month, regional)} has been verified.`,
        type: 'payment_verified',
        data: { paymentId, invoiceId },
      });
      publishEvent('payment_verified', {
        paymentId,
        tenantId: String(payment.tenantId ?? ''),
        invoiceId,
        amount,
        month,
        status: 'paid',
        verifiedBy: adminId,
      });
    } else {
      const settlement = await settlementForVerify(payment.invoiceId);
      await notifyTenantOfPayment(payment.tenantId, {
        title: 'Payment not verified',
        body:
          `Your payment of ${formatMoney(amount, regional)} for ${formatHumanMonth(month, regional)} could not be verified. ` +
          `${stillDueSentence(settlement.balance)}` +
          (body.notes ? ` Reason: ${body.notes}` : ''),
        type: 'payment_reminder',
        data: { paymentId, invoiceId },
      });
    }

    return c.json({ success: true, data: payment });
  },
);

/** Map lean payment so FE can use tenant.user / invoiceNumber consistently. */
function mapPayment(doc: Record<string, unknown>, role: string | undefined) {
  stripPaymentInternals(role, doc);
  const tenantRaw = doc.tenantId;
  const tenant =
    tenantRaw && typeof tenantRaw === 'object' && '_id' in (tenantRaw as Record<string, unknown>)
      ? (tenantRaw as Record<string, unknown>)
      : undefined;
  const userRaw = tenant?.userId;
  const user =
    userRaw && typeof userRaw === 'object' ? (userRaw as Record<string, unknown>) : undefined;
  const roomRaw = tenant?.roomId;
  const room =
    roomRaw && typeof roomRaw === 'object' ? (roomRaw as Record<string, unknown>) : undefined;
  const roomFloor = room?.floor as Record<string, unknown> | undefined;
  const invRaw = doc.invoiceId;
  const inv =
    invRaw && typeof invRaw === 'object' ? (invRaw as Record<string, unknown>) : undefined;

  return {
    ...doc,
    tenantId: tenant ? String(tenant._id ?? '') : tenantRaw ? String(tenantRaw) : undefined,
    tenant: tenant
      ? {
          _id: String(tenant._id ?? ''),
          bedId: (tenant.bedId as string | undefined) ?? null,
          user: user
            ? {
                name: user.name,
                email: user.email,
                phone: user.phone,
              }
            : undefined,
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
            : undefined,
        }
      : undefined,
    invoiceId: inv ? String(inv._id ?? '') : invRaw ? String(invRaw) : undefined,
    invoiceNumber: inv?.invoiceNumber as string | undefined,
  };
}

// ── GET /payments/:id/receipt ───────────────────────────
payments.get('/:id/receipt', authGuard, requireGuardianPortal(), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid payment ID');

  const paymentRaw = await (Payment.findById(id)
    .populate({
      path: 'tenantId',
      select: SAFE_TENANT_POPULATE_SELECT,
      populate: [
        { path: 'userId', select: 'name email phone' },
        {
          path: 'roomId',
          select: 'roomNumber floor',
          populate: { path: 'floor', select: 'label floorNumber' },
        },
      ],
    })
    .populate('invoiceId')
    .populate('voidedBy', 'name')
    .lean() as unknown);

  if (!paymentRaw) return notFound(c, 'Payment');

  const payment = paymentRaw as Record<string, unknown>;
  const user = c.get('user');

  if (user.role === 'tenant') {
    const tenantInfo = payment.tenantId as Record<string, unknown> | null;
    const tenantUserId = tenantInfo?.userId as Record<string, unknown> | null;
    if (tenantUserId?._id?.toString() !== user.sub) {
      // G4: a neighbour's payment answers like a missing one.
      return notFound(c, 'Payment');
    }
  } else if (user.role === 'guardian') {
    const tenantInfo = payment.tenantId as Record<string, unknown> | null;
    const targetTenantId = tenantInfo?._id;
    const guardian = await Guardian.findOne(
      safeFilter({ userId: user.sub, tenantId: targetTenantId, isActive: true }),
    ).lean();
    if (!guardian) {
      // G4: not this guardian's ward — indistinguishable from missing.
      return notFound(c, 'Payment');
    }
    if (!(await guardianDuesIsFull(targetTenantId))) {
      return c.json(
        guardianSharingHiddenBody('The resident has chosen not to share payment details.'),
        403,
      );
    }
  } else if (user.role !== 'admin') {
    return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } }, 403);
  }

  const config = await AppConfig.findOne().lean();
  const pgBranding = config
    ? {
        pgName: config.pgName,
        tagline: config.tagline,
        address: config.address,
        phone: config.phone,
        email: config.email,
        ...(user.role === 'admin' ? { gstNumber: config.gstNumber } : {}),
        upiId: config.upiId,
        upiPayeeName: config.upiPayeeName,
      }
    : null;

  stripDraftInvoiceEmbed(user.role, payment);
  stripPaymentInternals(user.role, payment);

  return c.json({ success: true, data: { ...payment, pgBranding } });
});

// ── GET /payments/:id ─────────────────────────────────
payments.get('/:id', authGuard, requireGuardianPortal(), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid payment ID');

  const paymentRaw = await (Payment.findById(id)
    .populate({
      path: 'tenantId',
      select: SAFE_TENANT_POPULATE_SELECT,
      populate: [
        { path: 'userId', select: 'name email phone' },
        {
          path: 'roomId',
          select: 'roomNumber floor',
          populate: { path: 'floor', select: 'label floorNumber' },
        },
      ],
    })
    .populate('invoiceId')
    .populate('voidedBy', 'name')
    .lean() as unknown);

  if (!paymentRaw) return notFound(c, 'Payment');

  const payment = paymentRaw as Record<string, unknown>;
  const user = c.get('user');

  if (user.role === 'tenant') {
    const tenantInfo = payment.tenantId as Record<string, unknown> | null;
    const tenantUserId = tenantInfo?.userId as Record<string, unknown> | null;
    if (tenantUserId?._id?.toString() !== user.sub) {
      // G4: a neighbour's payment answers like a missing one.
      return notFound(c, 'Payment');
    }
  } else if (user.role === 'guardian') {
    const tenantInfo = payment.tenantId as Record<string, unknown> | null;
    const targetTenantId = tenantInfo?._id;
    const guardian = await Guardian.findOne(
      safeFilter({ userId: user.sub, tenantId: targetTenantId, isActive: true }),
    ).lean();
    if (!guardian) {
      // G4: not this guardian's ward — indistinguishable from missing.
      return notFound(c, 'Payment');
    }
    if (!(await guardianDuesIsFull(targetTenantId))) {
      return c.json(
        guardianSharingHiddenBody('The resident has chosen not to share payment details.'),
        403,
      );
    }
  } else if (user.role === 'api_key') {
    const apiKey = c.get('apiKey');
    if (!apiKey || !apiKey.scopes.includes('payments:read')) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'API key lacks required scope: payments:read' },
        },
        403,
      );
    }
  } else if (user.role !== 'admin') {
    return c.json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } }, 403);
  }

  stripDraftInvoiceEmbed(user.role, payment);
  stripPaymentInternals(user.role, payment);

  return c.json({ success: true, data: mapPayment(payment, user.role) });
});

// ── PUT /payments/:id ──────────────────────────────────
payments.put('/:id', authGuard, adminOnly, zValidator('json', updatePaymentSchema), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid payment ID');

  const body = c.req.valid('json');
  if (Object.keys(body).length === 0) return badRequest(c, 'No fields to update');

  const existing = (await Payment.findById(id).lean()) as unknown as Record<string, unknown> | null;
  if (!existing) return notFound(c, 'Payment');

  // Paid rows are immutable via generic PUT. Use verify/void flows instead.
  if (existing.status === 'paid') {
    return c.json(
      {
        success: false,
        error: {
          code: 'PAYMENT_LOCKED',
          message: 'Paid payments cannot be edited. Use a dedicated void/adjust flow if needed.',
        },
      },
      422,
    );
  }

  // A payment awaiting verification is decided only by the verify flows
  // (F1-23): this editor may not rewrite its amount or move its status
  // around that decision. Notes/method/type edits still pass.
  if (
    existing.status === 'pending_verification' &&
    (body.amount !== undefined || body.status !== undefined)
  ) {
    return c.json(
      {
        success: false,
        error: {
          code: 'PAYMENT_LOCKED',
          message:
            'A payment awaiting verification cannot be edited here. Use the verification flow.',
        },
      },
      422,
    );
  }

  const updateData: Record<string, unknown> = {};
  if (body.amount !== undefined) updateData.amount = body.amount;
  if (body.method !== undefined) updateData.method = body.method;
  if (body.type !== undefined) updateData.type = body.type;
  if (body.status !== undefined) updateData.status = body.status;
  if (body.notes !== undefined) updateData.notes = body.notes;

  const paymentRaw = await (Payment.findByIdAndUpdate(id, updateData, {
    returnDocument: 'after',
  }).lean() as unknown);
  if (!paymentRaw) return notFound(c, 'Payment');

  const payment = paymentRaw as Record<string, unknown>;
  await updateInvoicePaymentStatus(String(payment.invoiceId));

  const user = c.get('user');
  await writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'payment',
    resourceId: id,
    details: updateData,
  });

  logger.info({ paymentId: id, fields: Object.keys(updateData) }, 'Payment updated');

  // The resident is waiting on this record: an edited payment changes what they
  // owe, so they are told. A failed push never undoes the edit.
  const regional = await getActiveRegionalProfile();
  await notifyTenantOfPayment(payment.tenantId, {
    title: 'Payment updated',
    body:
      updateData.amount !== undefined
        ? `The office changed your payment to ${formatMoney(updateData.amount, regional)}.`
        : 'The office updated your payment.',
    type: 'payment_reminder',
    data: { paymentId: id },
  });

  return c.json({ success: true, data: payment });
});

// ── POST /payments/:id/verify ──────────────────────────
payments.post(
  '/:id/verify',
  authGuard,
  adminOnly,
  zValidator('json', verifyPaymentSchema),
  async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid payment ID');

    const body = c.req.valid('json');
    const adminId = c.get('user').sub;

    const existing = (await Payment.findById(id).lean()) as unknown as Record<
      string,
      unknown
    > | null;
    if (!existing) return notFound(c, 'Payment');
    if (existing.status !== 'pending_verification') {
      return c.json(
        {
          success: false,
          error: {
            code: 'PAYMENT_NOT_PENDING_VERIFICATION',
            message: `Only pending verification payments can be verified (current: ${String(existing.status)}).`,
          },
        },
        422,
      );
    }

    const setData: Record<string, unknown> = {
      verifiedBy: new mongoose.Types.ObjectId(adminId),
    };

    if (body.notes) {
      const existingNotes = (existing.notes as string) ?? '';
      setData.notes = existingNotes
        ? `${existingNotes} | Admin: ${body.notes}`
        : `Admin: ${body.notes}`;
    }

    if (body.approved) {
      // D8: same recheck as /verify-utr — never settle a submitted amount
      // the current balance no longer covers.
      const submittedAmount = roundMoney((existing.amount as number) ?? 0);
      const settlement = await settlementForVerify(existing.invoiceId);
      if (settlement.balance == null || submittedAmount > roundMoney(settlement.balance)) {
        return paymentBalanceConflict(
          c,
          {
            invoiceId: String(existing.invoiceId ?? ''),
            amount: submittedAmount,
            balance: settlement.balance,
            paidAmount: settlement.paidAmount,
            reason: settlement.balance == null ? 'verify_balance_unknown' : 'verify_balance_moved',
          },
          VERIFY_BALANCE_CONFLICT_MESSAGE,
          'UTR verification refused: the balance moved since submission',
        );
      }
      setData.status = 'paid';
      setData.paidAt = new Date();
    } else {
      // A rejection is evidence too: keep the UTR and screenshot on the row.
      setData.status = 'rejected';
    }
    const updateDoc: Record<string, unknown> = { $set: setData };

    const paymentRaw = await (Payment.findOneAndUpdate(
      safeFilter({ _id: id, status: 'pending_verification' }),
      updateDoc,
      { returnDocument: 'after' },
    ).lean() as unknown);
    if (!paymentRaw) {
      return c.json(
        {
          success: false,
          error: {
            code: 'PAYMENT_VERIFICATION_CONFLICT',
            message: 'Payment verification state changed before this decision could be saved.',
          },
        },
        422,
      );
    }

    const payment = paymentRaw as Record<string, unknown>;
    await updateInvoicePaymentStatus(String(payment.invoiceId));

    logger.info({ paymentId: id, approved: body.approved, adminId }, 'Payment verified');

    await writeAuditLog({
      userId: adminId,
      action: 'payment_verify',
      resource: 'payment',
      resourceId: id,
      details: {
        invoiceId: payment.invoiceId,
        tenantId: payment.tenantId,
        approved: body.approved,
        notes: body.notes,
      },
    });

    // The resident is waiting on this verdict, approved or not.
    const regional = await getActiveRegionalProfile();
    const amount = (payment.amount as number) ?? 0;
    const month = String(payment.month ?? '');
    const invoiceId = String(payment.invoiceId ?? '');
    if (body.approved) {
      await notifyTenantOfPayment(payment.tenantId, {
        title: 'Payment verified',
        body: `Your payment of ${formatMoney(amount, regional)} for ${formatHumanMonth(month, regional)} has been verified.`,
        type: 'payment_verified',
        data: { paymentId: id, invoiceId },
      });
      publishEvent('payment_verified', {
        paymentId: id,
        tenantId: String(payment.tenantId ?? ''),
        invoiceId,
        amount,
        month,
        status: 'paid',
        verifiedBy: adminId,
      });
    } else {
      const settlement = await settlementForVerify(payment.invoiceId);
      await notifyTenantOfPayment(payment.tenantId, {
        title: 'Payment not verified',
        body:
          `Your payment of ${formatMoney(amount, regional)} for ${formatHumanMonth(month, regional)} was not verified. ` +
          `${stillDueSentence(settlement.balance)}` +
          (body.notes ? ` Reason: ${body.notes}` : ''),
        type: 'payment_reminder',
        data: { paymentId: id, invoiceId },
      });
    }

    return c.json({ success: true, data: payment });
  },
);

// ── POST /payments/:id/void — void a paid payment (admin only) ──
// Returns money to owed state: status -> cancelled + invoice re-sync.
payments.post(
  '/:id/void',
  authGuard,
  adminOnly,
  zValidator('json', z.strictObject({ notes: z.string().min(1).max(500) })),
  async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid payment ID');

    const body = c.req.valid('json');
    const adminId = c.get('user').sub;

    const payment = await Payment.findById(id);
    if (!payment) return notFound(c, 'Payment');
    if (payment.status !== 'paid') {
      return c.json(
        {
          success: false,
          error: {
            code: 'PAYMENT_NOT_PAID',
            message: `Only paid payments can be voided (current: ${payment.status}).`,
          },
        },
        422,
      );
    }

    const existingNotes = (payment.notes as string) ?? '';
    const voidNotes = existingNotes
      ? `${existingNotes} | Void: ${body.notes}`
      : `Void: ${body.notes}`;
    const voided = await Payment.findOneAndUpdate(
      safeFilter({ _id: id, status: 'paid' }),
      {
        $set: {
          status: 'cancelled',
          notes: voidNotes,
          voidedBy: new mongoose.Types.ObjectId(adminId),
          voidedAt: new Date(),
          voidReason: body.notes,
        },
      },
      { returnDocument: 'after' },
    ).lean();
    if (!voided) {
      return c.json(
        {
          success: false,
          error: {
            code: 'PAYMENT_VOID_CONFLICT',
            message: 'Payment state changed before this void could be saved.',
          },
        },
        422,
      );
    }
    // A void reverses the cash row, not the resident's obligation. Restore
    // one open obligation for the unpaid balance so the ledger keeps showing
    // what is owed; the canonical status write then reconciles duplicates.
    const settlementAfterVoid = await getInvoiceSettlement(String(payment.invoiceId), undefined);
    // F1-34: a null balance (missing/unknown-total invoice) must not rest
    // on a confident 0 — flag the orphan in the audit row below and log it.
    const invoiceBalanceUnknown = settlementAfterVoid.balance == null;
    if (invoiceBalanceUnknown) {
      logger.error(
        {
          paymentId: id,
          invoiceId: String(payment.invoiceId),
          tenantId: String(payment.tenantId),
        },
        'Void: invoice balance unknown, obligation could not be restored',
      );
    }
    const obligation = settlementAfterVoid.balance ?? 0;
    if (obligation > 0.01) {
      const openRowRef = await findOpenInvoicePaymentRow(String(payment.invoiceId));
      const openRow = openRowRef?._id ? await Payment.findById(String(openRowRef._id)) : null;
      if (openRow) {
        const openDoc = openRow as {
          amount?: number;
          month?: string;
          dueDate?: Date;
          save: () => Promise<unknown>;
        };
        openDoc.amount = roundMoney(obligation);
        openDoc.month = String(payment.month ?? openDoc.month ?? '');
        openDoc.dueDate = payment.dueDate as Date;
        await openDoc.save();
      } else {
        await paymentCreate({
          tenantId: payment.tenantId,
          invoiceId: payment.invoiceId,
          amount: roundMoney(obligation),
          type: payment.type ?? 'rent',
          method: payment.method ?? 'upi',
          status: 'pending',
          month: payment.month,
          dueDate: payment.dueDate ?? resolveInvoiceDueDate({ month: payment.month }),
        });
      }
    }
    await updateInvoicePaymentStatus(String(payment.invoiceId));

    await writeAuditLog({
      userId: adminId,
      action: 'void',
      resource: 'payment',
      resourceId: id,
      details: {
        voided: true,
        invoiceId: String(payment.invoiceId),
        notes: body.notes,
        ...(invoiceBalanceUnknown ? { invoiceBalanceUnknown: true } : {}),
      },
    });

    // The money went back to owed: the resident owes it again and must know.
    const regional = await getActiveRegionalProfile();
    const voidedAmount = (payment.amount as number) ?? 0;
    const voidedMonth = String(payment.month ?? '');
    await notifyTenantOfPayment(payment.tenantId, {
      title: 'Payment voided',
      body:
        `Your payment of ${formatMoney(voidedAmount, regional)} for ${formatHumanMonth(voidedMonth, regional)} was voided, ` +
        `so the amount is due again.` +
        (body.notes ? ` Reason: ${body.notes}` : ''),
      type: 'payment_reminder',
      data: { paymentId: id, invoiceId: String(payment.invoiceId) },
    });

    return c.json({ success: true, data: voided });
  },
);

// ── DELETE /payments/:id ────────────────────────────────
// Hard deletion is disabled for money records. A payment is evidence of money
// moved or promised; corrections use POST /payments/:id/void so the row and
// its audit trail stay on the ledger.
payments.delete('/:id', authGuard, adminOnly, async (c) => {
  return c.json(
    {
      success: false,
      error: {
        code: 'HARD_DELETE_DISABLED',
        message:
          'Payment records cannot be deleted. Void a paid payment or cancel an open payment instead; the record and audit trail must remain.',
      },
    },
    410,
  );
});

export default payments;

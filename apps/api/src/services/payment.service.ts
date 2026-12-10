import mongoose from 'mongoose';
import { Payment } from '../models/payment.js';
import { Invoice } from '../models/invoice.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { User } from '../models/user.js';
import { Room } from '../models/room.js';
import { AppConfig } from '../models/appConfig.js';
import { generateUpiQr, generateTransactionRef, getPgUpiConfig } from '../lib/upi.js';
import { buildWhatsAppUrl, formatInvoiceShareText } from '../lib/whatsapp.js';
import { logger } from '../lib/logger.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { parseId, safeFilter } from '../lib/routeUtils.js';
import { AppError, ForbiddenError, ResourceNotFoundError, ValidationError } from '../lib/errors.js';
import {
  updateInvoicePaymentStatus,
  getInvoiceBalance,
} from './payment-status.service.js';

// ── Cast helpers (Mongoose 9) ───────────────────────────
type CreateFn = (doc: Record<string, unknown>) => Promise<unknown>;
type FindFn = (filter: Record<string, unknown>) => Promise<unknown[]>;
type FindOneFn = (filter: Record<string, unknown>) => Promise<unknown>;
type CountFn = (filter: Record<string, unknown>) => Promise<number>;
type AggregateFn = (pipeline: unknown[]) => Promise<unknown[]>;

const paymentFind = Payment.find.bind(Payment) as unknown as FindFn;
const paymentFindOne = Payment.findOne.bind(Payment) as unknown as FindOneFn;
const paymentCreate = Payment.create.bind(Payment) as unknown as CreateFn;
const paymentAggregate = Payment.aggregate.bind(Payment) as unknown as AggregateFn;
const paymentCountDocs = Payment.countDocuments.bind(Payment) as unknown as CountFn;
const invoiceFindOne = Invoice.findOne.bind(Invoice) as unknown as FindOneFn;
const tenantFindOne = Tenant.findOne.bind(Tenant) as unknown as FindOneFn;

export interface PaymentAuthActor {
  sub: string;
  role: string;
}

export interface ListPaymentsParams {
  page: number;
  limit: number;
  sort: string;
  order: string;
  skip: number;
  status?: string;
  month?: string;
  tenantId?: string;
  roomId?: string;
  method?: string;
  type?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
}

export interface OfflinePaymentInput {
  tenantId: string;
  invoiceId: string;
  amount: number;
  method: 'cash' | 'bank_transfer' | 'other' | 'upi';
  type?: 'rent' | 'electricity' | 'deposit' | 'laundry' | 'other';
  paidAt: string;
  notes?: string;
}

export interface SubmitUtrInput {
  invoiceId: string;
  utrNumber: string;
  screenshotUrl?: string;
}

export interface VerifyUtrInput {
  status: 'paid' | 'rejected';
  notes?: string;
}

export interface UpdatePaymentInput {
  amount?: number;
  method?: 'upi' | 'cash' | 'bank_transfer' | 'other';
  type?: 'rent' | 'electricity' | 'deposit' | 'laundry' | 'other';
  status?: 'pending' | 'pending_verification' | 'overdue' | 'cancelled';
  notes?: string;
}

export interface VerifyPaymentInput {
  approved: boolean;
  notes?: string;
}

/** Default due date: 5th of the invoice billing month. */
function dueDateForMonth(month: string): Date {
  const [year, monthNum] = month.split('-').map(Number);
  return new Date(year!, monthNum! - 1, 5);
}

function resolveInvoiceDueDate(invoice: Record<string, unknown>): Date {
  if (invoice.dueDate) {
    const d = new Date(invoice.dueDate as string | Date);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return dueDateForMonth(String(invoice.month ?? ''));
}

/** Map lean payment so FE can use tenant.user / invoiceNumber consistently. */
export function mapPayment(doc: Record<string, unknown>) {
  const tenantRaw = doc.tenantId;
  const tenant =
    tenantRaw && typeof tenantRaw === 'object' ? (tenantRaw as Record<string, unknown>) : undefined;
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

/**
 * Payment month summary (collected / expected / pending).
 * Re-exported from routes/payments.ts for backwards test compatibility.
 */
export async function getPaymentsMonthSummary(currentMonth: string): Promise<{
  month: string;
  collected: number;
  expected: number;
  pending: number;
}> {
  const [paidAgg, expectedAgg] = await Promise.all([
    paymentAggregate([
      { $match: { status: 'paid', month: currentMonth } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    paymentAggregate([
      { $match: { month: currentMonth, status: { $ne: 'cancelled' } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
  ]);

  const collected = ((paidAgg as Array<Record<string, unknown>>)[0]?.total as number) ?? 0;
  const expected = ((expectedAgg as Array<Record<string, unknown>>)[0]?.total as number) ?? 0;

  return {
    month: currentMonth,
    collected,
    expected,
    pending: expected - collected,
  };
}

export async function listPayments(params: ListPaymentsParams): Promise<{
  data: unknown;
  meta: { total: number; page: number; limit: number; totalPages: number };
}> {
  const {
    page,
    limit,
    sort,
    order,
    skip,
    status,
    month,
    tenantId,
    roomId,
    method,
    type,
    search,
    fromDate,
    toDate,
  } = params;

  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (month) filter.month = month;
  if (method) filter.method = method;
  if (type) filter.type = type;
  if (tenantId) {
    const parsed = parseId(tenantId);
    if (!parsed) throw new ValidationError('Invalid tenantId');
    filter.tenantId = new mongoose.Types.ObjectId(parsed);
  }
  if (roomId) {
    const parsed = parseId(roomId);
    if (!parsed) throw new ValidationError('Invalid roomId');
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

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const [matchingUsers, matchingRooms, matchingInvoices] = await Promise.all([
      User.find({
        $or: [
          { name: { $regex: escaped, $options: 'i' } },
          { phone: { $regex: escaped, $options: 'i' } },
          { email: { $regex: escaped, $options: 'i' } },
        ],
      })
        .select('_id')
        .lean(),
      Room.find({ roomNumber: { $regex: escaped, $options: 'i' } })
        .select('_id')
        .lean(),
      Invoice.find({ invoiceNumber: { $regex: escaped, $options: 'i' } })
        .select('_id')
        .lean(),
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
      { utrNumber: { $regex: escaped, $options: 'i' } },
      ...(tenantIds.length > 0 ? [{ tenantId: { $in: tenantIds } }] : []),
      ...(invoiceIds.length > 0 ? [{ invoiceId: { $in: invoiceIds } }] : []),
    ];
  }

  const [data, total] = await Promise.all([
    Payment.find(filter as Record<string, unknown>)
      .sort({ [sort]: order === 'asc' ? 1 : -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'tenantId',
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
      .lean() as unknown,
    paymentCountDocs(filter as Record<string, unknown>),
  ]);

  return {
    data,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
}

export async function getPaymentStatusCounts(month?: string): Promise<Record<string, number>> {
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

  return counts;
}

export async function getPaymentTrend(monthsInput: number): Promise<
  Array<{ month: string; collected: number; expected: number }>
> {
  const months = Math.min(12, Math.max(1, Math.floor(monthsInput || 6)));
  const now = new Date();
  const monthKeys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    monthKeys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  const collectedAgg = (await paymentAggregate([
    { $match: { status: 'paid', month: { $in: monthKeys } } },
    { $group: { _id: '$month', total: { $sum: '$amount' } } },
  ])) as Array<Record<string, unknown>>;
  const expectedAgg = (await paymentAggregate([
    { $match: { month: { $in: monthKeys }, status: { $ne: 'cancelled' } } },
    { $group: { _id: '$month', total: { $sum: '$amount' } } },
  ])) as Array<Record<string, unknown>>;

  const collectedMap = new Map(collectedAgg.map((r) => [String(r._id), (r.total as number) ?? 0]));
  const expectedMap = new Map(expectedAgg.map((r) => [String(r._id), (r.total as number) ?? 0]));

  return monthKeys.map((month) => ({
    month,
    collected: collectedMap.get(month) ?? 0,
    expected: expectedMap.get(month) ?? 0,
  }));
}

export async function getMyPayments(userId: string): Promise<unknown> {
  const tenantRaw = await tenantFindOne(safeFilter({ userId }));
  if (!tenantRaw) throw new ResourceNotFoundError('Tenant profile');

  const tenant = tenantRaw as Record<string, unknown>;
  return Payment.find(safeFilter({ tenantId: tenant._id }))
    .sort({ createdAt: -1 } as Record<string, 1 | -1>)
    .populate({
      path: 'tenantId',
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
    .lean() as unknown;
}

export async function recordOfflinePayment(
  body: OfflinePaymentInput,
  adminId: string,
): Promise<unknown> {
  if (!parseId(body.tenantId) || !parseId(body.invoiceId)) {
    throw new ValidationError('Invalid tenantId or invoiceId');
  }

  const invoiceRaw = await invoiceFindOne(
    safeFilter({ _id: new mongoose.Types.ObjectId(body.invoiceId) }),
  );
  if (!invoiceRaw) throw new ResourceNotFoundError('Invoice');

  const invoice = invoiceRaw as Record<string, unknown>;
  const invoiceTenantId = String(invoice.tenantId ?? '');

  if (invoiceTenantId !== body.tenantId) {
    throw new AppError('tenantId does not match the invoice tenant', 400, 'TENANT_INVOICE_MISMATCH');
  }

  const invoiceStatus = String(invoice.status ?? '');
  const payableStatuses = new Set(['draft', 'sent', 'partial', 'overdue']);
  if (!payableStatuses.has(invoiceStatus)) {
    throw new AppError(
      `Cannot record offline payment on invoice with status "${invoiceStatus}"`,
      400,
      'INVOICE_NOT_PAYABLE',
    );
  }

  const invoiceTotal = (invoice.totalAmount as number) ?? 0;
  const paidRows = (await paymentFind(
    safeFilter({
      invoiceId: new mongoose.Types.ObjectId(body.invoiceId),
      status: 'paid',
    }),
  )) as Array<Record<string, unknown>>;
  const alreadyPaid = paidRows.reduce((sum, p) => sum + ((p.amount as number) ?? 0), 0);
  const balance = Math.max(0, invoiceTotal - alreadyPaid);

  if (body.amount > balance + 0.001) {
    throw new AppError(
      `Amount exceeds remaining balance of ₹${balance.toFixed(2)}`,
      400,
      'AMOUNT_EXCEEDS_BALANCE',
    );
  }

  const dueDate = resolveInvoiceDueDate(invoice);
  const paidAt = new Date(body.paidAt);
  if (Number.isNaN(paidAt.getTime())) {
    throw new AppError('paidAt must be a valid ISO 8601 datetime', 400, 'INVALID_PAID_AT');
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
    save: () => Promise<unknown>;
  }>;

  let paymentResult: unknown;
  const paymentType = body.type ?? 'rent';

  if (openPayments.length > 0) {
    const primary = openPayments[0]!;
    primary.amount = body.amount;
    primary.method = body.method;
    if (body.type !== undefined) primary.type = body.type;
    primary.status = 'paid';
    primary.paidAt = paidAt;
    primary.verifiedBy = new mongoose.Types.ObjectId(adminId);
    primary.dueDate = dueDate;
    if (body.notes !== undefined) primary.notes = body.notes;
    await primary.save();
    paymentResult = primary;

    for (const extra of openPayments.slice(1)) {
      extra.status = 'cancelled';
      await extra.save();
    }

    const remaining = Math.max(0, balance - body.amount);
    if (remaining > 0.01) {
      await paymentCreate({
        tenantId: new mongoose.Types.ObjectId(body.tenantId),
        invoiceId: new mongoose.Types.ObjectId(body.invoiceId),
        amount: remaining,
        type: (primary.type as string | undefined) ?? paymentType,
        method: 'upi',
        status: 'pending',
        month: invoice.month,
        dueDate,
      });
    }
  } else {
    paymentResult = await paymentCreate({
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
    });

    const remaining = Math.max(0, balance - body.amount);
    if (remaining > 0.01) {
      await paymentCreate({
        tenantId: new mongoose.Types.ObjectId(body.tenantId),
        invoiceId: new mongoose.Types.ObjectId(body.invoiceId),
        amount: remaining,
        type: paymentType,
        method: 'upi',
        status: 'pending',
        month: invoice.month,
        dueDate,
      });
    }
  }

  await updateInvoicePaymentStatus(body.invoiceId);

  const paymentId = String(
    (paymentResult as Record<string, unknown>)?._id ??
      (paymentResult as Record<string, unknown>)?.id ??
      '',
  );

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
    },
  });

  logger.info(
    { paymentId, tenantId: body.tenantId, invoiceId: body.invoiceId },
    'Offline payment recorded',
  );

  return paymentResult;
}

export async function generateInvoiceQrCode(
  invoiceId: string,
  user: PaymentAuthActor,
): Promise<Record<string, unknown>> {
  const invoiceRaw = await invoiceFindOne(
    safeFilter({ _id: new mongoose.Types.ObjectId(invoiceId) }),
  );
  if (!invoiceRaw) throw new ResourceNotFoundError('Invoice');

  const invoice = invoiceRaw as Record<string, unknown>;

  if (user.role === 'tenant') {
    const tenantRaw = await tenantFindOne(safeFilter({ userId: user.sub }));
    if (!tenantRaw) throw new ResourceNotFoundError('Tenant profile');
    if (String((tenantRaw as Record<string, unknown>)._id) !== String(invoice.tenantId)) {
      throw new ForbiddenError('Access denied.');
    }
  } else if (user.role === 'guardian') {
    const guardian = await Guardian.findOne(
      safeFilter({ userId: user.sub, tenantId: invoice.tenantId, isActive: true }),
    ).lean();
    if (!guardian) {
      throw new ForbiddenError('Access denied.');
    }
  } else if (user.role !== 'admin') {
    throw new ForbiddenError('Access denied.');
  }

  if (invoice.status === 'paid' || invoice.status === 'cancelled') {
    throw new AppError('Invoice is not payable', 400, 'INVOICE_NOT_PAYABLE');
  }

  const balance = await getInvoiceBalance(
    String(invoice._id),
    invoice.totalAmount as number | undefined,
  );
  if (balance <= 0) {
    throw new AppError('Invoice has no remaining balance', 400, 'INVOICE_PAID');
  }

  const tenantRaw = await Tenant.findById(invoice.tenantId).populate('user').lean();
  if (!tenantRaw) throw new ResourceNotFoundError('Tenant');

  const tenant = tenantRaw as unknown as Record<string, unknown>;
  const userInfo = (tenant.userId as unknown as Record<string, unknown> | null) ?? {};
  const roomInfo = (tenant.roomId as unknown as Record<string, unknown> | null) ?? {};

  const upiConfig = await getPgUpiConfig();
  const txnRef = generateTransactionRef(invoice.invoiceNumber as string);
  const note = `Invoice ${invoice.invoiceNumber}`;

  const { qrDataUrl, upiDeepLink } = await generateUpiQr({
    upiId: upiConfig.upiId,
    payeeName: upiConfig.upiPayeeName,
    amount: balance,
    transactionNote: note,
    transactionRef: txnRef,
  });

  const shareText = formatInvoiceShareText({
    tenantName: (userInfo.name as string) ?? 'Tenant',
    roomNumber: (roomInfo.roomNumber as string) ?? 'Unknown',
    month: invoice.month as string,
    totalAmount: balance,
    invoiceNumber: invoice.invoiceNumber as string,
    upiId: upiConfig.upiId,
  });

  const whatsAppUrl = buildWhatsAppUrl((userInfo.phone as string) ?? '+910000000000', shareText);

  return {
    qrDataUrl,
    upiDeepLink,
    amount: balance,
    invoiceTotal: invoice.totalAmount,
    upiId: upiConfig.upiId,
    payeeName: upiConfig.upiPayeeName,
    invoiceNumber: invoice.invoiceNumber,
    transactionRef: txnRef,
    whatsAppUrl,
    shareText,
  };
}

export async function submitUtrPayment(
  body: SubmitUtrInput,
  userId: string,
): Promise<{ data: unknown; created: boolean }> {
  const invoiceRaw = await invoiceFindOne(
    safeFilter({ _id: new mongoose.Types.ObjectId(body.invoiceId) }),
  );
  if (!invoiceRaw) throw new ResourceNotFoundError('Invoice');

  const invoice = invoiceRaw as Record<string, unknown>;

  const tenantRaw = await tenantFindOne(safeFilter({ userId }));
  if (!tenantRaw) throw new ResourceNotFoundError('Tenant profile');
  const tenant = tenantRaw as Record<string, unknown>;

  if (String(invoice.tenantId) !== String(tenant._id)) {
    throw new ForbiddenError('Access denied.');
  }

  if (invoice.status === 'paid' || invoice.status === 'cancelled') {
    throw new AppError('Invoice is not payable', 400, 'INVOICE_NOT_PAYABLE');
  }

  const balance = await getInvoiceBalance(
    String(invoice._id),
    invoice.totalAmount as number | undefined,
  );
  if (balance <= 0) {
    throw new AppError('Invoice has no remaining balance', 400, 'INVOICE_PAID');
  }

  const existingUtr = await paymentFindOne(safeFilter({ utrNumber: body.utrNumber }));
  if (existingUtr) {
    throw new AppError('This UTR number has already been submitted.', 409, 'DUPLICATE_UTR');
  }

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
      type: 'rent',
      method: 'upi',
      status: 'pending_verification',
      month: invoice.month,
      dueDate: resolveInvoiceDueDate(invoice),
      utrNumber: body.utrNumber,
      screenshotUrl: body.screenshotUrl ?? null,
    });

    logger.info(
      { paymentId: (newPayment as Record<string, unknown>)._id, utr: body.utrNumber },
      'UTR submitted',
    );

    return { data: newPayment, created: true };
  }

  const updated = await (Payment.findByIdAndUpdate(
    openRow._id,
    {
      utrNumber: body.utrNumber,
      screenshotUrl: body.screenshotUrl ?? openRow.screenshotUrl ?? null,
      status: 'pending_verification',
      amount: balance,
    },
    { returnDocument: 'after' },
  ).lean() as unknown);

  logger.info(
    { paymentId: openRow._id, utr: body.utrNumber },
    'UTR submitted (existing payment updated)',
  );

  return { data: updated, created: false };
}

export async function verifyUtrPayment(
  paymentId: string,
  body: VerifyUtrInput,
  adminId: string,
): Promise<Record<string, unknown>> {
  const setData: Record<string, unknown> = {
    verifiedBy: new mongoose.Types.ObjectId(adminId),
  };

  if (body.notes) {
    const existing = (await Payment.findById(paymentId).lean()) as unknown as Record<
      string,
      unknown
    > | null;
    if (existing) {
      const existingNotes = (existing.notes as string) ?? '';
      setData.notes = existingNotes
        ? `${existingNotes} | Admin: ${body.notes}`
        : `Admin: ${body.notes}`;
    }
  }

  let updateDoc: Record<string, unknown>;
  if (body.status === 'paid') {
    setData.status = 'paid';
    setData.paidAt = new Date();
    updateDoc = { $set: setData };
  } else {
    setData.status = 'pending';
    updateDoc = { $set: setData, $unset: { utrNumber: 1, screenshotUrl: 1 } };
  }

  const paymentRaw = await (Payment.findByIdAndUpdate(paymentId, updateDoc, {
    returnDocument: 'after',
  }).lean() as unknown);
  if (!paymentRaw) throw new ResourceNotFoundError('Payment');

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

  return payment;
}

export async function listPendingVerificationPayments(pagination: {
  page: number;
  limit: number;
  skip: number;
}): Promise<{
  data: ReturnType<typeof mapPayment>[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}> {
  const { page, limit, skip } = pagination;
  const [data, total] = await Promise.all([
    Payment.find(safeFilter({ status: 'pending_verification' }))
      .sort({ createdAt: -1 } as Record<string, -1>)
      .skip(skip)
      .limit(limit)
      .populate({ path: 'tenantId', populate: { path: 'userId', select: 'name email phone' } })
      .populate({
        path: 'tenantId',
        populate: {
          path: 'roomId',
          select: 'roomNumber floor',
          populate: { path: 'floor', select: 'label floorNumber' },
        },
      })
      .populate('invoiceId')
      .lean() as unknown,
    paymentCountDocs(safeFilter({ status: 'pending_verification' })),
  ]);

  return {
    data: (data as Record<string, unknown>[]).map(mapPayment),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
}

async function assertPaymentAccess(
  payment: Record<string, unknown>,
  user: PaymentAuthActor,
): Promise<void> {
  if (user.role === 'admin') return;

  if (user.role === 'tenant') {
    const tenantInfo = payment.tenantId as Record<string, unknown> | null;
    const tenantUserId = tenantInfo?.userId as Record<string, unknown> | null;
    if (tenantUserId?._id?.toString() !== user.sub) {
      throw new ForbiddenError('Access denied.');
    }
    return;
  }

  if (user.role === 'guardian') {
    const tenantInfo = payment.tenantId as Record<string, unknown> | null;
    const targetTenantId = tenantInfo?._id;
    const guardian = await Guardian.findOne(
      safeFilter({ userId: user.sub, tenantId: targetTenantId, isActive: true }),
    ).lean();
    if (!guardian) {
      throw new ForbiddenError('Access denied.');
    }
    return;
  }

  throw new ForbiddenError('Access denied.');
}

async function fetchPopulatedPayment(id: string): Promise<Record<string, unknown>> {
  const paymentRaw = await (Payment.findById(id)
    .populate({ path: 'tenantId', populate: { path: 'userId', select: 'name email phone' } })
    .populate({
      path: 'tenantId',
      populate: {
        path: 'roomId',
        select: 'roomNumber floor',
        populate: { path: 'floor', select: 'label floorNumber' },
      },
    })
    .populate('invoiceId')
    .lean() as unknown);

  if (!paymentRaw) throw new ResourceNotFoundError('Payment');
  return paymentRaw as Record<string, unknown>;
}

export async function getPaymentReceipt(
  id: string,
  user: PaymentAuthActor,
): Promise<Record<string, unknown>> {
  const payment = await fetchPopulatedPayment(id);
  await assertPaymentAccess(payment, user);

  const config = await AppConfig.findOne().lean();
  const pgBranding = config
    ? {
        pgName: config.pgName,
        tagline: config.tagline,
        address: config.address,
        phone: config.phone,
        email: config.email,
        gstNumber: config.gstNumber,
        upiId: config.upiId,
        upiPayeeName: config.upiPayeeName,
      }
    : null;

  return { ...payment, pgBranding };
}

export async function getPaymentById(
  id: string,
  user: PaymentAuthActor,
): Promise<ReturnType<typeof mapPayment>> {
  const payment = await fetchPopulatedPayment(id);
  await assertPaymentAccess(payment, user);
  return mapPayment(payment);
}

export async function updatePayment(
  id: string,
  body: UpdatePaymentInput,
  adminId: string,
): Promise<Record<string, unknown>> {
  if (Object.keys(body).length === 0) throw new ValidationError('No fields to update');

  const existing = (await Payment.findById(id).lean()) as unknown as Record<string, unknown> | null;
  if (!existing) throw new ResourceNotFoundError('Payment');

  if (existing.status === 'paid') {
    throw new AppError(
      'Paid payments cannot be edited. Use a dedicated void/adjust flow if needed.',
      422,
      'PAYMENT_LOCKED',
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
  if (!paymentRaw) throw new ResourceNotFoundError('Payment');

  const payment = paymentRaw as Record<string, unknown>;
  await updateInvoicePaymentStatus(String(payment.invoiceId));

  await writeAuditLog({
    userId: adminId,
    action: 'update',
    resource: 'payment',
    resourceId: id,
    details: updateData,
  });

  logger.info({ paymentId: id, fields: Object.keys(updateData) }, 'Payment updated');
  return payment;
}

export async function verifyPayment(
  id: string,
  body: VerifyPaymentInput,
  adminId: string,
): Promise<Record<string, unknown>> {
  const setData: Record<string, unknown> = {
    verifiedBy: new mongoose.Types.ObjectId(adminId),
  };

  if (body.notes) {
    const existing = (await Payment.findById(id).lean()) as unknown as Record<
      string,
      unknown
    > | null;
    if (existing) {
      const existingNotes = (existing.notes as string) ?? '';
      setData.notes = existingNotes
        ? `${existingNotes} | Admin: ${body.notes}`
        : `Admin: ${body.notes}`;
    }
  }

  let updateDoc: Record<string, unknown>;
  if (body.approved) {
    setData.status = 'paid';
    setData.paidAt = new Date();
    updateDoc = { $set: setData };
  } else {
    setData.status = 'pending';
    updateDoc = { $set: setData, $unset: { utrNumber: 1, screenshotUrl: 1 } };
  }

  const paymentRaw = await (Payment.findByIdAndUpdate(id, updateDoc, {
    returnDocument: 'after',
  }).lean() as unknown);
  if (!paymentRaw) throw new ResourceNotFoundError('Payment');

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

  return payment;
}

export async function voidPayment(
  id: string,
  notes: string | undefined,
  adminId: string,
): Promise<unknown> {
  const payment = await Payment.findById(id);
  if (!payment) throw new ResourceNotFoundError('Payment');

  if (payment.status !== 'paid') {
    throw new AppError(
      `Only paid payments can be voided (current: ${payment.status}).`,
      422,
      'PAYMENT_NOT_PAID',
    );
  }

  payment.status = 'cancelled';
  if (notes) {
    const existingNotes = (payment.notes as string) ?? '';
    payment.notes = existingNotes ? `${existingNotes} | Void: ${notes}` : `Void: ${notes}`;
  }
  await payment.save();
  await updateInvoicePaymentStatus(String(payment.invoiceId));

  await writeAuditLog({
    userId: adminId,
    action: 'update',
    resource: 'payment',
    resourceId: id,
    details: { voided: true, invoiceId: String(payment.invoiceId), notes },
  });

  return payment;
}

export async function deletePayment(
  id: string,
  adminId: string,
): Promise<{ message: string }> {
  const payment = await Payment.findById(id);
  if (!payment) throw new ResourceNotFoundError('Payment');

  if (payment.status === 'paid') {
    throw new AppError(
      'Cannot delete verified payments. Void the payment instead.',
      422,
      'PAYMENT_VERIFIED',
    );
  }

  const invoiceId = String(payment.invoiceId);
  await Payment.findByIdAndDelete(id);
  await updateInvoicePaymentStatus(invoiceId);

  await writeAuditLog({
    userId: adminId,
    action: 'delete',
    resource: 'payment',
    resourceId: id,
    details: {
      invoiceId,
      amount: payment.amount,
      status: payment.status,
    },
  });

  return { message: 'Payment deleted' };
}

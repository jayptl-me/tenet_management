import mongoose from 'mongoose';
import { Invoice, type IInvoiceDocument, type IInvoiceLineItemSubdoc } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { User } from '../models/user.js';
import { Room } from '../models/room.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { AppConfig } from '../models/appConfig.js';
import { nextInvoiceNumber } from '../models/counter.js';
import { logger } from '../lib/logger.js';
import { safeFilter, parseId } from '../lib/routeUtils.js';
import { AppError, ForbiddenError, ResourceNotFoundError, ValidationError } from '../lib/errors.js';
import { getInvoiceBalance } from './payment-status.service.js';
import { renderInvoicePdf } from './pdf.service.js';
import { buildWhatsAppUrl, formatInvoiceShareText } from '../lib/whatsapp.js';
import { getPgUpiConfig } from '../lib/upi.js';
import { writeAuditLog } from '../lib/write-audit-log.js';

// ── Cast helpers (Mongoose 9 strict types) ─────────────
type FindOneFn = (filter: Record<string, unknown>) => Promise<unknown>;
type FindByIdFn = (id: string) => Promise<unknown>;
type FindLeanFn = (filter: Record<string, unknown>) => Promise<unknown[]>;
type CountFn = (filter: Record<string, unknown>) => Promise<number>;
type CreateFn = (doc: Record<string, unknown>) => Promise<IInvoiceDocument>;
type CreatePaymentFn = (doc: Record<string, unknown>) => Promise<unknown>;

const invoiceFindOne = Invoice.findOne.bind(Invoice) as unknown as FindOneFn;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as CreateFn;
const invoiceCountDocs = Invoice.countDocuments.bind(Invoice) as unknown as CountFn;
const tenantFind = Tenant.find.bind(Tenant) as unknown as FindLeanFn;
const tenantFindOne = Tenant.findOne.bind(Tenant) as unknown as FindOneFn;
const tenantFindById = Tenant.findById.bind(Tenant) as unknown as FindByIdFn;
const tenantCountDocs = Tenant.countDocuments.bind(Tenant) as unknown as CountFn;
const roomFindById = Room.findById.bind(Room) as unknown as FindByIdFn;
const billFindOne = ElectricityBill.findOne.bind(ElectricityBill) as unknown as FindOneFn;
const paymentCreate = Payment.create.bind(Payment) as unknown as CreatePaymentFn;

export interface GenerateResult {
  generated: number;
  skipped: number;
  errors: number;
}

export interface SingleInvoiceData {
  tenantId: string;
  month: string;
  lineItems?: IInvoiceLineItemSubdoc[];
  dueDate?: Date | string;
}

export interface ListInvoicesParams {
  page: number;
  limit: number;
  sort: string;
  order: string;
  skip: number;
  month?: string;
  status?: string;
  tenantId?: string;
  search?: string;
}

export interface UpdateInvoiceInput {
  month?: string;
  tenantId?: string;
  rentAmount?: number;
  electricityAmount?: number;
  otherCharges?: number;
  lineItems?: Array<{ description: string; amount: number }>;
  status?: 'draft' | 'sent' | 'overdue' | 'cancelled';
  dueDate?: string;
}

export interface AuthActor {
  sub: string;
  role: string;
}

/**
 * Generates monthly invoices for all active tenants.
 * Skips tenants that already have an invoice for the given month.
 */
export async function generateMonthlyInvoices(month: string): Promise<GenerateResult> {
  const result: GenerateResult = { generated: 0, skipped: 0, errors: 0 };
  const activeTenants = await tenantFind(safeFilter({ isActive: true }));

  for (const tenantRaw of activeTenants) {
    const tenant = tenantRaw as Record<string, unknown>;
    const tenantId = String(tenant._id ?? '');
    try {
      const existing = await invoiceFindOne(
        safeFilter({
          tenantId: new mongoose.Types.ObjectId(tenantId),
          month,
        }),
      );

      if (existing) {
        result.skipped++;
        continue;
      }

      await generateSingleInvoice({ tenantId, month });
      result.generated++;
    } catch (err) {
      logger.error({ err, tenantId, month }, 'Failed to generate invoice for tenant');
      result.errors++;
    }
  }

  logger.info({ month, ...result }, 'Bulk invoice generation complete');
  return result;
}

/**
 * Generates a single invoice for a specific tenant and month.
 */
export async function generateSingleInvoice(params: SingleInvoiceData): Promise<IInvoiceDocument> {
  const { tenantId, month } = params;

  const tenantRaw = await tenantFindById(tenantId);
  if (!tenantRaw) throw new Error(`Tenant ${tenantId} not found`);

  const tenant = tenantRaw as Record<string, unknown>;
  if (!tenant.isActive) throw new Error(`Tenant ${tenantId} is not active`);

  const roomRaw = await roomFindById(String(tenant.roomId ?? ''));
  if (!roomRaw) throw new Error(`Room not found for tenant ${tenantId}`);

  const room = roomRaw as Record<string, unknown>;

  let lineItems: IInvoiceLineItemSubdoc[];
  let rentAmount = (tenant.monthlyRent as number) ?? 0;
  let electricityAmount = 0;
  let otherCharges = 0;

  if (params.lineItems && params.lineItems.length > 0) {
    lineItems = params.lineItems;
    rentAmount = 0;
    for (const item of lineItems) {
      const descLower = item.description.toLowerCase();
      if (descLower.includes('rent')) {
        rentAmount += item.amount;
      } else if (descLower.includes('electricity') || descLower.includes('power')) {
        electricityAmount += item.amount;
      } else {
        otherCharges += item.amount;
      }
    }
  } else {
    lineItems = [
      {
        description: `Room Rent - Room ${room.roomNumber} (${room.sharingType}-sharing)`,
        amount: rentAmount,
      },
    ];

    // Add electricity charges if a finalized bill exists for the month
    try {
      const share = await calculateElectricityShare(tenantId, month);
      if (share > 0) {
        electricityAmount = share;
        lineItems.push({
          description: `Electricity Charges - ${month}`,
          amount: share,
        });
      }
    } catch {
      // No electricity bill for this month - skip
    }
  }

  const invoiceNumber = await nextInvoiceNumber(month);

  let dueDate: Date;
  if (params.dueDate) {
    dueDate = new Date(params.dueDate);
  } else {
    // Determine due date: 5th of the month
    const [year, monthNum] = month.split('-').map(Number);
    dueDate = new Date(year!, monthNum! - 1, 5);
    const now = new Date();
    if (dueDate < now) {
      dueDate.setMonth(dueDate.getMonth() + 1);
    }
  }

  const invoice = await invoiceCreate({
    invoiceNumber,
    tenantId: new mongoose.Types.ObjectId(tenantId),
    month,
    lineItems,
    rentAmount,
    electricityAmount,
    otherCharges,
    totalAmount: rentAmount + electricityAmount + otherCharges,
    status: 'sent',
    dueDate,
  });

  await paymentCreate({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    invoiceId: invoice._id,
    amount: invoice.totalAmount,
    type: 'rent',
    method: 'upi',
    status: 'pending',
    month,
    dueDate,
  });

  logger.info(
    { invoiceId: invoice._id, tenantId, month, amount: invoice.totalAmount },
    'Invoice generated',
  );

  return invoice;
}

/**
 * Calculates the electricity share for a tenant for a given month.
 */
export async function calculateElectricityShare(tenantId: string, month: string): Promise<number> {
  const tenantRaw = await tenantFindById(tenantId);
  if (!tenantRaw) return 0;

  const tenant = tenantRaw as Record<string, unknown>;
  const tenantRoomIdStr = String(tenant.roomId ?? '');

  const billRaw = await billFindOne(
    safeFilter({
      month,
      status: { $in: ['finalized', 'distributed'] },
    }),
  );

  const bill = billRaw as Record<string, unknown> | null;
  if (!bill) return 0;

  const roomEntries = (bill.roomEntries as Array<Record<string, unknown>>) ?? [];
  const roomEntry = roomEntries.find((entry) => String(entry.roomId ?? '') === tenantRoomIdStr);
  if (!roomEntry) return 0;

  // Count active tenants in this room for the given month.
  // Use the last day of the billing month as the cut-off so tenants
  // who checked out mid-month or moved in late are accurately counted.
  const [year, monthNum] = month.split('-').map(Number);
  const lastDayOfMonth = new Date(year!, monthNum!, 0).getDate();
  const monthEnd = new Date(`${month}-${String(lastDayOfMonth).padStart(2, '0')}`);
  const monthStart = new Date(`${month}-01`);

  const activeRoomTenants = await tenantCountDocs(
    safeFilter({
      roomId: new mongoose.Types.ObjectId(tenantRoomIdStr),
      isActive: true,
      moveInDate: { $lte: monthEnd },
      $or: [{ moveOutDate: { $gte: monthStart } }, { moveOutDate: null }],
    }),
  );

  if (activeRoomTenants === 0) return 0;

  return Math.round(((roomEntry.amount as number) / activeRoomTenants) * 100) / 100;
}

/**
 * Returns the current month in YYYY-MM format.
 */
export function getCurrentMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/** Check role-based access to an invoice. Admin can access all; tenant own; guardian ward. */
export async function canAccessInvoice(
  user: AuthActor,
  invoice: Record<string, unknown>,
): Promise<boolean> {
  if (user.role === 'admin') return true;

  const tenantInfo = invoice.tenantId as Record<string, unknown> | null;
  if (!tenantInfo) return false;

  if (user.role === 'tenant') {
    const tenantUserId = tenantInfo.userId as Record<string, unknown> | null;
    const uid = tenantUserId?._id ? String(tenantUserId._id) : String(tenantUserId ?? '');
    return uid === user.sub;
  }

  if (user.role === 'guardian') {
    const tenantId = tenantInfo._id ? String(tenantInfo._id) : '';
    if (!tenantId) return false;
    const guardian = await Guardian.findOne(
      safeFilter({
        userId: new mongoose.Types.ObjectId(user.sub),
        tenantId: new mongoose.Types.ObjectId(tenantId),
        isActive: true,
      }),
    ).lean();
    return !!guardian;
  }

  return false;
}

export async function listInvoices(params: ListInvoicesParams): Promise<{
  data: unknown;
  meta: { total: number; page: number; limit: number; totalPages: number };
}> {
  const { page, limit, sort, order, skip, month, status, tenantId, search } = params;

  const filter: Record<string, unknown> = {};
  if (month) filter.month = month;
  if (status) {
    if (!['draft', 'sent', 'paid', 'partial', 'overdue', 'cancelled'].includes(status)) {
      throw new ValidationError('Invalid status filter');
    }
    filter.status = status;
  }
  if (tenantId) {
    const parsed = parseId(tenantId);
    if (!parsed) throw new ValidationError('Invalid tenantId');
    filter.tenantId = new mongoose.Types.ObjectId(parsed);
  }

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const [matchingUsers, matchingRooms] = await Promise.all([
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
    ]);

    const userIds = matchingUsers.map((u) => u._id);
    const roomIds = matchingRooms.map((r) => r._id);

    const matchingTenants = (await Tenant.find({
      $or: [{ userId: { $in: userIds } }, { roomId: { $in: roomIds } }],
    } as Record<string, unknown>)
      .select('_id')
      .lean()) as unknown as Array<Record<string, unknown>>;

    const tenantIds = matchingTenants.map((t) => t._id);

    filter.$or = [
      { invoiceNumber: { $regex: escaped, $options: 'i' } },
      ...(tenantIds.length > 0 ? [{ tenantId: { $in: tenantIds } }] : []),
    ];
  }

  const [data, total] = await Promise.all([
    Invoice.find(filter as Record<string, unknown>)
      .sort({ [sort]: order === 'asc' ? 1 : -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .populate({
        path: 'tenantId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          {
            path: 'roomId',
            select: 'roomNumber floorId',
            populate: { path: 'floorId', select: 'label floorNumber' },
          },
        ],
      })
      .lean() as unknown,
    invoiceCountDocs(filter as Record<string, unknown>),
  ]);

  return {
    data,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
}

export async function getInvoiceStatusCounts(month?: string): Promise<Record<string, number>> {
  const match: Record<string, unknown> = {};
  if (month) match.month = month;

  const agg = await Invoice.aggregate([
    ...(Object.keys(match).length > 0 ? [{ $match: match }] : []),
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const counts: Record<string, number> = {
    all: 0,
    draft: 0,
    sent: 0,
    partial: 0,
    paid: 0,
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

export async function previewBulkInvoices(month: string): Promise<{
  month: string;
  activeTenantsCount: number;
  alreadyInvoicedCount: number;
  toGenerateCount: number;
  estimatedTotalAmount: number;
}> {
  if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new ValidationError('month query parameter must be YYYY-MM format');
  }

  const activeTenants = (await Tenant.find(
    safeFilter({ isActive: true }),
  ).lean()) as unknown as Array<Record<string, unknown>>;
  const activeTenantsCount = activeTenants.length;

  const existingInvoices = (await Invoice.find(safeFilter({ month, status: { $ne: 'cancelled' } }))
    .select('tenantId')
    .lean()) as unknown as Array<Record<string, unknown>>;

  const invoicedTenantIds = new Set(existingInvoices.map((inv) => String(inv.tenantId)));
  const eligibleTenants = activeTenants.filter((t) => !invoicedTenantIds.has(String(t._id)));

  const estimatedTotalAmount = eligibleTenants.reduce(
    (sum, t) => sum + ((t.monthlyRent as number) ?? 0),
    0,
  );

  return {
    month,
    activeTenantsCount,
    alreadyInvoicedCount: existingInvoices.length,
    toGenerateCount: eligibleTenants.length,
    estimatedTotalAmount,
  };
}

export async function getMyInvoices(userId: string): Promise<unknown> {
  const tenantRaw = await tenantFindOne(safeFilter({ userId }));
  if (!tenantRaw) throw new ResourceNotFoundError('Tenant profile');

  const tenant = tenantRaw as Record<string, unknown>;
  return Invoice.find(safeFilter({ tenantId: tenant._id }))
    .sort({ month: -1 } as Record<string, -1>)
    .populate('tenantId')
    .lean() as unknown;
}

export async function generateBulkInvoicesWithAudit(
  month: string,
  adminId: string,
): Promise<{ month: string; generated: number; skipped: number; errors: number }> {
  const result = await generateMonthlyInvoices(month);

  writeAuditLog({
    userId: adminId,
    action: 'create',
    resource: 'invoice',
    resourceId: `bulk:${month}`,
    details: {
      month,
      generated: result.generated,
      skipped: result.skipped,
    },
  });

  return { month, generated: result.generated, skipped: result.skipped, errors: result.errors };
}

export async function generateSingleInvoiceWithAudit(
  params: SingleInvoiceData,
  adminId: string,
): Promise<IInvoiceDocument> {
  try {
    const invoice = await generateSingleInvoice(params);

    writeAuditLog({
      userId: adminId,
      action: 'create',
      resource: 'invoice',
      resourceId: String((invoice as unknown as Record<string, unknown>)._id ?? ''),
      details: {
        tenantId: params.tenantId,
        month: params.month,
        invoiceNumber: (invoice as unknown as Record<string, unknown>).invoiceNumber,
        totalAmount: (invoice as unknown as Record<string, unknown>).totalAmount,
      },
    });

    return invoice;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate invoice';
    throw new ValidationError(message);
  }
}

export async function getInvoiceAging(): Promise<{
  buckets: {
    current: { count: number; amount: number };
    days1_30: { count: number; amount: number };
    days31_60: { count: number; amount: number };
    days61_90: { count: number; amount: number };
    days90Plus: { count: number; amount: number };
  };
  totalOutstanding: number;
}> {
  const outstanding = (await Invoice.find(
    safeFilter({ status: { $in: ['sent', 'partial', 'overdue'] } }),
  )
    .select('totalAmount dueDate status month invoiceNumber tenantId')
    .lean()) as unknown as Array<Record<string, unknown>>;

  const paidAgg = (await Payment.aggregate([
    { $match: { status: 'paid' } },
    { $group: { _id: '$invoiceId', total: { $sum: '$amount' } } },
  ])) as Array<Record<string, unknown>>;
  const paidMap = new Map(paidAgg.map((r) => [String(r._id), (r.total as number) ?? 0]));

  const buckets = {
    current: { count: 0, amount: 0 },
    days1_30: { count: 0, amount: 0 },
    days31_60: { count: 0, amount: 0 },
    days61_90: { count: 0, amount: 0 },
    days90Plus: { count: 0, amount: 0 },
  };

  const nowMs = Date.now();
  for (const inv of outstanding) {
    const total = (inv.totalAmount as number) ?? 0;
    const paid = paidMap.get(String(inv._id)) ?? 0;
    const balance = Math.max(0, total - paid);
    if (balance <= 0.001) continue;

    const due = inv.dueDate ? new Date(inv.dueDate as string | Date) : null;
    const dueMs = due && !Number.isNaN(due.getTime()) ? due.getTime() : null;
    const daysPastDue = dueMs != null ? Math.floor((nowMs - dueMs) / (24 * 60 * 60 * 1000)) : 0;

    if (daysPastDue <= 0) {
      buckets.current.count += 1;
      buckets.current.amount += balance;
    } else if (daysPastDue <= 30) {
      buckets.days1_30.count += 1;
      buckets.days1_30.amount += balance;
    } else if (daysPastDue <= 60) {
      buckets.days31_60.count += 1;
      buckets.days31_60.amount += balance;
    } else if (daysPastDue <= 90) {
      buckets.days61_90.count += 1;
      buckets.days61_90.amount += balance;
    } else {
      buckets.days90Plus.count += 1;
      buckets.days90Plus.amount += balance;
    }
  }

  return {
    buckets,
    totalOutstanding:
      buckets.current.amount +
      buckets.days1_30.amount +
      buckets.days31_60.amount +
      buckets.days61_90.amount +
      buckets.days90Plus.amount,
  };
}

export async function getInvoiceDetails(
  id: string,
  user: AuthActor,
): Promise<Record<string, unknown>> {
  const invoiceRaw = await (Invoice.findById(id)
    .populate({
      path: 'tenantId',
      populate: [
        { path: 'userId', select: 'name email phone' },
        {
          path: 'roomId',
          select: 'roomNumber floorId',
          populate: { path: 'floorId', select: 'label floorNumber' },
        },
      ],
    })
    .lean() as unknown);

  if (!invoiceRaw) throw new ResourceNotFoundError('Invoice');

  const invoice = invoiceRaw as Record<string, unknown>;
  if (!(await canAccessInvoice(user, invoice))) {
    throw new ForbiddenError('Access denied.');
  }

  const payments = (await Payment.find(
    safeFilter({
      invoiceId: new mongoose.Types.ObjectId(id),
      status: { $ne: 'cancelled' },
    }),
  )
    .sort({ createdAt: 1 })
    .lean()) as unknown as Array<Record<string, unknown>>;

  const paidAmount = payments
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + ((p.amount as number) ?? 0), 0);
  const totalAmount = (invoice.totalAmount as number) ?? 0;
  const balance = totalAmount - paidAmount;

  const upiConfig = await getPgUpiConfig();
  const tenantInfo = invoice.tenantId as Record<string, unknown> | null;
  const userInfo = tenantInfo?.userId as Record<string, unknown> | null;
  const roomInfo = tenantInfo?.roomId as Record<string, unknown> | null;

  const shareText = formatInvoiceShareText({
    tenantName: (userInfo?.name as string) ?? 'Tenant',
    roomNumber: (roomInfo?.roomNumber as string) ?? 'Unknown',
    month: invoice.month as string,
    totalAmount: invoice.totalAmount as number,
    invoiceNumber: invoice.invoiceNumber as string,
    upiId: upiConfig.upiId,
  });

  const whatsAppUrl = buildWhatsAppUrl((userInfo?.phone as string) ?? '+910000000000', shareText);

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

  let electricityDetails: Record<string, unknown> | null = null;
  const roomIdStr = roomInfo?._id ? String(roomInfo._id) : null;
  if (roomIdStr && invoice.month) {
    const elecBill = (await ElectricityBill.findOne(
      safeFilter({ month: invoice.month }),
    ).lean()) as Record<string, unknown> | null;

    if (elecBill) {
      const roomEntries = (elecBill.roomEntries as Array<Record<string, unknown>>) ?? [];
      const entry = roomEntries.find((e) => {
        const rId =
          typeof e.roomId === 'object' && e.roomId !== null && '_id' in e.roomId
            ? String((e.roomId as { _id: unknown })._id)
            : String(e.roomId ?? '');
        return rId === roomIdStr;
      });

      if (entry) {
        const prev = (entry.previousReading as number) ?? 0;
        const curr = (entry.currentReading as number) ?? 0;
        const units = (entry.unitsConsumed as number) ?? Math.max(0, curr - prev);
        electricityDetails = {
          billId: String(elecBill._id),
          month: elecBill.month,
          billStatus: elecBill.status,
          previousReading: prev,
          currentReading: curr,
          unitsConsumed: units,
          ratePerUnit: (entry.ratePerUnit as number) ?? 0,
          roomTotalAmount: (entry.amount as number) ?? 0,
          tenantShare: (invoice.electricityAmount as number) ?? 0,
          billImageUrl: elecBill.billImageUrl ?? null,
        };
      }
    }
  }

  return {
    ...invoice,
    paidAmount,
    balance,
    payments,
    whatsAppUrl,
    shareText,
    pgBranding,
    electricityDetails,
  };
}

export async function updateInvoice(
  id: string,
  body: UpdateInvoiceInput,
  adminId: string,
): Promise<unknown> {
  const invoice = await Invoice.findById(id);
  if (!invoice) throw new ResourceNotFoundError('Invoice');

  const currentStatus = invoice.status;
  if (currentStatus === 'paid') {
    throw new ValidationError('Paid invoices cannot be edited');
  }
  if (currentStatus === 'cancelled') {
    if (body.status !== 'draft' && body.status !== 'sent') {
      throw new ValidationError('Cancelled invoices can only be reopened to draft or sent');
    }
  } else if (
    currentStatus !== 'draft' &&
    currentStatus !== 'sent' &&
    currentStatus !== 'partial' &&
    currentStatus !== 'overdue'
  ) {
    throw new ValidationError(`Cannot edit invoice with status "${currentStatus}"`);
  }

  if (body.status === 'cancelled' && currentStatus !== 'cancelled') {
    const remaining = await getInvoiceBalance(id, invoice.totalAmount ?? 0);
    if (remaining > 0.001) {
      throw new AppError(
        `Cannot cancel: invoice still has ₹${remaining.toLocaleString('en-IN')} outstanding.`,
        409,
        'INVOICE_HAS_BALANCE',
      );
    }
  }

  if (body.month !== undefined || body.tenantId !== undefined) {
    const checkMonth = body.month ?? invoice.month;
    const checkTenantId = body.tenantId ?? String(invoice.tenantId);
    const exists = await Invoice.findOne(
      safeFilter({
        tenantId: new mongoose.Types.ObjectId(checkTenantId),
        month: checkMonth,
        _id: { $ne: invoice._id },
      }),
    );
    if (exists) {
      throw new AppError(
        'An invoice already exists for this tenant and month.',
        409,
        'DUPLICATE_INVOICE',
      );
    }
  }

  if (body.rentAmount !== undefined) invoice.rentAmount = body.rentAmount;
  if (body.electricityAmount !== undefined) invoice.electricityAmount = body.electricityAmount;
  if (body.otherCharges !== undefined) invoice.otherCharges = body.otherCharges;
  if (body.lineItems !== undefined) invoice.lineItems = body.lineItems;
  if (body.dueDate !== undefined) invoice.dueDate = new Date(body.dueDate);
  if (body.status !== undefined) invoice.status = body.status;

  if (
    body.lineItems === undefined &&
    (body.rentAmount !== undefined ||
      body.electricityAmount !== undefined ||
      body.otherCharges !== undefined)
  ) {
    const items: Array<{ description: string; amount: number }> = [
      { description: 'Monthly Rent', amount: invoice.rentAmount },
    ];
    if (invoice.electricityAmount > 0) {
      items.push({ description: 'Electricity', amount: invoice.electricityAmount });
    }
    if (invoice.otherCharges > 0) {
      items.push({ description: 'Other Charges', amount: invoice.otherCharges });
    }
    invoice.lineItems = items;
  }

  // pre-save recomputes totalAmount
  await invoice.save();

  // Re-sync pending obligation amount if not paid/cancelled
  if (invoice.status !== 'paid' && invoice.status !== 'cancelled') {
    const openPending = await Payment.findOne(
      safeFilter({
        invoiceId: invoice._id,
        status: { $in: ['pending', 'pending_verification'] },
      }),
    );
    if (openPending) {
      const paidSum = await Payment.aggregate([
        {
          $match: {
            invoiceId: invoice._id,
            status: 'paid',
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]);
      const alreadyPaid = (paidSum[0]?.total as number) ?? 0;
      const residual = Math.max(0, invoice.totalAmount - alreadyPaid);
      openPending.amount = residual;
      if (invoice.dueDate) openPending.dueDate = invoice.dueDate;
      await openPending.save();
    }
  }

  await writeAuditLog({
    userId: adminId,
    action: 'update',
    resource: 'invoice',
    resourceId: id,
    details: {
      fields: Object.keys(body),
      status: invoice.status,
      totalAmount: invoice.totalAmount,
    },
  });

  return Invoice.findById(id)
    .populate({
      path: 'tenantId',
      populate: [
        { path: 'userId', select: 'name email phone' },
        { path: 'roomId', select: 'roomNumber floorId' },
      ],
    })
    .lean();
}

export async function generateInvoicePdfBuffer(
  id: string,
  user: AuthActor,
): Promise<{ pdfBuffer: Buffer; fileName: string }> {
  const invoiceRaw = await (Invoice.findById(id)
    .populate({
      path: 'tenantId',
      populate: [
        { path: 'userId', select: 'name email phone' },
        {
          path: 'roomId',
          select: 'roomNumber floorId',
          populate: { path: 'floorId', select: 'label floorNumber' },
        },
      ],
    })
    .lean() as unknown);

  if (!invoiceRaw) throw new ResourceNotFoundError('Invoice');

  const invoice = invoiceRaw as Record<string, unknown>;
  if (!(await canAccessInvoice(user, invoice))) {
    throw new ForbiddenError('Access denied.');
  }

  try {
    const upiConfig = await getPgUpiConfig();
    const pdfBuffer = await renderInvoicePdf(
      invoice,
      upiConfig as unknown as Record<string, unknown>,
    );
    const invoiceNumber = (invoice.invoiceNumber as string) ?? 'invoice';
    return { pdfBuffer, fileName: `invoice-${invoiceNumber}.pdf` };
  } catch (err: unknown) {
    logger.error({ err, invoiceId: id }, 'Failed to render invoice PDF');
    throw new AppError('Failed to generate PDF.', 500, 'PDF_GENERATION_FAILED');
  }
}

export async function deleteInvoice(id: string, adminId: string): Promise<{ message: string }> {
  const invoice = await Invoice.findById(id).lean();
  if (!invoice) throw new ResourceNotFoundError('Invoice');

  const invoiceRecord = invoice as unknown as Record<string, unknown>;

  if (invoiceRecord.status === 'paid') {
    throw new AppError('Cannot delete paid invoices.', 422, 'INVOICE_PAID');
  }

  const paidPayments = await Payment.countDocuments(
    safeFilter({ invoiceId: new mongoose.Types.ObjectId(id), status: 'paid' }),
  );
  if (paidPayments > 0) {
    throw new AppError(
      `Cannot delete invoice with ${paidPayments} paid payment(s). Accounting records cannot be purged.`,
      409,
      'INVOICE_HAS_PAID_PAYMENTS',
    );
  }

  await Payment.deleteMany(
    safeFilter({ invoiceId: new mongoose.Types.ObjectId(id) } as Record<string, unknown>),
  );
  await Invoice.findByIdAndDelete(id);

  writeAuditLog({
    userId: adminId,
    action: 'delete',
    resource: 'invoice',
    resourceId: id,
    details: {
      invoiceNumber: invoiceRecord.invoiceNumber,
      month: invoiceRecord.month,
      totalAmount: invoiceRecord.totalAmount,
    },
  });

  return { message: 'Invoice deleted' };
}

export async function getInvoicePaymentStatus(
  id: string,
  user: AuthActor,
): Promise<{
  totalAmount: number;
  totalPaid: number;
  remaining: number;
  paymentCount: number;
  payments: Array<Record<string, unknown>>;
}> {
  const invoiceRaw = await (Invoice.findById(id)
    .populate({
      path: 'tenantId',
      populate: [{ path: 'userId', select: 'name email phone' }],
    })
    .lean() as unknown);
  if (!invoiceRaw) throw new ResourceNotFoundError('Invoice');

  const invoice = invoiceRaw as Record<string, unknown>;
  if (!(await canAccessInvoice(user, invoice))) {
    throw new ForbiddenError('Access denied.');
  }

  const payments = (await (Invoice.db
    ?.model('Payment')
    .find(safeFilter({ invoiceId: new mongoose.Types.ObjectId(id) }))
    .sort({ createdAt: -1 })
    .lean() as unknown)) as Array<Record<string, unknown>>;

  const totalPaid = (payments ?? [])
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + ((p.amount as number) ?? 0), 0);

  const totalAmount = (invoice.totalAmount as number) ?? 0;
  const remaining = totalAmount - totalPaid;

  return {
    totalAmount,
    totalPaid,
    remaining,
    paymentCount: (payments ?? []).length,
    payments: payments ?? [],
  };
}

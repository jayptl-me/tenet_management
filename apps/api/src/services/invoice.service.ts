import mongoose from 'mongoose';
import {
  addMonthsToMonthKey,
  dateStringInTZ,
  monthStringInTZ,
  makeDateInTZ,
} from '../lib/dates.js';
import { Invoice, type IInvoiceDocument } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { nextInvoiceNumber, reserveInvoiceNumbers } from '../models/counter.js';
import { logger } from '../lib/logger.js';
import { safeFilter } from '../lib/routeUtils.js';
import {
  createNotification,
  createNotificationsBatch,
  type CreateNotificationOptions,
} from './notification.service.js';
import { formatHumanDate, formatHumanMonth, formatMoney } from '../lib/presentation.js';
import { getActiveRegionalProfile } from '../lib/regional.js';
import type { IRegionalProfile } from '@pg/types';
import { invoicePaymentType } from '../lib/money.js';
import type { IInvoiceLineItemSubdoc } from '../models/invoice.js';

// ── Cast helpers (Mongoose 9 strict types) ─────────────
type FindOneFn = (filter: Record<string, unknown>) => Promise<unknown>;
type FindByIdFn = (id: string) => Promise<unknown>;
type FindLeanFn = (filter: Record<string, unknown>) => Promise<unknown[]>;
type CountFn = (filter: Record<string, unknown>) => Promise<number>;
type CreateFn = (doc: Record<string, unknown>) => Promise<IInvoiceDocument>;
type CreatePaymentFn = (doc: Record<string, unknown>) => Promise<unknown>;

const invoiceFindOne = Invoice.findOne.bind(Invoice) as unknown as FindOneFn;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as CreateFn;
const tenantFind = Tenant.find.bind(Tenant) as unknown as FindLeanFn;
const tenantFindById = Tenant.findById.bind(Tenant) as unknown as FindByIdFn;
const tenantCountDocs = Tenant.countDocuments.bind(Tenant) as unknown as CountFn;
const roomFindById = Room.findById.bind(Room) as unknown as FindByIdFn;
const billFindOne = ElectricityBill.findOne.bind(ElectricityBill) as unknown as FindOneFn;
const paymentCreate = Payment.create.bind(Payment) as unknown as CreatePaymentFn;

interface GenerateIssue {
  tenantId: string;
  code: string;
  reason: string;
}

interface GenerateResult {
  generated: number;
  skipped: number;
  errors: number;
  skippedDetails: GenerateIssue[];
  errorDetails: GenerateIssue[];
}

export class InvoiceValidationError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'InvoiceValidationError';
    this.code = code;
  }
}

interface SingleInvoiceData {
  tenantId: string;
  month: string;
  electricityBillId?: string;
  lineItems?: IInvoiceLineItemSubdoc[];
  dueDate?: Date | string;
}

/**
 * Generates monthly invoices for all active tenants.
 * Skips tenants that already have an invoice for the given month.
 */
export async function generateMonthlyInvoices(month: string): Promise<GenerateResult> {
  const result: GenerateResult = {
    generated: 0,
    skipped: 0,
    errors: 0,
    skippedDetails: [],
    errorDetails: [],
  };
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
      if (err instanceof InvoiceValidationError && err.code === 'INVOICE_TOTAL_NOT_POSITIVE') {
        result.skipped++;
        result.skippedDetails.push({ tenantId, code: err.code, reason: err.message });
      } else {
        const reason = err instanceof Error ? err.message : 'Invoice generation failed';
        logger.error({ err, tenantId, month }, 'Failed to generate invoice for tenant');
        result.errors++;
        result.errorDetails.push({
          tenantId,
          code: err instanceof InvoiceValidationError ? err.code : 'INVOICE_GENERATION_FAILED',
          reason,
        });
      }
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

  const moveIn = tenant.moveInDate ? new Date(tenant.moveInDate as string | Date) : null;
  if (moveIn && !Number.isNaN(moveIn.getTime())) {
    // F1-27: business-TZ month (stored instants are UTC; host-local getters
    // misread month boundaries on UTC/US hosts).
    const moveInMonth = monthStringInTZ(moveIn);
    if (month < moveInMonth) {
      throw new Error(
        `Invoice month ${month} is before the resident moved in (${moveInMonth}). Choose a billing month inside the stay.`,
      );
    }
  }

  const roomRaw = await roomFindById(String(tenant.roomId ?? ''));
  if (!roomRaw) throw new Error(`Room not found for tenant ${tenantId}`);

  const room = roomRaw as Record<string, unknown>;

  let lineItems: IInvoiceLineItemSubdoc[];
  let rentAmount = (tenant.monthlyRent as number) ?? 0;
  let electricityAmount = 0;
  let electricityBillId: string | null = null;
  let otherCharges = 0;

  if (params.lineItems && params.lineItems.length > 0) {
    lineItems = params.lineItems;
    rentAmount = 0;
    for (const item of lineItems) {
      if (item.type === 'rent') rentAmount += item.amount;
      else if (item.type === 'electricity') electricityAmount += item.amount;
      else otherCharges += item.amount;
    }
  } else {
    lineItems = [
      {
        description: `Room Rent - Room ${room.roomNumber} (${room.sharingType}-sharing)`,
        amount: rentAmount,
        type: 'rent',
      },
    ];

    // Add electricity only after distribution: a finalized bill is locked
    // readings, not yet a charge. The invoice carries the bill id so the bill
    // and the invoice can never present two different shares as one charge.
    try {
      const shareInfo = await calculateElectricityShareInfo(tenantId, month);
      if (shareInfo.share > 0) {
        electricityAmount = shareInfo.share;
        electricityBillId = params.electricityBillId ?? shareInfo.billId;
        lineItems.push({
          description: `Electricity Charges - ${month}`,
          amount: shareInfo.share,
          type: 'electricity',
        });
      }
    } catch {
      // No distributed electricity bill for this month - skip
    }
  }

  for (const item of lineItems) {
    if (item.amount < 0) {
      throw new InvoiceValidationError(
        'INVOICE_LINE_ITEM_NEGATIVE',
        'An invoice line cannot be negative because a credit is not representable on an invoice today.',
      );
    }
  }

  const totalAmount = rentAmount + electricityAmount + otherCharges;
  if (totalAmount <= 0) {
    throw new InvoiceValidationError(
      'INVOICE_TOTAL_NOT_POSITIVE',
      'An invoice must charge something before it can be issued.',
    );
  }

  const invoiceNumber = await nextInvoiceNumber(month);

  let dueDate: Date;
  if (params.dueDate) {
    dueDate = new Date(params.dueDate);
  } else {
    // Determine the due date in the business timezone: the month's 5th,
    // rolling forward only after that business date has passed.
    let dueDateKey = `${month}-05`;
    if (dueDateKey < dateStringInTZ()) {
      dueDateKey = `${addMonthsToMonthKey(month, 1)}-05`;
    }
    dueDate = makeDateInTZ(dueDateKey, '23:59:59') ?? new Date(dueDateKey);
  }

  const invoice = await invoiceCreate({
    invoiceNumber,
    tenantId: new mongoose.Types.ObjectId(tenantId),
    month,
    lineItems,
    rentAmount,
    electricityAmount,
    electricityBillId: electricityBillId ? new mongoose.Types.ObjectId(electricityBillId) : null,
    otherCharges,
    totalAmount,
    status: 'sent',
    dueDate,
  });

  await paymentCreate({
    tenantId: new mongoose.Types.ObjectId(tenantId),
    invoiceId: invoice._id,
    amount: invoice.totalAmount,
    type: invoicePaymentType({ rentAmount, electricityAmount, otherCharges }),
    method: 'upi',
    status: 'pending',
    month,
    dueDate,
  });

  // The invoice row alone is silent: without this the resident only learns
  // that an invoice exists the next time the app is loaded. The recipient is
  // the tenant's own user, taken from the tenant record read above.
  const tenantUserId = tenant.userId;
  if (tenantUserId) {
    try {
      const regional = await getActiveRegionalProfile();
      const dueDateIso = dueDate.toISOString().slice(0, 10);
      const dueDateText = formatHumanDate(dueDateIso, regional);
      await createNotification({
        targetType: 'individual',
        targetIds: [String(tenantUserId)],
        title: 'Invoice issued',
        body: `Your invoice ${invoiceNumber} for ${formatHumanMonth(month, regional)} of ${formatMoney(invoice.totalAmount, regional)} is ready. Payment is due by ${dueDateText}.`,
        type: 'payment_reminder',
        data: {
          invoiceId: String(invoice._id),
          invoiceNumber,
          month,
          amount: String(invoice.totalAmount),
          dueDate: dueDateIso,
        },
        sendPush: true,
      });
    } catch (notifyErr) {
      // A push that did not go out must never fail invoice generation.
      logger.warn({ err: notifyErr, tenantId }, 'Failed to notify tenant of issued invoice');
    }
  }

  logger.info(
    { invoiceId: invoice._id, tenantId, month, amount: invoice.totalAmount },
    'Invoice generated',
  );

  return invoice;
}

const INVOICE_BATCH_CHUNK = 500;

export interface BatchInvoiceInput {
  tenant: Record<string, unknown>;
  room: Record<string, unknown> | undefined;
  electricityShare: number;
  electricityBillId?: string | null;
}

export interface PreparedBatchInvoices {
  invoiceDocs: Array<Record<string, unknown>>;
  paymentDocs: Array<Record<string, unknown>>;
  notifications: CreateNotificationOptions[];
  /** Indices of items that passed validation (in the same order as invoiceDocs). */
  validTenantIds: string[];
  errors: number;
}

function resolveDefaultDueDate(month: string): Date {
  let dueDateKey = `${month}-05`;
  if (dueDateKey < dateStringInTZ()) {
    dueDateKey = `${addMonthsToMonthKey(month, 1)}-05`;
  }
  return makeDateInTZ(dueDateKey, '23:59:59') ?? new Date(dueDateKey);
}

/**
 * Validates prefetched tenant/room/share records, reserves invoice numbers in a
 * single atomic Counter increment, and builds ready-to-insert Invoice documents,
 * initial pending Payment documents, and resident notification payloads without
 * per-tenant DB queries.
 */
export async function prepareBatchInvoiceDocuments(
  items: BatchInvoiceInput[],
  month: string,
  options: { regional?: IRegionalProfile } = {},
): Promise<PreparedBatchInvoices> {
  if (items.length === 0) {
    return { invoiceDocs: [], paymentDocs: [], notifications: [], validTenantIds: [], errors: 0 };
  }

  let errors = 0;
  const validated: Array<{
    tenantId: string;
    tenantUserId: string;
    lineItems: IInvoiceLineItemSubdoc[];
    rentAmount: number;
    electricityAmount: number;
    electricityBillId: string | null;
    otherCharges: number;
    totalAmount: number;
  }> = [];

  for (const item of items) {
    const tenant = item.tenant;
    const tenantId = String(tenant._id ?? '');
    try {
      if (!tenant.isActive) {
        throw new Error(`Tenant ${tenantId} is not active`);
      }

      const moveIn = tenant.moveInDate ? new Date(tenant.moveInDate as string | Date) : null;
      if (moveIn && !Number.isNaN(moveIn.getTime())) {
        const moveInMonth = `${moveIn.getFullYear()}-${String(moveIn.getMonth() + 1).padStart(2, '0')}`;
        if (month < moveInMonth) {
          throw new Error(
            `Invoice month ${month} is before the resident moved in (${moveInMonth}). Choose a billing month inside the stay.`,
          );
        }
      }

      const room = item.room;
      if (!room) {
        throw new Error(`Room not found for tenant ${tenantId}`);
      }

      const rentAmount = (tenant.monthlyRent as number) ?? 0;
      let electricityAmount = 0;
      let electricityBillId: string | null = null;
      const otherCharges = 0;

      const lineItems: IInvoiceLineItemSubdoc[] = [
        {
          description: `Room Rent - Room ${room.roomNumber} (${room.sharingType}-sharing)`,
          amount: rentAmount,
          type: 'rent',
        },
      ];

      if (item.electricityShare > 0) {
        electricityAmount = item.electricityShare;
        electricityBillId = item.electricityBillId ?? null;
        lineItems.push({
          description: `Electricity Charges - ${month}`,
          amount: item.electricityShare,
          type: 'electricity',
        });
      }

      for (const li of lineItems) {
        if (li.amount < 0) {
          throw new InvoiceValidationError(
            'INVOICE_LINE_ITEM_NEGATIVE',
            'An invoice line cannot be negative because a credit is not representable on an invoice today.',
          );
        }
      }

      const totalAmount = rentAmount + electricityAmount + otherCharges;
      if (totalAmount <= 0) {
        throw new InvoiceValidationError(
          'INVOICE_TOTAL_NOT_POSITIVE',
          'An invoice must charge something before it can be issued.',
        );
      }

      validated.push({
        tenantId,
        tenantUserId: tenant.userId ? String(tenant.userId) : '',
        lineItems,
        rentAmount,
        electricityAmount,
        electricityBillId,
        otherCharges,
        totalAmount,
      });
    } catch (err) {
      logger.error({ err, tenantId, month }, 'Electricity distribute tenant failed');
      errors++;
    }
  }

  if (validated.length === 0) {
    return { invoiceDocs: [], paymentDocs: [], notifications: [], validTenantIds: [], errors };
  }

  const invoiceNumbers = await reserveInvoiceNumbers(month, validated.length);
  const regional = options.regional ?? (await getActiveRegionalProfile());
  const dueDate = resolveDefaultDueDate(month);
  const dueDateIso = dueDate.toISOString().slice(0, 10);
  const dueDateText = formatHumanDate(dueDateIso, regional);
  const humanMonth = formatHumanMonth(month, regional);

  const invoiceDocs: Array<Record<string, unknown>> = [];
  const paymentDocs: Array<Record<string, unknown>> = [];
  const notifications: CreateNotificationOptions[] = [];
  const validTenantIds: string[] = [];

  for (let i = 0; i < validated.length; i++) {
    const entry = validated[i]!;
    const invoiceNumber = invoiceNumbers[i]!;
    const invoiceId = new mongoose.Types.ObjectId();
    const tenantOid = new mongoose.Types.ObjectId(entry.tenantId);

    invoiceDocs.push({
      _id: invoiceId,
      invoiceNumber,
      tenantId: tenantOid,
      month,
      lineItems: entry.lineItems,
      rentAmount: entry.rentAmount,
      electricityAmount: entry.electricityAmount,
      electricityBillId: entry.electricityBillId
        ? new mongoose.Types.ObjectId(entry.electricityBillId)
        : null,
      otherCharges: entry.otherCharges,
      totalAmount: entry.totalAmount,
      outstandingBalance: entry.totalAmount,
      status: 'sent',
      dueDate,
    });

    paymentDocs.push({
      tenantId: tenantOid,
      invoiceId,
      amount: entry.totalAmount,
      type: invoicePaymentType({
        rentAmount: entry.rentAmount,
        electricityAmount: entry.electricityAmount,
        otherCharges: entry.otherCharges,
      }),
      method: 'upi',
      status: 'pending',
      month,
      dueDate,
    });

    validTenantIds.push(entry.tenantId);

    if (entry.tenantUserId) {
      notifications.push({
        targetType: 'individual',
        targetIds: [entry.tenantUserId],
        title: 'Invoice issued',
        body: `Your invoice ${invoiceNumber} for ${humanMonth} of ${formatMoney(entry.totalAmount, regional)} is ready. Payment is due by ${dueDateText}.`,
        type: 'payment_reminder',
        data: {
          invoiceId: String(invoiceId),
          invoiceNumber,
          month,
          amount: String(entry.totalAmount),
          dueDate: dueDateIso,
        },
        sendPush: true,
      });
    }
  }

  return { invoiceDocs, paymentDocs, notifications, validTenantIds, errors };
}

/**
 * Batch-generates invoices and initial pending payments from prefetched room,
 * tenant, and electricity share data using `Invoice.insertMany` and
 * `Payment.insertMany` (chunked at 500).
 */
export async function generateInvoicesBatch(
  items: BatchInvoiceInput[],
  month: string,
  options: { deferNotifications?: boolean; regional?: IRegionalProfile } = {},
): Promise<{
  created: number;
  errors: number;
  validTenantIds: string[];
  notifications: CreateNotificationOptions[];
}> {
  const prepared = await prepareBatchInvoiceDocuments(items, month, {
    regional: options.regional,
  });
  if (prepared.invoiceDocs.length === 0) {
    return {
      created: 0,
      errors: prepared.errors,
      validTenantIds: [],
      notifications: [],
    };
  }

  for (let i = 0; i < prepared.invoiceDocs.length; i += INVOICE_BATCH_CHUNK) {
    await Invoice.insertMany(prepared.invoiceDocs.slice(i, i + INVOICE_BATCH_CHUNK));
  }
  for (let i = 0; i < prepared.paymentDocs.length; i += INVOICE_BATCH_CHUNK) {
    await Payment.insertMany(prepared.paymentDocs.slice(i, i + INVOICE_BATCH_CHUNK));
  }

  if (!options.deferNotifications && prepared.notifications.length > 0) {
    try {
      await createNotificationsBatch(prepared.notifications);
    } catch (notifyErr) {
      logger.warn({ err: notifyErr, month }, 'Failed to notify tenants of issued invoices');
    }
  }

  logger.info(
    { month, created: prepared.invoiceDocs.length, errors: prepared.errors },
    'Batch invoices generated',
  );

  return {
    created: prepared.invoiceDocs.length,
    errors: prepared.errors,
    validTenantIds: prepared.validTenantIds,
    notifications: prepared.notifications,
  };
}

/**
 * Calculates the electricity share for a tenant for a given month.
 */
export async function calculateElectricityShareInfo(
  tenantId: string,
  month: string,
): Promise<{ share: number; billId: string | null }> {
  const tenantRaw = await tenantFindById(tenantId);
  if (!tenantRaw) return { share: 0, billId: null };

  const tenant = tenantRaw as Record<string, unknown>;
  const tenantRoomIdStr = String(tenant.roomId ?? '');

  const billRaw = await billFindOne(
    safeFilter({
      month,
      status: 'distributed',
    }),
  );

  const bill = billRaw as Record<string, unknown> | null;
  if (!bill) return { share: 0, billId: null };

  const roomEntries = (bill.roomEntries as Array<Record<string, unknown>>) ?? [];
  const roomEntry = roomEntries.find((entry) => String(entry.roomId ?? '') === tenantRoomIdStr);
  if (!roomEntry) return { share: 0, billId: null };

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

  if (activeRoomTenants === 0) return { share: 0, billId: null };

  return {
    share: Math.round(((roomEntry.amount as number) / activeRoomTenants) * 100) / 100,
    billId: String(bill._id ?? ''),
  };
}

export async function calculateElectricityShare(tenantId: string, month: string): Promise<number> {
  return (await calculateElectricityShareInfo(tenantId, month)).share;
}

/**
 * Returns the current month in YYYY-MM format.
 */
export function getCurrentMonth(): string {
  return monthStringInTZ(new Date());
}

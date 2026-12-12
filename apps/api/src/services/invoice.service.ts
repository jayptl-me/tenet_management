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
import { nextInvoiceNumber } from '../models/counter.js';
import { logger } from '../lib/logger.js';
import { safeFilter } from '../lib/routeUtils.js';
import { createNotification } from './notification.service.js';
import { formatHumanDate, formatHumanMonth, formatMoney } from '../lib/presentation.js';
import { getActiveRegionalProfile } from '../lib/regional.js';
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
    const moveInMonth = `${moveIn.getFullYear()}-${String(moveIn.getMonth() + 1).padStart(2, '0')}`;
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

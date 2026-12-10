import mongoose from 'mongoose';
import { Invoice, type IInvoiceDocument } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { nextInvoiceNumber } from '../models/counter.js';
import { logger } from '../lib/logger.js';
import { safeFilter } from '../lib/routeUtils.js';
import type { IInvoiceLineItemSubdoc } from '../models/invoice.js';

// ── Cast helpers (Mongoose 9 strict types, resolved at call time for testability) ──
type FindOneFn = (filter: Record<string, unknown>) => Promise<unknown>;
type FindByIdFn = (id: string) => Promise<unknown>;
type FindLeanFn = (filter: Record<string, unknown>) => Promise<unknown[]>;
type CountFn = (filter: Record<string, unknown>) => Promise<number>;
type CreateFn = (doc: Record<string, unknown>) => Promise<IInvoiceDocument>;
type CreatePaymentFn = (doc: Record<string, unknown>) => Promise<unknown>;

const invoiceFindOne: FindOneFn = (filter) =>
  (Invoice.findOne as unknown as FindOneFn).call(Invoice, filter);
const invoiceCreate: CreateFn = (doc) => (Invoice.create as unknown as CreateFn).call(Invoice, doc);
const tenantFind: FindLeanFn = (filter) =>
  (Tenant.find as unknown as FindLeanFn).call(Tenant, filter);
const tenantFindById: FindByIdFn = (id) =>
  (Tenant.findById as unknown as FindByIdFn).call(Tenant, id);
const tenantCountDocs: CountFn = (filter) =>
  (Tenant.countDocuments as unknown as CountFn).call(Tenant, filter);
const roomFindById: FindByIdFn = (id) => (Room.findById as unknown as FindByIdFn).call(Room, id);
const billFindOne: FindOneFn = (filter) =>
  (ElectricityBill.findOne as unknown as FindOneFn).call(ElectricityBill, filter);
const paymentCreate: CreatePaymentFn = (doc) =>
  (Payment.create as unknown as CreatePaymentFn).call(Payment, doc);

export interface InvoiceTenantFailure {
  tenantId: string;
  reason: string;
}

export interface InvoiceElectricityWarning {
  tenantId: string;
  month: string;
  reason: string;
}

export interface GenerateInvoicesResult {
  generated: number;
  skipped: number;
  errors: number;
  failedTenants: InvoiceTenantFailure[];
  electricityWarnings: InvoiceElectricityWarning[];
}

export interface SingleInvoiceData {
  tenantId: string;
  month: string;
  lineItems?: IInvoiceLineItemSubdoc[];
  dueDate?: Date | string;
  onElectricityWarning?: (warning: InvoiceElectricityWarning) => void;
}

function getErrorReason(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return String(err);
}

/**
 * Generates monthly invoices for all active tenants.
 * Skips tenants that already have an invoice for the given month.
 */
export async function generateMonthlyInvoices(month: string): Promise<GenerateInvoicesResult> {
  const result: GenerateInvoicesResult = {
    generated: 0,
    skipped: 0,
    errors: 0,
    failedTenants: [],
    electricityWarnings: [],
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

      await generateSingleInvoice({
        tenantId,
        month,
        onElectricityWarning: (warning) => {
          result.electricityWarnings.push(warning);
        },
      });
      result.generated++;
    } catch (err: unknown) {
      const reason = getErrorReason(err);
      logger.error({ err, tenantId, month }, 'Failed to generate invoice for tenant');
      result.errors++;
      result.failedTenants.push({ tenantId, reason });
    }
  }

  logger.info(
    {
      month,
      generated: result.generated,
      skipped: result.skipped,
      errors: result.errors,
      electricityWarnings: result.electricityWarnings.length,
    },
    'Bulk invoice generation complete',
  );
  return result;
}

/**
 * Generates a single invoice for a specific tenant and month.
 */
export async function generateSingleInvoice(params: SingleInvoiceData): Promise<IInvoiceDocument> {
  const { tenantId, month, onElectricityWarning } = params;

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

    // Add electricity charges if a finalized bill exists for the month.
    // Missing finalized bills or room entries return 0 cleanly from calculateElectricityShare;
    // any thrown error represents an unexpected database or calculation failure.
    try {
      const share = await calculateElectricityShare(tenantId, month);
      if (share > 0) {
        electricityAmount = share;
        lineItems.push({
          description: `Electricity Charges - ${month}`,
          amount: share,
        });
      }
    } catch (err: unknown) {
      const reason = getErrorReason(err);
      logger.warn(
        { err, tenantId, month },
        'Unexpected electricity share calculation error; proceeding without electricity charge',
      );
      onElectricityWarning?.({ tenantId, month, reason });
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

import mongoose from 'mongoose';
import { Invoice, type IInvoiceDocument } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { nextInvoiceNumber, reserveInvoiceNumbers } from '../models/counter.js';
import { logger } from '../lib/logger.js';
import { safeFilter } from '../lib/routeUtils.js';
import type { IInvoiceLineItemSubdoc } from '../models/invoice.js';

// ── Cast helpers (Mongoose 9 strict types) ─────────────
type FindOneFn = (filter: Record<string, unknown>) => Promise<unknown>;
type FindByIdFn = (id: string) => Promise<unknown>;
type CountFn = (filter: Record<string, unknown>) => Promise<number>;
type CreateFn = (doc: Record<string, unknown>) => Promise<IInvoiceDocument>;
type CreatePaymentFn = (doc: Record<string, unknown>) => Promise<unknown>;

const invoiceCreate = Invoice.create.bind(Invoice) as unknown as CreateFn;
const tenantFindById = Tenant.findById.bind(Tenant) as unknown as FindByIdFn;
const tenantCountDocs = Tenant.countDocuments.bind(Tenant) as unknown as CountFn;
const roomFindById = Room.findById.bind(Room) as unknown as FindByIdFn;
const billFindOne = ElectricityBill.findOne.bind(ElectricityBill) as unknown as FindOneFn;
const paymentCreate = Payment.create.bind(Payment) as unknown as CreatePaymentFn;

interface GenerateResult {
  generated: number;
  skipped: number;
  errors: number;
}

interface SingleInvoiceData {
  tenantId: string;
  month: string;
  lineItems?: IInvoiceLineItemSubdoc[];
  dueDate?: Date | string;
}

interface BulkWriteErrorEntry {
  index?: number;
  code?: number;
  errmsg?: string;
  err?: {
    index?: number;
    code?: number;
    errmsg?: string;
  };
}

interface BulkInsertErrorLike {
  writeErrors?: BulkWriteErrorEntry[];
  insertedDocs?: Array<Record<string, unknown>>;
}

interface PreparedInvoice {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  month: string;
  lineItems: IInvoiceLineItemSubdoc[];
  rentAmount: number;
  electricityAmount: number;
  otherCharges: number;
  totalAmount: number;
  status: 'sent';
  dueDate: Date;
}

/**
 * Generates monthly invoices for all active tenants using constant O(1)
 * database operations (at most 8 MongoDB round-trips regardless of tenant count).
 * Skips tenants that already have an invoice for the given month.
 */
export async function generateMonthlyInvoices(month: string): Promise<GenerateResult> {
  const result: GenerateResult = { generated: 0, skipped: 0, errors: 0 };

  // 1. Load all active tenants
  const activeTenants = (await Tenant.find(
    safeFilter({ isActive: true }),
  ).lean()) as unknown as Array<Record<string, unknown>>;

  if (activeTenants.length === 0) {
    logger.info({ month, ...result }, 'Bulk invoice generation complete');
    return result;
  }

  // 2. Pre-fetch existing invoices for this month across all active tenants
  const activeTenantObjectIds = activeTenants.map(
    (t) => new mongoose.Types.ObjectId(String(t._id ?? '')),
  );
  const existingInvoices = (await Invoice.find(
    safeFilter({
      tenantId: { $in: activeTenantObjectIds },
      month,
    }),
  )
    .select('tenantId')
    .lean()) as unknown as Array<Record<string, unknown>>;

  const existingTenantIds = new Set(existingInvoices.map((inv) => String(inv.tenantId ?? '')));
  const eligibleTenants: Array<Record<string, unknown>> = [];
  for (const tenant of activeTenants) {
    const tenantId = String(tenant._id ?? '');
    if (existingTenantIds.has(tenantId)) {
      result.skipped++;
    } else {
      eligibleTenants.push(tenant);
    }
  }

  if (eligibleTenants.length === 0) {
    logger.info({ month, ...result }, 'Bulk invoice generation complete');
    return result;
  }

  // Collect unique valid room IDs for eligible tenants
  const roomIdSet = new Set<string>();
  const roomObjectIds: mongoose.Types.ObjectId[] = [];
  for (const tenant of eligibleTenants) {
    const rawRoomId = tenant.roomId ? String(tenant.roomId) : '';
    if (rawRoomId && mongoose.isValidObjectId(rawRoomId) && !roomIdSet.has(rawRoomId)) {
      roomIdSet.add(rawRoomId);
      roomObjectIds.push(new mongoose.Types.ObjectId(rawRoomId));
    }
  }

  // Month boundaries matching calculateElectricityShare
  const [year, monthNum] = month.split('-').map(Number);
  const lastDayOfMonth = new Date(year!, monthNum!, 0).getDate();
  const monthEnd = new Date(`${month}-${String(lastDayOfMonth).padStart(2, '0')}`);
  const monthStart = new Date(`${month}-01`);

  // 3, 4, 5. Pre-fetch rooms, monthly electricity bill, and per-room active tenant counts in parallel
  const [roomsRaw, billRaw, roomCountsRaw] = await Promise.all([
    roomObjectIds.length > 0
      ? (Room.find(safeFilter({ _id: { $in: roomObjectIds } }))
          .select('roomNumber sharingType')
          .lean() as unknown as Promise<Array<Record<string, unknown>>>)
      : Promise.resolve([] as Array<Record<string, unknown>>),
    ElectricityBill.findOne(
      safeFilter({
        month,
        status: { $in: ['finalized', 'distributed'] },
      }),
    ).lean() as unknown as Promise<Record<string, unknown> | null>,
    roomObjectIds.length > 0
      ? (Tenant.aggregate([
          {
            $match: safeFilter({
              roomId: { $in: roomObjectIds },
              isActive: true,
              moveInDate: { $lte: monthEnd },
              $or: [{ moveOutDate: { $gte: monthStart } }, { moveOutDate: null }],
            }),
          },
          {
            $group: {
              _id: '$roomId',
              count: { $sum: 1 },
            },
          },
        ]) as unknown as Promise<Array<{ _id: unknown; count: number }>>)
      : Promise.resolve([] as Array<{ _id: unknown; count: number }>),
  ]);

  const roomMap = new Map<string, Record<string, unknown>>();
  for (const room of roomsRaw) {
    roomMap.set(String(room._id ?? ''), room);
  }

  const electricityAmountByRoom = new Map<string, number>();
  if (billRaw) {
    const roomEntries = (billRaw.roomEntries as Array<Record<string, unknown>>) ?? [];
    for (const entry of roomEntries) {
      electricityAmountByRoom.set(String(entry.roomId ?? ''), (entry.amount as number) ?? 0);
    }
  }

  const roomTenantCountMap = new Map<string, number>();
  for (const row of roomCountsRaw) {
    roomTenantCountMap.set(String(row._id ?? ''), row.count);
  }

  // Due date: 5th of the billing month (or next month if already past)
  const dueDate = new Date(year!, monthNum! - 1, 5);
  const now = new Date();
  if (dueDate < now) {
    dueDate.setMonth(dueDate.getMonth() + 1);
  }

  // Build invoice payloads in memory before reserving sequence numbers
  const prepared: PreparedInvoice[] = [];
  for (const tenant of eligibleTenants) {
    const tenantIdStr = String(tenant._id ?? '');
    const roomIdStr = tenant.roomId ? String(tenant.roomId) : '';
    const room = roomMap.get(roomIdStr);

    if (!room) {
      logger.error(
        {
          err: new Error(`Room not found for tenant ${tenantIdStr}`),
          tenantId: tenantIdStr,
          month,
        },
        'Failed to generate invoice for tenant',
      );
      result.errors++;
      continue;
    }

    const rentAmount = (tenant.monthlyRent as number) ?? 0;
    let electricityAmount = 0;
    const otherCharges = 0;

    const lineItems: IInvoiceLineItemSubdoc[] = [
      {
        description: `Room Rent - Room ${room.roomNumber} (${room.sharingType}-sharing)`,
        amount: rentAmount,
      },
    ];

    const roomBillAmount = electricityAmountByRoom.get(roomIdStr);
    const activeRoomTenants = roomTenantCountMap.get(roomIdStr) ?? 0;
    if (roomBillAmount !== undefined && activeRoomTenants > 0) {
      const share = Math.round((roomBillAmount / activeRoomTenants) * 100) / 100;
      if (share > 0) {
        electricityAmount = share;
        lineItems.push({
          description: `Electricity Charges - ${month}`,
          amount: share,
        });
      }
    }

    const totalAmount = rentAmount + electricityAmount + otherCharges;

    prepared.push({
      _id: new mongoose.Types.ObjectId(),
      tenantId: new mongoose.Types.ObjectId(tenantIdStr),
      month,
      lineItems,
      rentAmount,
      electricityAmount,
      otherCharges,
      totalAmount,
      status: 'sent',
      dueDate,
    });
  }

  if (prepared.length === 0) {
    logger.info({ month, ...result }, 'Bulk invoice generation complete');
    return result;
  }

  // 6. Atomically reserve invoice numbers for all valid payloads
  const invoiceNumbers = await reserveInvoiceNumbers(month, prepared.length);

  const invoiceDocs = prepared.map((item, idx) => ({
    _id: item._id,
    invoiceNumber: invoiceNumbers[idx]!,
    tenantId: item.tenantId,
    month: item.month,
    lineItems: item.lineItems,
    rentAmount: item.rentAmount,
    electricityAmount: item.electricityAmount,
    otherCharges: item.otherCharges,
    totalAmount: item.totalAmount,
    status: item.status,
    dueDate: item.dueDate,
  }));

  // 7. Bulk insert invoices; handle partial duplicate-key races gracefully
  let insertedInvoices: typeof invoiceDocs = invoiceDocs;
  try {
    await Invoice.insertMany(invoiceDocs, { ordered: false });
  } catch (err) {
    const bulkErr = err as BulkInsertErrorLike;
    const writeErrors = Array.isArray(bulkErr.writeErrors) ? bulkErr.writeErrors : null;

    if (writeErrors && writeErrors.length > 0) {
      const failedIndices = new Set<number>();
      for (const we of writeErrors) {
        const idx = we.index ?? we.err?.index;
        const code = we.code ?? we.err?.code;
        if (typeof idx === 'number') {
          failedIndices.add(idx);
        }
        if (code === 11000) {
          result.skipped++;
        } else {
          const failedTenantId =
            typeof idx === 'number' && invoiceDocs[idx]
              ? String(invoiceDocs[idx].tenantId)
              : undefined;
          logger.error(
            { err: we, tenantId: failedTenantId, month },
            'Failed to generate invoice for tenant',
          );
          result.errors++;
        }
      }

      if (Array.isArray(bulkErr.insertedDocs)) {
        const insertedIds = new Set(bulkErr.insertedDocs.map((doc) => String(doc._id ?? '')));
        insertedInvoices = invoiceDocs.filter((doc) => insertedIds.has(String(doc._id)));
      } else {
        insertedInvoices = invoiceDocs.filter((_, idx) => !failedIndices.has(idx));
      }
    } else {
      logger.error({ err, month }, 'Bulk invoice insert failed');
      result.errors += invoiceDocs.length;
      insertedInvoices = [];
    }
  }

  // 8. Bulk insert pending payments only for actually inserted invoices
  if (insertedInvoices.length > 0) {
    const paymentDocs = insertedInvoices.map((inv) => ({
      tenantId: inv.tenantId,
      invoiceId: inv._id,
      amount: inv.totalAmount,
      type: 'rent' as const,
      method: 'upi' as const,
      status: 'pending' as const,
      month: inv.month,
      dueDate: inv.dueDate,
    }));

    try {
      await Payment.insertMany(paymentDocs, { ordered: false });
      result.generated = insertedInvoices.length;
    } catch (err) {
      const bulkErr = err as BulkInsertErrorLike;
      const writeErrors = Array.isArray(bulkErr.writeErrors) ? bulkErr.writeErrors : null;
      if (writeErrors && writeErrors.length > 0) {
        logger.error(
          { err, month },
          'Partial failure inserting pending payments for bulk invoices',
        );
        result.generated = Math.max(0, insertedInvoices.length - writeErrors.length);
        result.errors += writeErrors.length;
      } else {
        logger.error({ err, month }, 'Failed to insert pending payments for bulk invoices');
        result.errors += insertedInvoices.length;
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

import mongoose from 'mongoose';
import { ElectricityBill } from '../models/electricityBill.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { generateSingleInvoice } from './invoice.service.js';
import { createNotification } from './notification.service.js';
import { deleteElectricityBillImage, uploadElectricityBillImage } from './storage.service.js';
import { safeFilter, parseId } from '../lib/routeUtils.js';
import {
  AppError,
  ForbiddenError,
  ResourceNotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../lib/errors.js';
import { isServiceAvailable } from '../lib/serviceAvailability.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { logger } from '../lib/logger.js';

export const RECONCILE_BLOCK_THRESHOLD = 10000;

export interface RoomReadingInput {
  roomId: string;
  previousReading: number;
  currentReading: number;
  ratePerUnit: number;
}

export interface CreateElectricityBillInput {
  month: string;
  totalBillAmount: number;
  billImageUrl?: string;
  varianceReason?: string;
  roomEntries: RoomReadingInput[];
  notes?: string;
}

export type UpdateElectricityBillInput = Partial<CreateElectricityBillInput>;

export interface ListElectricityBillsParams {
  page: number;
  limit: number;
  sort: string;
  order: string;
  skip: number;
  month?: string;
  status?: string;
}

export interface ElectricityAuthActor {
  sub: string;
  role: string;
}

export interface BillImageInfo {
  billImageUrl?: string | null;
  billImagePublicId?: string | null;
}

type CountFn = (filter: Record<string, unknown>) => Promise<number>;
type CreateFn = (doc: Record<string, unknown>) => Promise<unknown>;

const billCountDocs = ElectricityBill.countDocuments.bind(ElectricityBill) as unknown as CountFn;
const paymentCreate = Payment.create.bind(Payment) as unknown as CreateFn;

// ── Domain error helpers ────────────────────────────────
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

function billAlreadyDistributedError(): AppError {
  return new AppError(
    'Cannot delete a distributed bill. Contact support if correction is needed.',
    400,
    'BILL_ALREADY_DISTRIBUTED',
    undefined,
    'Cannot delete a distributed bill. Contact support if correction is needed.',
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

export function assertReconcile(
  totalBillAmount: number,
  roomEntries: Array<{ previousReading: number; currentReading: number; ratePerUnit: number }>,
): void {
  const roomSum = roomEntries.reduce(
    (sum, e) =>
      sum + Math.max(0, (e.currentReading ?? 0) - (e.previousReading ?? 0)) * (e.ratePerUnit ?? 0),
    0,
  );
  const diff = Math.abs((totalBillAmount ?? 0) - roomSum);
  if (diff > RECONCILE_BLOCK_THRESHOLD) {
    throw new ValidationError(
      `Room amounts (Rs ${roomSum.toLocaleString('en-IN')}) and total bill (Rs ${(totalBillAmount ?? 0).toLocaleString('en-IN')}) differ by Rs ${diff.toLocaleString('en-IN')}. Fix the readings or total before saving.`,
    );
  }
}

export function billImagePayload(bill: {
  billImageUrl?: string | null;
  billImagePublicId?: string | null;
}): BillImageInfo {
  return {
    billImageUrl: bill.billImageUrl ?? null,
    billImagePublicId: bill.billImagePublicId ?? null,
  };
}

function monthDateBounds(month: string): { monthStart: Date; monthEnd: Date } {
  const [year, monthNum] = String(month).split('-').map(Number);
  const lastDayOfMonth = new Date(year!, monthNum!, 0).getDate();
  return {
    monthStart: new Date(`${month}-01`),
    monthEnd: new Date(`${month}-${String(lastDayOfMonth).padStart(2, '0')}`),
  };
}

export async function listElectricityBills(params: ListElectricityBillsParams): Promise<{
  data: unknown;
  meta: { total: number; page: number; limit: number; totalPages: number };
}> {
  const { page, limit, sort, order, skip, month, status } = params;
  const filter: Record<string, unknown> = {};
  if (month) filter.month = month;
  if (status) filter.status = status;

  const [data, total] = await Promise.all([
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
  ]);

  return {
    data,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
}

export async function getMyElectricityReadings(
  authUser: ElectricityAuthActor,
  month?: string,
): Promise<{ roomNumber: string | null; readings: Array<Record<string, unknown>> }> {
  let tenant: Record<string, unknown> | null = null;
  if (authUser.role === 'tenant') {
    tenant = (await Tenant.findOne(safeFilter({ userId: authUser.sub, isActive: true }))
      .populate('roomId', 'roomNumber sharingType')
      .lean()) as unknown as Record<string, unknown> | null;
  } else if (authUser.role === 'guardian') {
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
    throw new ForbiddenError('Only tenants or guardians can view readings.');
  }

  if (!tenant) {
    throw new ResourceNotFoundError('Tenant profile');
  }

  const roomId = tenant.roomId
    ? typeof tenant.roomId === 'object' && '_id' in tenant.roomId
      ? String((tenant.roomId as { _id: unknown })._id)
      : String(tenant.roomId)
    : null;

  if (!roomId) {
    return { roomNumber: null, readings: [] };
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

  const readings: Array<Record<string, unknown>> = [];
  for (const bill of bills) {
    const entry = bill.roomEntries.find((e) => String(e.roomId) === roomId);
    if (entry) {
      const { monthStart, monthEnd } = monthDateBounds(String(bill.month));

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

  return { roomNumber, readings };
}

export async function getTenantElectricityShare(
  tenantId: string,
  month: string,
): Promise<Record<string, unknown> | null> {
  if (!tenantId || !month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new ValidationError('tenantId and month (YYYY-MM) are required');
  }

  const parsedTenantId = parseId(tenantId);
  if (!parsedTenantId) throw new ValidationError('Invalid tenantId');

  const tenant = (await Tenant.findById(parsedTenantId)
    .populate('roomId', 'roomNumber sharingType')
    .lean()) as unknown as Record<string, unknown> | null;

  if (!tenant) throw new ResourceNotFoundError('Tenant');

  const room = tenant.roomId as Record<string, unknown> | null;
  const roomId = room?._id ? String(room._id) : null;
  if (!roomId) return null;

  const bill = (await ElectricityBill.findOne(
    safeFilter({ month, status: { $in: ['finalized', 'distributed'] } }),
  ).lean()) as Record<string, unknown> | null;

  if (!bill) return null;

  const roomEntries = (bill.roomEntries as Array<Record<string, unknown>>) ?? [];
  const entry = roomEntries.find((e) => {
    const rId =
      typeof e.roomId === 'object' && e.roomId !== null && '_id' in e.roomId
        ? String((e.roomId as { _id: unknown })._id)
        : String(e.roomId ?? '');
    return rId === roomId;
  });

  if (!entry) return null;

  const { monthStart, monthEnd } = monthDateBounds(String(bill.month));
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

  return {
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
  };
}

export async function getElectricityBillById(
  id: string,
  authUser: ElectricityAuthActor,
): Promise<unknown> {
  const billRaw = await (ElectricityBill.findById(id)
    .populate({
      path: 'roomEntries.roomId',
      select: 'roomNumber sharingType floorId',
      populate: { path: 'floorId', select: 'label floorNumber' },
    })
    .lean() as unknown);

  if (!billRaw) throw new ResourceNotFoundError('Electricity bill');

  if (authUser.role !== 'admin') {
    let ownRoomId = '';
    if (authUser.role === 'tenant') {
      const selfTenant = await Tenant.findOne(
        safeFilter({ userId: authUser.sub, isActive: true }),
      ).lean();
      ownRoomId = String((selfTenant as unknown as Record<string, unknown> | null)?.roomId ?? '');
    } else if (authUser.role === 'guardian') {
      const ward = await Guardian.findOne(
        safeFilter({ userId: authUser.sub, isActive: true }),
      ).lean();
      const wardTenantId = (ward as unknown as Record<string, unknown> | null)?.tenantId;
      if (wardTenantId) {
        const wardTenant = await Tenant.findById(wardTenantId).lean();
        ownRoomId = String((wardTenant as unknown as Record<string, unknown> | null)?.roomId ?? '');
      }
    }
    const bill = billRaw as unknown as {
      roomEntries?: Array<{ roomId?: { _id?: unknown } | unknown }>;
    };
    const coversRoom = (bill.roomEntries ?? []).some((e) => {
      const r = e.roomId as { _id?: unknown } | undefined;
      const entryRoomId =
        r && typeof r === 'object' && '_id' in r ? String(r._id) : String(r ?? '');
      return ownRoomId !== '' && entryRoomId === ownRoomId;
    });
    if (!coversRoom) {
      throw new ForbiddenError('Access denied.');
    }
    return billRaw;
  }

  let linkedInvoices: Array<Record<string, unknown>> = [];
  const bill = billRaw as Record<string, unknown>;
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

  return { ...bill, linkedInvoices };
}

export async function createElectricityBill(
  body: CreateElectricityBillInput,
  adminId: string,
): Promise<unknown> {
  for (const entry of body.roomEntries) {
    if (entry.currentReading < entry.previousReading) {
      throw invalidReadingError();
    }
  }

  assertReconcile(body.totalBillAmount, body.roomEntries);

  try {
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

    await writeAuditLog({
      userId: adminId,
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

    return ElectricityBill.findById(doc._id)
      .populate({
        path: 'roomEntries.roomId',
        select: 'roomNumber sharingType floorId',
        populate: { path: 'floorId', select: 'label floorNumber' },
      })
      .lean();
  } catch (err: unknown) {
    const code = (err as { code?: number }).code;
    if (code === 11000) {
      throw new AppError('A bill for this month already exists.', 409, 'DUPLICATE_BILL');
    }
    throw err;
  }
}

export async function updateElectricityBill(
  id: string,
  body: UpdateElectricityBillInput,
  adminId: string,
): Promise<unknown> {
  const bill = await ElectricityBill.findById(id);
  if (!bill) throw new ResourceNotFoundError('Electricity bill');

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
    const effectiveTotal = body.totalBillAmount ?? bill.totalBillAmount;
    assertReconcile(effectiveTotal, body.roomEntries);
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
    assertReconcile(
      body.totalBillAmount,
      bill.roomEntries.map((e) => ({
        previousReading: e.previousReading,
        currentReading: e.currentReading,
        ratePerUnit: e.ratePerUnit,
      })),
    );
  }

  await bill.save();

  await writeAuditLog({
    userId: adminId,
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

  return ElectricityBill.findById(id)
    .populate({
      path: 'roomEntries.roomId',
      select: 'roomNumber sharingType floorId',
      populate: { path: 'floorId', select: 'label floorNumber' },
    })
    .lean();
}

export async function finalizeElectricityBill(id: string, adminId: string): Promise<unknown> {
  const existing = await ElectricityBill.findById(id).lean();
  if (!existing) throw new ResourceNotFoundError('Electricity bill');

  const currentStatus = String((existing as { status?: string }).status ?? 'draft');
  if (currentStatus !== 'draft') {
    throw invalidBillStatusError(currentStatus);
  }

  const billRaw = await (ElectricityBill.findOneAndUpdate(
    { _id: id, status: 'draft' },
    { status: 'finalized' },
    { returnDocument: 'after' },
  )
    .populate('roomEntries.roomId', 'roomNumber sharingType')
    .lean() as unknown);

  if (!billRaw) {
    throw invalidBillStatusError(currentStatus);
  }

  await writeAuditLog({
    userId: adminId,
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
  return billRaw;
}

export async function distributeElectricityBill(
  id: string,
  adminId: string,
): Promise<{
  message: string;
  distributed: number;
  created: number;
  updated: number;
  errors: number;
  month: string;
  fullyDistributed: boolean;
}> {
  const billRaw = await (ElectricityBill.findById(id).lean() as unknown);
  if (!billRaw) throw new ResourceNotFoundError('Electricity bill');

  const bill = billRaw as Record<string, unknown>;
  if (bill.status !== 'finalized') {
    throw billNotFinalizedError();
  }

  const claim = await ElectricityBill.findOneAndUpdate(
    { _id: id, status: 'finalized' },
    { status: 'distributed' },
  ).lean();
  if (!claim) {
    throw billNotFinalizedError();
  }

  const roomEntries = (bill.roomEntries as Array<Record<string, unknown>>) ?? [];
  const month = bill.month as string;
  let distributed = 0;
  let created = 0;
  let updated = 0;
  let errors = 0;

  for (const entry of roomEntries) {
    try {
      const roomIdRaw = entry.roomId;
      const roomId =
        typeof roomIdRaw === 'object' && roomIdRaw !== null && '_id' in (roomIdRaw as object)
          ? String((roomIdRaw as { _id: unknown })._id)
          : String(roomIdRaw ?? '');

      if (!roomId || !mongoose.Types.ObjectId.isValid(roomId)) {
        errors++;
        continue;
      }

      const { monthStart, monthEnd } = monthDateBounds(month);

      const tenants = await Tenant.find(
        safeFilter({
          roomId: new mongoose.Types.ObjectId(roomId),
          isActive: true,
          moveInDate: { $lte: monthEnd },
          $or: [{ moveOutDate: { $gte: monthStart } }, { moveOutDate: null }],
        }),
      ).lean();

      if (tenants.length === 0) continue;

      const sharePerTenant =
        Math.round((((entry.amount as number) ?? 0) / tenants.length) * 100) / 100;
      const elecLabel = `Electricity Charges -- ${month}`;

      for (const tenant of tenants) {
        const tenantDoc = tenant as unknown as Record<string, unknown>;
        const tenantId = String(tenantDoc._id ?? '');
        try {
          const existing = await Invoice.findOne(
            safeFilter({
              tenantId: new mongoose.Types.ObjectId(tenantId),
              month,
            }),
          );

          if (existing) {
            if (existing.status === 'cancelled') {
              continue;
            }

            const alreadyHasElec =
              ((existing.electricityAmount as number) ?? 0) > 0 ||
              (existing.lineItems ?? []).some((li) =>
                String(li.description).toLowerCase().startsWith('electricity'),
              );

            if (existing.status === 'paid' && alreadyHasElec) {
              continue;
            }

            existing.electricityAmount = sharePerTenant;
            const items = (existing.lineItems ?? []).filter(
              (li) => !String(li.description).toLowerCase().startsWith('electricity'),
            );
            if (sharePerTenant > 0) {
              items.push({ description: elecLabel, amount: sharePerTenant });
            }
            existing.lineItems = items;
            await existing.save();

            const paidAgg = await Payment.aggregate([
              {
                $match: {
                  invoiceId: existing._id,
                  status: 'paid',
                },
              },
              { $group: { _id: null, total: { $sum: '$amount' } } },
            ]);
            const alreadyPaid = (paidAgg[0]?.total as number) ?? 0;
            const residual = Math.max(0, existing.totalAmount - alreadyPaid);

            const openPending = await Payment.findOne(
              safeFilter({
                invoiceId: existing._id,
                status: { $in: ['pending', 'pending_verification'] },
              }),
            );
            if (openPending) {
              openPending.amount = residual;
              await openPending.save();
            } else if (residual > 0.01) {
              await paymentCreate({
                tenantId: existing.tenantId,
                invoiceId: existing._id,
                amount: residual,
                type: 'rent',
                method: 'upi',
                status: 'pending',
                month,
                dueDate: existing.dueDate ?? new Date(),
              });
            }

            if (alreadyPaid >= existing.totalAmount && existing.totalAmount > 0) {
              existing.status = 'paid';
            } else if (alreadyPaid > 0) {
              existing.status = 'partial';
            } else if (existing.status === 'paid' || existing.status === 'partial') {
              existing.status = 'sent';
            }
            await existing.save();

            updated++;
            distributed++;

            if (tenantDoc.userId) {
              createNotification({
                targetType: 'individual',
                targetIds: [String(tenantDoc.userId)],
                title: `Electricity Bill -- ${month}`,
                body: `Your electricity charge of INR ${sharePerTenant.toLocaleString('en-IN')} for ${month} has been added to your monthly invoice.`,
                type: 'electricity_bill',
                data: { month, billId: id, amount: String(sharePerTenant) },
              }).catch((notifErr) => {
                logger.error({ notifErr, tenantId, month }, 'Electricity notification failed');
              });
            }
          } else {
            await generateSingleInvoice({ tenantId, month });
            created++;
            distributed++;

            if (tenantDoc.userId) {
              createNotification({
                targetType: 'individual',
                targetIds: [String(tenantDoc.userId)],
                title: `Electricity Bill -- ${month}`,
                body: `Your electricity charge of INR ${sharePerTenant.toLocaleString('en-IN')} for ${month} has been added to your monthly invoice.`,
                type: 'electricity_bill',
                data: { month, billId: id, amount: String(sharePerTenant) },
              }).catch((notifErr) => {
                logger.error({ notifErr, tenantId, month }, 'Electricity notification failed');
              });
            }
          }
        } catch (err) {
          logger.error({ err, tenantId, month }, 'Electricity distribute tenant failed');
          errors++;
        }
      }
    } catch (err) {
      logger.error({ err }, 'Electricity distribute room failed');
      errors++;
    }
  }

  if (errors > 0) {
    await ElectricityBill.findByIdAndUpdate(id, { status: 'finalized' });
  }

  await writeAuditLog({
    userId: adminId,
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
    },
  });

  logger.info(
    { billId: id, month, distributed, created, updated, errors },
    'Electricity bill distributed',
  );

  return {
    message:
      errors > 0
        ? `Distribution partial. ${distributed} tenant(s): ${updated} invoices updated, ${created} generated, ${errors} errors. Bill left as finalized.`
        : `Distribution complete. ${distributed} tenant(s): ${updated} invoices updated, ${created} generated.`,
    distributed,
    created,
    updated,
    errors,
    month,
    fullyDistributed: errors === 0,
  };
}

export async function uploadElectricityBillFile(
  id: string,
  file: File | undefined,
  adminId: string,
): Promise<BillImageInfo & { url: string; message: string }> {
  if (!isServiceAvailable('cloudinary')) {
    throw new ServiceUnavailableError(
      'Cloudinary',
      'Bill image uploads are not available because Cloudinary is not configured. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your environment variables.',
    );
  }

  const bill = await ElectricityBill.findById(id);
  if (!bill) throw new ResourceNotFoundError('Electricity bill');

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

  if (bill.billImagePublicId) {
    const prevIsPdf = bill.billImageUrl?.toLowerCase().endsWith('.pdf') ?? false;
    await deleteElectricityBillImage(bill.billImagePublicId, prevIsPdf);
  }

  const result = await uploadElectricityBillImage(id, file);

  bill.billImageUrl = result.secure_url;
  bill.billImagePublicId = result.public_id;
  await bill.save();

  await writeAuditLog({
    userId: adminId,
    action: 'update',
    resource: 'electricity',
    resourceId: id,
    details: { billImageUploaded: true, url: result.secure_url },
  });

  logger.info({ billId: id, url: result.secure_url }, 'Electricity bill image uploaded');

  return {
    url: result.secure_url,
    ...billImagePayload(bill),
    message: 'Bill image uploaded successfully.',
  };
}

export async function removeElectricityBillImage(
  id: string,
  adminId: string,
): Promise<BillImageInfo> {
  const bill = await ElectricityBill.findById(id);
  if (!bill) throw new ResourceNotFoundError('Electricity bill');

  if (bill.billImagePublicId) {
    const isPdf = bill.billImageUrl?.toLowerCase().endsWith('.pdf') ?? false;
    await deleteElectricityBillImage(bill.billImagePublicId, isPdf);
  }

  bill.billImageUrl = undefined;
  bill.billImagePublicId = null;
  await bill.save();

  await writeAuditLog({
    userId: adminId,
    action: 'update',
    resource: 'electricity',
    resourceId: id,
    details: { billImageRemoved: true },
  });

  return billImagePayload(bill);
}

export async function deleteElectricityBill(
  id: string,
  adminId: string,
): Promise<{ message: string }> {
  const bill = await ElectricityBill.findById(id).lean();
  if (!bill) throw new ResourceNotFoundError('Electricity bill');

  if (bill.status === 'distributed') {
    throw billAlreadyDistributedError();
  }

  await ElectricityBill.findByIdAndDelete(id);

  const billDoc = bill as { billImagePublicId?: string | null; billImageUrl?: string | null };
  if (billDoc.billImagePublicId) {
    const isPdf = billDoc.billImageUrl?.toLowerCase().endsWith('.pdf') ?? false;
    await deleteElectricityBillImage(billDoc.billImagePublicId, isPdf);
  }

  await writeAuditLog({
    userId: adminId,
    action: 'delete',
    resource: 'electricity',
    resourceId: id,
    details: {
      month: String((bill as { month?: string }).month ?? ''),
      totalBillAmount: (bill as { totalBillAmount?: number }).totalBillAmount,
    },
  });

  return { message: 'Electricity bill deleted' };
}

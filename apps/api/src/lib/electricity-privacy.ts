import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { guardianDuesLevel } from './guardian-sharing.js';
import { safeFilter } from './routeUtils.js';
import type { AuthenticatedUser } from '../middleware/auth.js';

type BillObject = Record<string, unknown>;

function plainBill(bill: unknown): BillObject | null {
  if (!bill || typeof bill !== 'object') return null;
  const maybeDocument = bill as { toJSON?: () => BillObject };
  if (typeof maybeDocument.toJSON === 'function' && !Array.isArray(bill)) {
    return maybeDocument.toJSON();
  }
  return bill as BillObject;
}

function objectIdString(value: unknown): string {
  if (value && typeof value === 'object' && '_id' in value) {
    return String((value as { _id?: unknown })._id ?? '');
  }
  return String(value ?? '');
}

async function callerRoomIds(caller: AuthenticatedUser): Promise<Set<string>> {
  if (caller.role === 'tenant') {
    const tenant = await Tenant.findOne(safeFilter({ userId: caller.sub, isActive: true }))
      .select('roomId')
      .lean();
    const roomId = (tenant as { roomId?: unknown } | null)?.roomId;
    return roomId ? new Set([String(roomId)]) : new Set();
  }

  if (caller.role === 'guardian') {
    const guardian = await Guardian.findOne(safeFilter({ userId: caller.sub, isActive: true }))
      .select('tenantId')
      .lean();
    const tenantId = (guardian as { tenantId?: unknown } | null)?.tenantId;
    if (!tenantId) return new Set();
    const tenant = await Tenant.findById(tenantId)
      .select('roomId privacy verificationProfile')
      .lean();
    // U3 row 11: the ward's electricity charges are money-shaped reads —
    // only dues=full opens the room projection (hidden/summary get nothing).
    if (!tenant || guardianDuesLevel(tenant as unknown as Record<string, unknown>) !== 'full') {
      return new Set();
    }
    const roomId = (tenant as { roomId?: unknown } | null)?.roomId;
    return roomId ? new Set([String(roomId)]) : new Set();
  }

  return new Set();
}

/**
 * Projects one electricity bill to the room rows this caller may read.
 *
 * Admin reads the whole object. Every other role is resolved through its own
 * tenant or active ward link and receives only matching roomEntries; unknown
 * roles, missing tenant records and missing rooms receive nothing.
 */
export async function projectElectricityBillForCaller(
  caller: AuthenticatedUser,
  bill: unknown,
): Promise<BillObject | null> {
  const source = plainBill(bill);
  if (!source) return null;
  if (caller.role === 'admin') return source;

  const roomIds = await callerRoomIds(caller);
  if (roomIds.size === 0) return null;

  const entries = Array.isArray(source.roomEntries)
    ? (source.roomEntries as Array<Record<string, unknown>>)
    : [];
  const visibleEntries = entries.filter((entry) => roomIds.has(objectIdString(entry.roomId)));
  if (visibleEntries.length === 0) return null;

  return { ...source, roomEntries: visibleEntries };
}

export async function projectElectricityBillsForCaller(
  caller: AuthenticatedUser,
  bills: unknown[],
): Promise<BillObject[]> {
  const projected: BillObject[] = [];
  for (const bill of bills) {
    const visible = await projectElectricityBillForCaller(caller, bill);
    if (visible) projected.push(visible);
  }
  return projected;
}

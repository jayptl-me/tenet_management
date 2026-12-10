import type { PopulateOptions } from 'mongoose';

export interface TenantPopulateOptions {
  /** Mongoose path on the parent document (default: 'tenantId'). */
  path?: 'tenantId' | 'tenant';
  /** Fields selected from the populated User document (default: 'name email phone'). */
  userSelect?: string;
  /** Whether to populate roomId on the Tenant (default: true). */
  includeRoom?: boolean;
  /** Whether to populate floor inside roomId (default: true when includeRoom is true). */
  includeFloor?: boolean;
  /** Extra space-separated Tenant fields to include alongside '_id userId roomId bedId'. */
  extraSelect?: string;
}

const BASE_TENANT_SELECT = '_id userId roomId bedId';
const INVOICE_SUMMARY_SELECT = '_id invoiceNumber month totalAmount status';

/** Populate roomNumber and its floor label/number. */
export function roomWithFloorPopulate(path: 'roomId' | 'room' = 'roomId'): PopulateOptions {
  return {
    path,
    select: 'roomNumber floorId floor',
    populate: { path: 'floor', select: 'label floorNumber' },
  };
}

/**
 * Single-pass projected Tenant populate.
 * Always selects `_id` on tenant and user so ownership/authorization checks stay intact
 * while excluding heavy KYC subdocuments (`documents`, `emergencyContact`, `verificationProfile`).
 */
export function tenantPopulate(options: TenantPopulateOptions = {}): PopulateOptions {
  const {
    path = 'tenantId',
    userSelect = 'name email phone',
    includeRoom = true,
    includeFloor = true,
    extraSelect,
  } = options;

  const select = extraSelect ? `${BASE_TENANT_SELECT} ${extraSelect.trim()}` : BASE_TENANT_SELECT;

  const nestedPopulate: PopulateOptions[] = [{ path: 'userId', select: userSelect }];

  if (includeRoom) {
    nestedPopulate.push(
      includeFloor ? roomWithFloorPopulate('roomId') : { path: 'roomId', select: 'roomNumber' },
    );
  }

  return {
    path,
    select,
    populate: nestedPopulate,
  };
}

/** Minimal Tenant identity populate (tenant `_id` + `userId` only, no room/KYC fields). */
export function tenantIdentityPopulate(
  path: 'tenantId' | 'tenant' = 'tenantId',
  userSelect = 'name',
): PopulateOptions {
  return {
    path,
    select: '_id userId',
    populate: { path: 'userId', select: userSelect },
  };
}

/** Projected Invoice summary populate excluding `lineItems`. */
export function invoiceSummaryPopulate(path = 'invoiceId'): PopulateOptions {
  return {
    path,
    select: INVOICE_SUMMARY_SELECT,
  };
}

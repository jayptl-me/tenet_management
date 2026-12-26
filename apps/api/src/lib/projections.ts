import type { PopulateOptions } from 'mongoose';
import { SAFE_TENANT_POPULATE_SELECT } from './safe-tenant-populate.js';

/**
 * Shared Mongoose projection constants and populate builders.
 *
 * Centralizing minimal field projections prevents operational, billing, and
 * directory endpoints from loading full Tenant, Invoice, User, and Room
 * documents (such as `verificationProfile`, `emergencyContact`, `privacy`,
 * `attendanceLocationConsent`, `documents.consentHistory`, `room.beds`, and
 * `invoiceId.lineItems`) over the wire.
 */

/** Minimal tenant fields for operational and billing populates. */
export const TENANT_SUMMARY_SELECT = SAFE_TENANT_POPULATE_SELECT;

/** Tenant fields required when computing batch ward-dues summaries (e.g. guardians list). */
export const TENANT_DUES_SELECT = 'userId roomId bedId moveInDate isActive monthlyRent depositPaid';

/**
 * Minimal tenant fields required by guardian routes (`mapGuardian` and
 * `GET /guardians/me/ward`) to resolve effective guardian sharing levels
 * (`leave`, `dues`, `attendance`, `isMinor`). `mapGuardian` emits only the
 * derived `sharing` flags and never forwards raw `privacy` or `dob`.
 */
export const TENANT_GUARDIAN_SELECT = [
  TENANT_SUMMARY_SELECT,
  'privacy.guardianLeaveSharing',
  'privacy.guardianDuesSharing',
  'privacy.guardianAttendanceSharing',
  'verificationProfile.dob',
].join(' ');

/** Guardian list tenant projection including dues fields and guardian sharing fields. */
export const TENANT_GUARDIAN_DUES_SELECT = [
  TENANT_DUES_SELECT,
  'privacy.guardianLeaveSharing',
  'privacy.guardianDuesSharing',
  'privacy.guardianAttendanceSharing',
  'verificationProfile.dob',
].join(' ');

/** Minimal tenant projection when only the linked user reference is needed (e.g. reminder jobs). */
export const TENANT_USER_ONLY_SELECT = 'userId';

/**
 * Projection for `GET /api/v1/tenants` directory rows.
 *
 * Keeps root summary fields and only the `documents` subfields consumed by
 * `redactTenantPhoto` and directory verification badges, excluding
 * `verificationProfile`, `emergencyContact`, `privacy`,
 * `attendanceLocationConsent`, and `documents.consentHistory`.
 */
export const TENANT_LIST_SELECT = [
  'userId',
  'roomId',
  'bedId',
  'moveInDate',
  'moveOutDate',
  'monthlyRent',
  'depositPaid',
  'isActive',
  'archivedAt',
  'archiveReason',
  'createdAt',
  'updatedAt',
  'documents.isVerified',
  'documents.photoUrl',
  'documents.photoPublicId',
  'documents.photoPrivate',
  'documents.photoFormat',
  'documents.idUrl',
  'documents.idPublicId',
  'documents.aadhaarUrl',
  'documents.aadhaarPublicId',
].join(' ');

/** Minimal invoice summary fields for payment populates (omits `lineItems`, audit fields). */
export const INVOICE_SUMMARY_SELECT = 'invoiceNumber month totalAmount status';

/** Standard resident/user contact fields for populates. */
export const USER_CONTACT_SELECT = 'name email phone';

/** Minimal room summary fields for populates (omits `beds`, `roomAmenities`, `photos`). */
export const ROOM_SUMMARY_SELECT = 'roomNumber floorId';

/** Minimal floor label fields for nested room -> floor populates. */
export const FLOOR_SUMMARY_SELECT = 'label floorNumber';

export interface RoomSummaryPopulateOptions {
  path?: 'room' | 'roomId';
  select?: string;
  floorPath?: 'floor' | 'floorId' | null;
}

/** Build a projected populate option for a Room reference (optionally including Floor). */
export function roomSummaryPopulate(options: RoomSummaryPopulateOptions = {}): PopulateOptions {
  const { path = 'roomId', select = ROOM_SUMMARY_SELECT, floorPath = 'floor' } = options;
  const spec: PopulateOptions = { path, select };
  if (floorPath) {
    spec.populate = { path: floorPath, select: FLOOR_SUMMARY_SELECT };
  }
  return spec;
}

/** Build a projected populate option for a User reference. */
export function userContactPopulate(
  path: 'user' | 'userId' = 'user',
  select: string = USER_CONTACT_SELECT,
): PopulateOptions {
  return { path, select };
}

/** Build a projected populate option for an Invoice reference. */
export function invoiceSummaryPopulate(
  path: 'invoiceId' | 'invoice' = 'invoiceId',
  select: string = INVOICE_SUMMARY_SELECT,
): PopulateOptions {
  return { path, select };
}

export interface TenantSummaryPopulateOptions {
  path?: 'tenantId' | 'tenant';
  select?: string;
  userPath?: 'userId' | 'user';
  userSelect?: string;
  roomPath?: 'roomId' | 'room';
  roomSelect?: string;
  floorPath?: 'floor' | 'floorId' | null;
  includeRoom?: boolean;
}

/**
 * Build a projected populate option for a Tenant reference with nested
 * User and optional Room (+ Floor) populates.
 */
export function tenantSummaryPopulate(options: TenantSummaryPopulateOptions = {}): PopulateOptions {
  const {
    path = 'tenantId',
    select = TENANT_SUMMARY_SELECT,
    userPath = 'userId',
    userSelect = USER_CONTACT_SELECT,
    roomPath = 'roomId',
    roomSelect = ROOM_SUMMARY_SELECT,
    floorPath = 'floor',
    includeRoom = true,
  } = options;

  const nested: PopulateOptions[] = [userContactPopulate(userPath, userSelect)];
  if (includeRoom) {
    nested.push(roomSummaryPopulate({ path: roomPath, select: roomSelect, floorPath }));
  }

  return {
    path,
    select,
    populate: nested,
  };
}

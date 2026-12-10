import type { Types } from 'mongoose';
import { User } from '../models/user.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { safeFilter } from './routeUtils.js';

export const MAX_SEARCH_CANDIDATES = 200;

export interface PrefixRegexOptions {
  caseMode?: 'lower' | 'upper' | 'none';
  caseInsensitive?: boolean;
}

export interface SearchUserOptions {
  includeContactFields?: boolean;
  limit?: number;
}

export interface SearchTenantOptions extends SearchUserOptions {
  includeRooms?: boolean;
}

export interface ResolvedTenantSearch {
  userIds: Types.ObjectId[];
  roomIds: Types.ObjectId[];
  tenantIds: Types.ObjectId[];
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildAnchoredPrefixRegex(term: string, options: PrefixRegexOptions = {}): RegExp {
  const { caseMode = 'none', caseInsensitive = false } = options;
  let normalized = term.trim();
  if (caseMode === 'lower') {
    normalized = normalized.toLowerCase();
  } else if (caseMode === 'upper') {
    normalized = normalized.toUpperCase();
  }
  const escaped = escapeRegex(normalized);
  return new RegExp(`^${escaped}`, caseInsensitive ? 'i' : '');
}

function clampCandidateLimit(limit?: number): number {
  if (limit === undefined) return MAX_SEARCH_CANDIDATES;
  return Math.min(MAX_SEARCH_CANDIDATES, Math.max(1, Math.floor(limit)));
}

function buildPhonePrefixRegex(trimmed: string): RegExp | null {
  if (!/^\+?\d+$/.test(trimmed)) return null;
  if (trimmed.startsWith('+')) {
    return buildAnchoredPrefixRegex(trimmed);
  }
  if (trimmed.startsWith('91') && trimmed.length >= 3) {
    return buildAnchoredPrefixRegex(`+${trimmed}`);
  }
  return buildAnchoredPrefixRegex(`+91${trimmed}`);
}

export async function findMatchingUserIds(
  search: string,
  options: SearchUserOptions = {},
): Promise<Types.ObjectId[]> {
  const trimmed = search.trim();
  if (!trimmed) return [];

  const limit = clampCandidateLimit(options.limit);
  const includeContactFields = options.includeContactFields ?? true;
  const lowerPrefix = buildAnchoredPrefixRegex(trimmed, { caseMode: 'lower' });

  const orClauses: Array<Record<string, unknown>> = [{ nameLower: lowerPrefix }];

  if (includeContactFields) {
    if (!/\s/.test(trimmed)) {
      orClauses.push({ email: lowerPrefix });
    }
    const phonePrefix = buildPhonePrefixRegex(trimmed);
    if (phonePrefix) {
      orClauses.push({ phone: phonePrefix });
    }
  }

  const filter: Record<string, unknown> =
    orClauses.length === 1 && orClauses[0] ? orClauses[0] : { $or: orClauses };
  const users = await User.find(safeFilter(filter)).select('_id').limit(limit).lean();
  return users.map((u) => u._id as Types.ObjectId);
}

export async function findMatchingRoomIds(
  search: string,
  options: { limit?: number } = {},
): Promise<Types.ObjectId[]> {
  const trimmed = search.trim();
  if (!trimmed) return [];

  const limit = clampCandidateLimit(options.limit);
  const roomPrefix = buildAnchoredPrefixRegex(trimmed, { caseMode: 'upper' });
  const rooms = await Room.find(safeFilter({ roomNumber: roomPrefix }))
    .select('_id')
    .limit(limit)
    .lean();
  return rooms.map((r) => r._id as Types.ObjectId);
}

export async function findMatchingInvoiceIds(
  search: string,
  options: { limit?: number } = {},
): Promise<Types.ObjectId[]> {
  const trimmed = search.trim();
  if (!trimmed || !/^[A-Z0-9-]+$/i.test(trimmed)) return [];

  const limit = clampCandidateLimit(options.limit);
  const invoicePrefix = buildAnchoredPrefixRegex(trimmed, { caseMode: 'upper' });
  const invoices = await Invoice.find(safeFilter({ invoiceNumber: invoicePrefix }))
    .select('_id')
    .limit(limit)
    .lean();
  return invoices.map((inv) => inv._id as Types.ObjectId);
}

export async function resolveSearchTenantIds(
  search: string,
  options: SearchTenantOptions = {},
): Promise<ResolvedTenantSearch> {
  const trimmed = search.trim();
  if (!trimmed) {
    return { userIds: [], roomIds: [], tenantIds: [] };
  }

  const limit = clampCandidateLimit(options.limit);
  const includeRooms = options.includeRooms ?? false;
  const includeContactFields = options.includeContactFields ?? true;

  const [userIds, roomIds] = await Promise.all([
    findMatchingUserIds(trimmed, { includeContactFields, limit }),
    includeRooms ? findMatchingRoomIds(trimmed, { limit }) : Promise.resolve<Types.ObjectId[]>([]),
  ]);

  if (userIds.length === 0 && roomIds.length === 0) {
    return { userIds, roomIds, tenantIds: [] };
  }

  const orClauses: Array<Record<string, unknown>> = [];
  if (userIds.length > 0) orClauses.push({ userId: { $in: userIds } });
  if (roomIds.length > 0) orClauses.push({ roomId: { $in: roomIds } });

  const tenantFilter: Record<string, unknown> =
    orClauses.length === 1 && orClauses[0] ? orClauses[0] : { $or: orClauses };
  const tenants = await Tenant.find(safeFilter(tenantFilter)).select('_id').limit(limit).lean();

  const tenantIds = (tenants as unknown as Array<{ _id: Types.ObjectId }>).map((t) => t._id);
  return { userIds, roomIds, tenantIds };
}

export function emptyPaginatedResponse(page: number, limit: number) {
  return {
    success: true,
    data: [] as Record<string, unknown>[],
    meta: { total: 0, page, limit, totalPages: 0 },
  };
}

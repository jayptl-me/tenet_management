import type {
  GlobalSearchResponse,
  SearchEntityType,
  SearchResultGroup,
  SearchResultItem,
} from '@pg/types';
import type { Types } from 'mongoose';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { Invoice } from '../models/invoice.js';
import { Complaint } from '../models/complaint.js';
import { Payment } from '../models/payment.js';
import { Enquiry } from '../models/enquiry.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Asset } from '../models/asset.js';
import { Visitor } from '../models/visitor.js';
import { Guardian } from '../models/guardian.js';
import { getFeatureFlags, type FeatureFlagKey } from '../middleware/featureFlags.js';

export const ALL_SEARCH_ENTITY_TYPES: readonly SearchEntityType[] = [
  'room',
  'tenant',
  'invoice',
  'complaint',
  'payment',
  'enquiry',
  'electricity',
  'asset',
  'visitor',
  'guardian',
] as const;

const GROUP_LABELS: Record<SearchEntityType, string> = {
  room: 'Rooms',
  tenant: 'Tenants',
  invoice: 'Invoices',
  complaint: 'Complaints',
  payment: 'Payments',
  enquiry: 'Enquiries',
  electricity: 'Electricity',
  asset: 'Assets',
  visitor: 'Visitors',
  guardian: 'Guardians',
};

/** Optional entity types gated by AppConfig.features flags. */
const ENTITY_FEATURE_FLAGS: Partial<Record<SearchEntityType, FeatureFlagKey>> = {
  visitor: 'visitorManagementEnabled',
  guardian: 'guardianPortalEnabled',
};

const MAX_PRELOOKUP_IDS = 50;
const MAX_CONCURRENCY = 4;

/** Escape all regex metacharacters to prevent ReDoS and invalid patterns. */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatStatusLabel(status: string): string {
  return status
    .split('_')
    .map((part) => (part.length > 0 ? part[0]!.toUpperCase() + part.slice(1) : part))
    .join(' ');
}

function formatInr(amount: number): string {
  return `Rs ${Math.round(amount).toLocaleString('en-IN')}`;
}

/** Run async tasks with a strict concurrency cap to protect Atlas M0 connection pools. */
async function runBounded<T>(tasks: Array<() => Promise<T>>, concurrency: number): Promise<T[]> {
  if (tasks.length === 0) return [];
  const results: T[] = [];
  let cursor = 0;

  const workerCount = Math.min(concurrency, tasks.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < tasks.length) {
      const idx = cursor++;
      const task = tasks[idx];
      if (task) {
        results[idx] = await task();
      }
    }
  });

  await Promise.all(workers);
  return results;
}

interface SearchContext {
  regex: RegExp;
  limit: number;
  matchingUserIds: Types.ObjectId[];
  matchingRoomIds: Types.ObjectId[];
  matchingTenantIds: Types.ObjectId[];
}

export interface GlobalSearchOptions {
  query: string;
  types?: SearchEntityType[];
  limit?: number;
}

async function searchRooms(ctx: SearchContext): Promise<SearchResultGroup> {
  const docs = (await Room.find({ roomNumber: ctx.regex })
    .select('roomNumber floorId sharingType isActive beds occupancyCount')
    .populate('floor', 'label floorNumber')
    .sort({ roomNumber: 1 })
    .limit(ctx.limit)
    .lean()) as unknown as Array<{
    _id: unknown;
    roomNumber: string;
    sharingType?: number;
    isActive?: boolean;
    beds?: Array<{ isOccupied?: boolean }>;
    occupancyCount?: number;
    floor?: { label?: string; floorNumber?: number } | null;
  }>;

  const items: SearchResultItem[] = docs.map((doc) => {
    const id = String(doc._id);
    const totalBeds = doc.beds?.length ?? doc.sharingType ?? 0;
    const occupiedBeds = doc.beds?.filter((b) => b.isOccupied).length ?? doc.occupancyCount ?? 0;
    const floorText = doc.floor?.label
      ? doc.floor.label
      : doc.floor?.floorNumber != null
        ? `Floor ${doc.floor.floorNumber}`
        : null;
    const bedText = `${occupiedBeds} of ${totalBeds} beds occupied`;
    const status = doc.isActive === false ? 'inactive' : 'active';

    return {
      id,
      entityType: 'room',
      title: `Room ${doc.roomNumber}`,
      subtitle: floorText ? `${floorText}, ${bedText}` : bedText,
      href: `/rooms/${id}`,
      status,
      statusLabel: formatStatusLabel(status),
      meta: {
        roomNumber: doc.roomNumber,
        occupiedBeds,
        totalBeds,
      },
    };
  });

  return {
    type: 'room',
    label: GROUP_LABELS.room,
    items,
    total: items.length,
  };
}

async function searchTenants(ctx: SearchContext): Promise<SearchResultGroup> {
  const orClauses: Record<string, unknown>[] = [];
  if (ctx.matchingUserIds.length > 0) {
    orClauses.push({ userId: { $in: ctx.matchingUserIds } });
  }
  if (ctx.matchingRoomIds.length > 0) {
    orClauses.push({ roomId: { $in: ctx.matchingRoomIds } });
  }

  if (orClauses.length === 0) {
    return { type: 'tenant', label: GROUP_LABELS.tenant, items: [], total: 0 };
  }

  const docs = (await Tenant.find({ $or: orClauses })
    .select('userId roomId bedId isActive')
    .populate({ path: 'userId', select: 'name phone email' })
    .populate({ path: 'roomId', select: 'roomNumber' })
    .sort({ isActive: -1, createdAt: -1 })
    .limit(ctx.limit)
    .lean()) as unknown as Array<{
    _id: unknown;
    bedId?: string;
    isActive?: boolean;
    userId?: { name?: string; phone?: string; email?: string } | null;
    roomId?: { roomNumber?: string } | null;
  }>;

  const items: SearchResultItem[] = docs.map((doc) => {
    const id = String(doc._id);
    const name = doc.userId?.name ?? 'Tenant';
    const roomPart = doc.roomId?.roomNumber ? `Room ${doc.roomId.roomNumber}` : null;
    const bedPart = doc.bedId ? `Bed ${doc.bedId}` : null;
    const phonePart = doc.userId?.phone ?? null;
    const subtitle = [roomPart, bedPart, phonePart].filter(Boolean).join(', ');
    const status = doc.isActive === false ? 'inactive' : 'active';

    return {
      id,
      entityType: 'tenant',
      title: name,
      subtitle: subtitle || doc.userId?.email || 'Resident',
      href: `/tenants/${id}`,
      status,
      statusLabel: formatStatusLabel(status),
      meta: {
        roomNumber: doc.roomId?.roomNumber ?? null,
        bedId: doc.bedId ?? null,
        phone: phonePart,
      },
    };
  });

  return {
    type: 'tenant',
    label: GROUP_LABELS.tenant,
    items,
    total: items.length,
  };
}

async function searchInvoices(ctx: SearchContext): Promise<SearchResultGroup> {
  const orClauses: Record<string, unknown>[] = [{ invoiceNumber: ctx.regex }, { month: ctx.regex }];
  if (ctx.matchingTenantIds.length > 0) {
    orClauses.push({ tenantId: { $in: ctx.matchingTenantIds } });
  }

  const docs = (await Invoice.find({ $or: orClauses })
    .select('invoiceNumber tenantId month totalAmount status')
    .populate({ path: 'tenantId', select: 'userId', populate: { path: 'userId', select: 'name' } })
    .sort({ createdAt: -1 })
    .limit(ctx.limit)
    .lean()) as unknown as Array<{
    _id: unknown;
    invoiceNumber: string;
    month: string;
    totalAmount: number;
    status: string;
    tenantId?: { userId?: { name?: string } | null } | null;
  }>;

  const items: SearchResultItem[] = docs.map((doc) => {
    const id = String(doc._id);
    const tenantName = doc.tenantId?.userId?.name ?? 'Tenant';
    const amountText = formatInr(doc.totalAmount ?? 0);

    return {
      id,
      entityType: 'invoice',
      title: doc.invoiceNumber,
      subtitle: `${tenantName}, ${amountText}`,
      href: `/invoices/${id}`,
      status: doc.status,
      statusLabel: formatStatusLabel(doc.status),
      meta: {
        month: doc.month,
        totalAmount: doc.totalAmount,
      },
    };
  });

  return {
    type: 'invoice',
    label: GROUP_LABELS.invoice,
    items,
    total: items.length,
  };
}

async function searchComplaints(ctx: SearchContext): Promise<SearchResultGroup> {
  const orClauses: Record<string, unknown>[] = [{ title: ctx.regex }, { description: ctx.regex }];
  if (ctx.matchingRoomIds.length > 0) {
    orClauses.push({ roomId: { $in: ctx.matchingRoomIds } });
  }
  if (ctx.matchingTenantIds.length > 0) {
    orClauses.push({ tenantId: { $in: ctx.matchingTenantIds } });
  }

  const docs = (await Complaint.find({ $or: orClauses })
    .select('title priority status tenantId')
    .populate({ path: 'tenantId', select: 'userId', populate: { path: 'userId', select: 'name' } })
    .sort({ createdAt: -1 })
    .limit(ctx.limit)
    .lean()) as unknown as Array<{
    _id: unknown;
    title: string;
    priority: string;
    status: string;
    tenantId?: { userId?: { name?: string } | null } | null;
  }>;

  const items: SearchResultItem[] = docs.map((doc) => {
    const id = String(doc._id);
    const tenantName = doc.tenantId?.userId?.name ?? 'Tenant';
    const priorityLabel = `${formatStatusLabel(doc.priority)} priority`;

    return {
      id,
      entityType: 'complaint',
      title: doc.title,
      subtitle: `${tenantName}, ${priorityLabel}`,
      href: `/complaints/${id}`,
      status: doc.status,
      statusLabel: formatStatusLabel(doc.status),
      meta: {
        priority: doc.priority,
      },
    };
  });

  return {
    type: 'complaint',
    label: GROUP_LABELS.complaint,
    items,
    total: items.length,
  };
}

async function searchPayments(ctx: SearchContext): Promise<SearchResultGroup> {
  const orClauses: Record<string, unknown>[] = [
    { utrNumber: ctx.regex },
    { notes: ctx.regex },
    { month: ctx.regex },
  ];
  if (ctx.matchingTenantIds.length > 0) {
    orClauses.push({ tenantId: { $in: ctx.matchingTenantIds } });
  }

  const docs = (await Payment.find({ $or: orClauses })
    .select('utrNumber amount method status month tenantId')
    .populate({ path: 'tenantId', select: 'userId', populate: { path: 'userId', select: 'name' } })
    .sort({ createdAt: -1 })
    .limit(ctx.limit)
    .lean()) as unknown as Array<{
    _id: unknown;
    utrNumber?: string;
    amount: number;
    method: string;
    status: string;
    month: string;
    tenantId?: { userId?: { name?: string } | null } | null;
  }>;

  const items: SearchResultItem[] = docs.map((doc) => {
    const id = String(doc._id);
    const tenantName = doc.tenantId?.userId?.name ?? 'Tenant';
    const title = doc.utrNumber ? `UTR ${doc.utrNumber}` : `Payment (${doc.month})`;
    const methodLabel = doc.method ? formatStatusLabel(doc.method) : 'Payment';

    return {
      id,
      entityType: 'payment',
      title,
      subtitle: `${tenantName}, ${formatInr(doc.amount ?? 0)} (${methodLabel})`,
      href: `/payments/${id}`,
      status: doc.status,
      statusLabel: formatStatusLabel(doc.status),
      meta: {
        amount: doc.amount,
        method: doc.method,
        month: doc.month,
      },
    };
  });

  return {
    type: 'payment',
    label: GROUP_LABELS.payment,
    items,
    total: items.length,
  };
}

async function searchEnquiries(ctx: SearchContext): Promise<SearchResultGroup> {
  const docs = (await Enquiry.find({
    $or: [{ name: ctx.regex }, { phone: ctx.regex }, { email: ctx.regex }],
  })
    .select('name phone preferredSharing status')
    .sort({ createdAt: -1 })
    .limit(ctx.limit)
    .lean()) as unknown as Array<{
    _id: unknown;
    name: string;
    phone: string;
    preferredSharing?: string;
    status: string;
  }>;

  const items: SearchResultItem[] = docs.map((doc) => {
    const id = String(doc._id);
    const sharing = doc.preferredSharing ? `${doc.preferredSharing}-sharing` : null;
    const subtitle = [doc.phone, sharing].filter(Boolean).join(', ');

    return {
      id,
      entityType: 'enquiry',
      title: doc.name,
      subtitle,
      href: `/enquiries/${id}`,
      status: doc.status,
      statusLabel: formatStatusLabel(doc.status),
    };
  });

  return {
    type: 'enquiry',
    label: GROUP_LABELS.enquiry,
    items,
    total: items.length,
  };
}

async function searchElectricity(ctx: SearchContext): Promise<SearchResultGroup> {
  const orClauses: Record<string, unknown>[] = [{ month: ctx.regex }];
  if (ctx.matchingRoomIds.length > 0) {
    orClauses.push({ 'roomEntries.roomId': { $in: ctx.matchingRoomIds } });
  }

  const docs = (await ElectricityBill.find({ $or: orClauses })
    .select('month totalBillAmount status roomEntries')
    .sort({ month: -1 })
    .limit(ctx.limit)
    .lean()) as unknown as Array<{
    _id: unknown;
    month: string;
    totalBillAmount: number;
    status: string;
    roomEntries?: Array<unknown>;
  }>;

  const items: SearchResultItem[] = docs.map((doc) => {
    const id = String(doc._id);
    const roomCount = doc.roomEntries?.length ?? 0;

    return {
      id,
      entityType: 'electricity',
      title: `Electricity Bill (${doc.month})`,
      subtitle: `${formatInr(doc.totalBillAmount ?? 0)}, ${roomCount} ${roomCount === 1 ? 'room' : 'rooms'}`,
      href: `/electricity/${id}`,
      status: doc.status,
      statusLabel: formatStatusLabel(doc.status),
      meta: {
        month: doc.month,
        totalBillAmount: doc.totalBillAmount,
      },
    };
  });

  return {
    type: 'electricity',
    label: GROUP_LABELS.electricity,
    items,
    total: items.length,
  };
}

async function searchAssets(ctx: SearchContext): Promise<SearchResultGroup> {
  const orClauses: Record<string, unknown>[] = [
    { name: ctx.regex },
    { location: ctx.regex },
    { category: ctx.regex },
  ];
  if (ctx.matchingRoomIds.length > 0) {
    orClauses.push({ roomId: { $in: ctx.matchingRoomIds } });
  }

  const docs = (await Asset.find({ $or: orClauses })
    .select('name category location quantity status')
    .sort({ name: 1 })
    .limit(ctx.limit)
    .lean()) as unknown as Array<{
    _id: unknown;
    name: string;
    category: string;
    location: string;
    quantity: number;
    status: string;
  }>;

  const items: SearchResultItem[] = docs.map((doc) => {
    const id = String(doc._id);

    return {
      id,
      entityType: 'asset',
      title: doc.name,
      subtitle: `${doc.location}, ${formatStatusLabel(doc.category)} (qty ${doc.quantity})`,
      href: `/assets/${id}`,
      status: doc.status,
      statusLabel: formatStatusLabel(doc.status),
    };
  });

  return {
    type: 'asset',
    label: GROUP_LABELS.asset,
    items,
    total: items.length,
  };
}

async function searchVisitors(ctx: SearchContext): Promise<SearchResultGroup> {
  const orClauses: Record<string, unknown>[] = [
    { visitorName: ctx.regex },
    { visitorPhone: ctx.regex },
    { purpose: ctx.regex },
  ];
  if (ctx.matchingTenantIds.length > 0) {
    orClauses.push({ tenantId: { $in: ctx.matchingTenantIds } });
  }

  const docs = (await Visitor.find({ $or: orClauses })
    .select('visitorName visitorPhone purpose status')
    .sort({ expectedArrival: -1 })
    .limit(ctx.limit)
    .lean()) as unknown as Array<{
    _id: unknown;
    visitorName: string;
    visitorPhone: string;
    purpose?: string;
    status: string;
  }>;

  const items: SearchResultItem[] = docs.map((doc) => {
    const id = String(doc._id);
    const subtitle = [doc.visitorPhone, doc.purpose].filter(Boolean).join(', ');

    return {
      id,
      entityType: 'visitor',
      title: doc.visitorName,
      subtitle,
      href: `/visitors/${id}`,
      status: doc.status,
      statusLabel: formatStatusLabel(doc.status),
    };
  });

  return {
    type: 'visitor',
    label: GROUP_LABELS.visitor,
    items,
    total: items.length,
  };
}

async function searchGuardians(ctx: SearchContext): Promise<SearchResultGroup> {
  const orClauses: Record<string, unknown>[] = [
    { name: ctx.regex },
    { phone: ctx.regex },
    { email: ctx.regex },
  ];
  if (ctx.matchingTenantIds.length > 0) {
    orClauses.push({ tenantId: { $in: ctx.matchingTenantIds } });
  }

  const docs = (await Guardian.find({ $or: orClauses })
    .select('name phone relation isActive')
    .sort({ name: 1 })
    .limit(ctx.limit)
    .lean()) as unknown as Array<{
    _id: unknown;
    name: string;
    phone: string;
    relation: string;
    isActive?: boolean;
  }>;

  const items: SearchResultItem[] = docs.map((doc) => {
    const id = String(doc._id);
    const status = doc.isActive === false ? 'inactive' : 'active';

    return {
      id,
      entityType: 'guardian',
      title: doc.name,
      subtitle: `${formatStatusLabel(doc.relation)}, ${doc.phone}`,
      href: `/guardians/${id}`,
      status,
      statusLabel: formatStatusLabel(status),
    };
  });

  return {
    type: 'guardian',
    label: GROUP_LABELS.guardian,
    items,
    total: items.length,
  };
}

const ENTITY_SEARCHERS: Record<
  SearchEntityType,
  (ctx: SearchContext) => Promise<SearchResultGroup>
> = {
  room: searchRooms,
  tenant: searchTenants,
  invoice: searchInvoices,
  complaint: searchComplaints,
  payment: searchPayments,
  enquiry: searchEnquiries,
  electricity: searchElectricity,
  asset: searchAssets,
  visitor: searchVisitors,
  guardian: searchGuardians,
};

export async function runGlobalSearch(options: GlobalSearchOptions): Promise<GlobalSearchResponse> {
  const trimmed = options.query.trim();
  const limit = Math.min(10, Math.max(1, options.limit ?? 5));
  const flags = await getFeatureFlags();

  const enabledTypes = ALL_SEARCH_ENTITY_TYPES.filter((type) => {
    const flagKey = ENTITY_FEATURE_FLAGS[type];
    return !flagKey || flags[flagKey] !== false;
  });

  const enabledSet = new Set<SearchEntityType>(enabledTypes);
  const requestedTypes =
    options.types && options.types.length > 0
      ? options.types.filter((t) => enabledSet.has(t))
      : enabledTypes;

  if (requestedTypes.length === 0) {
    return {
      query: trimmed,
      groups: [],
      totalCount: 0,
      enabledTypes,
    };
  }

  const regex = new RegExp(escapeRegex(trimmed), 'i');

  const needsUserLookup = requestedTypes.some((t) =>
    ['tenant', 'invoice', 'complaint', 'payment', 'visitor', 'guardian'].includes(t),
  );
  const needsRoomLookup = requestedTypes.some((t) =>
    [
      'tenant',
      'invoice',
      'complaint',
      'payment',
      'electricity',
      'asset',
      'visitor',
      'guardian',
    ].includes(t),
  );
  const needsTenantLookup = requestedTypes.some((t) =>
    ['invoice', 'complaint', 'payment', 'visitor', 'guardian'].includes(t),
  );

  // Step 1: Bounded pre-lookup of matching Users & Rooms (max 2 parallel queries)
  const [matchingUsers, matchingRooms] = await Promise.all([
    needsUserLookup
      ? User.find({
          $or: [{ name: regex }, { phone: regex }, { email: regex }],
        })
          .select('_id')
          .limit(MAX_PRELOOKUP_IDS)
          .lean()
      : Promise.resolve([]),
    needsRoomLookup
      ? Room.find({ roomNumber: regex }).select('_id').limit(MAX_PRELOOKUP_IDS).lean()
      : Promise.resolve([]),
  ]);

  const matchingUserIds = matchingUsers.map((u) => u._id as Types.ObjectId);
  const matchingRoomIds = matchingRooms.map((r) => r._id as Types.ObjectId);

  // Step 2: Resolve matching Tenant IDs once for cross-entity joins
  let matchingTenantIds: Types.ObjectId[] = [];
  if (needsTenantLookup && (matchingUserIds.length > 0 || matchingRoomIds.length > 0)) {
    const tenantOr: Record<string, unknown>[] = [];
    if (matchingUserIds.length > 0) {
      tenantOr.push({ userId: { $in: matchingUserIds } });
    }
    if (matchingRoomIds.length > 0) {
      tenantOr.push({ roomId: { $in: matchingRoomIds } });
    }
    const matchingTenants = await Tenant.find({ $or: tenantOr })
      .select('_id')
      .limit(MAX_PRELOOKUP_IDS)
      .lean();
    matchingTenantIds = matchingTenants.map((t) => t._id as Types.ObjectId);
  }

  const ctx: SearchContext = {
    regex,
    limit,
    matchingUserIds,
    matchingRoomIds,
    matchingTenantIds,
  };

  // Step 3: Run bounded parallel entity queries (max 4 concurrent)
  const tasks = requestedTypes.map((type) => () => ENTITY_SEARCHERS[type](ctx));
  const rawGroups = await runBounded(tasks, MAX_CONCURRENCY);

  const groups = rawGroups.filter((group) => group.items.length > 0);
  const totalCount = groups.reduce((sum, group) => sum + group.items.length, 0);

  return {
    query: trimmed,
    groups,
    totalCount,
    enabledTypes,
  };
}

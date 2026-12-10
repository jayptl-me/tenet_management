import type { Types } from 'mongoose';
import type { ISearchGroup, ISearchResponseData, ISearchResultItem, SearchEntityType } from '@pg/types';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Complaint } from '../models/complaint.js';
import { Enquiry } from '../models/enquiry.js';
import { Guardian } from '../models/guardian.js';
import { getFeatureFlags, type FeatureFlagKey } from '../middleware/featureFlags.js';

export const ALL_SEARCH_ENTITY_TYPES: readonly SearchEntityType[] = [
  'rooms',
  'tenants',
  'invoices',
  'payments',
  'complaints',
  'enquiries',
  'guardians',
] as const;

const GROUP_LABELS: Record<SearchEntityType, string> = {
  rooms: 'Rooms',
  tenants: 'Tenants',
  invoices: 'Invoices',
  payments: 'Payments',
  complaints: 'Complaints',
  enquiries: 'Enquiries',
  guardians: 'Guardians',
};

const ENTITY_FEATURE_FLAGS: Partial<Record<SearchEntityType, FeatureFlagKey>> = {
  guardians: 'guardianPortalEnabled',
};

/**
 * Escapes all regular expression metacharacters to prevent ReDoS
 * and ensure literal substring/prefix matching.
 */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildPhoneRegex(query: string, fallbackRegex: RegExp): RegExp {
  const stripped = query.replace(/[\s\-()]/g, '');
  if (stripped !== query && /^\+?\d{2,}$/.test(stripped)) {
    return new RegExp(escapeRegex(stripped), 'i');
  }
  return fallbackRegex;
}

function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export interface SearchOptions {
  q: string;
  types?: SearchEntityType[];
  limit?: number;
}

async function searchRooms(regex: RegExp, limit: number): Promise<ISearchResultItem[]> {
  const docs = (await Room.find({ roomNumber: { $regex: regex } })
    .select('_id roomNumber floorId sharingType occupancyCount beds.isOccupied isActive')
    .populate({ path: 'floorId', select: 'label floorNumber' })
    .sort({ roomNumber: 1 })
    .limit(limit)
    .lean()) as Array<{
    _id: unknown;
    roomNumber: string;
    floorId?: { label?: string; floorNumber?: number } | null;
    sharingType: number;
    occupancyCount?: number;
    beds?: Array<{ isOccupied?: boolean }>;
    isActive: boolean;
  }>;

  return docs.map((room) => {
    const id = String(room._id);
    const totalBeds = room.beds?.length || room.sharingType;
    const occupied =
      room.beds?.filter((b) => b.isOccupied).length ?? room.occupancyCount ?? 0;
    const floorLabel = room.floorId?.label
      ? room.floorId.label
      : room.floorId?.floorNumber !== undefined
        ? `Floor ${room.floorId.floorNumber}`
        : null;
    const subtitle = [floorLabel, `${room.sharingType}-Sharing`, `${occupied}/${totalBeds} occupied`]
      .filter(Boolean)
      .join(' · ');

    return {
      id,
      type: 'rooms',
      title: `Room ${room.roomNumber}`,
      subtitle,
      badge: room.isActive ? 'active' : 'inactive',
      href: `/rooms/${id}`,
    };
  });
}

async function searchTenants(
  regex: RegExp,
  phoneRegex: RegExp,
  limit: number,
): Promise<ISearchResultItem[]> {
  const users = (await User.find({
    role: 'tenant',
    $or: [
      { name: { $regex: regex } },
      { email: { $regex: regex } },
      { phone: { $regex: phoneRegex } },
    ],
  })
    .select('_id name email phone')
    .sort({ name: 1 })
    .limit(limit * 2)
    .lean()) as Array<{
    _id: Types.ObjectId;
    name: string;
    email: string;
    phone: string;
  }>;

  if (users.length === 0) return [];

  const userMap = new Map<string, { name: string; email: string; phone: string }>();
  for (const u of users) {
    userMap.set(String(u._id), { name: u.name, email: u.email, phone: u.phone });
  }

  const userIds = users.map((u) => String(u._id));
  const tenants = (await Tenant.find({
    userId: { $in: userIds },
  } as Record<string, unknown>)
    .select('_id userId roomId bedId isActive')
    .populate({ path: 'roomId', select: 'roomNumber' })
    .sort({ isActive: -1, createdAt: -1 })
    .limit(limit)
    .lean()) as Array<{
    _id: unknown;
    userId: unknown;
    roomId?: { roomNumber?: string } | null;
    bedId?: string;
    isActive: boolean;
  }>;

  return tenants.map((tenant) => {
    const id = String(tenant._id);
    const user = userMap.get(String(tenant.userId));
    const roomPart = tenant.roomId?.roomNumber
      ? `Room ${tenant.roomId.roomNumber}${tenant.bedId ? `, Bed ${tenant.bedId}` : ''}`
      : null;
    const subtitle = [user?.phone ?? user?.email, roomPart].filter(Boolean).join(' · ');

    return {
      id,
      type: 'tenants',
      title: user?.name ?? 'Tenant',
      subtitle,
      badge: tenant.isActive ? 'active' : 'checked_out',
      href: `/tenants/${id}`,
    };
  });
}

async function searchInvoices(regex: RegExp, limit: number): Promise<ISearchResultItem[]> {
  const docs = (await Invoice.find({ invoiceNumber: { $regex: regex } })
    .select('_id invoiceNumber tenantId month totalAmount status')
    .populate({
      path: 'tenantId',
      select: 'userId roomId',
      populate: [
        { path: 'userId', select: 'name' },
        { path: 'roomId', select: 'roomNumber' },
      ],
    })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean()) as Array<{
    _id: unknown;
    invoiceNumber: string;
    month: string;
    totalAmount: number;
    status: string;
    tenantId?: {
      userId?: { name?: string } | null;
      roomId?: { roomNumber?: string } | null;
    } | null;
  }>;

  return docs.map((inv) => {
    const id = String(inv._id);
    const tenantName = inv.tenantId?.userId?.name;
    const roomNumber = inv.tenantId?.roomId?.roomNumber;
    const subtitle = [
      tenantName,
      roomNumber ? `Room ${roomNumber}` : null,
      formatInr(inv.totalAmount),
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      id,
      type: 'invoices',
      title: inv.invoiceNumber,
      subtitle,
      badge: inv.status,
      href: `/invoices/${id}`,
    };
  });
}

async function searchPayments(regex: RegExp, limit: number): Promise<ISearchResultItem[]> {
  const docs = (await Payment.find({ utrNumber: { $regex: regex } })
    .select('_id utrNumber tenantId amount method status month')
    .populate({
      path: 'tenantId',
      select: 'userId',
      populate: { path: 'userId', select: 'name' },
    })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean()) as Array<{
    _id: unknown;
    utrNumber?: string;
    amount: number;
    method: string;
    status: string;
    month: string;
    tenantId?: {
      userId?: { name?: string } | null;
    } | null;
  }>;

  return docs.map((pay) => {
    const id = String(pay._id);
    const tenantName = pay.tenantId?.userId?.name;
    const subtitle = [
      tenantName,
      pay.method.replace(/_/g, ' ').toUpperCase(),
      formatInr(pay.amount),
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      id,
      type: 'payments',
      title: pay.utrNumber ?? 'Payment',
      subtitle,
      badge: pay.status,
      href: `/payments/${id}`,
    };
  });
}

async function searchComplaints(regex: RegExp, limit: number): Promise<ISearchResultItem[]> {
  const docs = (await Complaint.find({
    $or: [
      { title: { $regex: regex } },
      { description: { $regex: regex } },
      { category: { $regex: regex } },
    ],
  })
    .select('_id title category priority status roomId')
    .populate({ path: 'roomId', select: 'roomNumber' })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean()) as Array<{
    _id: unknown;
    title: string;
    category: string;
    priority: string;
    status: string;
    roomId?: { roomNumber?: string } | null;
  }>;

  return docs.map((comp) => {
    const id = String(comp._id);
    const roomPart = comp.roomId?.roomNumber ? `Room ${comp.roomId.roomNumber}` : null;
    const subtitle = [
      `${capitalize(comp.priority)} priority`,
      roomPart,
      comp.category.replace(/_/g, ' '),
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      id,
      type: 'complaints',
      title: comp.title,
      subtitle,
      badge: comp.status,
      href: `/complaints/${id}`,
    };
  });
}

async function searchEnquiries(
  regex: RegExp,
  phoneRegex: RegExp,
  limit: number,
): Promise<ISearchResultItem[]> {
  const docs = (await Enquiry.find({
    $or: [{ name: { $regex: regex } }, { phone: { $regex: phoneRegex } }],
  })
    .select('_id name phone preferredSharing status')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean()) as Array<{
    _id: unknown;
    name: string;
    phone: string;
    preferredSharing: string;
    status: string;
  }>;

  return docs.map((enq) => {
    const id = String(enq._id);
    const sharing =
      enq.preferredSharing === 'single' ? 'Single' : `${enq.preferredSharing}-Sharing`;
    const subtitle = [enq.phone, sharing].filter(Boolean).join(' · ');

    return {
      id,
      type: 'enquiries',
      title: enq.name,
      subtitle,
      badge: enq.status,
      href: `/enquiries/${id}`,
    };
  });
}

async function searchGuardians(
  regex: RegExp,
  phoneRegex: RegExp,
  limit: number,
): Promise<ISearchResultItem[]> {
  const docs = (await Guardian.find({
    $or: [{ name: { $regex: regex } }, { phone: { $regex: phoneRegex } }],
  })
    .select('_id name phone relation isActive')
    .sort({ name: 1 })
    .limit(limit)
    .lean()) as Array<{
    _id: unknown;
    name: string;
    phone: string;
    relation: string;
    isActive: boolean;
  }>;

  return docs.map((g) => {
    const id = String(g._id);
    const subtitle = [g.phone, capitalize(g.relation)].filter(Boolean).join(' · ');

    return {
      id,
      type: 'guardians',
      title: g.name,
      subtitle,
      badge: g.isActive ? 'active' : 'inactive',
      href: `/guardians/${id}`,
    };
  });
}

export async function searchOperationalRecords(
  options: SearchOptions,
): Promise<ISearchResponseData> {
  const query = options.q.trim();
  const limit = Math.min(Math.max(options.limit ?? 5, 1), 10);
  const flags = await getFeatureFlags();

  const requestedTypes =
    options.types && options.types.length > 0 ? options.types : [...ALL_SEARCH_ENTITY_TYPES];

  const enabledTypes = requestedTypes.filter((entityType) => {
    const flagKey = ENTITY_FEATURE_FLAGS[entityType];
    if (!flagKey) return true;
    return flags[flagKey] !== false;
  });

  const escaped = escapeRegex(query);
  const regex = new RegExp(escaped, 'i');
  const phoneRegex = buildPhoneRegex(query, regex);

  const runners: Record<SearchEntityType, () => Promise<ISearchResultItem[]>> = {
    rooms: () => searchRooms(regex, limit),
    tenants: () => searchTenants(regex, phoneRegex, limit),
    invoices: () => searchInvoices(regex, limit),
    payments: () => searchPayments(regex, limit),
    complaints: () => searchComplaints(regex, limit),
    enquiries: () => searchEnquiries(regex, phoneRegex, limit),
    guardians: () => searchGuardians(regex, phoneRegex, limit),
  };

  const results = await Promise.all(
    enabledTypes.map(async (type): Promise<ISearchGroup> => {
      const items = await runners[type]();
      return {
        type,
        label: GROUP_LABELS[type],
        items,
      };
    }),
  );

  const groups = results.filter((g) => g.items.length > 0);
  const total = groups.reduce((sum, g) => sum + g.items.length, 0);

  return {
    query,
    groups,
    total,
  };
}

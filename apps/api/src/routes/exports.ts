import { Hono, type Context } from 'hono';
import { stream } from 'hono/streaming';
import type { Model, PopulateOptions } from 'mongoose';
import { EXPORT_RESOURCES, type ExportProfile, type ExportResource } from '@pg/types';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { badRequest, safeFilter } from '../lib/routeUtils.js';
import { flattenRecord, formatCsvHeader, formatCsvRow } from '../lib/csv.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { logger } from '../lib/logger.js';
import { redactTenantPhoto } from '../lib/tenant-documents.js';
import { getInvoiceSettlements } from '../services/payment-status.service.js';
import { serializeNotification } from '../services/notification.service.js';
import type { INotificationDocument } from '../models/notification.js';

import { Tenant } from '../models/tenant.js';
import { Payment } from '../models/payment.js';
import { Invoice } from '../models/invoice.js';
import { Complaint } from '../models/complaint.js';
import { Enquiry } from '../models/enquiry.js';
import { Visitor } from '../models/visitor.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Asset } from '../models/asset.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Guardian } from '../models/guardian.js';
import { NoticePost } from '../models/noticePost.js';
import { DailyMenu } from '../models/dailyMenu.js';
import { LaundrySlot } from '../models/laundrySlot.js';
import { WashingMachine } from '../models/washingMachine.js';
import { AuditLog } from '../models/auditLog.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { Notification } from '../models/notification.js';

import { buildTenantFilter } from './tenants.js';
import { buildPaymentFilter } from './payments.js';
import { buildInvoiceFilter } from './invoices.js';
import { buildComplaintFilter, complaintStayPopulate, mapComplaint } from './complaints.js';
import { buildEnquiryFilter, convertedTenantPopulate } from './enquiries.js';
import { buildVisitorFilter, mapVisitor, visitorTenantPopulate } from './visitors.js';
import {
  ATTENDANCE_TENANT_SELECT,
  buildAttendanceFilter,
  mapRecord as mapAttendanceRecord,
} from './attendance.js';
import { buildElectricityFilter } from './electricity.js';
import { buildAssetFilter } from './assets.js';
import { buildLeaveFilter, leaveTenantPopulate, mapLeave } from './leaves.js';
import { buildFloorFilter } from './floors.js';
import { buildRoomFilter } from './rooms.js';
import { buildGuardianFilter, mapGuardian } from './guardians.js';
import { buildNoticeFilter } from './notices.js';
import { buildMenuFilter, withMenuFlags } from './menus.js';
import { buildLaundryFilter, mapLaundrySlot } from './laundry.js';
import { buildWashingMachineFilter, mapMachine } from './washingMachines.js';
import { buildAuditLogFilter } from './audit.js';
import { buildMealFeedbackFilter, mapMealFeedback } from './meals.js';
import { buildNotificationFilter } from './notifications.js';

export const DEFAULT_EXPORT_MAX_ROWS = 50_000;
const CURSOR_BATCH_SIZE = 100;
const FULL_PROFILE_SAMPLE_SIZE = 100;

interface FilterResult {
  filter: Record<string, unknown>;
  empty?: boolean;
}

type PopulateSpec = string | PopulateOptions;

interface ExportResourceConfig {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>;
  buildFilter: (c: Context, adminUserId: string) => Promise<FilterResult> | FilterResult;
  sort: Record<string, 1 | -1>;
  summarySelect?: string;
  populate?: PopulateSpec[];
  transformDoc?: (doc: Record<string, unknown>, adminUserId: string) => Record<string, unknown>;
  enrichBatch?: (rows: Record<string, unknown>[]) => Promise<Record<string, unknown>[]>;
  summaryHeaders: readonly string[];
  summaryRow: (doc: Record<string, unknown>) => unknown[];
  filenamePrefix: string;
}

const VIRTUAL_LOCAL_FIELDS: Record<string, string> = {
  floor: 'floorId',
  user: 'userId',
  room: 'roomId',
  tenant: 'tenantId',
  invoice: 'invoiceId',
  author: 'authorId',
  currentUser: 'currentUserId',
};

function ensureVirtualLocalFields(
  select: unknown,
  nested: PopulateOptions | PopulateOptions[] | undefined,
): unknown {
  if (typeof select !== 'string' || !nested) return select;
  const tokens = select.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || tokens.some((t) => t.startsWith('-'))) return select;
  const nestedList = Array.isArray(nested) ? nested : [nested];
  const tokenSet = new Set(tokens);
  for (const child of nestedList) {
    const localField = VIRTUAL_LOCAL_FIELDS[child.path];
    if (localField && !tokenSet.has(localField)) {
      tokens.push(localField);
      tokenSet.add(localField);
    }
  }
  return tokens.join(' ');
}

function normalizeLeanPopulateSpec(spec: PopulateSpec): PopulateOptions {
  if (typeof spec === 'string') {
    return { path: spec, options: { lean: true } };
  }
  const nested = spec.populate;
  let normalizedNested: PopulateOptions | PopulateOptions[] | undefined;
  if (Array.isArray(nested)) {
    normalizedNested = buildLeanPopulateSpecs(nested as PopulateSpec[]);
  } else if (nested) {
    normalizedNested = normalizeLeanPopulateSpec(nested as PopulateSpec);
  }
  const select = ensureVirtualLocalFields(spec.select, normalizedNested);
  return {
    ...spec,
    ...(select !== undefined ? { select } : {}),
    options: { ...spec.options, lean: true },
    ...(normalizedNested ? { populate: normalizedNested } : {}),
  };
}

function buildLeanPopulateSpecs(specs: PopulateSpec[]): PopulateOptions[] {
  const byPath = new Map<string, PopulateOptions>();
  const ordered: PopulateOptions[] = [];

  for (const raw of specs) {
    const normalized = normalizeLeanPopulateSpec(raw);
    const existing = byPath.get(normalized.path);
    if (!existing) {
      byPath.set(normalized.path, normalized);
      ordered.push(normalized);
      continue;
    }

    const existingNested = existing.populate
      ? Array.isArray(existing.populate)
        ? existing.populate
        : [existing.populate]
      : [];
    const incomingNested = normalized.populate
      ? Array.isArray(normalized.populate)
        ? normalized.populate
        : [normalized.populate]
      : [];
    const mergedNested = buildLeanPopulateSpecs([
      ...(existingNested as PopulateSpec[]),
      ...(incomingNested as PopulateSpec[]),
    ]);

    if (mergedNested.length > 0) {
      existing.populate = mergedNested;
    }
    if (!existing.select && normalized.select) {
      existing.select = normalized.select;
    }
  }

  return ordered;
}

function asRec(val: unknown): Record<string, unknown> | undefined {
  return val && typeof val === 'object' ? (val as Record<string, unknown>) : undefined;
}

function isoDateOnly(val: unknown): string {
  if (!val) return '';
  const d = val instanceof Date ? val : new Date(String(val));
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString().slice(0, 10);
}

function isoDateTime(val: unknown): string {
  if (!val) return '';
  const d = val instanceof Date ? val : new Date(String(val));
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString();
}

function inclusiveDays(from: string, to: string): string {
  if (!from || !to) return '';
  const start = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return '';
  return String(Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1);
}

function formatKycLabel(tenant: Record<string, unknown>): string {
  const docs = asRec(tenant.documents);
  const hasPhoto = Boolean(docs?.photo || docs?.photoAccess === 'private');
  const hasId = Boolean(docs?.idProof || docs?.aadhaar || docs?.idProofAccess === 'private');
  if (hasPhoto && hasId) return 'Complete';
  if (hasPhoto || hasId) return 'Partial';
  return 'Pending';
}

const ATTENDANCE_STATUS_LABELS: Record<string, string> = {
  present: 'Present',
  absent: 'Absent',
  on_leave: 'On leave',
  not_returned: 'Not returned',
};

const ASSET_CATEGORY_LABELS: Record<string, string> = {
  furniture: 'Furniture',
  appliance: 'Appliance',
  electronics: 'Electronics',
  cleaning: 'Cleaning',
  other: 'Other',
};

const RESOURCE_CONFIGS: Record<ExportResource, ExportResourceConfig> = {
  tenants: {
    model: Tenant,
    buildFilter: (c) => buildTenantFilter(c),
    sort: { createdAt: -1 },
    summarySelect:
      'userId roomId bedId monthlyRent depositPaid moveInDate moveOutDate isActive documents',
    populate: ['user', { path: 'room', populate: { path: 'floor', select: 'label floorNumber' } }],
    transformDoc: (doc) => redactTenantPhoto(doc) ?? doc,
    summaryHeaders: [
      'Name',
      'Email',
      'Phone',
      'Room',
      'Bed',
      'Monthly Rent',
      'Deposit Paid',
      'Stay Since',
      'Stay Ended',
      'Status',
      'KYC',
    ],
    summaryRow: (t) => {
      const user = asRec(t.user);
      const room = asRec(t.room);
      return [
        user?.name ?? '—',
        user?.email ?? '—',
        user?.phone ?? '—',
        room?.roomNumber ?? '—',
        t.bedId ?? '—',
        t.monthlyRent ?? '',
        t.depositPaid ?? '',
        t.moveInDate ? isoDateOnly(t.moveInDate) : '—',
        t.moveOutDate ? isoDateOnly(t.moveOutDate) : '—',
        t.isActive ? 'In house' : 'Checked out',
        formatKycLabel(t),
      ];
    },
    filenamePrefix: 'tenants',
  },

  payments: {
    model: Payment,
    buildFilter: (c) => buildPaymentFilter(c),
    sort: { createdAt: -1 },
    summarySelect: 'tenantId invoiceId amount method type status utrNumber paidAt createdAt',
    populate: [
      {
        path: 'tenantId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          {
            path: 'roomId',
            select: 'roomNumber floor',
            populate: { path: 'floor', select: 'label floorNumber' },
          },
        ],
      },
      'invoiceId',
      { path: 'voidedBy', select: 'name' },
    ],
    summaryHeaders: [
      'Tenant',
      'Room',
      'Bed',
      'Amount',
      'Method',
      'Type',
      'Status',
      'UTR Number',
      'Invoice',
      'Date',
    ],
    summaryRow: (p) => {
      const tenant = asRec(p.tenantId);
      const user = asRec(tenant?.userId);
      const room = asRec(tenant?.roomId);
      const invoice = asRec(p.invoiceId);
      return [
        user?.name ?? '—',
        room?.roomNumber ?? '—',
        tenant?.bedId ?? '—',
        p.amount ?? '',
        p.method ?? '',
        p.type ?? '',
        p.status ?? '',
        p.utrNumber ?? '—',
        invoice?.invoiceNumber ?? '—',
        isoDateOnly(p.paidAt ?? p.createdAt),
      ];
    },
    filenamePrefix: 'payments',
  },

  invoices: {
    model: Invoice,
    buildFilter: (c) => buildInvoiceFilter(c),
    sort: { createdAt: -1 },
    summarySelect: 'tenantId invoiceNumber month rentAmount totalAmount status dueDate createdAt',
    populate: [
      {
        path: 'tenantId',
        populate: [
          { path: 'userId', select: 'name email phone' },
          {
            path: 'roomId',
            select: 'roomNumber floorId',
            populate: { path: 'floorId', select: 'label floorNumber' },
          },
        ],
      },
    ],
    enrichBatch: async (rows) => {
      const ids: string[] = [];
      const totals: Record<string, number | undefined> = {};
      for (const row of rows) {
        const id = row._id ? String(row._id) : '';
        if (!id) continue;
        ids.push(id);
        const rawTotal = row.totalAmount;
        totals[id] =
          typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : undefined;
      }
      if (ids.length === 0) return rows;
      const settlements = await getInvoiceSettlements(ids, totals);
      return rows.map((inv) => {
        const id = inv._id ? String(inv._id) : '';
        const settlement = settlements.get(id);
        return {
          ...inv,
          paidAmount: settlement?.paidAmount ?? 0,
          balance: settlement?.balance ?? null,
        };
      });
    },
    summaryHeaders: [
      'Invoice #',
      'Tenant',
      'Room',
      'Month',
      'Rent Amount',
      'Total Amount',
      'Settled',
      'Balance',
      'Status',
      'Due Date',
      'Created At',
    ],
    summaryRow: (row) => {
      const tenant = asRec(row.tenantId);
      const user = asRec(tenant?.userId);
      const room = asRec(tenant?.roomId);
      return [
        row.invoiceNumber ?? '',
        user?.name ?? '',
        room?.roomNumber ?? '',
        row.month ?? '',
        row.rentAmount ?? 0,
        row.totalAmount ?? 0,
        typeof row.paidAmount === 'number' ? row.paidAmount : 'Not reported',
        typeof row.balance === 'number' ? row.balance : 'Not reported',
        row.status ?? '',
        row.dueDate ? isoDateTime(row.dueDate) : '',
        isoDateTime(row.createdAt),
      ];
    },
    filenamePrefix: 'invoices',
  },

  complaints: {
    model: Complaint,
    buildFilter: (c) => buildComplaintFilter(c),
    sort: { createdAt: -1 },
    summarySelect: 'tenantId roomId title category priority status adminNotes createdAt resolvedAt',
    populate: complaintStayPopulate as PopulateSpec[],
    transformDoc: (doc) => mapComplaint(doc),
    summaryHeaders: [
      'ID',
      'Title',
      'Tenant',
      'Room',
      'Bed',
      'Floor',
      'Category',
      'Priority',
      'Status',
      'Admin Notes',
      'Created At',
      'Resolved At',
    ],
    summaryRow: (row) => {
      const tenant = asRec(row.tenant);
      const user = asRec(tenant?.user);
      const room = asRec(tenant?.room);
      const floor = asRec(room?.floor);
      return [
        String(row._id ?? ''),
        row.title ?? '',
        user?.name ?? '',
        room?.roomNumber ?? '',
        tenant?.bedId ?? '',
        floor?.label ?? '',
        row.category ?? '',
        row.priority ?? '',
        row.status ?? '',
        row.adminNotes ?? '',
        isoDateTime(row.createdAt),
        row.resolvedAt ? isoDateTime(row.resolvedAt) : '',
      ];
    },
    filenamePrefix: 'complaints',
  },

  enquiries: {
    model: Enquiry,
    buildFilter: (c) => buildEnquiryFilter(c),
    sort: { createdAt: -1 },
    summarySelect: 'name phone email preferredSharing source status message notes createdAt',
    populate: [convertedTenantPopulate],
    summaryHeaders: [
      'Name',
      'Phone',
      'Email',
      'Preferred Sharing',
      'Source',
      'Status',
      'Message',
      'Notes',
      'Created At',
    ],
    summaryRow: (row) => [
      row.name ?? '',
      row.phone ?? '',
      row.email ?? '',
      row.preferredSharing ?? '',
      row.source ?? '',
      row.status ?? '',
      row.message ?? '',
      row.notes ?? '',
      isoDateTime(row.createdAt),
    ],
    filenamePrefix: 'enquiries',
  },

  visitors: {
    model: Visitor,
    buildFilter: (c) => buildVisitorFilter(c),
    sort: { createdAt: -1 },
    summarySelect:
      'tenantId visitorName visitorPhone purpose expectedArrival actualArrival actualDeparture status createdAt',
    populate: [visitorTenantPopulate],
    transformDoc: (doc) => mapVisitor(doc),
    summaryHeaders: [
      'Pass',
      'Visitor',
      'Phone',
      'Purpose',
      'Host resident',
      'Room',
      'Bed',
      'Floor',
      'Expected arrival',
      'Checked in',
      'Checked out',
      'Status',
      'Created at',
    ],
    summaryRow: (row) => {
      const tenant = asRec(row.tenant);
      const user = asRec(tenant?.user);
      const room = asRec(tenant?.room);
      const floor = asRec(room?.floor);
      return [
        String(row._id ?? ''),
        row.name ?? row.visitorName ?? '',
        row.phone ?? row.visitorPhone ?? '',
        row.purpose ?? '',
        user?.name ?? '',
        room?.roomNumber ?? '',
        tenant?.bedId ?? '',
        floor?.label ?? '',
        row.expectedArrival ? isoDateTime(row.expectedArrival) : '',
        row.actualArrival ? isoDateTime(row.actualArrival) : '',
        row.actualDeparture ? isoDateTime(row.actualDeparture) : '',
        row.status ?? '',
        isoDateTime(row.createdAt),
      ];
    },
    filenamePrefix: 'visitors',
  },

  attendance: {
    model: AttendanceRecord,
    buildFilter: (c) => buildAttendanceFilter(c),
    sort: { date: -1, createdAt: -1 },
    summarySelect: 'tenantId recordedBy date status method checkIn checkOut',
    populate: [
      {
        path: 'tenantId',
        select: ATTENDANCE_TENANT_SELECT,
        populate: { path: 'userId', select: 'name email phone' },
      },
      {
        path: 'tenantId',
        select: ATTENDANCE_TENANT_SELECT,
        populate: { path: 'roomId', select: 'roomNumber' },
      },
      { path: 'recordedBy', select: 'name' },
    ],
    transformDoc: (doc) => mapAttendanceRecord(doc),
    summaryHeaders: [
      'Resident',
      'Room',
      'Date',
      'Status',
      'Method',
      'Check in',
      'Check out',
      'Recorded by',
    ],
    summaryRow: (row) => {
      const tenant = asRec(row.tenant) ?? asRec(row.tenantId);
      const user = asRec(tenant?.user) ?? asRec(tenant?.userId);
      const room = asRec(tenant?.room) ?? asRec(tenant?.roomId);
      const recorder = asRec(row.recordedBy);
      const status = String(row.status ?? '');
      return [
        user?.name ?? '',
        room?.roomNumber ?? '',
        row.date ? String(row.date).slice(0, 10) : '',
        ATTENDANCE_STATUS_LABELS[status] ?? status,
        row.method ?? '',
        row.checkInTime ?? row.checkIn ?? '',
        row.checkOutTime ?? row.checkOut ?? '',
        recorder?.name ?? '',
      ];
    },
    filenamePrefix: 'attendance',
  },

  electricity: {
    model: ElectricityBill,
    buildFilter: (c) => buildElectricityFilter(c),
    sort: { createdAt: -1 },
    summarySelect:
      'month totalBillAmount computedRoomTotal variance roomEntries.unitsConsumed status varianceReason notes',
    populate: [
      {
        path: 'roomEntries.roomId',
        select: 'roomNumber sharingType floorId',
        populate: { path: 'floorId', select: 'label floorNumber' },
      },
    ],
    summaryHeaders: [
      'Month',
      'Bill Total',
      'Readings Total',
      'Difference',
      'Rooms',
      'Units',
      'Status',
      'Variance Reason',
      'Notes',
    ],
    summaryRow: (row) => {
      const entries = Array.isArray(row.roomEntries)
        ? (row.roomEntries as Array<Record<string, unknown>>)
        : [];
      const totalUnits = entries.reduce((sum, e) => sum + Number(e.unitsConsumed ?? 0), 0);
      return [
        row.month ?? '',
        row.totalBillAmount ?? '',
        row.computedRoomTotal ?? 'Not reported',
        row.variance ?? 'Not reported',
        entries.length,
        totalUnits,
        row.status ?? '',
        row.varianceReason ?? '',
        row.notes ?? '',
      ];
    },
    filenamePrefix: 'electricity',
  },

  assets: {
    model: Asset,
    buildFilter: (c) => buildAssetFilter(c),
    sort: { category: 1, name: 1 },
    summarySelect:
      'floorId roomId name category location quantity lowStockThreshold status nextServiceDate',
    populate: [
      { path: 'floorId', select: 'label floorNumber' },
      { path: 'roomId', select: 'roomNumber' },
    ],
    summaryHeaders: [
      'Asset',
      'Category',
      'Floor',
      'Room',
      'Location',
      'Quantity',
      'Low stock threshold',
      'Status',
      'Next service',
    ],
    summaryRow: (row) => {
      const floor = asRec(row.floorId);
      const room = asRec(row.roomId);
      const category = String(row.category ?? '');
      return [
        row.name ?? '',
        ASSET_CATEGORY_LABELS[category] ?? category,
        floor?.label ?? '',
        room?.roomNumber ?? '',
        row.location ?? '',
        row.quantity ?? 0,
        row.lowStockThreshold ?? 0,
        row.status ?? '',
        row.nextServiceDate ? isoDateOnly(row.nextServiceDate) : '',
      ];
    },
    filenamePrefix: 'assets',
  },

  leaves: {
    model: LeaveApplication,
    buildFilter: (c) => buildLeaveFilter(c),
    sort: { createdAt: -1 },
    summarySelect: 'tenantId approvedBy fromDate toDate reason status adminNotes createdAt',
    populate: [...(leaveTenantPopulate as PopulateSpec[]), { path: 'approvedBy', select: 'name' }],
    transformDoc: (doc) => mapLeave(doc),
    summaryHeaders: [
      'Resident',
      'Room',
      'Bed',
      'Floor',
      'From',
      'To',
      'Days',
      'Reason',
      'Status',
      'Decided by',
      'Office notes',
      'Applied at',
    ],
    summaryRow: (row) => {
      const tenant = asRec(row.tenant);
      const user = asRec(tenant?.user);
      const room = asRec(tenant?.room);
      const floor = asRec(room?.floor);
      const from = String(row.fromDate ?? row.startDate ?? '');
      const to = String(row.toDate ?? row.endDate ?? '');
      return [
        user?.name ?? '',
        room?.roomNumber ?? '',
        tenant?.bedId ?? '',
        floor?.label ?? '',
        from,
        to,
        inclusiveDays(from, to),
        row.reason ?? '',
        row.status ?? '',
        row.approvedByName ?? '',
        row.adminNotes ?? '',
        isoDateTime(row.createdAt),
      ];
    },
    filenamePrefix: 'leaves',
  },

  floors: {
    model: Floor,
    buildFilter: () => buildFloorFilter(),
    sort: { floorNumber: 1 },
    summarySelect: 'floorNumber label totalRooms createdAt',
    summaryHeaders: ['Floor Number', 'Label', 'Total Rooms', 'Created At'],
    summaryRow: (row) => [
      row.floorNumber ?? '',
      row.label ?? '',
      row.totalRooms ?? '',
      isoDateTime(row.createdAt),
    ],
    filenamePrefix: 'floors',
  },

  rooms: {
    model: Room,
    buildFilter: (c) => buildRoomFilter(c),
    sort: { createdAt: -1 },
    summarySelect: 'floorId roomNumber sharingType beds.isOccupied monthlyRent isActive',
    populate: ['floor'],
    summaryHeaders: [
      'Room',
      'Floor',
      'Sharing type',
      'Beds taken',
      'Beds free',
      'Rent per month',
      'In service',
    ],
    summaryRow: (room) => {
      const floor = asRec(room.floor);
      const beds = Array.isArray(room.beds) ? (room.beds as Array<{ isOccupied?: boolean }>) : [];
      const taken = beds.filter((b) => b.isOccupied).length;
      const free = beds.filter((b) => !b.isOccupied).length;
      return [
        room.roomNumber ?? '',
        floor?.label ?? '—',
        room.sharingType ? `${room.sharingType} Sharing` : '',
        taken,
        free,
        room.monthlyRent ?? '',
        room.isActive ? 'In service' : 'Out of service',
      ];
    },
    filenamePrefix: 'rooms',
  },

  guardians: {
    model: Guardian,
    buildFilter: (c) => buildGuardianFilter(c),
    sort: { createdAt: -1 },
    summarySelect: 'tenantId name phone email relation isActive createdAt',
    populate: [
      {
        path: 'tenantId',
        populate: { path: 'userId', select: 'name email phone' },
      },
      {
        path: 'tenantId',
        populate: {
          path: 'roomId',
          select: 'roomNumber floorId',
          populate: { path: 'floor', select: 'label floorNumber' },
        },
      },
    ],
    transformDoc: (doc) => mapGuardian(doc),
    summaryHeaders: [
      'Name',
      'Phone',
      'Email',
      'Relation',
      'Resident',
      'Room',
      'Active',
      'Created At',
    ],
    summaryRow: (row) => {
      const tenant = asRec(row.tenant);
      const user = asRec(tenant?.user);
      const room = asRec(tenant?.room);
      return [
        row.name ?? '',
        row.phone ?? '',
        row.email ?? '',
        row.relation ?? '',
        user?.name ?? '',
        room?.roomNumber ?? '',
        row.isActive ? 'Active' : 'Inactive',
        isoDateTime(row.createdAt),
      ];
    },
    filenamePrefix: 'guardians',
  },

  notices: {
    model: NoticePost,
    buildFilter: (c) => buildNoticeFilter(c),
    sort: { pinned: -1, createdAt: -1 },
    summarySelect: 'title content targetType targetIds pinned createdAt',
    populate: [{ path: 'author', select: 'name email' }],
    summaryHeaders: ['Title', 'Content', 'Audience', 'Targets', 'Pinned', 'Created Date'],
    summaryRow: (n) => [
      n.title ?? '',
      n.content ?? '',
      n.targetType ?? 'all',
      Array.isArray(n.targetIds) ? (n.targetIds as unknown[]).map(String).join('; ') : '',
      n.pinned ? 'Pinned' : 'Normal',
      n.createdAt ? isoDateOnly(n.createdAt) : '—',
    ],
    filenamePrefix: 'notices',
  },

  menus: {
    model: DailyMenu,
    buildFilter: (c) => buildMenuFilter(c),
    sort: { date: 1 },
    summarySelect: 'date meals',
    transformDoc: (doc) => withMenuFlags(doc as { date?: string }) as Record<string, unknown>,
    summaryHeaders: ['Date', 'Breakfast', 'Lunch', 'Snacks', 'Dinner', 'Dishes'],
    summaryRow: (row) => {
      const meals = asRec(row.meals);
      const dishNames = (slot: unknown): string[] =>
        Array.isArray(slot)
          ? (slot as Array<{ name?: string }>).map((d) => d.name ?? '').filter(Boolean)
          : [];
      const breakfast = dishNames(meals?.breakfast);
      const lunch = dishNames(meals?.lunch);
      const snacks = dishNames(meals?.snacks);
      const dinner = dishNames(meals?.dinner);
      return [
        row.date ?? '',
        breakfast.join('; '),
        lunch.join('; '),
        snacks.join('; '),
        dinner.join('; '),
        breakfast.length + lunch.length + snacks.length + dinner.length,
      ];
    },
    filenamePrefix: 'menus',
  },

  'laundry-slots': {
    model: LaundrySlot,
    buildFilter: (c) => buildLaundryFilter(c),
    sort: { slotDate: -1, slotTime: -1 },
    summarySelect: 'tenantId slotDate slotTime items status notes createdAt',
    populate: [
      { path: 'tenantId', populate: { path: 'userId', select: 'name' } },
      {
        path: 'tenantId',
        populate: {
          path: 'roomId',
          select: 'roomNumber floor',
          populate: { path: 'floor', select: 'label floorNumber' },
        },
      },
    ],
    transformDoc: (doc) => mapLaundrySlot(doc),
    summaryHeaders: [
      'Resident',
      'Room',
      'Bed',
      'Floor',
      'Slot Date',
      'Slot Time',
      'Items',
      'Status',
      'Notes',
      'Created At',
    ],
    summaryRow: (row) => {
      const tenant = asRec(row.tenant);
      const user = asRec(tenant?.user);
      const room = asRec(tenant?.room);
      const floor = asRec(room?.floor);
      return [
        user?.name ?? '',
        room?.roomNumber ?? '',
        tenant?.bedId ?? '',
        floor?.label ?? '',
        row.slotDate ?? '',
        row.slotTime ?? '',
        row.items ?? 1,
        row.status ?? '',
        row.notes ?? '',
        isoDateTime(row.createdAt),
      ];
    },
    filenamePrefix: 'laundry-slots',
  },

  'washing-machines': {
    model: WashingMachine,
    buildFilter: (c) => buildWashingMachineFilter(c),
    sort: { machineNumber: 1 },
    summarySelect:
      'floorId currentUserId machineNumber label name status timerEndsAt lastUsedAt notes',
    populate: [
      { path: 'floor', select: 'label floorNumber' },
      {
        path: 'currentUser',
        populate: [
          { path: 'userId', select: 'name' },
          { path: 'roomId', select: 'roomNumber' },
        ],
      },
    ],
    transformDoc: (doc) => mapMachine(doc),
    summaryHeaders: [
      'Machine Number',
      'Label',
      'Floor',
      'State',
      'Claimed By',
      'Claimant Room',
      'Timer Ends At',
      'Last Used At',
      'Notes',
    ],
    summaryRow: (m) => {
      const floor = asRec(m.floor);
      const currentUser = asRec(m.currentUser);
      return [
        m.machineNumber ?? '',
        m.label ?? m.name ?? '',
        floor?.label ?? '',
        m.status ?? '',
        currentUser?.name ?? '',
        currentUser?.room ?? '',
        m.timerEndsAt ? isoDateTime(m.timerEndsAt) : '',
        m.lastUsedAt ? isoDateTime(m.lastUsedAt) : '',
        m.notes ?? '',
      ];
    },
    filenamePrefix: 'washing-machines',
  },

  'audit-logs': {
    model: AuditLog,
    buildFilter: (c) => buildAuditLogFilter(c),
    sort: { timestamp: -1 },
    summarySelect: 'timestamp action resource resourceId userId ip details',
    populate: [{ path: 'userId', select: 'name email role' }],
    summaryHeaders: [
      'Timestamp',
      'Action',
      'Resource',
      'Resource ID',
      'User Name',
      'User Email',
      'Role',
      'IP Address',
      'Details JSON',
    ],
    summaryRow: (row) => {
      const user = asRec(row.userId);
      return [
        isoDateTime(row.timestamp),
        row.action ?? '',
        row.resource ?? '',
        row.resourceId ?? '',
        user?.name ?? 'System',
        user?.email ?? '',
        user?.role ?? '',
        row.ip ?? '',
        JSON.stringify(row.details ?? {}),
      ];
    },
    filenamePrefix: 'audit-logs',
  },

  meals: {
    model: MealFeedback,
    buildFilter: (c) => buildMealFeedbackFilter(c),
    sort: { createdAt: -1 },
    summarySelect: 'tenantId mealType date rating status categories comment createdAt',
    populate: [
      {
        path: 'tenant',
        populate: [
          { path: 'user', select: 'name email phone' },
          {
            path: 'room',
            select: 'roomNumber floorId',
            populate: { path: 'floor', select: 'label floorNumber' },
          },
        ],
      },
    ],
    transformDoc: (doc) => mapMealFeedback(doc),
    summaryHeaders: [
      'Resident',
      'Room',
      'Bed',
      'Meal',
      'Day of the meal',
      'Rating',
      'Status',
      'Categories',
      'Comment',
      'First recorded',
    ],
    summaryRow: (row) => {
      const tenant = asRec(row.tenant);
      const user = asRec(tenant?.user);
      const room = asRec(tenant?.room);
      return [
        user?.name ?? '',
        room?.roomNumber ?? '',
        tenant?.bedId ?? '',
        row.mealType ?? '',
        row.date ?? '',
        row.rating ?? '',
        row.status ?? '',
        Array.isArray(row.categories) ? (row.categories as string[]).join(', ') : '',
        row.comment ?? '',
        isoDateTime(row.createdAt),
      ];
    },
    filenamePrefix: 'meal-feedback',
  },

  notifications: {
    model: Notification,
    buildFilter: (c, adminUserId) => buildNotificationFilter(c, adminUserId),
    sort: { sentAt: -1 },
    summarySelect: 'title type targetType recipientUserIds unreadBy targetIds sentAt',
    transformDoc: (doc, adminUserId) =>
      serializeNotification(doc as unknown as INotificationDocument, adminUserId, 'admin'),
    summaryHeaders: [
      'Title',
      'Type',
      'Target Type',
      'Recipients Count',
      'Unread Count',
      'Sent Date',
    ],
    summaryRow: (n) => {
      const recipientIds = Array.isArray(n.recipientUserIds) ? n.recipientUserIds : [];
      const unreadBy = Array.isArray(n.unreadBy) ? n.unreadBy : [];
      const targetIds = Array.isArray(n.targetIds) ? n.targetIds : [];
      const recipientsCount =
        n.targetType === 'all' ? recipientIds.length || unreadBy.length : targetIds.length;
      return [
        n.title ?? '',
        n.type ?? '',
        n.targetType ?? '',
        recipientsCount,
        unreadBy.length,
        n.sentAt ? isoDateOnly(n.sentAt) : '—',
      ];
    },
    filenamePrefix: 'notifications',
  },
};

function isExportResource(value: string): value is ExportResource {
  return (EXPORT_RESOURCES as readonly string[]).includes(value);
}

export interface ExportsRouterOptions {
  /** Hard server-side row cap per export stream. Defaults to 50,000. */
  maxRows?: number;
  /** Optional lifecycle hook invoked when a cursor is closed (used in tests). */
  onCursorClose?: (resource: ExportResource, exportedCount: number, aborted: boolean) => void;
}

/**
 * Creates the admin-only streaming CSV export router mounted at /api/v1/exports.
 */
export function createExportsRouter(options: ExportsRouterOptions = {}): Hono {
  const maxRows = options.maxRows ?? DEFAULT_EXPORT_MAX_ROWS;
  const router = new Hono();

  router.get('/:resource', authGuard, adminOnly, async (c) => {
    const resourceParam = c.req.param('resource');
    if (!isExportResource(resourceParam)) {
      return badRequest(c, `Unsupported export resource: ${resourceParam}`, 'INVALID_RESOURCE');
    }

    const profileParam = c.req.query('profile') ?? 'full';
    if (profileParam !== 'full' && profileParam !== 'summary') {
      return badRequest(c, 'profile must be either "full" or "summary"', 'INVALID_PROFILE');
    }
    const profile: ExportProfile = profileParam;

    const user = c.get('user');
    const config = RESOURCE_CONFIGS[resourceParam];
    const { filter, empty } = await config.buildFilter(c, user.sub);

    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `${config.filenamePrefix}_export_${dateStamp}.csv`;

    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', `attachment; filename="${filename}"`);
    c.header('X-Export-Limit', String(maxRows));
    c.header('Cache-Control', 'no-store');

    return stream(c, async (s) => {
      if (empty) {
        if (profile === 'summary') {
          await s.write(formatCsvHeader(config.summaryHeaders));
        }
        await writeAuditLog({
          userId: user.sub,
          action: 'export',
          resource: resourceParam,
          details: {
            resource: resourceParam,
            profile,
            recordCount: 0,
            format: 'csv',
            truncated: false,
          },
          ip: c.req.header('x-forwarded-for') || c.req.header('cf-connecting-ip'),
          userAgent: c.req.header('user-agent'),
        });
        return;
      }

      let query = config.model
        .find(safeFilter(filter))
        .sort(config.sort)
        .limit(maxRows + 1);
      if (profile === 'summary' && config.summarySelect) {
        query = query.select(config.summarySelect);
      }

      const cursor = query.lean().cursor({ batchSize: CURSOR_BATCH_SIZE });
      const leanPopulateSpecs = config.populate ? buildLeanPopulateSpecs(config.populate) : null;
      let aborted = false;
      let exportedCount = 0;
      let truncated = false;

      const onAbort = () => {
        aborted = true;
        void cursor.close().catch(() => {});
      };

      s.onAbort(onAbort);
      c.req.raw.signal?.addEventListener('abort', onAbort, { once: true });

      const transformAndEnrich = async (
        batch: Record<string, unknown>[],
      ): Promise<Record<string, unknown>[]> => {
        if (batch.length === 0) return [];
        const populated = leanPopulateSpecs
          ? ((await config.model.populate(batch, leanPopulateSpecs)) as Record<string, unknown>[])
          : batch;
        const mapped = config.transformDoc
          ? populated.map((doc) => config.transformDoc!(doc, user.sub))
          : populated;
        return config.enrichBatch ? config.enrichBatch(mapped) : mapped;
      };

      try {
        if (profile === 'summary') {
          await s.write(formatCsvHeader(config.summaryHeaders));

          let batch: Record<string, unknown>[] = [];
          const flushSummaryBatch = async () => {
            if (batch.length === 0 || aborted || c.req.raw.signal?.aborted) return;
            const ready = await transformAndEnrich(batch);
            batch = [];
            if (aborted || c.req.raw.signal?.aborted) return;
            const chunk = ready.map((row) => formatCsvRow(config.summaryRow(row))).join('');
            if (chunk.length > 0) {
              await s.write(chunk);
              exportedCount += ready.length;
            }
          };

          for await (const rawDoc of cursor) {
            if (aborted || c.req.raw.signal?.aborted) break;
            if (exportedCount + batch.length >= maxRows) {
              truncated = true;
              break;
            }
            batch.push(rawDoc as Record<string, unknown>);
            if (batch.length >= CURSOR_BATCH_SIZE) {
              await flushSummaryBatch();
            }
          }
          await flushSummaryBatch();
        } else {
          // Full flattened profile: sample up to FULL_PROFILE_SAMPLE_SIZE rows
          // to determine deterministic flattened column headers while keeping
          // memory strictly O(1) bounded regardless of dataset size.
          let headers: string[] | null = null;
          let sampleBuffer: Record<string, unknown>[] = [];
          let batch: Record<string, unknown>[] = [];

          const writeFullHeadersAndSample = async () => {
            if (
              headers !== null ||
              sampleBuffer.length === 0 ||
              aborted ||
              c.req.raw.signal?.aborted
            ) {
              return;
            }
            const ready = await transformAndEnrich(sampleBuffer);
            sampleBuffer = [];
            if (aborted || c.req.raw.signal?.aborted) return;
            const flattened = ready.map((doc) => flattenRecord(doc));
            const headerSet = new Set<string>();
            for (const flat of flattened) {
              for (const key of Object.keys(flat)) {
                headerSet.add(key);
              }
            }
            headers = Array.from(headerSet);
            const activeHeaders = headers;
            const chunk =
              formatCsvHeader(activeHeaders) +
              flattened.map((flat) => formatCsvRow(activeHeaders.map((h) => flat[h]))).join('');
            await s.write(chunk);
            exportedCount += flattened.length;
          };

          const flushFullBatch = async () => {
            if (batch.length === 0 || !headers || aborted || c.req.raw.signal?.aborted) return;
            const ready = await transformAndEnrich(batch);
            batch = [];
            if (aborted || c.req.raw.signal?.aborted) return;
            const activeHeaders = headers;
            const chunk = ready
              .map((doc) => {
                const flat = flattenRecord(doc);
                return formatCsvRow(activeHeaders.map((h) => flat[h]));
              })
              .join('');
            if (chunk.length > 0) {
              await s.write(chunk);
              exportedCount += ready.length;
            }
          };

          for await (const rawDoc of cursor) {
            if (aborted || c.req.raw.signal?.aborted) break;
            if (exportedCount + sampleBuffer.length + batch.length >= maxRows) {
              truncated = true;
              break;
            }

            if (headers === null) {
              sampleBuffer.push(rawDoc as Record<string, unknown>);
              if (sampleBuffer.length >= FULL_PROFILE_SAMPLE_SIZE) {
                await writeFullHeadersAndSample();
              }
            } else {
              batch.push(rawDoc as Record<string, unknown>);
              if (batch.length >= CURSOR_BATCH_SIZE) {
                await flushFullBatch();
              }
            }
          }

          if (headers === null) {
            await writeFullHeadersAndSample();
          } else {
            await flushFullBatch();
          }
        }
      } catch (err) {
        if (!aborted) {
          logger.error({ err, resource: resourceParam, exportedCount }, 'CSV export stream failed');
        }
      } finally {
        c.req.raw.signal?.removeEventListener('abort', onAbort);
        await cursor.close().catch(() => {});
        options.onCursorClose?.(resourceParam, exportedCount, aborted);
      }

      if (!aborted) {
        await writeAuditLog({
          userId: user.sub,
          action: 'export',
          resource: resourceParam,
          details: {
            resource: resourceParam,
            profile,
            recordCount: exportedCount,
            format: 'csv',
            truncated,
          },
          ip: c.req.header('x-forwarded-for') || c.req.header('cf-connecting-ip'),
          userAgent: c.req.header('user-agent'),
        });
      }
    });
  });

  return router;
}

export default createExportsRouter();

import mongoose from 'mongoose';
import type { IResolvedPayloadEntry, IResolvedTarget } from '@pg/types';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { User } from '../models/user.js';
import { Complaint } from '../models/complaint.js';
import { NoticePost } from '../models/noticePost.js';
import { Invoice } from '../models/invoice.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Asset } from '../models/asset.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { Payment } from '../models/payment.js';
import { formatHumanDate, formatHumanMonth, formatMoneyINR } from './presentation.js';

export const UNAVAILABLE_RECORD_LABEL = 'Unavailable record';

interface TargetableRecord {
  targetType?: string | null;
  targetIds?: string[] | null;
}

function isValidObjectId(value: string): boolean {
  return mongoose.Types.ObjectId.isValid(value) && /^[a-f0-9]{24}$/i.test(value);
}

function formatServiceType(serviceType: string): string {
  return serviceType.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatFloorLabel(
  floor: { label?: string; floorNumber?: number } | null | undefined,
): string {
  if (!floor) return UNAVAILABLE_RECORD_LABEL;
  if (floor.label && floor.label.trim().length > 0) return floor.label.trim();
  if (floor.floorNumber != null) return `Floor ${floor.floorNumber}`;
  return 'Floor';
}

function formatRoomLabel(room: { roomNumber?: string } | null | undefined): string {
  if (!room?.roomNumber) return UNAVAILABLE_RECORD_LABEL;
  return `Room ${room.roomNumber}`;
}

/**
 * Batch-resolve audience targets (`floor`, `room`, `individual`) across one or more
 * notices or notifications using at most one `$in` query per collection and no
 * 100-item cap. Returns an array aligned with `items`, where each entry is the
 * list of `{ id, label, href }` descriptors for that item's `targetIds`.
 *
 * Admin-only: callers must gate this behind `user.role === 'admin'` so internal
 * admin routes are never exposed to tenant or guardian portals.
 */
export async function resolveTargetsBatch(items: TargetableRecord[]): Promise<IResolvedTarget[][]> {
  const floorIds = new Set<string>();
  const roomIds = new Set<string>();
  const userIds = new Set<string>();

  for (const item of items) {
    const ids = item.targetIds ?? [];
    if (ids.length === 0 || !item.targetType || item.targetType === 'all') continue;
    for (const rawId of ids) {
      const id = String(rawId ?? '').trim();
      if (!isValidObjectId(id)) continue;
      if (item.targetType === 'floor') floorIds.add(id);
      else if (item.targetType === 'room') roomIds.add(id);
      else if (item.targetType === 'individual') userIds.add(id);
    }
  }

  const floorMap = new Map<string, IResolvedTarget>();
  const roomMap = new Map<string, IResolvedTarget>();
  const individualMap = new Map<string, IResolvedTarget>();

  const queries: Promise<void>[] = [];

  if (floorIds.size > 0) {
    queries.push(
      Floor.find({ _id: { $in: Array.from(floorIds) } })
        .select('label floorNumber')
        .lean()
        .then((docs) => {
          for (const doc of docs) {
            const id = String(doc._id);
            floorMap.set(id, {
              id,
              label: formatFloorLabel(doc),
              href: `/floors/${id}`,
            });
          }
        }),
    );
  }

  if (roomIds.size > 0) {
    queries.push(
      Room.find({ _id: { $in: Array.from(roomIds) } })
        .select('roomNumber')
        .lean()
        .then((docs) => {
          for (const doc of docs) {
            const id = String(doc._id);
            roomMap.set(id, {
              id,
              label: formatRoomLabel(doc),
              href: `/rooms/${id}`,
            });
          }
        }),
    );
  }

  if (userIds.size > 0) {
    const userIdList = Array.from(userIds);
    queries.push(
      Promise.all([
        Tenant.find({ userId: { $in: userIdList } } as Record<string, unknown>)
          .select('_id userId roomId')
          .populate('user', 'name')
          .populate('room', 'roomNumber')
          .lean(),
        User.find({ _id: { $in: userIdList } })
          .select('name')
          .lean(),
      ]).then(([tenants, users]) => {
        const userNames = new Map<string, string>();
        for (const u of users) {
          if (u.name) userNames.set(String(u._id), String(u.name));
        }

        for (const t of tenants as unknown as Array<{
          _id: unknown;
          userId: unknown;
          user?: { name?: string } | null;
          room?: { roomNumber?: string } | null;
        }>) {
          const uid = String(t.userId);
          const tid = String(t._id);
          const name = t.user?.name ?? userNames.get(uid);
          const roomNum = t.room?.roomNumber;
          const label = name
            ? roomNum
              ? `${name} — Room ${roomNum}`
              : name
            : UNAVAILABLE_RECORD_LABEL;
          individualMap.set(uid, {
            id: uid,
            label,
            href: `/tenants/${tid}`,
          });
        }

        for (const uid of userIdList) {
          if (individualMap.has(uid)) continue;
          const name = userNames.get(uid);
          if (name) {
            individualMap.set(uid, {
              id: uid,
              label: name,
              href: null,
            });
          }
        }
      }),
    );
  }

  await Promise.all(queries);

  return items.map((item) => {
    const ids = item.targetIds ?? [];
    if (ids.length === 0 || !item.targetType || item.targetType === 'all') return [];

    const lookup =
      item.targetType === 'floor'
        ? floorMap
        : item.targetType === 'room'
          ? roomMap
          : item.targetType === 'individual'
            ? individualMap
            : null;

    return ids.map((rawId) => {
      const id = String(rawId ?? '').trim();
      const found = lookup?.get(id);
      if (found) return found;
      return {
        id,
        label: UNAVAILABLE_RECORD_LABEL,
        href: null,
      };
    });
  });
}

function normalizeDataMap(data: unknown): Record<string, string> {
  if (!data) return {};
  if (data instanceof Map) {
    const out: Record<string, string> = {};
    for (const [k, v] of data.entries()) {
      out[String(k)] = String(v ?? '');
    }
    return out;
  }
  if (typeof data === 'object') {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (v != null) out[k] = String(v);
    }
    return out;
  }
  return {};
}

/**
 * Resolve structured entity IDs inside a notification's `data` payload to
 * human-readable labels and admin detail routes.
 *
 * Admin-only: callers must gate this behind `user.role === 'admin'`.
 */
export async function resolveNotificationPayload(
  rawData: unknown,
): Promise<Record<string, IResolvedPayloadEntry>> {
  const data = normalizeDataMap(rawData);
  const resolved: Record<string, IResolvedPayloadEntry> = {};
  const tasks: Promise<void>[] = [];

  const setUnavailable = (key: string) => {
    resolved[key] = { label: UNAVAILABLE_RECORD_LABEL, href: null };
  };

  const resolveKey = (
    key: string,
    loader: (id: string) => Promise<IResolvedPayloadEntry | null>,
  ) => {
    const id = data[key]?.trim();
    if (!id) return;
    if (!isValidObjectId(id)) {
      setUnavailable(key);
      return;
    }
    tasks.push(
      loader(id)
        .then((entry) => {
          resolved[key] = entry ?? { label: UNAVAILABLE_RECORD_LABEL, href: null };
        })
        .catch(() => {
          setUnavailable(key);
        }),
    );
  };

  resolveKey('complaintId', async (id) => {
    const doc = await Complaint.findById(id).select('title').lean();
    if (!doc) return null;
    return { label: doc.title || 'Complaint', href: `/complaints/${id}` };
  });

  resolveKey('noticeId', async (id) => {
    const doc = await NoticePost.findById(id).select('title').lean();
    if (!doc) return null;
    return { label: doc.title || 'Notice', href: `/notices/${id}` };
  });

  resolveKey('invoiceId', async (id) => {
    const doc = await Invoice.findById(id).select('invoiceNumber month').lean();
    if (!doc) return null;
    const label = doc.month
      ? `${doc.invoiceNumber} (${formatHumanMonth(doc.month)})`
      : doc.invoiceNumber;
    return { label, href: `/invoices/${id}` };
  });

  resolveKey('billId', async (id) => {
    const doc = await ElectricityBill.findById(id).select('month').lean();
    if (!doc) return null;
    return {
      label: doc.month ? `Electricity Bill — ${formatHumanMonth(doc.month)}` : 'Electricity Bill',
      href: `/electricity/${id}`,
    };
  });

  resolveKey('roomId', async (id) => {
    const doc = await Room.findById(id).select('roomNumber').lean();
    if (!doc) return null;
    return { label: formatRoomLabel(doc), href: `/rooms/${id}` };
  });

  resolveKey('assetId', async (id) => {
    const doc = await Asset.findById(id).select('name').lean();
    if (!doc) return null;
    return { label: doc.name || 'Asset', href: `/assets/${id}` };
  });

  resolveKey('leaveId', async (id) => {
    const doc = await LeaveApplication.findById(id).select('fromDate toDate').lean();
    if (!doc) return null;
    const range =
      doc.fromDate && doc.toDate
        ? `${formatHumanDate(doc.fromDate)} – ${formatHumanDate(doc.toDate)}`
        : 'Leave application';
    return { label: `Leave (${range})`, href: `/leaves/${id}` };
  });

  resolveKey('serviceId', async (id) => {
    const doc = (await ServiceStatus.findById(id)
      .select('serviceType floorId')
      .populate('floorId', 'label floorNumber')
      .lean()) as unknown as {
      serviceType?: string;
      floorId?: { label?: string; floorNumber?: number } | null;
    } | null;
    if (!doc) return null;
    const svc = doc.serviceType ? formatServiceType(doc.serviceType) : 'Service';
    const floorPart =
      doc.floorId && typeof doc.floorId === 'object' ? formatFloorLabel(doc.floorId) : '';
    return {
      label: floorPart ? `${svc} — ${floorPart}` : svc,
      href: `/services/${id}`,
    };
  });

  resolveKey('paymentId', async (id) => {
    const doc = await Payment.findById(id).select('amount month').lean();
    if (!doc) return null;
    const amountLabel = formatMoneyINR(doc.amount);
    const label = doc.month ? `${amountLabel} (${formatHumanMonth(doc.month)})` : amountLabel;
    return { label, href: `/payments/${id}` };
  });

  resolveKey('tenantId', async (id) => {
    const doc = (await Tenant.findById(id)
      .select('userId roomId')
      .populate('user', 'name')
      .populate('room', 'roomNumber')
      .lean()) as unknown as {
      user?: { name?: string } | null;
      room?: { roomNumber?: string } | null;
    } | null;
    if (!doc) return null;
    const name = doc.user?.name;
    const roomNum = doc.room?.roomNumber;
    const label = name ? (roomNum ? `${name} — Room ${roomNum}` : name) : 'Tenant';
    return { label, href: `/tenants/${id}` };
  });

  await Promise.all(tasks);
  return resolved;
}

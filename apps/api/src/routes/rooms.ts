import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Room } from '../models/room.js';
import { Floor } from '../models/floor.js';
import { Tenant } from '../models/tenant.js';
import { reconcileOccupancy } from '../services/occupancy-reconcile.service.js';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { archiveOrDelete } from '../lib/archive-or-delete.js';
import { createNotification } from '../services/notification.service.js';
import { logger } from '../lib/logger.js';
import {
  parsePagination,
  parseId,
  parseIdList,
  notFound,
  badRequest,
  conflict,
  safeFilter,
  buildSearchRegex,
} from '../lib/routeUtils.js';

// ── Zod Schemas ──────────────────────────────────────────

const roomAmenitySchema = z.strictObject({
  amenityKey: z.string().min(1),
  status: z.enum(['operational', 'degraded', 'down']),
});

const createRoomSchema = z.strictObject({
  roomNumber: z.string().trim().min(1).max(20).toUpperCase(),
  floorId: z.string().min(1, 'Floor ID is required'),
  sharingType: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  monthlyRent: z.number().min(1000).max(50000),
  description: z.string().trim().max(500).optional(),
  photos: z.array(z.url()).optional(),
  roomAmenities: z.array(roomAmenitySchema).optional(),
});

const updateRoomSchema = z.strictObject({
  roomNumber: z.string().trim().min(1).max(20).toUpperCase().optional(),
  floorId: z.string().min(1).optional(),
  sharingType: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional(),
  monthlyRent: z.number().min(1000).max(50000).optional(),
  description: z.string().trim().max(500).optional(),
  photos: z.array(z.url()).optional(),
  isActive: z.boolean().optional(),
  roomAmenities: z.array(roomAmenitySchema).optional(),
});

// ── Helpers ───────────────────────────────────────────────

const BED_IDS = ['A', 'B', 'C', 'D'] as const;

type BedSnap = { bedId: string; isOccupied: boolean; tenantId: unknown };

/** Recount active rooms for one or more floors (findByIdAndUpdate skips post-save). */
async function recomputeFloorTotalRooms(...floorIds: Array<string | unknown | null | undefined>) {
  const seen = new Set<string>();
  for (const raw of floorIds) {
    if (raw == null) continue;
    const id = String(raw);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    try {
      const count = await Room.countDocuments({ floorId: id, isActive: true } as Record<
        string,
        unknown
      >);
      await Floor.findByIdAndUpdate(id, { totalRooms: count });
    } catch {
      // Non-fatal accounting
    }
  }
}
type BedRemap = { tenantId: string; fromBedId: string; toBedId: string };

/**
 * Rebuild beds when sharingType changes.
 * Packs occupied tenants into slots A..N (preserving occupancy), fills free slots,
 * and returns remaps when a tenant must move (e.g. only bed C occupied on 3→2).
 * Throws BEDS_OCCUPIED_ON_DOWNSIZE if occupied count exceeds new sharing type.
 */
function rebuildBedsForSharingType(
  existingBeds: BedSnap[],
  newSharingType: number,
): { beds: BedSnap[]; remaps: BedRemap[] } {
  const occupied = existingBeds
    .filter((b) => b.isOccupied)
    .sort((a, b) => a.bedId.localeCompare(b.bedId));
  const slots = BED_IDS.slice(0, newSharingType);

  if (occupied.length > newSharingType) {
    throw Object.assign(
      new Error(
        `Cannot change sharing type from ${existingBeds.length} to ${newSharingType}: ${occupied.length} bed(s) are still occupied. Check out tenants first.`,
      ),
      { code: 'BEDS_OCCUPIED_ON_DOWNSIZE' },
    );
  }

  // Pack occupied tenants into the first N letter slots so none are truncated.
  const remaps: BedRemap[] = [];
  const beds: BedSnap[] = [];
  for (let i = 0; i < slots.length; i++) {
    const slotId = slots[i]!;
    const occ = occupied[i];
    if (occ) {
      if (String(occ.bedId) !== slotId && occ.tenantId) {
        remaps.push({
          tenantId: String(occ.tenantId),
          fromBedId: String(occ.bedId),
          toBedId: slotId,
        });
      }
      beds.push({ bedId: slotId, isOccupied: true, tenantId: occ.tenantId });
    } else {
      beds.push({ bedId: slotId, isOccupied: false, tenantId: null });
    }
  }

  return { beds, remaps };
}

// ── Resident notifications ────────────────────────────────
// An amenity that goes degraded or down is the resident's problem, not the
// operator's: the geyser stops working in the room they sleep in. The
// recipient is the set of residents of that room, resolved from the room
// record through the tenant collection, never from a client-supplied id. A
// failed push is logged and never undoes the room write it follows.

/** Reads the amenity list of a room into amenityKey -> status. */
function amenityStatuses(raw: unknown): Map<string, string> {
  const statuses = new Map<string, string>();
  if (!Array.isArray(raw)) return statuses;
  for (const entry of raw as Array<Record<string, unknown>>) {
    const key = String(entry?.amenityKey ?? '');
    if (key === '') continue;
    statuses.set(key, String(entry?.status ?? 'operational'));
  }
  return statuses;
}

/** What a resident hears about one amenity, in the words of the resident. */
function amenitySentence(amenityKey: string, status: string): string {
  const label = amenityKey.replace(/_/g, ' ');
  if (status === 'down') return `The ${label} is not working.`;
  if (status === 'degraded') return `The ${label} is only partly working.`;
  return `The ${label} is working again.`;
}

/**
 * Tells the residents of a room about the amenities that changed state.
 *
 * The recipients are the residents of that room, read from the tenant
 * collection. A room with no resident attached has nobody to tell, so
 * nothing is sent and the reason is logged. A failed push never undoes the
 * room write that came before it.
 */
async function notifyRoomAmenityChanges(
  roomId: string,
  roomNumber: string,
  before: unknown,
  after: unknown,
): Promise<void> {
  const beforeStatuses = amenityStatuses(before);
  const afterStatuses = amenityStatuses(after);
  const changed = [...afterStatuses.entries()].filter(([key, status]) => {
    const beforeStatus = beforeStatuses.get(key);
    // A newly listed amenity only matters when it is not working.
    if (beforeStatus === undefined) return status !== 'operational';
    return beforeStatus !== status;
  });
  if (changed.length === 0) return;

  try {
    const tenants = await Tenant.find(
      safeFilter({ roomId: new mongoose.Types.ObjectId(roomId), isActive: true }),
    )
      .select('userId')
      .lean();
    const userIds = [
      ...new Set(
        (tenants as unknown as Array<{ userId?: unknown }>)
          .map((tenant) => String(tenant.userId ?? ''))
          .filter((id) => id !== ''),
      ),
    ];
    if (userIds.length === 0) {
      logger.warn({ roomId }, 'Room amenity notification skipped: no resident lives in the room');
      return;
    }

    const sentences = changed.map(([key, status]) => amenitySentence(key, status));
    await createNotification({
      targetType: 'individual',
      targetIds: userIds,
      title: 'Room amenity update',
      body: `In room ${roomNumber}: ${sentences.join(' ')}`,
      type: 'service_update',
      data: { roomId, roomNumber },
      sendPush: true,
    });
  } catch (err) {
    logger.error({ err, roomId }, 'Failed to notify residents about a room amenity change');
  }
}

/**
 * Tells the residents of a room that the room has been taken out of service.
 *
 * The recipients are the residents of that room, read from the tenant
 * collection. A room with no resident attached has nobody to tell, so
 * nothing is sent and the reason is logged. A failed push never undoes the
 * room write that came before it.
 */
async function notifyRoomOutOfService(roomId: string, roomNumber: string): Promise<void> {
  try {
    const tenants = await Tenant.find(
      safeFilter({ roomId: new mongoose.Types.ObjectId(roomId), isActive: true }),
    )
      .select('userId')
      .lean();
    const userIds = [
      ...new Set(
        (tenants as unknown as Array<{ userId?: unknown }>)
          .map((tenant) => String(tenant.userId ?? ''))
          .filter((id) => id !== ''),
      ),
    ];
    if (userIds.length === 0) {
      logger.warn(
        { roomId },
        'Room out-of-service notification skipped: no resident lives in the room',
      );
      return;
    }

    await createNotification({
      targetType: 'individual',
      targetIds: userIds,
      title: 'Room out of service',
      body:
        `Your room ${roomNumber} has been taken out of service and cannot be used at the moment. ` +
        `Please contact the office if this affects your stay.`,
      type: 'service_update',
      data: { roomId, roomNumber },
      sendPush: true,
    });
  } catch (err) {
    logger.error({ err, roomId }, 'Failed to notify residents about a room out of service');
  }
}

/**
 * Tells one resident that the bed letter in their room changed.
 *
 * The recipient is the tenant the room record points at, read from the
 * tenant record, never from a client-supplied id. A failed push never undoes
 * the bed move that came before it.
 */
async function notifyBedMove(roomId: string, roomNumber: string, remap: BedRemap): Promise<void> {
  try {
    const tenantRaw = await Tenant.findById(remap.tenantId).select('userId').lean();
    const userId = (tenantRaw as { userId?: unknown } | null)?.userId;
    if (!tenantRaw || !userId) {
      logger.warn(
        { tenantId: remap.tenantId },
        'Bed move notification skipped: tenant has no user',
      );
      return;
    }

    await createNotification({
      targetType: 'individual',
      targetIds: [String(userId)],
      title: 'Your bed changed',
      body:
        `Your bed in room ${roomNumber} changed from bed ${remap.fromBedId} ` +
        `to bed ${remap.toBedId}.`,
      type: 'service_update',
      data: {
        roomId,
        roomNumber,
        tenantId: remap.tenantId,
        fromBedId: remap.fromBedId,
        toBedId: remap.toBedId,
      },
      sendPush: true,
    });
  } catch (err) {
    logger.error({ err, tenantId: remap.tenantId }, 'Failed to notify tenant about a bed move');
  }
}

/**
 * True when the room just left service: it was in service before (or the
 * record never said otherwise) and it is out of service now.
 */
function wentOutOfService(before: unknown, after: unknown): boolean {
  return after === false && before !== false;
}

// ── Router ───────────────────────────────────────────────

const router = new Hono();

export async function buildRoomFilter(c: Context): Promise<{
  filter: Record<string, unknown>;
  empty?: boolean;
}> {
  const floorId = c.req.query('floorId');
  const sharingType = c.req.query('sharingType');
  const isActive = c.req.query('isActive');
  const roomNumber = c.req.query('roomNumber');
  const searchRegex = buildSearchRegex(c.req.query('search'));
  const idsList = parseIdList(c.req.query('ids'));

  const filter: Record<string, unknown> = { archivedAt: null };
  if (idsList.provided) {
    if (idsList.ids.length === 0) {
      return { filter, empty: true };
    }
    filter._id = { $in: idsList.ids };
  }
  if (floorId) filter.floorId = floorId;
  if (sharingType) filter.sharingType = Number(sharingType);
  if (isActive !== undefined) filter.isActive = isActive === 'true';
  const roomNumberRegex = buildSearchRegex(roomNumber);
  if (roomNumberRegex) filter.roomNumber = roomNumberRegex;

  if (searchRegex) {
    const matchingFloors = await Floor.find(safeFilter({ label: searchRegex, archivedAt: null }))
      .select('_id')
      .lean();
    const orClauses: Record<string, unknown>[] = [{ roomNumber: searchRegex }];
    if (matchingFloors.length > 0) {
      orClauses.push({ floorId: { $in: matchingFloors.map((f) => f._id) } });
    }
    filter.$or = orClauses;
  }

  return { filter };
}

// GET / — paginated list with filters
router.get('/', authGuard, adminOnly, async (c) => {
  const { page, limit } = parsePagination(c);
  const { filter, empty } = await buildRoomFilter(c);
  const compact = c.req.query('compact') === 'true';
  const includeOccupantCounts = (c.req.query('include') ?? '')
    .split(',')
    .map((part) => part.trim())
    .includes('occupantCounts');

  if (empty) {
    return c.json({
      success: true,
      data: [],
      meta: {
        total: 0,
        page,
        limit,
        totalPages: 0,
        ...(compact
          ? {}
          : {
              stats: {
                totalRooms: 0,
                activeRooms: 0,
                totalBeds: 0,
                occupiedBeds: 0,
                vacantBeds: 0,
                occupancyPct: 0,
                potentialRent: 0,
              },
            }),
      },
    });
  }

  const sortParam = c.req.query('sort') ?? '-createdAt';
  const orderParam = c.req.query('order') ?? 'desc';
  const order = orderParam === 'asc' ? 1 : sortParam.startsWith('-') ? -1 : 1;
  const sortField = sortParam.startsWith('-') ? sortParam.slice(1) : sortParam;
  const sort: Record<string, 1 | -1> = { [sortField]: order };

  const skip = (page - 1) * limit;

  const [data, total, statsRows] = await Promise.all([
    Room.find(filter).sort(sort).skip(skip).limit(limit).populate('floor').lean(),
    Room.countDocuments(filter as Record<string, unknown>),
    compact
      ? Promise.resolve([])
      : // Aggregate over the FULL filtered set (not just this page) so the UI's
        // KPI strip reflects every matching room regardless of pagination.
        Room.aggregate([
          { $match: filter as Record<string, unknown> },
          {
            $project: {
              isActive: 1,
              monthlyRent: 1,
              bedCount: { $size: { $ifNull: ['$beds', []] } },
              occupiedBeds: {
                $size: {
                  $filter: {
                    input: { $ifNull: ['$beds', []] },
                    cond: { $eq: ['$$this.isOccupied', true] },
                  },
                },
              },
            },
          },
          {
            $group: {
              _id: null,
              totalRooms: { $sum: 1 },
              activeRooms: { $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] } },
              totalBeds: {
                $sum: { $cond: [{ $eq: ['$isActive', true] }, '$bedCount', 0] },
              },
              occupiedBeds: {
                $sum: { $cond: [{ $eq: ['$isActive', true] }, '$occupiedBeds', 0] },
              },
              potentialRent: {
                $sum: {
                  $cond: [
                    { $eq: ['$isActive', true] },
                    { $multiply: ['$monthlyRent', '$bedCount'] },
                    0,
                  ],
                },
              },
            },
          },
        ]),
  ]);

  let occupantCountMap: Map<string, number> | null = null;
  if (includeOccupantCounts) {
    occupantCountMap = new Map<string, number>();
    const roomObjIds = (data as unknown as Array<{ _id?: unknown }>)
      .map((r) => String(r._id ?? ''))
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));
    if (roomObjIds.length > 0) {
      const occupantRows = (await Tenant.aggregate([
        {
          $match: {
            roomId: { $in: roomObjIds },
            isActive: true,
            archivedAt: null,
          },
        },
        { $group: { _id: '$roomId', count: { $sum: 1 } } },
      ])) as Array<{ _id: unknown; count?: number }>;
      for (const row of occupantRows) {
        occupantCountMap.set(String(row._id), row.count ?? 0);
      }
    }
  }

  if (compact) {
    const rows = (data as unknown as Array<Record<string, unknown>>).map((room) =>
      occupantCountMap
        ? { ...room, activeOccupantCount: occupantCountMap.get(String(room._id)) ?? 0 }
        : room,
    );
    return c.json({
      success: true,
      data: rows,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  }

  const s = (statsRows[0] ?? {}) as Partial<{
    totalRooms: number;
    activeRooms: number;
    totalBeds: number;
    occupiedBeds: number;
    potentialRent: number;
  }>;
  const stats = {
    totalRooms: s.totalRooms ?? 0,
    activeRooms: s.activeRooms ?? 0,
    totalBeds: s.totalBeds ?? 0,
    occupiedBeds: s.occupiedBeds ?? 0,
    vacantBeds: Math.max(0, (s.totalBeds ?? 0) - (s.occupiedBeds ?? 0)),
    occupancyPct:
      (s.totalBeds ?? 0) > 0 ? Math.round(((s.occupiedBeds ?? 0) / (s.totalBeds ?? 1)) * 100) : 0,
    potentialRent: s.potentialRent ?? 0,
  };

  // Enrich occupied beds with tenant names so the Bed Matrix can display
  // tenant associations without per-room detail fetches (tenant assignment flow).
  const tenantIds = Array.from(
    new Set(
      (data as unknown as Array<{ beds?: Array<{ tenantId?: unknown }> }>)
        .flatMap((r) => r.beds ?? [])
        .map((b) => (b.tenantId ? String(b.tenantId) : ''))
        .filter((id) => id !== ''),
    ),
  );
  const tenantNameMap = new Map<string, string>();
  if (tenantIds.length > 0) {
    const tenants = await (
      Tenant as unknown as {
        find: (filter: Record<string, unknown>) => {
          populate: (opts: unknown) => { lean: () => Promise<unknown[]> };
        };
      }
    )
      .find(safeFilter({ _id: { $in: tenantIds } }))
      .populate({ path: 'userId', select: 'name' })
      .lean();
    for (const t of tenants) {
      const doc = t as unknown as { _id: unknown; userId?: { name?: string } | null };
      const name =
        doc?.userId && typeof doc.userId === 'object' ? (doc.userId.name ?? 'Unknown') : 'Unknown';
      tenantNameMap.set(String(doc._id), name);
    }
  }

  const enriched = (data as unknown as Array<Record<string, unknown>>).map((room) => {
    const beds = (room.beds as Array<Record<string, unknown>> | undefined) ?? [];
    return {
      ...room,
      beds: beds.map((bed) => {
        const tid = bed.tenantId ? String(bed.tenantId) : null;
        return { ...bed, tenantName: tid ? (tenantNameMap.get(tid) ?? null) : null };
      }),
      ...(occupantCountMap
        ? { activeOccupantCount: occupantCountMap.get(String(room._id)) ?? 0 }
        : {}),
    };
  });

  return c.json({
    success: true,
    data: enriched,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit), stats },
  });
});

// GET /reconcile-occupancy — dry-run drift report (admin only)
// NOTE: mounted before /:id so the static segment is not treated as a room id.
router.get('/reconcile-occupancy', authGuard, adminOnly, async (c) => {
  const report = await reconcileOccupancy(true);
  return c.json({ success: true, data: report });
});

// POST /reconcile-occupancy — rebuild beds[] from active tenants (admin only)
router.post('/reconcile-occupancy', authGuard, adminOnly, async (c) => {
  const user = c.get('user');
  const report = await reconcileOccupancy(false);

  await writeAuditLog({
    userId: user.sub,
    action: 'reconcile',
    resource: 'room',
    resourceId: 'all',
    details: {
      fixedRooms: report.fixedRooms,
      freedBeds: report.freedBeds,
      occupiedBeds: report.occupiedBeds,
      conflicts: report.conflicts.length,
      orphans: report.orphans.length,
      invalidRooms: report.invalidRooms.length,
    },
  });

  return c.json({ success: true, data: report });
});

// GET /:id — single room with populated bed tenant names
router.get('/:id', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid room ID');

  const room = await Room.findById(id).populate('floor').lean();
  if (!room) return notFound(c, 'Room');

  const authUser = c.get('user');
  const isAdmin = authUser.role === 'admin';
  if (!isAdmin) {
    if (authUser.role !== 'tenant') {
      return c.json(
        { success: false, error: { code: 'FORBIDDEN', message: 'Admin access required.' } },
        403,
      );
    }
    const callerTenant = await Tenant.findOne(safeFilter({ userId: authUser.sub }))
      .select('_id roomId')
      .lean();
    if (!callerTenant || String(callerTenant.roomId) !== String(room._id)) {
      return c.json(
        {
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only view your own room.' },
        },
        403,
      );
    }
  }

  // Look up tenant names for occupied beds
  if (room.beds && room.beds.length > 0) {
    const tenantIds = room.beds
      .filter((b: { tenantId?: unknown }) => b.tenantId)
      .map((b: { tenantId: unknown }) => b.tenantId);

    if (tenantIds.length > 0) {
      const tenants = await (
        Tenant as unknown as {
          find: (filter: Record<string, unknown>) => ReturnType<typeof Tenant.find>;
        }
      )
        .find(safeFilter({ _id: { $in: tenantIds } }))
        .populate({ path: 'userId', select: 'name' })
        .lean();

      const tenantNameMap = new Map<string, string>();
      const tenantDetailMap = new Map<string, { moveInDate?: unknown; monthlyRent?: unknown }>();
      for (const t of tenants) {
        const tenantDoc = t as unknown as {
          _id: string;
          userId?: { name?: string } | null;
          moveInDate?: unknown;
          monthlyRent?: unknown;
        };
        const tenantId = tenantDoc._id.toString();
        const userName =
          tenantDoc?.userId && typeof tenantDoc.userId === 'object'
            ? (tenantDoc.userId as { name: string }).name
            : 'Unknown';
        tenantNameMap.set(tenantId, userName);
        tenantDetailMap.set(tenantId, {
          moveInDate: tenantDoc.moveInDate,
          monthlyRent: tenantDoc.monthlyRent,
        });
      }

      (room as unknown as Record<string, unknown>).beds = room.beds.map(
        (bed: { tenantId?: unknown; bedId: string; isOccupied: boolean }) => {
          const bedTenantId = bed.tenantId ? bed.tenantId.toString() : null;
          if (isAdmin) {
            return {
              ...bed,
              tenantName: bedTenantId ? (tenantNameMap.get(bedTenantId) ?? null) : null,
              tenantMoveInDate: bedTenantId ? tenantDetailMap.get(bedTenantId)?.moveInDate : null,
              tenantMonthlyRent: bedTenantId ? tenantDetailMap.get(bedTenantId)?.monthlyRent : null,
            };
          }
          return { ...bed };
        },
      );
    }
  }

  return c.json({ success: true, data: room });
});

// POST / — create room (admin only)
router.post('/', authGuard, adminOnly, zValidator('json', createRoomSchema), async (c) => {
  const body = c.req.valid('json');
  const user = c.get('user');

  // Validate floor exists
  const floor = await Floor.findById(body.floorId).lean();
  if (!floor) {
    return badRequest(c, 'Floor not found', 'FLOOR_NOT_FOUND');
  }

  // Generate beds based on sharing type
  const beds = Room.generateBeds(body.sharingType);

  try {
    const room = await (
      Room as unknown as { create: (doc: Record<string, unknown>) => Promise<unknown> }
    ).create({
      ...body,
      beds,
    });

    const created = room as {
      _id: { toString: () => string };
      roomNumber: string;
      sharingType: number;
      floorId: unknown;
    };
    await writeAuditLog({
      userId: user.sub,
      action: 'create',
      resource: 'room',
      resourceId: created._id.toString(),
      details: {
        roomNumber: created.roomNumber,
        sharingType: created.sharingType,
        floorId: String(created.floorId ?? ''),
        monthlyRent: body.monthlyRent,
      },
    });

    return c.json({ success: true, data: room }, 201);
  } catch (err: unknown) {
    // Duplicate key error (roomNumber unique)
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: number }).code === 11000
    ) {
      return conflict(c, 'A room with this room number already exists', 'ROOM_NUMBER_EXISTS');
    }
    throw err;
  }
});

// PUT /:id — update room (admin only)
router.put('/:id', authGuard, adminOnly, zValidator('json', updateRoomSchema), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid room ID');

  const body = c.req.valid('json');
  const user = c.get('user');

  // If floorId is being updated, validate it exists
  if (body.floorId) {
    const floor = await Floor.findById(body.floorId).lean();
    if (!floor) {
      return badRequest(c, 'Floor not found', 'FLOOR_NOT_FOUND');
    }
  }

  // If sharingType changes, rebuild beds array to match
  if (body.sharingType !== undefined) {
    const existingRoom = await Room.findById(id);
    if (!existingRoom) return notFound(c, 'Room');

    const oldSharingType = existingRoom.sharingType;
    const newSharingType = body.sharingType;

    if (oldSharingType !== newSharingType) {
      try {
        const { beds: rebuiltBeds, remaps } = rebuildBedsForSharingType(
          existingRoom.beds.map((b) => ({
            bedId: b.bedId,
            isOccupied: b.isOccupied,
            tenantId: b.tenantId,
          })),
          newSharingType,
        );

        // The model validator for the bed count compares the number of beds
        // with the room's sharing type. In an update, a validator sees the
        // query and not the room, so that comparison can never match and the
        // write is refused with "Number of beds must equal sharing type"
        // before a single bed moves. The same rule is enforced here, on the
        // bed list this write is about to store, so nothing is lost by running
        // this one update without the model validators.
        if (rebuiltBeds.length !== newSharingType) {
          throw Object.assign(
            new Error(
              `Cannot change sharing type to ${newSharingType}: the rebuilt bed list holds ${rebuiltBeds.length} bed(s).`,
            ),
            { code: 'BEDS_SHARING_TYPE_MISMATCH' },
          );
        }

        // Apply all changes atomically via findOneAndUpdate inside transaction
        // to prevent race conditions on concurrent sharingType changes.
        const updateData: Record<string, unknown> = {
          sharingType: newSharingType,
          beds: rebuiltBeds,
          occupancyCount: rebuiltBeds.filter((b) => b.isOccupied).length,
        };
        if (body.roomNumber !== undefined) updateData.roomNumber = body.roomNumber;
        if (body.floorId !== undefined) updateData.floorId = body.floorId;
        if (body.monthlyRent !== undefined) updateData.monthlyRent = body.monthlyRent;
        if (body.description !== undefined) updateData.description = body.description;
        if (body.photos !== undefined) updateData.photos = body.photos;
        if (body.isActive !== undefined) updateData.isActive = body.isActive;
        if (body.roomAmenities !== undefined) updateData.roomAmenities = body.roomAmenities;

        const previousFloorId = existingRoom.floorId;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let updated: any = null;

        const session = await mongoose.startSession();
        try {
          await session.withTransaction(async () => {
            updated = await Room.findOneAndUpdate(
              { _id: id, sharingType: oldSharingType },
              updateData,
              { returnDocument: 'after', runValidators: false, session },
            );
            if (!updated) {
              throw Object.assign(
                new Error(
                  'Room sharing type was changed by another admin. Please reload and try again.',
                ),
                { code: 'CONCURRENT_MODIFICATION' },
              );
            }

            // Keep Tenant.bedId in sync when packing moved occupants (e.g. C→A).
            if (remaps.length > 0) {
              for (const r of remaps) {
                await Tenant.findByIdAndUpdate(
                  r.tenantId,
                  { bedId: r.toBedId },
                  { session },
                ).exec();
              }
            }
          });
        } finally {
          await session.endSession();
        }

        await recomputeFloorTotalRooms(previousFloorId, updated.floorId);

        await updated.populate('floor');

        await writeAuditLog({
          userId: user.sub,
          action: 'update',
          resource: 'room',
          resourceId: id,
          details: {
            oldSharingType,
            newSharingType,
            remapsCount: remaps.length,
            updatedFields: Object.keys(body),
          },
        });

        // The residents of the room live with its amenities: a geyser that
        // goes down has to reach them, not only the operator.
        await notifyRoomAmenityChanges(
          id,
          String(updated?.roomNumber ?? ''),
          existingRoom.roomAmenities,
          updated?.roomAmenities,
        );

        // A bed that moved is the bed the resident sleeps in from now on.
        // The room record says which tenant it belongs to.
        for (const remap of remaps) {
          await notifyBedMove(id, String(updated?.roomNumber ?? ''), remap);
        }

        // The room left service: the people living in it have to know.
        if (wentOutOfService(existingRoom.isActive, updated?.isActive)) {
          await notifyRoomOutOfService(id, String(updated?.roomNumber ?? ''));
        }

        return c.json({ success: true, data: updated });
      } catch (err: unknown) {
        const e = err as { code?: string; message?: string };
        if (e?.code === 'BEDS_OCCUPIED_ON_DOWNSIZE') {
          return conflict(
            c,
            e.message ?? 'Cannot reduce sharing type while beds are occupied',
            'BEDS_OCCUPIED_ON_DOWNSIZE',
          );
        }
        if (e?.code === 'CONCURRENT_MODIFICATION') {
          return conflict(
            c,
            'Room sharing type was changed by another admin. Please reload and try again.',
            'CONCURRENT_MODIFICATION',
          );
        }
        if (e?.code === 'BEDS_SHARING_TYPE_MISMATCH') {
          return conflict(
            c,
            e.message ?? 'The rebuilt bed list does not match the new sharing type',
            'BEDS_SHARING_TYPE_MISMATCH',
          );
        }
        throw err;
      }
    }
  }

  // No sharingType change — standard partial update
  const before = await Room.findById(id).lean();
  if (!before) return notFound(c, 'Room');

  const room = await Room.findByIdAndUpdate(id, body, {
    returnDocument: 'after',
    runValidators: true,
  })
    .populate('floor')
    .lean();

  if (!room) return notFound(c, 'Room');

  // findByIdAndUpdate skips post-save; recount floors when floor or active flag moves.
  if (body.floorId !== undefined || body.isActive !== undefined) {
    await recomputeFloorTotalRooms(
      (before as { floorId?: unknown }).floorId,
      (room as { floorId?: unknown }).floorId,
    );
  }

  await writeAuditLog({
    userId: user.sub,
    action: 'update',
    resource: 'room',
    resourceId: id,
    details: {
      updatedFields: Object.keys(body),
    },
  });

  // The residents of the room live with its amenities: a geyser that goes
  // down has to reach them, not only the operator.
  await notifyRoomAmenityChanges(
    id,
    String((room as { roomNumber?: string }).roomNumber ?? ''),
    (before as { roomAmenities?: unknown }).roomAmenities,
    (room as { roomAmenities?: unknown }).roomAmenities,
  );

  // The room left service: the people living in it have to know.
  if (
    wentOutOfService(
      (before as { isActive?: unknown }).isActive,
      (room as { isActive?: unknown }).isActive,
    )
  ) {
    await notifyRoomOutOfService(id, String((room as { roomNumber?: string }).roomNumber ?? ''));
  }

  return c.json({ success: true, data: room });
});

// DELETE /:id — soft delete room (admin only)
router.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid room ID');

  const user = c.get('user');

  // Only block if active tenants still occupy this room
  const activeCount = await Tenant.countDocuments({
    roomId: id,
    isActive: true,
  } as Record<string, unknown>);

  if (activeCount > 0) {
    return conflict(
      c,
      `Cannot archive room: ${activeCount} active tenant(s) still occupy this room. Please check them out first.`,
      'ACTIVE_TENANTS',
    );
  }

  const room = await Room.findById(id);
  if (!room) return notFound(c, 'Room');

  room.isActive = false;
  await room.save();
  await archiveOrDelete(room, {
    userId: user.sub,
    resource: 'room',
    reason: c.req.query('reason'),
    details: { roomNumber: room.roomNumber },
  });

  // Archive skips document middleware; recompute Floor.totalRooms explicitly
  await recomputeFloorTotalRooms(room.floorId);

  // The room left service. Anyone still living in it has to hear it.
  await notifyRoomOutOfService(id, String((room as { roomNumber?: string }).roomNumber ?? ''));

  return c.json({ success: true, data: room });
});

export default router;

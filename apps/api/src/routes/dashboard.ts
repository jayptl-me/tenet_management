import { Hono } from 'hono';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { Room } from '../models/room.js';
import { Payment } from '../models/payment.js';
import { Invoice } from '../models/invoice.js';
import { Complaint } from '../models/complaint.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { Enquiry } from '../models/enquiry.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { Tenant } from '../models/tenant.js';
import { getBadgeCounts } from '../lib/broadcast-badges.js';
import { getOrComputeDashboardStats } from '../lib/cache.js';
import { monthStringInTZ, dateStringInTZ, PG_TIMEZONE } from '../lib/dates.js';

const dashboard = new Hono();

// ── Month helpers for occupancy history ─────────────────
// A tenant counts for a YYYY-MM bucket only when their stay overlaps it:
// moveInDate <= monthEnd AND (no moveOutDate OR moveOutDate >= monthStart).
function monthBounds(monthStr: string): { start: Date; end: Date } {
  const [y, m] = monthStr.split('-').map(Number);
  const year = y ?? 1970;
  const monthIdx = (m ?? 1) - 1;
  return {
    start: new Date(year, monthIdx, 1, 0, 0, 0, 0),
    end: new Date(year, monthIdx + 1, 0, 23, 59, 59, 999),
  };
}

function overlappingTenantsFilter(months: string[]): Record<string, unknown> {
  const firstMonth = months[0];
  const lastMonth = months[months.length - 1];
  if (!firstMonth || !lastMonth) return {};
  const windowStart = monthBounds(firstMonth).start;
  const windowEnd = monthBounds(lastMonth).end;
  return {
    moveInDate: { $lte: windowEnd },
    $or: [{ moveOutDate: null }, { moveOutDate: { $gte: windowStart } }],
  };
}

function isTenantActiveInMonth(
  moveIn: Date | string | null | undefined,
  moveOut: Date | string | null | undefined,
  month: string,
): boolean {
  if (moveIn == null || moveIn === '') return false;
  const inDate = new Date(String(moveIn));
  if (Number.isNaN(inDate.getTime())) return false;
  const { start, end } = monthBounds(month);
  if (inDate > end) return false;
  if (moveOut == null || moveOut === '') return true;
  const outDate = new Date(String(moveOut));
  if (Number.isNaN(outDate.getTime())) return true;
  return outDate >= start;
}

// Invoice statuses that represent real billed demand. Drafts are working
// copies and cancelled invoices are void, so both stay out of expected.
const BILLABLE_INVOICE_STATUSES = ['sent', 'partial', 'paid', 'overdue'];

// ── GET /dashboard/badges ────────────────────────────────
// Shape shared with SSE event `badges-update` (broadcast-badges.ts)
dashboard.get('/badges', authGuard, adminOnly, async (c) => {
  const data = await getBadgeCounts();
  return c.json({
    success: true,
    data,
  });
});

// ── GET /dashboard/occupancy-history ──────────────────────
dashboard.get('/occupancy-history', authGuard, adminOnly, async (c) => {
  const now = new Date();
  const last6Months: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    last6Months.push(monthStringInTZ(d));
  }

  const [allRoomsRaw, tenantsForHistory] = await Promise.all([
    Room.find({ isActive: true }).select('beds').lean(),
    Tenant.find(overlappingTenantsFilter(last6Months)).select('moveInDate moveOutDate').lean(),
  ]);

  const allRooms = allRoomsRaw as Array<{ beds?: Array<{ isOccupied: boolean }> }>;
  const totalBeds = allRooms.reduce((sum, r) => sum + (r.beds?.length ?? 0), 0);

  const occupancyByMonth = new Map<string, number>();
  for (const t of tenantsForHistory) {
    for (const m of last6Months) {
      if (isTenantActiveInMonth(t.moveInDate, t.moveOutDate, m)) {
        occupancyByMonth.set(m, (occupancyByMonth.get(m) ?? 0) + 1);
      }
    }
  }

  const history = last6Months.map((month) => ({
    month,
    occupied: occupancyByMonth.get(month) ?? 0,
    total: totalBeds,
  }));

  return c.json({ success: true, data: history });
});

// ── GET /dashboard/stats ────────────────────────────────
type ActiveRoomDoc = {
  _id: unknown;
  roomNumber: string;
  floor?: { _id?: unknown; label?: string; floorNumber?: number } | null;
  floorId?: unknown;
  sharingType: number;
  monthlyRent: number;
  beds?: Array<{ bedId: string; isOccupied: boolean; tenantId?: unknown }>;
};

type PaymentFacetResult = {
  currentMonthRevenue?: Array<{ _id: null; total: number }>;
  revenueHistory?: Array<{ _id: string; total: number }>;
  pendingVerifications?: Array<{ count: number }>;
};

type InvoiceFacetResult = {
  currentMonthExpected?: Array<{ _id: null; total: number }>;
  paymentFunnel?: Array<{ _id: string; count: number; totalAmount: number }>;
  revenueHistory?: Array<{ _id: string; total: number }>;
};

type ComplaintFacetResult = {
  byStatus?: Array<{ _id: string; count: number }>;
  byCategory?: Array<{ _id: string; count: number }>;
  activeAging?: Array<{ under24h: number; between24And48h: number; over48h: number }>;
  activePriority?: Array<{ _id: string; count: number }>;
  resolvedSla?: Array<{
    totalResolved?: number;
    avgResolutionHours?: number;
    resolvedWithin48h?: number;
  }>;
  dailyHeatmap?: Array<{ _id: string; count: number }>;
  recent?: Array<Record<string, unknown>>;
};

type EnquiryFacetResult = {
  counts?: Array<{ pending: number; contacted: number; newThisWeek: number }>;
  recent?: Array<Record<string, unknown>>;
};

type ServiceStatusFacetResult = {
  byStatus?: Array<{ _id: string; count: number }>;
  byTypeAndStatus?: Array<{ _id: { serviceType: string; status: string }; count: number }>;
  recentChanges?: Array<Record<string, unknown>>;
};

async function computeDashboardStats() {
  const now = new Date();
  const currentMonth = monthStringInTZ(now);
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const fourteenDaysAgo = new Date(now);
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
  const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const fortyEightHoursAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const last6Months: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    last6Months.push(monthStringInTZ(d));
  }
  const allRevenueMonths = Array.from(new Set([...last6Months, currentMonth]));

  const last14Days: string[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    last14Days.push(dateStringInTZ(d));
  }

  const currentYear = now.getFullYear();
  const currentMonthIndex = now.getMonth();
  const daysInCurrentMonth = new Date(currentYear, currentMonthIndex + 1, 0).getDate();
  const currentMonthStart = new Date(currentYear, currentMonthIndex, 1);
  const currentMonthEnd = new Date(currentYear, currentMonthIndex, daysInCurrentMonth, 23, 59, 59, 999);

  // Execute one consolidated query/pipeline per collection in parallel.
  const [
    roomBundle,
    paymentFacetRows,
    invoiceFacetRows,
    complaintBundle,
    enquiryFacetRows,
    serviceFacetRows,
    mealTrendRows,
    tenantsForStatsHistory,
  ] = await Promise.all([
    // 1. Rooms + bed tenant names
    (async () => {
      const allActiveRooms = (await Room.find({ isActive: true })
        .populate('floor', 'label floorNumber')
        .sort({ roomNumber: 1 })
        .lean()) as unknown as ActiveRoomDoc[];

      const bedTenantIds = Array.from(
        new Set(
          allActiveRooms
            .flatMap((r) => r.beds ?? [])
            .map((b) => (b.tenantId ? String(b.tenantId) : ''))
            .filter((id) => id !== ''),
        ),
      );

      const tenantNameMap = new Map<string, string>();
      if (bedTenantIds.length > 0) {
        const tenants = await Tenant.find({ _id: { $in: bedTenantIds } })
          .populate({ path: 'userId', select: 'name' })
          .lean();
        for (const t of tenants as Array<{ _id: unknown; userId?: { name?: string } | null }>) {
          tenantNameMap.set(String(t._id), t.userId?.name ?? 'Tenant');
        }
      }

      return { allActiveRooms, tenantNameMap };
    })(),

    // 2. Payments: current month collected + 6-month revenue history + pending verifications
    Payment.aggregate<PaymentFacetResult>([
      {
        $match: {
          $or: [
            { status: 'pending_verification' },
            { status: 'paid', month: { $in: allRevenueMonths } },
          ],
        },
      },
      {
        $facet: {
          currentMonthRevenue: [
            { $match: { status: 'paid', month: currentMonth } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ],
          revenueHistory: [
            { $match: { status: 'paid', month: { $in: last6Months } } },
            { $group: { _id: '$month', total: { $sum: '$amount' } } },
            { $sort: { _id: 1 } },
          ],
          pendingVerifications: [
            { $match: { status: 'pending_verification' } },
            { $count: 'count' },
          ],
        },
      },
    ]),

    // 3. Invoices: current month expected + payment funnel + 6-month expected history
    Invoice.aggregate<InvoiceFacetResult>([
      { $match: { month: { $in: allRevenueMonths } } },
      {
        $facet: {
          currentMonthExpected: [
            { $match: { month: currentMonth, status: { $in: BILLABLE_INVOICE_STATUSES } } },
            { $group: { _id: null, total: { $sum: '$totalAmount' } } },
          ],
          paymentFunnel: [
            { $match: { month: currentMonth } },
            {
              $group: {
                _id: '$status',
                count: { $sum: 1 },
                totalAmount: { $sum: '$totalAmount' },
              },
            },
          ],
          revenueHistory: [
            { $match: { month: { $in: last6Months }, status: { $in: BILLABLE_INVOICE_STATUSES } } },
            { $group: { _id: '$month', total: { $sum: '$totalAmount' } } },
            { $sort: { _id: 1 } },
          ],
        },
      },
    ]),

    // 4. Complaints: status, categories, SLA aging/priority, resolved SLA, heatmap, recent 5
    (async () => {
      const rows = await Complaint.aggregate<ComplaintFacetResult>([
        {
          $facet: {
            byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
            byCategory: [
              { $group: { _id: '$category', count: { $sum: 1 } } },
              { $sort: { count: -1 } },
              { $limit: 6 },
            ],
            activeAging: [
              { $match: { status: { $in: ['open', 'in_progress'] } } },
              {
                $group: {
                  _id: null,
                  under24h: {
                    $sum: { $cond: [{ $gte: ['$createdAt', twentyFourHoursAgo] }, 1, 0] },
                  },
                  between24And48h: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $lt: ['$createdAt', twentyFourHoursAgo] },
                            { $gte: ['$createdAt', fortyEightHoursAgo] },
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },
                  over48h: {
                    $sum: { $cond: [{ $lt: ['$createdAt', fortyEightHoursAgo] }, 1, 0] },
                  },
                },
              },
            ],
            activePriority: [
              { $match: { status: { $in: ['open', 'in_progress'] } } },
              { $group: { _id: '$priority', count: { $sum: 1 } } },
            ],
            resolvedSla: [
              {
                $match: {
                  status: 'resolved',
                  createdAt: { $gte: thirtyDaysAgo },
                },
              },
              {
                $project: {
                  resolutionHours: {
                    $divide: [
                      { $subtract: [{ $ifNull: ['$resolvedAt', '$updatedAt'] }, '$createdAt'] },
                      1000 * 60 * 60,
                    ],
                  },
                },
              },
              {
                $group: {
                  _id: null,
                  totalResolved: { $sum: 1 },
                  avgResolutionHours: { $avg: '$resolutionHours' },
                  resolvedWithin48h: {
                    $sum: { $cond: [{ $lte: ['$resolutionHours', 48] }, 1, 0] },
                  },
                },
              },
            ],
            dailyHeatmap: [
              {
                $match: {
                  createdAt: {
                    $gte: currentMonthStart,
                    $lte: currentMonthEnd,
                  },
                },
              },
              {
                $group: {
                  _id: {
                    $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: PG_TIMEZONE },
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
            recent: [{ $sort: { createdAt: -1 } }, { $limit: 5 }],
          },
        },
      ]);

      const facet = rows[0] ?? {};
      const recentRaw = facet.recent ?? [];
      if (recentRaw.length > 0) {
        await Complaint.populate(recentRaw, {
          path: 'tenantId',
          options: { lean: true },
          populate: { path: 'userId', options: { lean: true } },
        });
      }
      return { facet, recentComplaints: recentRaw };
    })(),

    // 5. Enquiries: pending/contacted/newThisWeek counts + recent 5
    Enquiry.aggregate<EnquiryFacetResult>([
      {
        $facet: {
          counts: [
            {
              $group: {
                _id: null,
                pending: { $sum: { $cond: [{ $eq: ['$status', 'new'] }, 1, 0] } },
                contacted: { $sum: { $cond: [{ $eq: ['$status', 'contacted'] }, 1, 0] } },
                newThisWeek: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ['$status', 'new'] },
                          { $gte: ['$createdAt', sevenDaysAgo] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ],
          recent: [{ $sort: { createdAt: -1 } }, { $limit: 5 }],
        },
      },
    ]),

    // 6. ServiceStatus: overall status counts + per-type breakdown + last 14 days history
    ServiceStatus.aggregate<ServiceStatusFacetResult>([
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          byTypeAndStatus: [
            {
              $group: {
                _id: { serviceType: '$serviceType', status: '$status' },
                count: { $sum: 1 },
              },
            },
            { $sort: { '_id.serviceType': 1 } },
          ],
          recentChanges: [
            { $match: { lastUpdatedAt: { $gte: fourteenDaysAgo } } },
            { $sort: { lastUpdatedAt: -1 } },
            { $limit: 20 },
            {
              $lookup: {
                from: 'floors',
                localField: 'floorId',
                foreignField: '_id',
                as: 'floor',
                pipeline: [{ $project: { label: 1 } }],
              },
            },
            {
              $unwind: {
                path: '$floor',
                preserveNullAndEmptyArrays: true,
              },
            },
          ],
        },
      },
    ]),

    // 7. MealFeedback: last 14 days trend
    MealFeedback.aggregate<{ _id: { date: string; mealType: string }; avgRating: number }>([
      { $match: { date: { $in: last14Days } } },
      {
        $group: {
          _id: { date: '$date', mealType: '$mealType' },
          avgRating: { $avg: '$rating' },
        },
      },
      { $sort: { '_id.date': 1 } },
    ]),

    // 8. Tenants overlapping the 6-month occupancy history window
    Tenant.find(overlappingTenantsFilter(last6Months)).select('moveInDate moveOutDate').lean(),
  ]);

  // ── Assemble rooms & occupancy ────────────────────────
  const { allActiveRooms, tenantNameMap } = roomBundle;
  const totalRooms = allActiveRooms.length;
  const totalBeds = allActiveRooms.reduce((sum, r) => sum + (r.beds?.length ?? 0), 0);
  const occupiedBeds = allActiveRooms.reduce(
    (sum, r) => sum + (r.beds?.filter((b) => b.isOccupied).length ?? 0),
    0,
  );
  const vacancyRate = totalBeds > 0 ? ((totalBeds - occupiedBeds) / totalBeds) * 100 : 0;

  const roomOccupancyMatrix = allActiveRooms.map((r) => {
    const floor = r.floor ?? undefined;
    const roomBeds = (r.beds ?? []).map((b) => ({
      bedId: b.bedId,
      isOccupied: b.isOccupied,
      tenantName: b.tenantId ? tenantNameMap.get(String(b.tenantId)) : undefined,
    }));
    const totalBedsInRoom = roomBeds.length || r.sharingType || 0;
    const occupiedInRoom = roomBeds.filter((b) => b.isOccupied).length;

    return {
      _id: String(r._id),
      roomNumber: r.roomNumber,
      floorId: floor?._id ? String(floor._id) : undefined,
      floorLabel: floor?.label ?? 'Unassigned',
      floorNumber: floor?.floorNumber ?? 99,
      sharingType: r.sharingType,
      monthlyRent: r.monthlyRent,
      totalBeds: totalBedsInRoom,
      occupiedBeds: occupiedInRoom,
      beds: roomBeds,
    };
  });

  // ── Assemble payment & invoice metrics ────────────────
  const paymentFacet = paymentFacetRows[0] ?? {};
  const invoiceFacet = invoiceFacetRows[0] ?? {};

  const revenueCollected = paymentFacet.currentMonthRevenue?.[0]?.total ?? 0;
  const revenueExpected = invoiceFacet.currentMonthExpected?.[0]?.total ?? 0;
  const pendingVerifications = paymentFacet.pendingVerifications?.[0]?.count ?? 0;

  const paymentFunnel: Record<string, { count: number; totalAmount: number }> = {
    draft: { count: 0, totalAmount: 0 },
    sent: { count: 0, totalAmount: 0 },
    partial: { count: 0, totalAmount: 0 },
    paid: { count: 0, totalAmount: 0 },
    overdue: { count: 0, totalAmount: 0 },
  };
  for (const entry of invoiceFacet.paymentFunnel ?? []) {
    if (paymentFunnel[entry._id] !== undefined) {
      paymentFunnel[entry._id] = { count: entry.count, totalAmount: entry.totalAmount };
    }
  }

  const collectedMap = Object.fromEntries(
    (paymentFacet.revenueHistory ?? []).map((r) => [r._id, r.total]),
  );
  const expectedMap = Object.fromEntries(
    (invoiceFacet.revenueHistory ?? []).map((r) => [r._id, r.total]),
  );
  const revenueHistory = last6Months.map((m) => ({
    month: m,
    collected: collectedMap[m] ?? 0,
    expected: expectedMap[m] ?? 0,
  }));

  // ── Assemble complaint metrics ────────────────────────
  const { facet: complaintFacet, recentComplaints } = complaintBundle;
  const complaintStatusMap: Record<string, number> = {
    open: 0,
    in_progress: 0,
    resolved: 0,
    dismissed: 0,
  };
  for (const entry of complaintFacet.byStatus ?? []) {
    complaintStatusMap[entry._id] = entry.count;
  }

  const complaintsByCategory = complaintFacet.byCategory ?? [];

  const agingRow = complaintFacet.activeAging?.[0];
  const priorityMap: Record<string, number> = { urgent: 0, high: 0, medium: 0, low: 0 };
  for (const p of complaintFacet.activePriority ?? []) {
    if (p._id && priorityMap[p._id] !== undefined) {
      priorityMap[p._id] = p.count;
    }
  }

  const resolvedRow = complaintFacet.resolvedSla?.[0] ?? {};
  let avgResolutionHours: number | null = null;
  let slaComplianceRate = 100;
  if (resolvedRow.totalResolved && resolvedRow.totalResolved > 0) {
    avgResolutionHours = Math.round((resolvedRow.avgResolutionHours ?? 0) * 10) / 10;
    slaComplianceRate = Math.round(
      ((resolvedRow.resolvedWithin48h ?? 0) / resolvedRow.totalResolved) * 100,
    );
  }

  const complaintSla = {
    aging: {
      under24h: agingRow?.under24h ?? 0,
      between24And48h: agingRow?.between24And48h ?? 0,
      over48h: agingRow?.over48h ?? 0,
    },
    priority: {
      urgent: priorityMap.urgent,
      high: priorityMap.high,
      medium: priorityMap.medium,
      low: priorityMap.low,
    },
    avgResolutionHours,
    slaComplianceRate,
  };

  const complaintHeatmap: Record<string, number> = {};
  for (const entry of complaintFacet.dailyHeatmap ?? []) {
    complaintHeatmap[entry._id] = entry.count;
  }

  // ── Assemble enquiry metrics ──────────────────────────
  const enquiryFacet = enquiryFacetRows[0] ?? {};
  const enquiryCounts = enquiryFacet.counts?.[0];
  const pendingEnquiries = enquiryCounts?.pending ?? 0;
  const contactedEnquiries = enquiryCounts?.contacted ?? 0;
  const newThisWeekEnquiries = enquiryCounts?.newThisWeek ?? 0;
  const recentEnquiries = enquiryFacet.recent ?? [];

  // ── Assemble service status metrics ───────────────────
  const serviceFacet = serviceFacetRows[0] ?? {};
  const serviceStatusMap: Record<string, number> = { operational: 0, degraded: 0, down: 0 };
  for (const entry of serviceFacet.byStatus ?? []) {
    serviceStatusMap[entry._id] = entry.count;
  }

  const amenityHealth: Record<
    string,
    { operational: number; degraded: number; down: number; total: number }
  > = {};
  for (const entry of serviceFacet.byTypeAndStatus ?? []) {
    const type = entry._id.serviceType;
    if (!amenityHealth[type]) {
      amenityHealth[type] = { operational: 0, degraded: 0, down: 0, total: 0 };
    }
    const status = entry._id.status as 'operational' | 'degraded' | 'down';
    amenityHealth[type][status] = entry.count;
    amenityHealth[type].total += entry.count;
  }

  const serviceHistory = (serviceFacet.recentChanges ?? []).map((doc) => {
    const floor = (doc.floor ?? doc.floorId) as Record<string, unknown> | undefined;
    const floorLabel = floor?.label ?? 'Unknown floor';
    const status = String(doc.status ?? 'unknown');
    const serviceType = String(doc.serviceType ?? 'unknown').replace(/_/g, ' ');
    return {
      id: String(doc._id ?? ''),
      date: doc.lastUpdatedAt ?? doc.updatedAt ?? new Date().toISOString(),
      title: `${serviceType} — ${status}`,
      description: `${floorLabel}: Service status changed to ${status}`,
      status: status === 'operational' ? 'success' : status === 'degraded' ? 'warning' : 'danger',
    };
  });

  // ── Assemble meal feedback trend ──────────────────────
  const mealTrendMap: Record<string, Record<string, number>> = {};
  for (const row of mealTrendRows) {
    const date = row._id.date;
    if (!mealTrendMap[date]) mealTrendMap[date] = {};
    mealTrendMap[date][row._id.mealType] = Math.round(row.avgRating * 10) / 10;
  }

  const mealFeedbackTrend = last14Days.map((date) => ({
    date,
    breakfast: mealTrendMap[date]?.breakfast ?? 0,
    lunch: mealTrendMap[date]?.lunch ?? 0,
    dinner: mealTrendMap[date]?.dinner ?? 0,
  }));

  // ── Assemble 6-month occupancy history ────────────────
  const occupancyByMonth = new Map<string, number>();
  for (const t of tenantsForStatsHistory) {
    for (const m of last6Months) {
      if (isTenantActiveInMonth(t.moveInDate, t.moveOutDate, m)) {
        occupancyByMonth.set(m, (occupancyByMonth.get(m) ?? 0) + 1);
      }
    }
  }
  const occupancyHistory = last6Months.map((month) => ({
    month,
    occupied: occupancyByMonth.get(month) ?? 0,
    total: totalBeds,
  }));

  return {
    occupancy: {
      totalRooms,
      totalBeds,
      occupiedBeds,
      vacancyRate: Math.round(vacancyRate * 100) / 100,
    },
    revenue: { collected: revenueCollected, expected: revenueExpected, month: currentMonth },
    complaints: {
      open: complaintStatusMap.open,
      inProgress: complaintStatusMap.in_progress,
      resolved: complaintStatusMap.resolved,
      dismissed: complaintStatusMap.dismissed,
    },
    complaintSla,
    services: {
      operational: serviceStatusMap.operational,
      degraded: serviceStatusMap.degraded,
      down: serviceStatusMap.down,
    },
    enquiries: {
      pending: pendingEnquiries,
      contacted: contactedEnquiries,
      newThisWeek: newThisWeekEnquiries,
    },
    pendingVerifications,
    recent: { complaints: recentComplaints, enquiries: recentEnquiries },
    revenueHistory,
    occupancyHistory,
    mealFeedbackTrend,
    amenityHealth,
    complaintsByCategory,
    paymentFunnel,
    complaintHeatmap,
    serviceHistory,
    roomOccupancyMatrix,
  };
}

dashboard.get('/stats', authGuard, adminOnly, async (c) => {
  const data = await getOrComputeDashboardStats(computeDashboardStats);
  return c.json({ success: true, data });
});

export default dashboard;

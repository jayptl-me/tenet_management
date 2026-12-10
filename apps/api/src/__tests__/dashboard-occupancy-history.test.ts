/**
 * Regression tests for dashboard occupancy history 6-month window filtering,
 * precomputed bounds, edge cases, Tenant moveOutDate index, and endpoint parity.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import dashboardRoutes, { computeOccupancyHistory } from '../routes/dashboard.js';
import { Tenant } from '../models/tenant.js';
import { Room } from '../models/room.js';
import { Floor } from '../models/floor.js';
import { User } from '../models/user.js';
import { signAccessToken } from '../lib/jwt.js';
import { monthStringInTZ } from '../lib/dates.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';

function buildDashboardApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/dashboard', dashboardRoutes);
  app.route('/', api);
  return app;
}

function makeTenantDoc(overrides: {
  moveInDate: Date;
  moveOutDate?: Date | null;
  isActive?: boolean;
}) {
  return {
    userId: new mongoose.Types.ObjectId(),
    roomId: new mongoose.Types.ObjectId(),
    bedId: 'A',
    moveInDate: overrides.moveInDate,
    moveOutDate: overrides.moveOutDate === undefined ? null : overrides.moveOutDate,
    monthlyRent: 8000,
    isActive: overrides.isActive ?? false,
  };
}

function monthStart(year: number, month1Based: number): Date {
  return new Date(year, month1Based - 1, 1, 0, 0, 0, 0);
}

function monthEnd(year: number, month1Based: number): Date {
  return new Date(year, month1Based, 0, 23, 59, 59, 999);
}

describe('Dashboard Occupancy History', () => {
  beforeAll(async () => {
    await Tenant.init();
  });

  it('defines an ascending index on moveOutDate in Tenant schema', async () => {
    const schemaIndexes = Tenant.schema.indexes();
    const hasMoveOutIndex = schemaIndexes.some(
      ([fields]) => (fields as Record<string, unknown>).moveOutDate === 1,
    );
    expect(hasMoveOutIndex).toBe(true);

    const dbIndexes = await Tenant.collection.indexes();
    const hasDbIndex = dbIndexes.some((idx) => idx.key?.moveOutDate === 1);
    expect(hasDbIndex).toBe(true);
  });

  it('returns an empty array safely without querying when months list is empty', async () => {
    const findSpy = vi.spyOn(Tenant, 'find');
    const result = await computeOccupancyHistory([], 20);
    expect(result).toEqual([]);
    expect(findSpy).not.toHaveBeenCalled();
    findSpy.mockRestore();
  });

  it('filters out stays before windowStart and after windowEnd, and handles exact boundaries and open-ended stays', async () => {
    const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];
    const windowStart = monthStart(2026, 1);
    const windowEnd = monthEnd(2026, 6);

    await Tenant.insertMany([
      // 1. Ended 1ms before windowStart -> excluded from all months
      makeTenantDoc({
        moveInDate: new Date(2025, 0, 1),
        moveOutDate: new Date(windowStart.getTime() - 1),
      }),
      // 2. Ended far before windowStart -> excluded
      makeTenantDoc({
        moveInDate: new Date(2024, 5, 1),
        moveOutDate: new Date(2025, 6, 15),
      }),
      // 3. Ended at exact windowStart -> counted in 2026-01 only
      makeTenantDoc({
        moveInDate: new Date(2025, 8, 10),
        moveOutDate: new Date(windowStart.getTime()),
      }),
      // 4. Started at exact windowEnd -> counted in 2026-06 only
      makeTenantDoc({
        moveInDate: new Date(windowEnd.getTime()),
        moveOutDate: null,
        isActive: true,
      }),
      // 5. Started 1ms after windowEnd -> excluded from all months
      makeTenantDoc({
        moveInDate: new Date(windowEnd.getTime() + 1),
        moveOutDate: null,
      }),
      // 6. Mid-window stay: exact end of Feb through exact start of Apr -> 2026-02, 2026-03, 2026-04
      makeTenantDoc({
        moveInDate: monthEnd(2026, 2),
        moveOutDate: monthStart(2026, 4),
      }),
      // 7. Open-ended stay with moveOutDate: null starting before window -> all 6 months
      makeTenantDoc({
        moveInDate: new Date(2025, 10, 15),
        moveOutDate: null,
        isActive: true,
      }),
    ]);

    // 8. Open-ended stay with absent moveOutDate field (raw collection insert) -> 2026-03..2026-06
    await Tenant.collection.insertOne({
      userId: new mongoose.Types.ObjectId(),
      roomId: new mongoose.Types.ObjectId(),
      bedId: 'B',
      moveInDate: new Date(2026, 2, 15),
      monthlyRent: 8500,
      isActive: true,
    });

    const findSpy = vi.spyOn(Tenant, 'find');
    const history = await computeOccupancyHistory(months, 12);

    expect(findSpy).toHaveBeenCalledTimes(1);
    const filterArg = findSpy.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(filterArg).toEqual({
      moveInDate: { $lte: windowEnd },
      $or: [{ moveOutDate: null }, { moveOutDate: { $gte: windowStart } }],
    });
    findSpy.mockRestore();

    // Expected counts:
    // 2026-01: #3 (exact windowStart) + #7 (open-ended null) = 2
    // 2026-02: #6 (mid-window) + #7 = 2
    // 2026-03: #6 + #7 + #8 (missing moveOutDate) = 3
    // 2026-04: #6 + #7 + #8 = 3
    // 2026-05: #7 + #8 = 2
    // 2026-06: #4 (exact windowEnd) + #7 + #8 = 3
    expect(history).toEqual([
      { month: '2026-01', occupied: 2, total: 12 },
      { month: '2026-02', occupied: 2, total: 12 },
      { month: '2026-03', occupied: 3, total: 12 },
      { month: '2026-04', occupied: 3, total: 12 },
      { month: '2026-05', occupied: 2, total: 12 },
      { month: '2026-06', occupied: 3, total: 12 },
    ]);
  });

  it('returns identical occupancy history from GET /dashboard/occupancy-history and GET /dashboard/stats', async () => {
    const app = buildDashboardApp();

    const admin = await User.create({
      name: 'Dashboard Admin',
      email: 'dash-admin@test.com',
      phone: '+919876543210',
      passwordHash: 'hashed-password',
      role: 'admin',
      isActive: true,
    });

    const token = await signAccessToken({
      userId: String(admin._id),
      role: 'admin',
      email: admin.email,
    });

    const floor = await Floor.create({
      floorNumber: 1,
      label: 'First Floor',
      totalRooms: 1,
    });

    const room = await Room.create({
      roomNumber: 'D-101',
      floorId: floor._id,
      sharingType: 4,
      monthlyRent: 9000,
      beds: Room.generateBeds(4),
      isActive: true,
    });

    const now = new Date();
    const oldestMonthDate = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const twoMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 2, 15);
    const oneMonthAgo = new Date(now.getFullYear(), now.getMonth() - 1, 10);
    const twoYearsAgo = new Date(now.getFullYear() - 2, 0, 1);
    const oneYearAgo = new Date(now.getFullYear() - 1, 0, 1);

    await Tenant.insertMany([
      // Historical checked-out tenant (outside 6-month window)
      {
        userId: new mongoose.Types.ObjectId(),
        roomId: room._id,
        bedId: 'A',
        moveInDate: twoYearsAgo,
        moveOutDate: oneYearAgo,
        monthlyRent: 9000,
        isActive: false,
      },
      // Active open-ended tenant across the full 6-month window
      {
        userId: new mongoose.Types.ObjectId(),
        roomId: room._id,
        bedId: 'A',
        moveInDate: oldestMonthDate,
        moveOutDate: null,
        monthlyRent: 9000,
        isActive: true,
      },
      // Checked-out tenant active inside the middle of the window
      {
        userId: new mongoose.Types.ObjectId(),
        roomId: room._id,
        bedId: 'B',
        moveInDate: twoMonthsAgo,
        moveOutDate: oneMonthAgo,
        monthlyRent: 9000,
        isActive: false,
      },
    ]);

    const headers = { Authorization: `Bearer ${token}` };
    const [historyRes, statsRes] = await Promise.all([
      app.request('/api/v1/dashboard/occupancy-history', { method: 'GET', headers }),
      app.request('/api/v1/dashboard/stats', { method: 'GET', headers }),
    ]);

    expect(historyRes.status).toBe(200);
    expect(statsRes.status).toBe(200);

    const historyBody = (await historyRes.json()) as {
      success: boolean;
      data: Array<{ month: string; occupied: number; total: number }>;
    };
    const statsBody = (await statsRes.json()) as {
      success: boolean;
      data: {
        occupancyHistory: Array<{ month: string; occupied: number; total: number }>;
      };
    };

    expect(historyBody.success).toBe(true);
    expect(statsBody.success).toBe(true);
    expect(historyBody.data).toHaveLength(6);
    expect(statsBody.data.occupancyHistory).toEqual(historyBody.data);

    // Every bucket reflects totalBeds = 4 and excludes the historical tenant
    const expectedMonths: string[] = [];
    for (let i = 5; i >= 0; i--) {
      expectedMonths.push(monthStringInTZ(new Date(now.getFullYear(), now.getMonth() - i, 1)));
    }
    expect(historyBody.data.map((b) => b.month)).toEqual(expectedMonths);
    expect(historyBody.data.every((b) => b.total === 4)).toBe(true);
    expect(historyBody.data.map((b) => b.occupied)).toEqual([1, 1, 1, 2, 2, 1]);
  });

  it('filters query execution and reduces latency compared to unfiltered scan on a seeded historical dataset', async () => {
    const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];
    const historicalCount = 2000;
    const recentCount = 40;

    // Seed 2,000 historical checked-out tenants strictly before 2026-01
    const historicalDocs = Array.from({ length: historicalCount }, (_, i) =>
      makeTenantDoc({
        moveInDate: new Date(2022 + (i % 3), i % 12, 1),
        moveOutDate: new Date(2025, i % 11, 20),
      }),
    );

    // Seed 40 overlapping stays inside the 6-month window
    const recentDocs = Array.from({ length: recentCount }, (_, i) =>
      makeTenantDoc({
        moveInDate: new Date(2026, i % 6, 5),
        moveOutDate: i % 3 === 0 ? null : new Date(2026, Math.min(5, (i % 6) + 1), 20),
        isActive: i % 3 === 0,
      }),
    );

    await Tenant.insertMany([...historicalDocs, ...recentDocs]);

    // Legacy unfiltered implementation for parity and timing comparison
    const legacyCompute = async () => {
      const allTenants = await Tenant.find({}).select('moveInDate moveOutDate').lean();
      const byMonth = new Map<string, number>();
      for (const t of allTenants) {
        for (const m of months) {
          const [y, mo] = m.split('-').map(Number);
          const start = new Date(y ?? 1970, (mo ?? 1) - 1, 1, 0, 0, 0, 0);
          const end = new Date(y ?? 1970, mo ?? 1, 0, 23, 59, 59, 999);
          const inDate = new Date(String(t.moveInDate));
          if (Number.isNaN(inDate.getTime()) || inDate > end) continue;
          if (t.moveOutDate == null) {
            byMonth.set(m, (byMonth.get(m) ?? 0) + 1);
            continue;
          }
          const outDate = new Date(String(t.moveOutDate));
          if (Number.isNaN(outDate.getTime()) || outDate >= start) {
            byMonth.set(m, (byMonth.get(m) ?? 0) + 1);
          }
        }
      }
      return months.map((month) => ({
        month,
        occupied: byMonth.get(month) ?? 0,
        total: 50,
      }));
    };

    const legacyResult = await legacyCompute();
    const optimizedResult = await computeOccupancyHistory(months, 50);
    expect(optimizedResult).toEqual(legacyResult);

    // Verify MongoDB query plan only returns the overlapping stays and avoids full collection scan
    const windowStart = monthStart(2026, 1);
    const windowEnd = monthEnd(2026, 6);
    const explain = (await Tenant.find({
      moveInDate: { $lte: windowEnd },
      $or: [{ moveOutDate: null }, { moveOutDate: { $gte: windowStart } }],
    })
      .select('moveInDate moveOutDate')
      .explain('executionStats')) as unknown as {
      executionStats?: {
        nReturned?: number;
        totalDocsExamined?: number;
      };
    };

    expect(explain.executionStats?.nReturned).toBe(recentCount);
    expect(explain.executionStats?.totalDocsExamined).toBeLessThan(historicalCount);

    // Measure before-and-after average execution time across 10 iterations
    const iterations = 10;
    const legacyStart = performance.now();
    for (let i = 0; i < iterations; i++) {
      await legacyCompute();
    }
    const legacyAvgMs = (performance.now() - legacyStart) / iterations;

    const optimizedStart = performance.now();
    for (let i = 0; i < iterations; i++) {
      await computeOccupancyHistory(months, 50);
    }
    const optimizedAvgMs = (performance.now() - optimizedStart) / iterations;

    console.info(
      `[occupancy-history benchmark] docs=${historicalCount + recentCount} returned=${explain.executionStats?.nReturned} examined=${explain.executionStats?.totalDocsExamined} legacyAvgMs=${legacyAvgMs.toFixed(2)} optimizedAvgMs=${optimizedAvgMs.toFixed(2)} speedup=${(legacyAvgMs / optimizedAvgMs).toFixed(2)}x`,
    );

    expect(optimizedAvgMs).toBeLessThan(legacyAvgMs);
  });
});

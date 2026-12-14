import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import mongoose, { Query, Types } from 'mongoose';
import { AuditLog } from '../models/auditLog.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Complaint } from '../models/complaint.js';
import { User } from '../models/user.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import auditRoutes from '../routes/audit.js';
import exportsRoutes from '../routes/exports.js';

interface ExplainStageInfo {
  stages: string[];
  indexNames: string[];
  totalDocsExamined: number;
  nReturned: number;
}

function collectPlanNodes(node: unknown, stages: string[], indexNames: string[]): void {
  if (!node || typeof node !== 'object') return;
  const record = node as Record<string, unknown>;
  if (typeof record.stage === 'string') {
    stages.push(record.stage);
    if (record.stage === 'IXSCAN' && typeof record.indexName === 'string') {
      indexNames.push(record.indexName);
    }
  }
  if (record.queryPlan) collectPlanNodes(record.queryPlan, stages, indexNames);
  if (record.inputStage) collectPlanNodes(record.inputStage, stages, indexNames);
  if (Array.isArray(record.inputStages)) {
    for (const child of record.inputStages) {
      collectPlanNodes(child, stages, indexNames);
    }
  }
  if (record.outerStage) collectPlanNodes(record.outerStage, stages, indexNames);
  if (record.innerStage) collectPlanNodes(record.innerStage, stages, indexNames);
}

function parseExplain(raw: unknown): ExplainStageInfo {
  const doc = raw as Record<string, unknown>;
  const stages: string[] = [];
  const indexNames: string[] = [];

  if (Array.isArray(doc.stages)) {
    // Aggregation explain: inspect the $cursor stage for collection scan / index scan / blocking sort
    const cursorStage = doc.stages.find(
      (s): s is Record<string, unknown> =>
        typeof s === 'object' && s !== null && '$cursor' in (s as Record<string, unknown>),
    );
    const cursor = cursorStage?.$cursor as Record<string, unknown> | undefined;
    const planner = cursor?.queryPlanner as Record<string, unknown> | undefined;
    const stats = cursor?.executionStats as Record<string, unknown> | undefined;
    collectPlanNodes(planner?.winningPlan, stages, indexNames);
    return {
      stages,
      indexNames,
      totalDocsExamined: Number(stats?.totalDocsExamined ?? 0),
      nReturned: Number(stats?.nReturned ?? 0),
    };
  }

  const planner = doc.queryPlanner as Record<string, unknown> | undefined;
  const stats = doc.executionStats as Record<string, unknown> | undefined;
  collectPlanNodes(planner?.winningPlan, stages, indexNames);
  return {
    stages,
    indexNames,
    totalDocsExamined: Number(stats?.totalDocsExamined ?? 0),
    nReturned: Number(stats?.nReturned ?? 0),
  };
}

function assertIndexedNoSort(explainRaw: unknown, expectedIndexName?: string): ExplainStageInfo {
  const info = parseExplain(explainRaw);
  expect(info.stages).toContain('IXSCAN');
  expect(info.stages).not.toContain('COLLSCAN');
  expect(info.stages).not.toContain('SORT');
  if (expectedIndexName) {
    expect(info.indexNames).toContain(expectedIndexName);
  }
  return info;
}

describe('Compound indexes explain("executionStats") & disk spill regression suite', () => {
  const SEED_COUNT = 120;
  const targetTenantId = new Types.ObjectId();
  const targetBillIds = [new Types.ObjectId(), new Types.ObjectId()];
  const cutoffDate = new Date('2026-10-15T00:00:00.000Z');

  beforeAll(async () => {
    await Promise.all([
      AuditLog.syncIndexes(),
      Invoice.syncIndexes(),
      Payment.syncIndexes(),
      Complaint.syncIndexes(),
    ]);
  });

  beforeEach(async () => {
    const userId = new Types.ObjectId();
    const roomId = new Types.ObjectId();
    const baseTime = new Date('2026-10-01T00:00:00.000Z').getTime();

    const actions = ['create', 'update', 'delete', 'login', 'export'] as const;
    const resources = ['invoice', 'payment', 'complaint', 'tenant', 'room'] as const;
    const auditDocs = Array.from({ length: SEED_COUNT }, (_, i) => ({
      userId,
      action: actions[i % actions.length],
      resource: resources[i % resources.length],
      resourceId: new Types.ObjectId().toHexString(),
      details: { idx: i },
      timestamp: new Date(baseTime + i * 60_000),
      createdAt: new Date(baseTime + i * 60_000),
    }));
    await AuditLog.collection.insertMany(auditDocs);

    const invoiceStatuses = ['draft', 'sent', 'paid', 'partial', 'overdue', 'cancelled'] as const;
    const months = ['2026-08', '2026-09', '2026-10', '2026-11'] as const;
    const invoiceDocs = Array.from({ length: SEED_COUNT }, (_, i) => {
      const month = months[i % months.length];
      const status = invoiceStatuses[i % invoiceStatuses.length];
      const createdAt = new Date(baseTime + i * 60_000);
      const dueDate = new Date(baseTime + (i % 30) * 86_400_000);
      return {
        invoiceNumber: `INV-202610-${String(i + 1).padStart(3, '0')}`,
        tenantId: new Types.ObjectId(),
        month,
        generatedAt: createdAt,
        lineItems: [{ description: 'Monthly Rent', amount: 8000, type: 'rent' }],
        rentAmount: 8000,
        electricityAmount: 500,
        electricityBillId: i < 4 ? targetBillIds[i % targetBillIds.length] : null,
        otherCharges: 0,
        totalAmount: 8500,
        outstandingBalance: status === 'paid' ? 0 : 8500,
        dueDate,
        status,
        archivedAt: null,
        createdAt,
        updatedAt: createdAt,
      };
    });
    const insertedInvoices = await Invoice.collection.insertMany(invoiceDocs);
    const invoiceIds = Object.values(insertedInvoices.insertedIds);

    const paymentStatuses = [
      'pending',
      'pending_verification',
      'paid',
      'rejected',
      'overdue',
      'cancelled',
    ] as const;
    const paymentDocs = Array.from({ length: SEED_COUNT }, (_, i) => {
      const month = months[i % months.length];
      const status = paymentStatuses[i % paymentStatuses.length];
      const createdAt = new Date(baseTime + i * 60_000);
      const dueDate = new Date(baseTime + (i % 30) * 86_400_000);
      return {
        tenantId: i < 12 ? targetTenantId : new Types.ObjectId(),
        invoiceId: invoiceIds[i % invoiceIds.length],
        amount: 8500,
        type: 'rent',
        method: 'upi',
        status,
        month,
        dueDate,
        paidAt: status === 'paid' ? createdAt : null,
        archivedAt: null,
        createdAt,
        updatedAt: createdAt,
      };
    });
    await Payment.collection.insertMany(paymentDocs);

    const complaintStatuses = ['open', 'in_progress', 'resolved', 'dismissed'] as const;
    const complaintCategories = ['wifi', 'water', 'geyser', 'electricity', 'noise'] as const;
    const complaintDocs = Array.from({ length: SEED_COUNT }, (_, i) => {
      const createdAt = new Date(baseTime + i * 60_000);
      return {
        tenantId: i < 12 ? targetTenantId : new Types.ObjectId(),
        roomId,
        category: complaintCategories[i % complaintCategories.length],
        title: `Complaint number ${i + 1}`,
        description: `Detailed description for complaint ${i + 1}`,
        photos: [],
        priority: 'medium',
        status: complaintStatuses[i % complaintStatuses.length],
        resolvedAt: null,
        archivedAt: i % 10 === 0 ? createdAt : null,
        archivedBy: null,
        createdAt,
        updatedAt: createdAt,
      };
    });
    await Complaint.collection.insertMany(complaintDocs);
  });

  describe('Index inventory and retention guardrails', () => {
    it('AuditLog retains all rows with zero TTL indexes and removes redundant action_1', async () => {
      const indexes = (await AuditLog.collection.indexes()) as Array<{
        name?: string;
        expireAfterSeconds?: number;
      }>;
      for (const idx of indexes) {
        expect(idx.expireAfterSeconds).toBeUndefined();
      }
      const names = indexes.map((i) => i.name);
      expect(names).toContain('timestamp_-1');
      expect(names).toContain('action_1_timestamp_-1');
      expect(names).toContain('resource_1_timestamp_-1');
      expect(names).not.toContain('action_1');
    });

    it('Invoice preserves unique indexes and removes redundant month_1 and status_1', async () => {
      const indexes = (await Invoice.collection.indexes()) as Array<{
        name?: string;
        unique?: boolean;
      }>;
      const byName = new Map(indexes.map((i) => [i.name, i]));
      expect(byName.get('invoiceNumber_1')?.unique).toBe(true);
      expect(byName.get('tenantId_1_month_1')?.unique).toBe(true);
      expect(byName.has('createdAt_-1')).toBe(true);
      expect(byName.has('status_1_dueDate_1')).toBe(true);
      expect(byName.has('month_1_status_1_createdAt_-1')).toBe(true);
      expect(byName.has('electricityBillId_1')).toBe(true);
      expect(byName.has('month_1')).toBe(false);
      expect(byName.has('status_1')).toBe(false);
    });

    it('Payment preserves partial/sparse unique indexes and removes redundant single-field indexes', async () => {
      const indexes = (await Payment.collection.indexes()) as Array<{
        name?: string;
        unique?: boolean;
        sparse?: boolean;
        partialFilterExpression?: Record<string, unknown>;
      }>;
      const byName = new Map(indexes.map((i) => [i.name, i]));
      expect(byName.get('utrNumber_active_unique')?.unique).toBe(true);
      expect(byName.get('utrNumber_active_unique')?.partialFilterExpression).toBeDefined();
      expect(byName.get('idempotencyKey_1')?.unique).toBe(true);
      expect(byName.get('idempotencyKey_1')?.sparse).toBe(true);
      expect(byName.has('createdAt_-1')).toBe(true);
      expect(byName.has('status_1_dueDate_1')).toBe(true);
      expect(byName.has('month_1_status_1_createdAt_-1')).toBe(true);
      expect(byName.has('tenantId_1_createdAt_-1')).toBe(true);
      expect(byName.has('month_1')).toBe(false);
      expect(byName.has('status_1')).toBe(false);
      expect(byName.has('tenantId_1')).toBe(false);
    });

    it('Complaint adds archivedAt compound indexes and removes redundant tenantId_1', async () => {
      const indexes = (await Complaint.collection.indexes()) as Array<{ name?: string }>;
      const names = indexes.map((i) => i.name);
      expect(names).toContain('archivedAt_1_createdAt_-1');
      expect(names).toContain('archivedAt_1_status_1_createdAt_-1');
      expect(names).toContain('archivedAt_1_category_1');
      expect(names).toContain('tenantId_1_archivedAt_1_createdAt_-1');
      expect(names).not.toContain('tenantId_1');
    });
  });

  describe('AuditLog explain("executionStats")', () => {
    it('GET /audit-logs default sort uses timestamp_-1 with bounded scan', async () => {
      const explain = await AuditLog.find({})
        .sort({ timestamp: -1 })
        .skip(0)
        .limit(20)
        .allowDiskUse(true)
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'timestamp_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(20);
    });

    it('GET /audit-logs?action=update uses action_1_timestamp_-1', async () => {
      const explain = await AuditLog.find({ action: 'update' })
        .sort({ timestamp: -1 })
        .limit(20)
        .allowDiskUse(true)
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'action_1_timestamp_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(20);
    });

    it('GET /audit-logs?resource=invoice uses resource_1_timestamp_-1', async () => {
      const explain = await AuditLog.find({ resource: 'invoice' })
        .sort({ timestamp: -1 })
        .limit(20)
        .allowDiskUse(true)
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'resource_1_timestamp_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(20);
    });

    it('CSV export audit-logs uses timestamp_-1 with no blocking SORT', async () => {
      const explain = await AuditLog.find({})
        .sort({ timestamp: -1 })
        .limit(50_000)
        .allowDiskUse(true)
        .explain('executionStats');
      assertIndexedNoSort(explain, 'timestamp_-1');
    });
  });

  describe('Invoice explain("executionStats")', () => {
    it('GET /invoices default sort uses createdAt_-1 with bounded scan', async () => {
      const explain = await Invoice.find({})
        .sort({ createdAt: -1 })
        .skip(0)
        .limit(20)
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'createdAt_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(20);
    });

    it('GET /invoices?month=2026-10&status=sent uses month_1_status_1_createdAt_-1', async () => {
      const explain = await Invoice.find({ month: '2026-10', status: 'sent' })
        .sort({ createdAt: -1 })
        .limit(20)
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'month_1_status_1_createdAt_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(20);
    });

    it('Daily overdue sweep on Invoice uses status_1_dueDate_1', async () => {
      const explain = await Invoice.find({
        status: 'sent',
        dueDate: { $lt: cutoffDate },
      }).explain('executionStats');
      const info = assertIndexedNoSort(explain, 'status_1_dueDate_1');
      expect(info.totalDocsExamined).toBeLessThan(SEED_COUNT);
    });

    it('Monthly overdue sweep on Invoice uses IXSCAN without COLLSCAN or SORT', async () => {
      const explain = await Invoice.find({
        status: 'sent',
        dueDate: { $lt: cutoffDate },
        month: '2026-10',
      }).explain('executionStats');
      const info = assertIndexedNoSort(explain);
      expect(info.totalDocsExamined).toBeLessThan(SEED_COUNT);
    });

    it('GET /electricity?include=linkedInvoices uses electricityBillId_1', async () => {
      const explain = await Invoice.find({
        electricityBillId: { $in: targetBillIds },
      }).explain('executionStats');
      const info = assertIndexedNoSort(explain, 'electricityBillId_1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(4);
    });

    it('CSV export invoices uses createdAt_-1 with no blocking SORT', async () => {
      const explain = await Invoice.find({})
        .sort({ createdAt: -1 })
        .limit(50_000)
        .allowDiskUse(true)
        .explain('executionStats');
      assertIndexedNoSort(explain, 'createdAt_-1');
    });
  });

  describe('Payment explain("executionStats")', () => {
    it('GET /payments default sort uses createdAt_-1 with bounded scan', async () => {
      const explain = await Payment.find({})
        .sort({ createdAt: -1 })
        .skip(0)
        .limit(20)
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'createdAt_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(20);
    });

    it('GET /payments?month=2026-10&status=paid uses month_1_status_1_createdAt_-1', async () => {
      const explain = await Payment.find({ month: '2026-10', status: 'paid' })
        .sort({ createdAt: -1 })
        .limit(20)
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'month_1_status_1_createdAt_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(20);
    });

    it('GET /payments/my uses tenantId_1_createdAt_-1 with no blocking SORT', async () => {
      const explain = await Payment.find({
        tenantId: targetTenantId,
        status: { $ne: 'pending' },
      })
        .sort({ createdAt: -1 })
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'tenantId_1_createdAt_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(12);
    });

    it('Daily overdue sweep on Payment uses status_1_dueDate_1', async () => {
      const explain = await Payment.find({
        status: 'pending',
        dueDate: { $lt: cutoffDate },
      }).explain('executionStats');
      const info = assertIndexedNoSort(explain, 'status_1_dueDate_1');
      expect(info.totalDocsExamined).toBeLessThan(SEED_COUNT);
    });

    it('Monthly overdue sweep on Payment uses IXSCAN without COLLSCAN or SORT', async () => {
      const explain = await Payment.find({
        status: 'pending',
        dueDate: { $lt: cutoffDate },
        month: '2026-10',
      }).explain('executionStats');
      const info = assertIndexedNoSort(explain);
      expect(info.totalDocsExamined).toBeLessThan(SEED_COUNT);
    });

    it('CSV export payments uses createdAt_-1 with no blocking SORT', async () => {
      const explain = await Payment.find({})
        .sort({ createdAt: -1 })
        .limit(50_000)
        .allowDiskUse(true)
        .explain('executionStats');
      assertIndexedNoSort(explain, 'createdAt_-1');
    });
  });

  describe('Complaint explain("executionStats")', () => {
    it('GET /complaints default sort uses archivedAt_1_createdAt_-1 with bounded scan', async () => {
      const explain = await Complaint.find({ archivedAt: null })
        .sort({ createdAt: -1 })
        .skip(0)
        .limit(20)
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'archivedAt_1_createdAt_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(20);
    });

    it('GET /complaints?status=open uses archivedAt_1_status_1_createdAt_-1', async () => {
      const explain = await Complaint.find({ archivedAt: null, status: 'open' })
        .sort({ createdAt: -1 })
        .skip(0)
        .limit(20)
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'archivedAt_1_status_1_createdAt_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(20);
    });

    it('GET /complaints/my uses tenantId_1_archivedAt_1_createdAt_-1', async () => {
      const explain = await Complaint.find({
        tenantId: targetTenantId,
        archivedAt: null,
      })
        .sort({ createdAt: -1 })
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'tenantId_1_archivedAt_1_createdAt_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(12);
    });

    it('GET /complaints?category=wifi uses archivedAt_1_category_1', async () => {
      const explain = await Complaint.find({ archivedAt: null, category: 'wifi' }).explain(
        'executionStats',
      );
      const info = assertIndexedNoSort(explain, 'archivedAt_1_category_1');
      expect(info.totalDocsExamined).toBeLessThan(SEED_COUNT);
    });

    it('GET /complaints/stats status aggregation uses IXSCAN without COLLSCAN or SORT', async () => {
      const explain = await Complaint.aggregate([
        { $match: { archivedAt: null } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]).explain('executionStats');
      assertIndexedNoSort(explain);
    });

    it('GET /complaints/stats & /dashboard/stats category aggregation uses IXSCAN without COLLSCAN or SORT', async () => {
      const explain = await Complaint.aggregate([
        { $match: { archivedAt: null } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]).explain('executionStats');
      assertIndexedNoSort(explain);
    });

    it('GET /dashboard/stats recent complaints uses archivedAt_1_createdAt_-1 with bounded scan', async () => {
      const explain = await Complaint.find({ archivedAt: null })
        .sort({ createdAt: -1 })
        .limit(5)
        .explain('executionStats');
      const info = assertIndexedNoSort(explain, 'archivedAt_1_createdAt_-1');
      expect(info.totalDocsExamined).toBeLessThanOrEqual(5);
    });

    it('CSV export complaints uses archivedAt_1_createdAt_-1 with no blocking SORT', async () => {
      const explain = await Complaint.find({ archivedAt: null })
        .sort({ createdAt: -1 })
        .limit(50_000)
        .allowDiskUse(true)
        .explain('executionStats');
      assertIndexedNoSort(explain, 'archivedAt_1_createdAt_-1');
    });
  });

  describe('Disk spill (.allowDiskUse(true)) wiring on routes', () => {
    it('GET /audit-logs and GET /exports/audit-logs invoke allowDiskUse(true)', async () => {
      const admin = await new User({
        name: 'Index Test Admin',
        email: `index-admin-${Date.now()}@test.com`,
        phone: `+9198${String(Math.floor(10000000 + Math.random() * 89999999))}`,
        passwordHash: 'hashed-password',
        role: 'admin',
        status: 'active',
      }).save();
      const token = await signAccessToken({
        sub: String(admin._id),
        role: 'admin',
        email: admin.email,
      });

      const app = new Hono();
      app.onError(globalErrorHandler);
      const api = new Hono().basePath('/api/v1');
      api.route('/audit-logs', auditRoutes);
      api.route('/exports', exportsRoutes);
      app.route('/', api);

      const allowDiskUseSpy = vi.spyOn(Query.prototype, 'allowDiskUse');
      try {
        const auditRes = await app.request('/api/v1/audit-logs?limit=10', {
          headers: { Authorization: `Bearer ${token}` },
        });
        expect(auditRes.status).toBe(200);
        expect(allowDiskUseSpy).toHaveBeenCalledWith(true);

        allowDiskUseSpy.mockClear();

        const exportRes = await app.request('/api/v1/exports/audit-logs', {
          headers: { Authorization: `Bearer ${token}` },
        });
        expect(exportRes.status).toBe(200);
        const csvText = await exportRes.text();
        expect(csvText.length).toBeGreaterThan(0);
        expect(allowDiskUseSpy).toHaveBeenCalledWith(true);
      } finally {
        allowDiskUseSpy.mockRestore();
      }
    });
  });

  // Sanity guard: ensure Mongoose connection stays healthy after all explain calls
  it('maintains active mongoose connection', () => {
    expect(mongoose.connection.readyState).toBe(1);
  });
});

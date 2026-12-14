/**
 * Before-and-after benchmark comparing baseline (pre-fix) indexes vs.
 * targeted ESR compound indexes on seeded collections of 2,000+ rows per model
 * using mongodb-memory-server.
 *
 * Run from apps/api:
 *   MONGODB_URI=mongodb://127.0.0.1:27017/bench \
 *   JWT_ACCESS_SECRET=benchmark-access-secret-minimum-32-chars \
 *   JWT_REFRESH_SECRET=benchmark-refresh-secret-minimum-32-chars \
 *   npx tsx src/__tests__/compound-indexes-benchmark.ts
 */
import { performance } from 'node:perf_hooks';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AuditLog } from '../models/auditLog.js';
import { Invoice } from '../models/invoice.js';
import { Payment } from '../models/payment.js';
import { Complaint } from '../models/complaint.js';

const ROWS_PER_MODEL = 2_000;

interface QueryCase {
  label: string;
  run: () => Promise<unknown>;
}

interface BenchmarkResult {
  stage: string;
  totalDocsExamined: number;
  nReturned: number;
  durationMs: number;
}

function collectStages(node: unknown, out: string[]): void {
  if (!node || typeof node !== 'object') return;
  const rec = node as Record<string, unknown>;
  if (typeof rec.stage === 'string') out.push(rec.stage);
  if (rec.queryPlan) collectStages(rec.queryPlan, out);
  if (rec.inputStage) collectStages(rec.inputStage, out);
  if (Array.isArray(rec.inputStages)) {
    for (const child of rec.inputStages) collectStages(child, out);
  }
}

function summarizeExplain(raw: unknown, durationMs: number): BenchmarkResult {
  const doc = raw as Record<string, unknown>;
  const stages: string[] = [];

  if (Array.isArray(doc.stages)) {
    const cursorStage = doc.stages.find(
      (s): s is Record<string, unknown> =>
        typeof s === 'object' && s !== null && '$cursor' in (s as Record<string, unknown>),
    );
    const cursor = cursorStage?.$cursor as Record<string, unknown> | undefined;
    const planner = cursor?.queryPlanner as Record<string, unknown> | undefined;
    const stats = cursor?.executionStats as Record<string, unknown> | undefined;
    collectStages(planner?.winningPlan, stages);
    return {
      stage: stages.join(' <- '),
      totalDocsExamined: Number(stats?.totalDocsExamined ?? 0),
      nReturned: Number(stats?.nReturned ?? 0),
      durationMs,
    };
  }

  const planner = doc.queryPlanner as Record<string, unknown> | undefined;
  const stats = doc.executionStats as Record<string, unknown> | undefined;
  collectStages(planner?.winningPlan, stages);
  return {
    stage: stages.join(' <- '),
    totalDocsExamined: Number(stats?.totalDocsExamined ?? 0),
    nReturned: Number(stats?.nReturned ?? 0),
    durationMs,
  };
}

async function applyBaselineIndexes(): Promise<void> {
  await Promise.all([
    AuditLog.collection.dropIndexes(),
    Invoice.collection.dropIndexes(),
    Payment.collection.dropIndexes(),
    Complaint.collection.dropIndexes(),
  ]);

  // Baseline AuditLog indexes
  await AuditLog.collection.createIndex({ userId: 1, timestamp: -1 });
  await AuditLog.collection.createIndex({ resource: 1, resourceId: 1 });
  await AuditLog.collection.createIndex({ action: 1 });

  // Baseline Invoice indexes
  await Invoice.collection.createIndex({ invoiceNumber: 1 }, { unique: true });
  await Invoice.collection.createIndex({ tenantId: 1 });
  await Invoice.collection.createIndex({ month: 1 });
  await Invoice.collection.createIndex({ status: 1 });
  await Invoice.collection.createIndex({ tenantId: 1, month: 1 }, { unique: true });

  // Baseline Payment indexes
  await Payment.collection.createIndex({ tenantId: 1 });
  await Payment.collection.createIndex({ invoiceId: 1 });
  await Payment.collection.createIndex({ month: 1 });
  await Payment.collection.createIndex({ status: 1 });
  await Payment.collection.createIndex({ dueDate: 1 });
  await Payment.collection.createIndex({ tenantId: 1, month: 1 });

  // Baseline Complaint indexes
  await Complaint.collection.createIndex({ tenantId: 1 });
  await Complaint.collection.createIndex({ roomId: 1 });
  await Complaint.collection.createIndex({ status: 1 });
  await Complaint.collection.createIndex({ category: 1 });
  await Complaint.collection.createIndex({ priority: 1 });
  await Complaint.collection.createIndex({ status: 1, priority: 1 });
}

async function main(): Promise<void> {
  const server = await MongoMemoryServer.create({
    instance: { launchTimeout: 90_000 },
  });

  try {
    await mongoose.connect(server.getUri(), { maxPoolSize: 5 });

    const userId = new Types.ObjectId();
    const roomId = new Types.ObjectId();
    const targetTenantId = new Types.ObjectId();
    const targetBillIds = [new Types.ObjectId(), new Types.ObjectId()];
    const cutoffDate = new Date('2026-10-15T00:00:00.000Z');
    const baseTime = new Date('2026-10-01T00:00:00.000Z').getTime();

    const actions = ['create', 'update', 'delete', 'login', 'export'] as const;
    const resources = ['invoice', 'payment', 'complaint', 'tenant', 'room'] as const;
    await AuditLog.collection.insertMany(
      Array.from({ length: ROWS_PER_MODEL }, (_, i) => ({
        userId,
        action: actions[i % actions.length],
        resource: resources[i % resources.length],
        resourceId: new Types.ObjectId().toHexString(),
        details: { idx: i },
        timestamp: new Date(baseTime + i * 60_000),
        createdAt: new Date(baseTime + i * 60_000),
      })),
    );

    const invoiceStatuses = ['draft', 'sent', 'paid', 'partial', 'overdue', 'cancelled'] as const;
    const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'] as const;
    const insertedInvoices = await Invoice.collection.insertMany(
      Array.from({ length: ROWS_PER_MODEL }, (_, i) => {
        const createdAt = new Date(baseTime + i * 60_000);
        const dueDate = new Date(baseTime + (i % 45) * 86_400_000);
        return {
          invoiceNumber: `INV-202610-${String(i + 1).padStart(4, '0')}`,
          tenantId: new Types.ObjectId(),
          month: months[i % months.length],
          generatedAt: createdAt,
          lineItems: [{ description: 'Rent', amount: 8000, type: 'rent' }],
          rentAmount: 8000,
          electricityAmount: 400,
          electricityBillId: i < 6 ? targetBillIds[i % targetBillIds.length] : null,
          otherCharges: 0,
          totalAmount: 8400,
          outstandingBalance: 8400,
          dueDate,
          status: invoiceStatuses[i % invoiceStatuses.length],
          archivedAt: null,
          createdAt,
          updatedAt: createdAt,
        };
      }),
    );
    const invoiceIds = Object.values(insertedInvoices.insertedIds);

    const paymentStatuses = [
      'pending',
      'pending_verification',
      'paid',
      'rejected',
      'overdue',
      'cancelled',
    ] as const;
    await Payment.collection.insertMany(
      Array.from({ length: ROWS_PER_MODEL }, (_, i) => {
        const createdAt = new Date(baseTime + i * 60_000);
        const dueDate = new Date(baseTime + (i % 45) * 86_400_000);
        return {
          tenantId: i < 15 ? targetTenantId : new Types.ObjectId(),
          invoiceId: invoiceIds[i % invoiceIds.length],
          amount: 8400,
          type: 'rent',
          method: 'upi',
          status: paymentStatuses[i % paymentStatuses.length],
          month: months[i % months.length],
          dueDate,
          paidAt: null,
          archivedAt: null,
          createdAt,
          updatedAt: createdAt,
        };
      }),
    );

    const complaintStatuses = ['open', 'in_progress', 'resolved', 'dismissed'] as const;
    const complaintCategories = ['wifi', 'water', 'geyser', 'electricity', 'noise'] as const;
    await Complaint.collection.insertMany(
      Array.from({ length: ROWS_PER_MODEL }, (_, i) => {
        const createdAt = new Date(baseTime + i * 60_000);
        return {
          tenantId: i < 15 ? targetTenantId : new Types.ObjectId(),
          roomId,
          category: complaintCategories[i % complaintCategories.length],
          title: `Complaint ${i + 1}`,
          description: `Description for complaint ${i + 1}`,
          photos: [],
          priority: 'medium',
          status: complaintStatuses[i % complaintStatuses.length],
          resolvedAt: null,
          archivedAt: i % 10 === 0 ? createdAt : null,
          archivedBy: null,
          createdAt,
          updatedAt: createdAt,
        };
      }),
    );

    const cases: QueryCase[] = [
      {
        label: 'GET /audit-logs (default)',
        run: () =>
          AuditLog.find({})
            .sort({ timestamp: -1 })
            .limit(20)
            .allowDiskUse(true)
            .explain('executionStats'),
      },
      {
        label: 'GET /audit-logs?action=update',
        run: () =>
          AuditLog.find({ action: 'update' })
            .sort({ timestamp: -1 })
            .limit(20)
            .allowDiskUse(true)
            .explain('executionStats'),
      },
      {
        label: 'GET /audit-logs?resource=invoice',
        run: () =>
          AuditLog.find({ resource: 'invoice' })
            .sort({ timestamp: -1 })
            .limit(20)
            .allowDiskUse(true)
            .explain('executionStats'),
      },
      {
        label: 'GET /invoices (default)',
        run: () => Invoice.find({}).sort({ createdAt: -1 }).limit(20).explain('executionStats'),
      },
      {
        label: 'GET /invoices?month&status',
        run: () =>
          Invoice.find({ month: '2026-10', status: 'sent' })
            .sort({ createdAt: -1 })
            .limit(20)
            .explain('executionStats'),
      },
      {
        label: 'Scheduler Invoice overdue',
        run: () =>
          Invoice.find({ status: 'sent', dueDate: { $lt: cutoffDate } }).explain('executionStats'),
      },
      {
        label: 'GET /electricity linkedInvoices',
        run: () =>
          Invoice.find({ electricityBillId: { $in: targetBillIds } }).explain('executionStats'),
      },
      {
        label: 'GET /payments (default)',
        run: () => Payment.find({}).sort({ createdAt: -1 }).limit(20).explain('executionStats'),
      },
      {
        label: 'GET /payments/my',
        run: () =>
          Payment.find({ tenantId: targetTenantId, status: { $ne: 'pending' } })
            .sort({ createdAt: -1 })
            .explain('executionStats'),
      },
      {
        label: 'Scheduler Payment overdue',
        run: () =>
          Payment.find({ status: 'pending', dueDate: { $lt: cutoffDate } }).explain(
            'executionStats',
          ),
      },
      {
        label: 'GET /complaints (default)',
        run: () =>
          Complaint.find({ archivedAt: null })
            .sort({ createdAt: -1 })
            .limit(20)
            .explain('executionStats'),
      },
      {
        label: 'GET /complaints?status=open',
        run: () =>
          Complaint.find({ archivedAt: null, status: 'open' })
            .sort({ createdAt: -1 })
            .limit(20)
            .explain('executionStats'),
      },
      {
        label: 'GET /complaints/my',
        run: () =>
          Complaint.find({ tenantId: targetTenantId, archivedAt: null })
            .sort({ createdAt: -1 })
            .explain('executionStats'),
      },
      {
        label: 'GET /complaints/stats (category)',
        run: () =>
          Complaint.aggregate([
            { $match: { archivedAt: null } },
            { $group: { _id: '$category', count: { $sum: 1 } } },
          ]).explain('executionStats'),
      },
      {
        label: 'GET /dashboard/stats (recent)',
        run: () =>
          Complaint.find({ archivedAt: null })
            .sort({ createdAt: -1 })
            .limit(5)
            .explain('executionStats'),
      },
    ];

    // 1. Baseline run
    await applyBaselineIndexes();
    const baseline = new Map<string, BenchmarkResult>();
    for (const c of cases) {
      const t0 = performance.now();
      const raw = await c.run();
      baseline.set(c.label, summarizeExplain(raw, performance.now() - t0));
    }

    // 2. Post-fix run (sync current schema indexes)
    await Promise.all([
      AuditLog.syncIndexes(),
      Invoice.syncIndexes(),
      Payment.syncIndexes(),
      Complaint.syncIndexes(),
    ]);
    const postFix = new Map<string, BenchmarkResult>();
    for (const c of cases) {
      const t0 = performance.now();
      const raw = await c.run();
      postFix.set(c.label, summarizeExplain(raw, performance.now() - t0));
    }

    console.log(
      `\nBenchmark (${ROWS_PER_MODEL.toLocaleString()} rows per model: AuditLog, Invoice, Payment, Complaint)\n`,
    );
    console.log(
      '| Query | Baseline Docs | Post-Fix Docs | Baseline ms | Post-Fix ms | Baseline Plan | Post-Fix Plan |',
    );
    console.log('| --- | ---: | ---: | ---: | ---: | --- | --- |');
    for (const c of cases) {
      const b = baseline.get(c.label)!;
      const p = postFix.get(c.label)!;
      console.log(
        `| ${c.label} | ${b.totalDocsExamined} | ${p.totalDocsExamined} | ${b.durationMs.toFixed(2)} | ${p.durationMs.toFixed(2)} | ${b.stage} | ${p.stage} |`,
      );
    }
  } finally {
    await mongoose.disconnect();
    await server.stop();
  }
}

void main();

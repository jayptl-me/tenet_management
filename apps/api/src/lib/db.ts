/**
 * MongoDB connection manager — single shared connection.
 *
 * Architecture: ONE mongoose instance per process.
 * All route handlers, models, and services share this single connection pool.
 * No request opens its own connection. This is the production-grade pattern.
 *
 * Atlas free tier (M0) optimal pool size: 5–10 connections.
 */
import mongoose from 'mongoose';
import logger from './logger.js';
import { env } from './env.js';

let isConnected = false;

async function removeAuditLogTtlIndex(): Promise<void> {
  try {
    const { AuditLog } = await import('../models/auditLog.js');
    const indexes = (await AuditLog.collection.indexes()) as Array<{
      name?: string;
      expireAfterSeconds?: number;
    }>;
    for (const index of indexes) {
      if (index.expireAfterSeconds !== undefined && index.name) {
        await AuditLog.collection.dropIndex(index.name);
        logger.warn(
          { index: index.name },
          'Dropped audit-log TTL index; audit history is retained',
        );
      }
    }
  } catch (err) {
    logger.error({ err }, 'Failed to remove audit-log TTL index');
  }
}

interface ArchiveUniqueIndexSpec {
  modelPath: string;
  modelExport: string;
  key: Record<string, 1>;
  name: string;
}

const ARCHIVE_UNIQUE_INDEXES: ArchiveUniqueIndexSpec[] = [
  {
    modelPath: '../models/serviceStatus.js',
    modelExport: 'ServiceStatus',
    key: { floorId: 1, serviceType: 1 },
    name: 'active_floor_service_type_unique',
  },
  {
    modelPath: '../models/washingMachine.js',
    modelExport: 'WashingMachine',
    key: { floorId: 1, machineNumber: 1 },
    name: 'active_floor_machine_number_unique',
  },
  {
    modelPath: '../models/mealFeedback.js',
    modelExport: 'MealFeedback',
    key: { tenantId: 1, date: 1, mealType: 1 },
    name: 'active_tenant_meal_feedback_unique',
  },
  {
    modelPath: '../models/laundrySlot.js',
    modelExport: 'LaundrySlot',
    key: { tenantId: 1, slotDate: 1, slotTime: 1 },
    name: 'active_tenant_laundry_slot_unique',
  },
  {
    modelPath: '../models/dailyMenu.js',
    modelExport: 'DailyMenu',
    key: { date: 1 },
    name: 'active_daily_menu_date_unique',
  },
  {
    modelPath: '../models/floor.js',
    modelExport: 'Floor',
    key: { floorNumber: 1 },
    name: 'active_floor_number_unique',
  },
  {
    modelPath: '../models/floor.js',
    modelExport: 'Floor',
    key: { label: 1 },
    name: 'active_floor_label_unique',
  },
  {
    modelPath: '../models/invoice.js',
    modelExport: 'Invoice',
    key: { tenantId: 1, month: 1 },
    name: 'active_tenant_month_invoice_unique',
  },
];

function sameIndexKey(left: Record<string, unknown> = {}, right: Record<string, 1>): boolean {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return leftKeys.length === rightKeys.length && rightKeys.every((key) => left[key] === right[key]);
}

/**
 * Replaces pre-archive unique indexes with active-record partial indexes.
 * An archived row must keep its history without blocking the operational key
 * from being reused; equality-null partial filters include older rows where
 * archivedAt is absent as well as new rows where it is explicitly null.
 */
async function ensureArchiveAwareUniqueIndexes(): Promise<void> {
  for (const spec of ARCHIVE_UNIQUE_INDEXES) {
    try {
      const mod = (await import(spec.modelPath)) as Record<string, unknown>;
      const model = mod[spec.modelExport] as
        { collection: typeof mongoose.Collection.prototype } | undefined;
      if (!model) throw new Error(`Missing model export ${spec.modelExport}`);
      const collection = model.collection;
      const indexes = (await collection.indexes()) as Array<{
        name?: string;
        key?: Record<string, unknown>;
        unique?: boolean;
        partialFilterExpression?: Record<string, unknown>;
      }>;
      for (const index of indexes) {
        if (!index.name || !index.unique || !sameIndexKey(index.key, spec.key)) continue;
        if (index.name !== spec.name || !index.partialFilterExpression) {
          await collection.dropIndex(index.name);
          logger.warn(
            { index: index.name, replacement: spec.name },
            'Replaced legacy unique index',
          );
        }
      }
      await collection.createIndex(spec.key, {
        unique: true,
        name: spec.name,
        partialFilterExpression: { archivedAt: null },
      });
    } catch (err) {
      logger.error({ err, index: spec.name }, 'Failed to ensure archive-aware unique index');
    }
  }
}

export function isDatabaseConnected(): boolean {
  return isConnected && mongoose.connection.readyState === 1;
}

async function ensurePaymentUtrIndex(): Promise<void> {
  try {
    const { Payment } = await import('../models/payment.js');
    const collection = Payment.collection;
    const indexes = (await collection.indexes()) as Array<{
      name?: string;
      key?: Record<string, unknown>;
      partialFilterExpression?: Record<string, unknown>;
    }>;
    for (const index of indexes) {
      if (!index.name || index.key?.utrNumber !== 1) continue;
      if (index.name !== 'utrNumber_active_unique') {
        await collection.dropIndex(index.name);
        logger.warn({ index: index.name }, 'Replaced legacy UTR unique index');
      }
    }
    await collection.createIndex(
      { utrNumber: 1 },
      {
        unique: true,
        name: 'utrNumber_active_unique',
        partialFilterExpression: {
          utrNumber: { $type: 'string' },
          status: { $in: ['pending', 'pending_verification', 'paid', 'overdue'] },
        },
      },
    );
  } catch (err) {
    logger.error({ err }, 'Failed to ensure active-payment UTR index');
  }
}

export async function connectDatabase(): Promise<void> {
  if (isDatabaseConnected()) {
    logger.info('Database already connected');
    return;
  }

  const MAX_RETRIES = 3;
  const RETRY_DELAY_MS = 3000;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      // Single connection — all models/routes share this pool
      await mongoose.connect(env.MONGODB_URI, {
        // Atlas free tier optimal pool: small footprint
        maxPoolSize: 10,
        minPoolSize: 2,
        serverSelectionTimeoutMS: 10000,
        // Retry once on transient write errors
        retryWrites: true,
        // Use majority write concern for data safety
        w: 'majority',
      });

      mongoose.connection.on('connected', () => {
        isConnected = true;
        logger.info('MongoDB connected');
      });

      mongoose.connection.on('disconnected', () => {
        isConnected = false;
        logger.warn('MongoDB disconnected');
      });

      mongoose.connection.on('error', (err) => {
        isConnected = false;
        logger.error({ err }, 'MongoDB connection error');
      });

      isConnected = true;
      await removeAuditLogTtlIndex();
      await ensurePaymentUtrIndex();
      await ensureArchiveAwareUniqueIndexes();
      logger.info({ attempt, poolSize: 10 }, 'MongoDB connected successfully');
      return;
    } catch (error) {
      logger.error({ err: error, attempt }, `MongoDB connection attempt ${attempt} failed`);
      if (attempt < MAX_RETRIES) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
  }

  if (process.env.NODE_ENV === 'development') {
    logger.warn('Remote Atlas MongoDB unavailable. Starting local MongoMemoryServer fallback...');
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const mongod = await MongoMemoryServer.create();
      const uri = mongod.getUri();
      await mongoose.connect(uri);
      isConnected = true;
      await removeAuditLogTtlIndex();
      await ensurePaymentUtrIndex();
      await ensureArchiveAwareUniqueIndexes();
      logger.info({ uri }, 'Local MongoMemoryServer connected successfully');

      // Auto-seed admin user and config in memory server
      const { User } = await import('../models/user.js');
      const { AppConfig } = await import('../models/appConfig.js');

      const existingAdmin = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
      if (!existingAdmin) {
        await User.create({
          name: env.ADMIN_NAME,
          email: env.ADMIN_EMAIL,
          phone: env.ADMIN_PHONE,
          passwordHash: env.ADMIN_PASSWORD,
          role: 'admin',
        });
      }

      const existingConfig = await AppConfig.findOne();
      if (!existingConfig) {
        await AppConfig.create({
          pgName: 'Sunrise PG',
          tagline: 'Your home, your space.',
          address: {
            line1: '42 MG Road',
            city: 'Bangalore',
            state: 'Karnataka',
            pincode: '560001',
          },
          phone: '+919876543210',
          email: 'hello@sunrisepg.in',
        });
      }

      return;
    } catch (memErr: unknown) {
      logger.error({ err: memErr }, 'MongoMemoryServer fallback failed');
    }
  }

  throw new Error('Failed to connect to MongoDB after 3 attempts — check MONGODB_URI and network');
}

export async function disconnectDatabase(): Promise<void> {
  if (!isConnected) return;
  await mongoose.disconnect();
  isConnected = false;
  logger.info('MongoDB disconnected');
}

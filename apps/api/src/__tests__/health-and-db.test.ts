import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { createHealthHandler, healthHandler } from '../index.js';
import {
  connectDatabase,
  disconnectDatabase,
  ensureArchiveAwareUniqueIndexes,
  ensurePaymentUtrIndex,
  isDatabaseConnected,
  removeAuditLogTtlIndex,
} from '../lib/db.js';
import { AuditLog } from '../models/auditLog.js';
import { Payment } from '../models/payment.js';
import { Floor } from '../models/floor.js';

describe('Health handler (/api/v1/health)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 200 ok with connected status and safe bunVersion in Node workers when DB is connected', async () => {
    const app = new Hono();
    app.get(
      '/api/v1/health',
      createHealthHandler(() => true),
    );

    const res = await app.request('/api/v1/health');
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      mongodb: string;
      timestamp: string;
      uptime: number;
      bunVersion: string;
      memory: { rss: number };
    };
    expect(body.status).toBe('ok');
    expect(body.mongodb).toBe('connected');
    expect(typeof body.timestamp).toBe('string');
    expect(typeof body.uptime).toBe('number');
    expect(typeof body.bunVersion).toBe('string');
    expect(body.bunVersion.length).toBeGreaterThan(0);
    expect(typeof body.memory.rss).toBe('number');
  });

  it('returns 503 degraded with disconnected status when DB is disconnected', async () => {
    const app = new Hono();
    app.get('/api/v1/health', healthHandler);

    // Ensure default isDatabaseConnected() returns false before connectDatabase()
    expect(isDatabaseConnected()).toBe(false);

    const res = await app.request('/api/v1/health');
    expect(res.status).toBe(503);
    const body = (await res.json()) as {
      status: string;
      mongodb: string;
      bunVersion: string;
    };
    expect(body.status).toBe('degraded');
    expect(body.mongodb).toBe('disconnected');
    expect(typeof body.bunVersion).toBe('string');
  });
});

describe('Database index migrations and connection lifecycle (lib/db.ts)', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    // Reset db.ts internal isConnected flag without disconnecting setup.ts mongoose connection
    if (isDatabaseConnected()) {
      vi.spyOn(mongoose, 'disconnect').mockResolvedValueOnce(undefined);
      await disconnectDatabase();
      vi.restoreAllMocks();
    }
  });

  it('removeAuditLogTtlIndex drops legacy TTL indexes while keeping non-TTL indexes', async () => {
    await AuditLog.createCollection().catch(() => {});
    await AuditLog.collection.createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: 86400, name: 'legacy_audit_ttl_idx' },
    );

    const beforeIndexes = await AuditLog.collection.indexes();
    expect(beforeIndexes.some((idx) => idx.name === 'legacy_audit_ttl_idx')).toBe(true);

    await removeAuditLogTtlIndex();

    const afterIndexes = await AuditLog.collection.indexes();
    expect(afterIndexes.some((idx) => idx.name === 'legacy_audit_ttl_idx')).toBe(false);
    expect(afterIndexes.some((idx) => idx.expireAfterSeconds !== undefined)).toBe(false);
    expect(afterIndexes.some((idx) => idx.name === '_id_')).toBe(true);
  });

  it('ensurePaymentUtrIndex replaces legacy UTR unique index with active-payment partial unique index', async () => {
    await Payment.createCollection().catch(() => {});
    const existing = await Payment.collection.indexes();
    for (const idx of existing) {
      if (idx.name && idx.key?.utrNumber === 1) {
        await Payment.collection.dropIndex(idx.name);
      }
    }

    await Payment.collection.createIndex(
      { utrNumber: 1 },
      { unique: true, sparse: true, name: 'utrNumber_1' },
    );

    await ensurePaymentUtrIndex();

    const afterIndexes = await Payment.collection.indexes();
    expect(afterIndexes.some((idx) => idx.name === 'utrNumber_1')).toBe(false);
    const activeUtr = afterIndexes.find((idx) => idx.name === 'utrNumber_active_unique');
    expect(activeUtr).toBeDefined();
    expect(activeUtr?.unique).toBe(true);
    expect(activeUtr?.partialFilterExpression).toEqual({
      utrNumber: { $type: 'string' },
      status: { $in: ['pending', 'pending_verification', 'paid', 'overdue'] },
    });
  });

  it('ensureArchiveAwareUniqueIndexes replaces legacy unique indexes with archivedAt: null partial unique indexes', async () => {
    await Floor.createCollection().catch(() => {});
    const existing = await Floor.collection.indexes();
    for (const idx of existing) {
      if (idx.name && idx.key?.floorNumber === 1) {
        await Floor.collection.dropIndex(idx.name);
      }
    }

    await Floor.collection.createIndex({ floorNumber: 1 }, { unique: true, name: 'floorNumber_1' });

    await ensureArchiveAwareUniqueIndexes();

    const afterIndexes = await Floor.collection.indexes();
    expect(afterIndexes.some((idx) => idx.name === 'floorNumber_1')).toBe(false);
    const partialFloor = afterIndexes.find((idx) => idx.name === 'active_floor_number_unique');
    expect(partialFloor).toBeDefined();
    expect(partialFloor?.unique).toBe(true);
    expect(partialFloor?.partialFilterExpression).toEqual({ archivedAt: null });
  });

  it('connectDatabase retries transient failures, marks DB connected, short-circuits when connected, and disconnectDatabase resets state', async () => {
    const connectSpy = vi
      .spyOn(mongoose, 'connect')
      .mockRejectedValueOnce(new Error('transient network error'))
      .mockResolvedValueOnce(mongoose);
    const disconnectSpy = vi.spyOn(mongoose, 'disconnect').mockResolvedValueOnce(undefined);
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
      cb: (...args: unknown[]) => void,
    ) => {
      cb();
      return 0 as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout);

    expect(isDatabaseConnected()).toBe(false);

    await connectDatabase();
    expect(connectSpy).toHaveBeenCalledTimes(2);
    expect(isDatabaseConnected()).toBe(true);

    // Health handler now reports 200 ok using the default isDatabaseConnected()
    const app = new Hono();
    app.get('/api/v1/health', healthHandler);
    const okRes = await app.request('/api/v1/health');
    expect(okRes.status).toBe(200);

    // Calling connectDatabase again while connected is a no-op
    await connectDatabase();
    expect(connectSpy).toHaveBeenCalledTimes(2);

    // disconnectDatabase disconnects and resets isDatabaseConnected()
    await disconnectDatabase();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(isDatabaseConnected()).toBe(false);

    // Calling disconnectDatabase while already disconnected is a no-op
    await disconnectDatabase();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);

    setTimeoutSpy.mockRestore();
  });

  it('connectDatabase throws after 3 failed attempts when not in development mode', async () => {
    const connectSpy = vi
      .spyOn(mongoose, 'connect')
      .mockRejectedValue(new Error('atlas unreachable'));
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
      cb: (...args: unknown[]) => void,
    ) => {
      cb();
      return 0 as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout);

    await expect(connectDatabase()).rejects.toThrow(
      'Failed to connect to MongoDB after 3 attempts',
    );
    expect(connectSpy).toHaveBeenCalledTimes(3);
    expect(isDatabaseConnected()).toBe(false);

    setTimeoutSpy.mockRestore();
  });
});

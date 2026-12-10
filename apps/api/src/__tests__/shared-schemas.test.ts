import { describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import {
  AUDIT_ACTIONS,
  auditActionSchema,
  attendanceCheckInSchema,
  attendanceManualCreateSchema,
  createFloorSchema,
  createTenantSchema,
  logExportSchema,
} from '@pg/types';
import { AuditLog } from '../models/auditLog.js';

describe('Shared @pg/types Zod schemas and Mongoose enum parity', () => {
  it('AuditLog model accepts reconcile and all AUDIT_ACTIONS from @pg/types', async () => {
    expect(AUDIT_ACTIONS).toContain('reconcile');
    expect(auditActionSchema.safeParse('reconcile').success).toBe(true);

    const doc = new AuditLog({
      userId: new mongoose.Types.ObjectId(),
      action: 'reconcile',
      resource: 'invoice',
      resourceId: 'inv-1',
    });
    await expect(doc.validate()).resolves.toBeUndefined();
  });

  it('AuditLog model rejects actions outside AUDIT_ACTIONS', async () => {
    const doc = new AuditLog({
      userId: new mongoose.Types.ObjectId(),
      action: 'not_a_real_action' as never,
      resource: 'invoice',
      resourceId: 'inv-1',
    });
    await expect(doc.validate()).rejects.toThrow();
  });

  it('validates pilot route request schemas from @pg/types', () => {
    expect(
      createFloorSchema.safeParse({
        floorNumber: 1,
        label: 'First Floor',
        totalRooms: 6,
      }).success,
    ).toBe(true);
    expect(
      createFloorSchema.safeParse({
        floorNumber: 1,
        label: 'First Floor',
        totalRooms: 6,
        unexpectedField: true,
      }).success,
    ).toBe(false);

    expect(
      logExportSchema.safeParse({ resource: 'tenants', recordCount: 12, format: 'csv' }).success,
    ).toBe(true);
    expect(logExportSchema.safeParse({ resource: '' }).success).toBe(false);

    expect(attendanceCheckInSchema.parse({ tenantId: 't1' })).toEqual({
      tenantId: 't1',
      method: 'app',
    });
    expect(
      attendanceManualCreateSchema.safeParse({
        tenantId: 't1',
        date: '2026-12-10',
        status: 'present',
      }).success,
    ).toBe(true);

    expect(
      createTenantSchema.safeParse({
        name: 'Asha Rao',
        email: 'asha@example.com',
        phone: '+919876543210',
        roomId: 'room1',
        bedId: 'A',
        moveInDate: '2026-12-10T00:00:00.000Z',
        monthlyRent: 8000,
      }).success,
    ).toBe(true);
  });
});

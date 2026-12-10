import { describe, expect, it } from 'bun:test';
import {
  AUDIT_ACTIONS,
  auditActionSchema,
  floorDetailStatsSchema,
  floorOverviewRowSchema,
  populatedTenantRefSchema,
} from '@pg/types';
import { ApiQueryError, parseApiPayload, shouldRetry } from './query';

describe('parseApiPayload (runtime Zod validation)', () => {
  it('returns parsed data when payload matches schema', () => {
    const payload = {
      _id: 'f1',
      label: 'First Floor',
      floorNumber: 1,
      totalRooms: 4,
      stats: {
        activeRooms: 4,
        totalBeds: 12,
        occupiedBeds: 9,
        vacantBeds: 3,
        occupancyPct: 75,
        potentialRent: 48000,
        services: { operational: 3, degraded: 0, down: 0, openComplaints: 1 },
      },
      beds: [{ bedId: 'A', isOccupied: true }],
      extraLeanField: 'ignored',
    };

    const parsed = parseApiPayload(payload, floorOverviewRowSchema, 'floors/overview');
    expect(parsed._id).toBe('f1');
    expect(parsed.stats.occupancyPct).toBe(75);
  });

  it('throws ApiQueryError with INVALID_RESPONSE on schema mismatch', () => {
    const invalid = {
      activeRooms: 'not-a-number',
    };

    expect(() => parseApiPayload(invalid, floorDetailStatsSchema, 'floors/1/rooms')).toThrow(
      ApiQueryError,
    );
    try {
      parseApiPayload(invalid, floorDetailStatsSchema, 'floors/1/rooms');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiQueryError);
      expect((err as ApiQueryError).code).toBe('INVALID_RESPONSE');
      expect(shouldRetry(0, err)).toBe(false);
    }
  });

  it('validates AUDIT_ACTIONS including reconcile and populatedTenantRefSchema', () => {
    expect(AUDIT_ACTIONS).toContain('reconcile');
    expect(auditActionSchema.parse('reconcile')).toBe('reconcile');
    const ref = parseApiPayload(
      { _id: 't1', userId: { name: 'Asha' }, roomId: { roomNumber: '101' } },
      populatedTenantRefSchema,
      'attendance',
    );
    expect(ref.userId?.name).toBe('Asha');
    expect(ref.roomId?.roomNumber).toBe('101');
  });
});

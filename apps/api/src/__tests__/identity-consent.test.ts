import { describe, expect, it } from 'vitest';
import {
  IDENTITY_CONSENT_VERSION,
  hasCurrentIdentityConsent,
  recordIdentityConsent,
  type IdentityConsentFields,
} from '../lib/identity-consent.js';

describe('identity-consent validation and versioning', () => {
  describe('hasCurrentIdentityConsent', () => {
    it('returns true only when consentGiven is true, timestamp is a Date, and version matches current', () => {
      expect(
        hasCurrentIdentityConsent({
          consentGiven: true,
          consentTimestamp: new Date('2026-12-01T10:00:00.000Z'),
          consentVersion: IDENTITY_CONSENT_VERSION,
        }),
      ).toBe(true);
    });

    it('returns false for missing, unversioned, retired, or malformed consent stamps', () => {
      expect(hasCurrentIdentityConsent(undefined)).toBe(false);
      expect(hasCurrentIdentityConsent(null)).toBe(false);
      expect(hasCurrentIdentityConsent({})).toBe(false);
      expect(
        hasCurrentIdentityConsent({
          consentGiven: false,
          consentTimestamp: new Date(),
          consentVersion: IDENTITY_CONSENT_VERSION,
        }),
      ).toBe(false);
      expect(
        hasCurrentIdentityConsent({
          consentGiven: true,
          consentVersion: IDENTITY_CONSENT_VERSION,
        }),
      ).toBe(false);
      expect(
        hasCurrentIdentityConsent({
          consentGiven: true,
          consentTimestamp: '2026-12-01T10:00:00.000Z' as unknown as Date,
          consentVersion: IDENTITY_CONSENT_VERSION,
        }),
      ).toBe(false);
      expect(
        hasCurrentIdentityConsent({
          consentGiven: true,
          consentTimestamp: new Date(),
          consentVersion: 'identity-verification-v1',
        }),
      ).toBe(false);
      expect(
        hasCurrentIdentityConsent({
          consentGiven: true,
          consentTimestamp: new Date(),
        }),
      ).toBe(false);
    });
  });

  describe('recordIdentityConsent', () => {
    it('records initial consent without creating consentHistory', () => {
      const docs: IdentityConsentFields = {};
      const now = new Date('2026-12-10T09:00:00.000Z');

      const result = recordIdentityConsent(docs, {
        recordedBy: 'user-1',
        recordedVia: 'resident',
        now,
      });

      expect(result).toEqual({
        changed: true,
        reconsented: false,
        consentTimestamp: now,
        consentVersion: IDENTITY_CONSENT_VERSION,
      });
      expect(docs.consentGiven).toBe(true);
      expect(docs.consentTimestamp).toBe(now);
      expect(docs.consentVersion).toBe(IDENTITY_CONSENT_VERSION);
      expect(docs.consentRecordedBy).toBe('user-1');
      expect(docs.consentRecordedVia).toBe('resident');
      expect(docs.consentHistory).toBeUndefined();
    });

    it('is idempotent when current version consent is already recorded', () => {
      const originalTime = new Date('2026-12-01T08:00:00.000Z');
      const docs: IdentityConsentFields = {
        consentGiven: true,
        consentTimestamp: originalTime,
        consentVersion: IDENTITY_CONSENT_VERSION,
        consentRecordedBy: 'user-1',
        consentRecordedVia: 'resident',
      };

      const result = recordIdentityConsent(docs, {
        recordedBy: 'admin-1',
        recordedVia: 'office',
        now: new Date('2026-12-12T12:00:00.000Z'),
      });

      expect(result).toEqual({
        changed: false,
        reconsented: false,
        consentTimestamp: originalTime,
        consentVersion: IDENTITY_CONSENT_VERSION,
      });
      expect(docs.consentTimestamp).toBe(originalTime);
      expect(docs.consentRecordedBy).toBe('user-1');
      expect(docs.consentRecordedVia).toBe('resident');
      expect(docs.consentHistory).toBeUndefined();
    });

    it('archives retired versioned stamps into consentHistory on version upgrade', () => {
      const v0Time = new Date('2025-01-01T00:00:00.000Z');
      const v1Time = new Date('2026-01-15T10:00:00.000Z');
      const v2Time = new Date('2026-12-12T15:30:00.000Z');

      const docs: IdentityConsentFields = {
        consentGiven: true,
        consentTimestamp: v1Time,
        consentVersion: 'identity-verification-v1',
        consentRecordedBy: 'admin-old',
        consentRecordedVia: 'office',
        consentHistory: [
          {
            version: 'identity-verification-v0',
            timestamp: v0Time,
            recordedBy: 'user-1',
            recordedVia: 'resident',
          },
        ],
      };

      const result = recordIdentityConsent(docs, {
        recordedBy: 'user-1',
        recordedVia: 'resident',
        now: v2Time,
      });

      expect(result).toEqual({
        changed: true,
        reconsented: true,
        consentTimestamp: v2Time,
        consentVersion: IDENTITY_CONSENT_VERSION,
      });
      expect(docs.consentVersion).toBe(IDENTITY_CONSENT_VERSION);
      expect(docs.consentTimestamp).toBe(v2Time);
      expect(docs.consentRecordedBy).toBe('user-1');
      expect(docs.consentRecordedVia).toBe('resident');
      expect(docs.consentHistory).toEqual([
        {
          version: 'identity-verification-v0',
          timestamp: v0Time,
          recordedBy: 'user-1',
          recordedVia: 'resident',
        },
        {
          version: 'identity-verification-v1',
          timestamp: v1Time,
          recordedBy: 'admin-old',
          recordedVia: 'office',
        },
      ]);
    });

    it('archives unversioned legacy stamps with version "unversioned"', () => {
      const legacyTime = new Date('2025-06-01T00:00:00.000Z');
      const now = new Date('2026-12-12T18:00:00.000Z');

      const docs: IdentityConsentFields = {
        consentGiven: true,
        consentTimestamp: legacyTime,
      };

      const result = recordIdentityConsent(docs, {
        recordedBy: 'office-admin',
        recordedVia: 'office',
        now,
      });

      expect(result).toEqual({
        changed: true,
        reconsented: true,
        consentTimestamp: now,
        consentVersion: IDENTITY_CONSENT_VERSION,
      });
      expect(docs.consentHistory).toEqual([
        {
          version: 'unversioned',
          timestamp: legacyTime,
          recordedBy: undefined,
          recordedVia: undefined,
        },
      ]);
    });

    it('uses current date when now is omitted', () => {
      const docs: IdentityConsentFields = {};
      const result = recordIdentityConsent(docs, {
        recordedBy: 'user-2',
        recordedVia: 'resident',
      });

      expect(result.changed).toBe(true);
      expect(result.consentTimestamp).toBeInstanceOf(Date);
      expect(docs.consentTimestamp).toBe(result.consentTimestamp);
    });
  });
});

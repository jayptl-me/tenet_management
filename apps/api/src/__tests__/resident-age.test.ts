import { describe, expect, it } from 'vitest';
import { ageInYears, residentClassForTenant, tenantIsMinor } from '../lib/resident-age.js';

describe('resident-age helpers', () => {
  describe('ageInYears', () => {
    it('returns 17 on the day before the 18th birthday', () => {
      const dob = new Date('2008-06-15T00:00:00.000Z');
      expect(ageInYears(dob, '2026-06-14')).toBe(17);
    });

    it('returns 18 on the exact 18th birthday', () => {
      const dob = new Date('2008-06-15T00:00:00.000Z');
      expect(ageInYears(dob, '2026-06-15')).toBe(18);
    });

    it('returns 18 on the day after the 18th birthday', () => {
      const dob = new Date('2008-06-15T00:00:00.000Z');
      expect(ageInYears(dob, '2026-06-16')).toBe(18);
    });

    it('handles earlier and later months within the same year', () => {
      const dob = new Date('2008-06-15T00:00:00.000Z');
      expect(ageInYears(dob, '2026-05-31')).toBe(17);
      expect(ageInYears(dob, '2026-07-01')).toBe(18);
    });

    it('handles leap-day birthdays consistently across non-leap years', () => {
      const dob = new Date('2008-02-29T00:00:00.000Z');
      expect(ageInYears(dob, '2026-02-28')).toBe(17);
      expect(ageInYears(dob, '2026-03-01')).toBe(18);
    });
  });

  describe('residentClassForTenant and tenantIsMinor', () => {
    it('treats missing verificationProfile or missing dob as unknown / not minor', () => {
      expect(residentClassForTenant({}, '2026-06-15')).toBe('unknown');
      expect(tenantIsMinor({}, '2026-06-15')).toBe(false);

      expect(residentClassForTenant({ verificationProfile: {} }, '2026-06-15')).toBe('unknown');
      expect(tenantIsMinor({ verificationProfile: {} }, '2026-06-15')).toBe(false);
    });

    it('treats invalid dob values as unknown / not minor', () => {
      const tenant = { verificationProfile: { dob: 'not-a-valid-date' } };
      expect(residentClassForTenant(tenant, '2026-06-15')).toBe('unknown');
      expect(tenantIsMinor(tenant, '2026-06-15')).toBe(false);
    });

    it('classifies a resident turning 18 across the exact birthday boundary', () => {
      const tenantWithIso = { verificationProfile: { dob: '2008-06-15' } };
      const tenantWithDate = {
        verificationProfile: { dob: new Date('2008-06-15T00:00:00.000Z') },
      };

      expect(residentClassForTenant(tenantWithIso, '2026-06-14')).toBe('minor');
      expect(tenantIsMinor(tenantWithIso, '2026-06-14')).toBe(true);

      expect(residentClassForTenant(tenantWithIso, '2026-06-15')).toBe('adult');
      expect(tenantIsMinor(tenantWithIso, '2026-06-15')).toBe(false);

      expect(residentClassForTenant(tenantWithDate, '2026-06-14')).toBe('minor');
      expect(tenantIsMinor(tenantWithDate, '2026-06-14')).toBe(true);

      expect(residentClassForTenant(tenantWithDate, '2026-06-15')).toBe('adult');
      expect(tenantIsMinor(tenantWithDate, '2026-06-15')).toBe(false);
    });
  });
});

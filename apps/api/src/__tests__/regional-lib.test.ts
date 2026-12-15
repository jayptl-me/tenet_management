import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  DEFAULT_REGIONAL_PROFILE,
  REGIONAL_PRESETS,
  formatCurrencyAmount,
  formatRegionalMonth,
  isValidPhoneNumber,
  normalizePhoneNumber,
  resolveRegionalProfile,
} from '@pg/types';
import { AppConfig } from '../models/appConfig.js';
import { ValidationError } from '../lib/errors.js';
import {
  getActiveRegionalAndPaymentConfig,
  getActiveRegionalProfile,
  validateRegionalPhone,
  validateRegionalPostalCode,
} from '../lib/regional.js';

describe('apps/api/src/lib/regional helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getActiveRegionalProfile', () => {
    it('returns DEFAULT_REGIONAL_PROFILE when AppConfig document does not exist', async () => {
      const profile = await getActiveRegionalProfile();
      expect(profile).toEqual(DEFAULT_REGIONAL_PROFILE);
    });

    it('resolves stored regional profile from AppConfig', async () => {
      await AppConfig.create({
        pgName: 'Mission Loft',
        phone: '+14155550199',
        email: 'ops@mission.test',
        address: {
          line1: '100 Market St',
          city: 'San Francisco',
          state: 'CA',
          pincode: '94107',
        },
        roomPricing: { sharing2: 1200, sharing3: 950, sharing4: 800 },
        regional: REGIONAL_PRESETS.US,
      });

      const profile = await getActiveRegionalProfile();
      expect(profile).toEqual(REGIONAL_PRESETS.US);
    });

    it('falls back to DEFAULT_REGIONAL_PROFILE when AppConfig.findOne throws', async () => {
      vi.spyOn(AppConfig, 'findOne').mockImplementation(() => {
        throw new Error('db unavailable');
      });

      const profile = await getActiveRegionalProfile();
      expect(profile).toEqual(DEFAULT_REGIONAL_PROFILE);
    });
  });

  describe('getActiveRegionalAndPaymentConfig', () => {
    it('returns defaults when AppConfig document does not exist', async () => {
      const result = await getActiveRegionalAndPaymentConfig();
      expect(result.regional).toEqual(DEFAULT_REGIONAL_PROFILE);
      expect(result.paymentRail).toEqual({ type: 'upi', upiEnabled: true });
      expect(result.pgName).toBe('PG Management');
    });

    it('returns resolved regional, paymentRail, and contact fields when AppConfig exists', async () => {
      await AppConfig.create({
        pgName: 'Camden House',
        phone: '+447700900123',
        email: 'ops@camden.test',
        address: {
          line1: '22 High St',
          city: 'London',
          state: 'Greater London',
          pincode: 'SW1A 1AA',
        },
        roomPricing: { sharing2: 950, sharing3: 800, sharing4: 700 },
        regional: REGIONAL_PRESETS.GB,
        paymentRail: {
          type: 'payment_link',
          upiEnabled: false,
          paymentLinkUrl: 'https://pay.camden.uk/inv',
        },
      });

      const result = await getActiveRegionalAndPaymentConfig();
      expect(result.regional).toEqual(REGIONAL_PRESETS.GB);
      expect(result.paymentRail.type).toBe('payment_link');
      expect(result.paymentRail.upiEnabled).toBe(false);
      expect(result.paymentRail.paymentLinkUrl).toBe('https://pay.camden.uk/inv');
      expect(result.pgName).toBe('Camden House');
      expect(result.phone).toBe('+447700900123');
      expect(result.email).toBe('ops@camden.test');
    });

    it('falls back to defaults when AppConfig.findOne throws', async () => {
      vi.spyOn(AppConfig, 'findOne').mockImplementation(() => {
        throw new Error('db unavailable');
      });

      const result = await getActiveRegionalAndPaymentConfig();
      expect(result.regional).toEqual(DEFAULT_REGIONAL_PROFILE);
      expect(result.paymentRail).toEqual({ type: 'upi', upiEnabled: true });
      expect(result.pgName).toBe('PG Management');
    });
  });

  describe('validateRegionalPhone', () => {
    it('normalizes valid Indian mobile formats', () => {
      expect(validateRegionalPhone('9876543210', REGIONAL_PRESETS.IN)).toBe('+919876543210');
      expect(validateRegionalPhone('09876543210', REGIONAL_PRESETS.IN)).toBe('+919876543210');
      expect(validateRegionalPhone('919876543210', REGIONAL_PRESETS.IN)).toBe('+919876543210');
      expect(validateRegionalPhone('+91 98765 43210', REGIONAL_PRESETS.IN)).toBe('+919876543210');
    });

    it('throws ValidationError for overlong Indian numbers instead of truncating', () => {
      expect(() =>
        validateRegionalPhone('9198765432109', REGIONAL_PRESETS.IN, 'guardianPhone'),
      ).toThrow(ValidationError);
      expect(() =>
        validateRegionalPhone('+91987654321099', REGIONAL_PRESETS.IN, 'guardianPhone'),
      ).toThrow(/guardianPhone:/);
    });

    it('normalizes valid US numbers and rejects invalid ones', () => {
      expect(validateRegionalPhone('(415) 555-0199', REGIONAL_PRESETS.US)).toBe('+14155550199');
      expect(() => validateRegionalPhone('123', REGIONAL_PRESETS.US, 'phone')).toThrow(
        ValidationError,
      );
    });
  });

  describe('validateRegionalPostalCode', () => {
    it('allows empty or valid postal codes and rejects invalid ones', () => {
      expect(() => validateRegionalPostalCode(undefined, REGIONAL_PRESETS.IN)).not.toThrow();
      expect(() => validateRegionalPostalCode('   ', REGIONAL_PRESETS.IN)).not.toThrow();
      expect(() => validateRegionalPostalCode('560001', REGIONAL_PRESETS.IN)).not.toThrow();
      expect(() => validateRegionalPostalCode('94107-1234', REGIONAL_PRESETS.US)).not.toThrow();
      expect(() => validateRegionalPostalCode('SW1A 1AA', REGIONAL_PRESETS.GB)).not.toThrow();

      expect(() => validateRegionalPostalCode('ABCDE', REGIONAL_PRESETS.IN, 'pincode')).toThrow(
        /pincode: Must be a 6-digit PIN Code/,
      );
      expect(() => validateRegionalPostalCode('INVALID', REGIONAL_PRESETS.US, 'zip')).toThrow(
        /zip: Must be a valid ZIP Code/,
      );
    });
  });
});

describe('packages/types/src/regional shared helpers', () => {
  describe('resolveRegionalProfile', () => {
    it('falls back invalid locale, currency, regex, and defaultIdentityDocType to preset defaults', () => {
      const resolved = resolveRegionalProfile({
        preset: 'US',
        locale: 'bad_locale_123',
        currency: 'ZZ9',
        postalCodePattern: '[unclosed',
        allowedIdentityDocTypes: ['passport'],
        defaultIdentityDocType: 'aadhaar',
      });

      expect(resolved.locale).toBe(REGIONAL_PRESETS.US.locale);
      expect(resolved.currency).toBe(REGIONAL_PRESETS.US.currency);
      expect(resolved.postalCodePattern).toBe(REGIONAL_PRESETS.US.postalCodePattern);
      expect(resolved.defaultIdentityDocType).toBe('passport');
    });
  });

  describe('formatCurrencyAmount', () => {
    it('returns symbol-- for null, undefined, boolean, blank strings, and non-finite numbers', () => {
      expect(formatCurrencyAmount(null, REGIONAL_PRESETS.IN)).toBe('₹--');
      expect(formatCurrencyAmount(undefined, REGIONAL_PRESETS.IN)).toBe('₹--');
      expect(formatCurrencyAmount('', REGIONAL_PRESETS.IN)).toBe('₹--');
      expect(formatCurrencyAmount('   ', REGIONAL_PRESETS.IN)).toBe('₹--');
      expect(formatCurrencyAmount(false, REGIONAL_PRESETS.IN)).toBe('₹--');
      expect(formatCurrencyAmount(true, REGIONAL_PRESETS.US)).toBe('$--');
      expect(formatCurrencyAmount(Number.NaN, REGIONAL_PRESETS.GB)).toBe('£--');
    });

    it('preserves valid zero amounts', () => {
      expect(formatCurrencyAmount(0, REGIONAL_PRESETS.IN)).toBe('₹0');
      expect(formatCurrencyAmount('0', REGIONAL_PRESETS.US)).toBe('$0');
    });

    it('reconciles minimumFractionDigits and maximumFractionDigits without throwing RangeError', () => {
      expect(formatCurrencyAmount(100, REGIONAL_PRESETS.US, { minimumFractionDigits: 2 })).toBe(
        '$100.00',
      );
      expect(formatCurrencyAmount(100.5, REGIONAL_PRESETS.US, { maximumFractionDigits: 0 })).toBe(
        '$101',
      );
      expect(
        formatCurrencyAmount(100.5, REGIONAL_PRESETS.US, {
          minimumFractionDigits: 3,
          maximumFractionDigits: 1,
        }),
      ).toBe('$100.5');
    });
  });

  describe('normalizePhoneNumber and isValidPhoneNumber', () => {
    it('does not truncate overlong Indian numbers and rejects them in isValidPhoneNumber', () => {
      expect(normalizePhoneNumber('9198765432109', REGIONAL_PRESETS.IN)).toBe('9198765432109');
      expect(isValidPhoneNumber('9198765432109', REGIONAL_PRESETS.IN)).toBe(false);

      expect(normalizePhoneNumber('+91987654321099', REGIONAL_PRESETS.IN)).toBe('+91987654321099');
      expect(isValidPhoneNumber('+91987654321099', REGIONAL_PRESETS.IN)).toBe(false);
    });

    it('accepts valid Indian phone formats', () => {
      expect(isValidPhoneNumber('9876543210', REGIONAL_PRESETS.IN)).toBe(true);
      expect(isValidPhoneNumber('09876543210', REGIONAL_PRESETS.IN)).toBe(true);
      expect(isValidPhoneNumber('919876543210', REGIONAL_PRESETS.IN)).toBe(true);
      expect(isValidPhoneNumber('+91 98765 43210', REGIONAL_PRESETS.IN)).toBe(true);
    });
  });

  describe('formatRegionalMonth', () => {
    it('formats valid months and returns raw text for out-of-range months without rolling years', () => {
      expect(formatRegionalMonth('2026-01', REGIONAL_PRESETS.IN)).toBe('January 2026');
      expect(formatRegionalMonth('2026-12', REGIONAL_PRESETS.US)).toBe('December 2026');
      expect(formatRegionalMonth('2026-00', REGIONAL_PRESETS.IN)).toBe('2026-00');
      expect(formatRegionalMonth('2026-13', REGIONAL_PRESETS.IN)).toBe('2026-13');
      expect(formatRegionalMonth('', REGIONAL_PRESETS.IN)).toBe('--');
      expect(formatRegionalMonth(null, REGIONAL_PRESETS.IN)).toBe('--');
    });
  });
});

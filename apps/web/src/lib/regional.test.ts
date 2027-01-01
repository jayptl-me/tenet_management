import { afterEach, describe, expect, it } from 'bun:test';
import { REGIONAL_PRESETS } from '@pg/types';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDateLabel,
  formatMonthLabel,
  getActiveCurrencySymbol,
} from './format';
import {
  getRegionalPhoneError,
  getRegionalPhonePlaceholder,
  isValidPhone,
  normalizePhone,
} from './phone';
import {
  getActivePaymentRail,
  getActiveRegionalProfile,
  hydrateRegionalFromAppConfig,
  resetRegionalStoreForTests,
} from './regional';
import { sanitizeSettingsPayload } from './sanitize-settings-payload';

describe('web regional profile store & formatters', () => {
  afterEach(() => {
    resetRegionalStoreForTests();
  });

  it('defaults to IN profile and formats INR, dates, and Indian phones', () => {
    const profile = getActiveRegionalProfile();
    expect(profile.countryCode).toBe('IN');
    expect(profile.currency).toBe('INR');
    expect(getActiveCurrencySymbol()).toBe('₹');
    expect(formatCurrency(12500)).toBe('₹12,500');
    expect(formatCompactCurrency(120000)).toBe('₹1.2L');
    expect(formatMonthLabel('2026-12')).toBe('December 2026');
    expect(normalizePhone('0000000001')).toBe('+910000000001');
    expect(isValidPhone('0000000001')).toBe(false);
    expect(isValidPhone('0000000001', undefined, { demoMode: true })).toBe(true);
    hydrateRegionalFromAppConfig({ demoMode: true });
    expect(isValidPhone('0000000001')).toBe(true);
    expect(isValidPhone('12345')).toBe(false);
  });

  it('switches to US profile and formats USD, US dates, and +1 phones', () => {
    hydrateRegionalFromAppConfig({
      regional: REGIONAL_PRESETS.US,
      paymentRail: { type: 'bank_transfer', upiEnabled: false },
    });

    expect(getActiveRegionalProfile().currency).toBe('USD');
    expect(getActivePaymentRail().type).toBe('bank_transfer');
    expect(getActivePaymentRail().upiEnabled).toBe(false);
    expect(getActiveCurrencySymbol()).toBe('$');
    expect(formatCurrency(12500)).toBe('$12,500');
    expect(formatCompactCurrency(120000)).toBe('$120K');
    expect(formatCompactCurrency(1200000)).toBe('$1.2M');
    expect(formatDateLabel('2026-12-15')).toContain('2026');
    expect(normalizePhone('(415) 555-0199')).toBe('+14155550199');
    expect(isValidPhone('4155550199')).toBe(true);
    expect(getRegionalPhonePlaceholder()).toContain('+1');
    expect(getRegionalPhoneError()).toContain('+1');
  });

  it('switches to GB profile and formats GBP and +44 phones', () => {
    hydrateRegionalFromAppConfig({
      regional: REGIONAL_PRESETS.GB,
      paymentRail: {
        type: 'payment_link',
        upiEnabled: false,
        paymentLinkUrl: 'https://pay.example.co.uk/rent',
      },
    });

    expect(getActiveCurrencySymbol()).toBe('£');
    expect(formatCurrency(950.5)).toBe('£950.50');
    expect(normalizePhone('07700 900123')).toBe('+447700900123');
    expect(isValidPhone('07700 900123')).toBe(true);
  });

  it('preserves regional and paymentRail in sanitizeSettingsPayload', () => {
    const payload = sanitizeSettingsPayload({
      pgName: 'Mission Loft',
      tagline: 'Co-living',
      logoUrl: '',
      heroImageUrl: '',
      address: {
        line1: '100 Market St',
        line2: '',
        city: 'San Francisco',
        state: 'CA',
        pincode: '94107',
      },
      phone: '+14155550199',
      email: 'ops@example.com',
      upiId: '',
      upiPayeeName: '',
      socialLinks: { instagram: '', facebook: '', whatsapp: '' },
      googleMapsEmbedUrl: '',
      amenities: [],
      roomPricing: { sharing2: 1200, sharing3: 950, sharing4: 800 },
      primaryColor: '#f59e0b',
      primaryColorDark: '#d97706',
      landingHeroHeadline: '',
      landingHeroSubline: '',
      testimonials: [],
      gstNumber: '12-3456789',
      panNumber: '',
      termsAndConditions: '',
      features: {},
      regional: REGIONAL_PRESETS.US,
      paymentRail: {
        type: 'bank_transfer',
        upiEnabled: false,
        bankAccountName: 'Mission Loft LLC',
        bankName: 'First Republic',
        bankAccountNumber: '0011223344',
        bankRoutingCode: '021000021',
        bankRoutingLabel: 'Routing No.',
        paymentLinkUrl: '',
        paymentInstructions: 'Use invoice number as memo',
      },
      amenityDefinitions: [],
    });

    expect((payload.regional as { currency: string }).currency).toBe('USD');
    expect((payload.paymentRail as { type: string; upiEnabled: boolean }).type).toBe(
      'bank_transfer',
    );
    expect((payload.paymentRail as { upiEnabled: boolean }).upiEnabled).toBe(false);
  });
});

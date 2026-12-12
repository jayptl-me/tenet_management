import { afterEach, describe, expect, it, test } from 'bun:test';
import { REGIONAL_PRESETS } from '@pg/types';
import {
  formatCurrency,
  formatDate,
  formatDateLabel,
  formatDateTime,
  formatMonthLabel,
  humanizeMonthText,
} from './format';
import { resetRegionalStoreForTests, setActiveRegionalProfile } from './regional';

afterEach(() => {
  resetRegionalStoreForTests();
});

describe('formatCurrency', () => {
  it('formats finite numbers with the active regional currency and grouping', () => {
    expect(formatCurrency(0)).toBe('₹0');
    expect(formatCurrency(500)).toBe('₹500');
    expect(formatCurrency(125000)).toBe('₹1,25,000');
    expect(formatCurrency(-4500)).toBe('-₹4,500');
  });

  it('respects active regional profiles and explicit profile overrides', () => {
    setActiveRegionalProfile(REGIONAL_PRESETS.US);
    expect(formatCurrency(12500)).toBe('$12,500');
    expect(formatCurrency(null)).toBe('$0');
    expect(formatCurrency(950.5, { profile: REGIONAL_PRESETS.GB })).toBe('£950.50');
  });

  it('returns the default ₹0 fallback for null, undefined, and non-finite inputs', () => {
    expect(formatCurrency(null)).toBe('₹0');
    expect(formatCurrency(undefined)).toBe('₹0');
    expect(formatCurrency(Number.NaN)).toBe('₹0');
    expect(formatCurrency(Number.POSITIVE_INFINITY)).toBe('₹0');
    expect(formatCurrency(Number.NEGATIVE_INFINITY)).toBe('₹0');
  });

  it('supports custom fallback strings for null, undefined, and non-finite inputs', () => {
    expect(formatCurrency(null, { fallback: 'not reported' })).toBe('not reported');
    expect(formatCurrency(undefined, { fallback: '-' })).toBe('-');
    expect(formatCurrency(Number.NaN, { fallback: '-' })).toBe('-');
  });
});

describe('formatDate', () => {
  it('formats valid ISO strings and Date instances with default en-IN options', () => {
    const sample = '2026-03-15T12:00:00Z';
    const expected = new Date(sample).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    expect(formatDate(sample)).toBe(expected);
    expect(formatDate(new Date(sample))).toBe(expected);
  });

  it('returns fallback for null, undefined, and empty strings', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate(undefined)).toBe('—');
    expect(formatDate('')).toBe('—');
    expect(formatDate(null, { fallback: 'N/A' })).toBe('N/A');
    expect(formatDate(undefined, { fallback: '-' })).toBe('-');
    expect(formatDate('', { fallback: 'unknown' })).toBe('unknown');
    expect(formatDate(null, { fallback: 'Not reported' })).toBe('Not reported');
    expect(formatDate(null, { fallback: 'not reported' })).toBe('not reported');
  });

  it('supports invalidFallback as default fallback, custom string, or raw input', () => {
    expect(formatDate('not-a-date')).toBe('—');
    expect(formatDate('not-a-date', { fallback: 'unknown' })).toBe('unknown');
    expect(formatDate('not-a-date', { fallback: 'N/A', invalidFallback: 'raw' })).toBe(
      'not-a-date',
    );
    expect(formatDate('not-a-date', { fallback: '—', invalidFallback: 'bad' })).toBe('bad');
  });

  it('supports custom localeOptions and null localeOptions for default locale format', () => {
    const sample = '2026-03-15T12:00:00Z';
    expect(
      formatDate(sample, {
        fallback: '-',
        localeOptions: { day: '2-digit', month: 'long', year: 'numeric' },
      }),
    ).toBe(
      new Date(sample).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }),
    );
    expect(formatDate(sample, { fallback: 'N/A', localeOptions: null })).toBe(
      new Date(sample).toLocaleDateString('en-IN'),
    );
  });

  it('parses date-only strings at local midnight when localMidnight is true', () => {
    const sample = '2026-03-15T23:30:00Z';
    const opts: Intl.DateTimeFormatOptions = {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    };
    expect(formatDate(sample, { fallback: '-', localMidnight: true, localeOptions: opts })).toBe(
      new Date('2026-03-15T00:00:00').toLocaleDateString('en-IN', opts),
    );
  });
});

describe('formatDateTime', () => {
  it('formats valid ISO strings and Date instances with default en-IN date and time options', () => {
    const sample = '2026-03-15T14:30:00Z';
    const expected = new Date(sample).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    expect(formatDateTime(sample)).toBe(expected);
    expect(formatDateTime(new Date(sample))).toBe(expected);
  });

  it('returns fallback for null, undefined, and empty strings', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime(undefined)).toBe('—');
    expect(formatDateTime('')).toBe('—');
    expect(formatDateTime(null, { fallback: '-' })).toBe('-');
    expect(formatDateTime(null, { fallback: 'N/A' })).toBe('N/A');
    expect(formatDateTime(null, { fallback: 'unknown' })).toBe('unknown');
    expect(formatDateTime(null, { fallback: 'not reported' })).toBe('not reported');
    expect(formatDateTime(null, { fallback: 'Not recorded' })).toBe('Not recorded');
  });

  it('supports invalidFallback as default fallback, custom string, or raw input', () => {
    expect(formatDateTime('invalid-timestamp')).toBe('—');
    expect(formatDateTime('invalid-timestamp', { fallback: 'Not recorded' })).toBe('Not recorded');
    expect(formatDateTime('invalid-timestamp', { fallback: 'N/A', invalidFallback: 'raw' })).toBe(
      'invalid-timestamp',
    );
    expect(formatDateTime('invalid-timestamp', { invalidFallback: 'bad' })).toBe('bad');
  });

  it('supports custom localeOptions (omitting year or numeric hour) and null localeOptions', () => {
    const sample = '2026-03-15T14:30:00Z';
    const noYearOpts: Intl.DateTimeFormatOptions = {
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    };
    expect(formatDateTime(sample, { localeOptions: noYearOpts })).toBe(
      new Date(sample).toLocaleString('en-IN', noYearOpts),
    );
    expect(formatDateTime(sample, { localeOptions: null })).toBe(
      new Date(sample).toLocaleString('en-IN'),
    );
  });
});

describe('formatMonthLabel', () => {
  it('renders machine months as human months without changing the API value', () => {
    expect(formatMonthLabel('2026-12')).toBe('December 2026');
    expect(formatMonthLabel('')).toBe('-');
    expect(formatMonthLabel('custom')).toBe('custom');
  });
});

test('humanizeMonthText humanizes machine months inside office copy', () => {
  expect(humanizeMonthText('Room Rent - 2026-12')).toBe('Room Rent - December 2026');
});

test('formatDateLabel humanizes ISO dates for people', () => {
  expect(formatDateLabel('2026-12-13')).toBe('13 Dec 2026');
});

import { describe, expect, it, test } from 'bun:test';
import { formatCurrency, formatDateLabel, formatMonthLabel, humanizeMonthText } from './format';

describe('formatCurrency', () => {
  it('formats finite numbers with the rupee symbol and en-IN grouping', () => {
    expect(formatCurrency(0)).toBe('₹0');
    expect(formatCurrency(500)).toBe('₹500');
    expect(formatCurrency(125000)).toBe('₹1,25,000');
    expect(formatCurrency(-4500)).toBe('₹-4,500');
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

  it('falls back to plain rupee string if toLocaleString throws', () => {
    const original = Number.prototype.toLocaleString;
    Number.prototype.toLocaleString = () => {
      throw new RangeError('unsupported locale');
    };
    try {
      expect(formatCurrency(12500)).toBe('₹12500');
    } finally {
      Number.prototype.toLocaleString = original;
    }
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

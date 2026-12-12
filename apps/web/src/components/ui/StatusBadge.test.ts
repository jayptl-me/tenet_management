import { describe, expect, it } from 'bun:test';
import { statusToVariant } from './StatusBadge';

describe('statusToVariant', () => {
  it('maps known statuses from STATUS_COLOR_MAP', () => {
    expect(statusToVariant('completed')).toBe('neutral');
    expect(statusToVariant('published')).toBe('success');
    expect(statusToVariant('pending')).toBe('warning');
    expect(statusToVariant('absent')).toBe('danger');
    expect(statusToVariant('booked')).toBe('info');
  });

  it('normalizes uppercase and mixed-case inputs', () => {
    expect(statusToVariant('COMPLETED')).toBe('neutral');
    expect(statusToVariant('PUBLISHED')).toBe('success');
    expect(statusToVariant('Pending')).toBe('warning');
  });

  it('falls back to neutral for nullish and empty inputs', () => {
    expect(statusToVariant(null)).toBe('neutral');
    expect(statusToVariant(undefined)).toBe('neutral');
    expect(statusToVariant('')).toBe('neutral');
  });

  it('falls back to neutral for unknown and removed legacy statuses', () => {
    expect(statusToVariant('unknown_status')).toBe('neutral');
    expect(statusToVariant('partially_paid')).toBe('neutral');
    expect(statusToVariant('processing')).toBe('neutral');
    expect(statusToVariant('blocked')).toBe('neutral');
  });

  it('ignores Object.prototype keys', () => {
    expect(statusToVariant('toString')).toBe('neutral');
    expect(statusToVariant('constructor')).toBe('neutral');
    expect(statusToVariant('valueOf')).toBe('neutral');
    expect(statusToVariant('__proto__')).toBe('neutral');
  });
});

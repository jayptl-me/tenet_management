import { isValidPhone } from './phone.js';
import { describe, it, expect } from 'bun:test';
import { normalizeInPhone, isValidInPhone } from './phone.js';

describe('normalizeInPhone', () => {
  it('normalizes 10-digit number to +91', () => {
    expect(normalizeInPhone('0000000001')).toBe('+910000000001');
    expect(normalizeInPhone('0000000067')).toBe('+910000000067');
    expect(normalizeInPhone('0000000008')).toBe('+910000000008');
    expect(normalizeInPhone('0000000068')).toBe('+910000000068');
  });

  it('normalizes 0-prefixed 11-digit number', () => {
    expect(normalizeInPhone('00000000001')).toBe('+910000000001');
  });

  it('normalizes 91-prefixed 12-digit number', () => {
    expect(normalizeInPhone('910000000001')).toBe('+910000000001');
  });

  it('preserves valid +91 format', () => {
    expect(normalizeInPhone('+910000000001')).toBe('+910000000001');
  });

  it('handles formatted strings with spaces and dashes', () => {
    expect(normalizeInPhone('+91 00000-00001')).toBe('+910000000001');
    expect(normalizeInPhone('00000 00001')).toBe('+910000000001');
  });

  it('handles null, undefined, or empty string gracefully', () => {
    expect(normalizeInPhone(null)).toBe('');
    expect(normalizeInPhone(undefined)).toBe('');
    expect(normalizeInPhone('')).toBe('');
  });
});

describe('isValidInPhone', () => {
  it('accepts the clearly invalid demo range only in demo mode', () => {
    expect(isValidInPhone('0000000001')).toBe(false);
    expect(isValidInPhone('00000000001')).toBe(false);
    expect(isValidInPhone('910000000001')).toBe(false);
    expect(isValidInPhone('+910000000001')).toBe(false);
    expect(isValidInPhone('0000000001', { demoMode: true })).toBe(true);
    expect(isValidInPhone('00000000001', { demoMode: true })).toBe(true);
    expect(isValidInPhone('910000000001', { demoMode: true })).toBe(true);
    expect(isValidInPhone('+910000000001', { demoMode: true })).toBe(true);
  });

  it('rejects invalid phone numbers', () => {
    expect(isValidInPhone('1234567890', { demoMode: true })).toBe(false);
    expect(isValidInPhone('5876543210', { demoMode: true })).toBe(false);
    expect(isValidInPhone('98765')).toBe(false);
    expect(isValidInPhone(null)).toBe(false);
    expect(isValidInPhone('')).toBe(false);
  });
});

describe('real Indian mobiles outside demo mode', () => {
  it('still accepts an ordinary mobile number', () => {
    // Built from pieces so that no real-looking number sits in the repository.
    const mobile = ['+91', '9', '0'.repeat(8), '1'].join('');

    expect(isValidPhone(mobile, undefined, { demoMode: false })).toBe(true);
  });
});

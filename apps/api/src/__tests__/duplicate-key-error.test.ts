import { describe, expect, it } from 'vitest';
import { isDuplicateKeyError } from '../lib/errors.js';

describe('isDuplicateKeyError', () => {
  it('returns true for plain objects with code 11000', () => {
    expect(isDuplicateKeyError({ code: 11000 })).toBe(true);
    expect(isDuplicateKeyError({ code: 11000, keyPattern: { email: 1 } })).toBe(true);
  });

  it('returns true for Error instances with code 11000', () => {
    const err = Object.assign(new Error('E11000 duplicate key error collection'), {
      code: 11000,
    });
    expect(isDuplicateKeyError(err)).toBe(true);
  });

  it('returns false for objects and Error instances with other codes or missing code', () => {
    expect(isDuplicateKeyError({ code: 11001 })).toBe(false);
    expect(isDuplicateKeyError({ code: '11000' })).toBe(false);
    expect(isDuplicateKeyError({ code: 0 })).toBe(false);
    expect(isDuplicateKeyError({ code: undefined })).toBe(false);
    expect(isDuplicateKeyError({})).toBe(false);
    expect(isDuplicateKeyError(new Error('Generic error'))).toBe(false);
    expect(isDuplicateKeyError(Object.assign(new Error('Other mongo error'), { code: 121 }))).toBe(
      false,
    );
  });

  it('returns false for null and undefined', () => {
    expect(isDuplicateKeyError(null)).toBe(false);
    expect(isDuplicateKeyError(undefined)).toBe(false);
  });

  it('returns false for primitive values', () => {
    expect(isDuplicateKeyError(11000)).toBe(false);
    expect(isDuplicateKeyError('11000')).toBe(false);
    expect(isDuplicateKeyError('E11000 duplicate key')).toBe(false);
    expect(isDuplicateKeyError(true)).toBe(false);
    expect(isDuplicateKeyError(false)).toBe(false);
    expect(isDuplicateKeyError(Symbol('11000'))).toBe(false);
  });
});

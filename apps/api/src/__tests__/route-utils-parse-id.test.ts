import { describe, expect, it } from 'vitest';
import { parseId } from '../lib/routeUtils.js';

describe('parseId', () => {
  it('returns valid 24-character lowercase hex ObjectId strings unchanged', () => {
    const id = '507f1f77bcf86cd799439011';
    expect(parseId(id)).toBe(id);
  });

  it('accepts uppercase and mixed-case 24-character hex strings', () => {
    const upper = '507F1F77BCF86CD799439011';
    const mixed = '507f1F77bcF86cd79943901a';
    expect(parseId(upper)).toBe(upper);
    expect(parseId(mixed)).toBe(mixed);
  });

  it('returns null for strings shorter or longer than 24 characters', () => {
    expect(parseId('')).toBeNull();
    expect(parseId('507f1f77bcf86cd79943901')).toBeNull();
    expect(parseId('507f1f77bcf86cd7994390111')).toBeNull();
  });

  it('returns null for 24-character strings containing non-hex characters or whitespace', () => {
    expect(parseId('507f1f77bcf86cd79943901g')).toBeNull();
    expect(parseId(' 507f1f77bcf86cd79943901')).toBeNull();
    expect(parseId('507f1f77-bcf8-6cd7-99439')).toBeNull();
  });
});

import { describe, expect, it } from 'bun:test';
import { archiveReasonQuery } from './archive';

describe('archiveReasonQuery', () => {
  it('returns an empty string when reason is omitted, empty, or whitespace', () => {
    expect(archiveReasonQuery()).toBe('');
    expect(archiveReasonQuery('')).toBe('');
    expect(archiveReasonQuery('   \t\n  ')).toBe('');
  });

  it('trims and URL-encodes non-empty archive reasons', () => {
    expect(archiveReasonQuery('Tenant vacated')).toBe('?reason=Tenant%20vacated');
    expect(archiveReasonQuery('  Duplicate & invalid = true?  ')).toBe(
      '?reason=Duplicate%20%26%20invalid%20%3D%20true%3F',
    );
  });
});

import { describe, it, expect } from 'bun:test';
import { serializeResetDeps } from './useTablePagination';

describe('serializeResetDeps', () => {
  it('returns empty string when deps are undefined or empty', () => {
    expect(serializeResetDeps(undefined)).toBe('');
    expect(serializeResetDeps([])).toBe('');
  });

  it('produces identical signatures for identical filter values', () => {
    expect(serializeResetDeps(['active', 'search', 2])).toBe(
      serializeResetDeps(['active', 'search', 2]),
    );
  });

  it('produces distinct signatures when any filter value changes', () => {
    expect(serializeResetDeps(['active', ''])).not.toBe(serializeResetDeps(['inactive', '']));
    expect(serializeResetDeps(['', 'a'])).not.toBe(serializeResetDeps(['', 'ab']));
  });
});

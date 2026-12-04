import { describe, expect, it } from 'vitest';
import { dateStringInTZ, makeDateInTZ } from '../lib/dates.js';

describe('timezone date rollover probe', () => {
  it('separates the instants around midnight in PG time while UTC keeps one date', () => {
    const before = makeDateInTZ('2026-12-04', '23:59:59');
    expect(before).not.toBeNull();
    const after = new Date((before as Date).getTime() + 1000);

    expect(dateStringInTZ(before as Date)).toBe('2026-12-04');
    expect(dateStringInTZ(after)).toBe('2026-12-05');
    expect((before as Date).toISOString().slice(0, 10)).toBe('2026-12-04');
    expect(after.toISOString().slice(0, 10)).toBe('2026-12-04');
  });
});

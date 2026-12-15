import { describe, expect, it } from 'vitest';
import { checkBunVersion, readBunRequirements } from '../lib/bun-version-guard.js';

describe('bun-version-guard', () => {
  it('reads required range and pinned version from repo root', () => {
    const reqs = readBunRequirements();
    expect(reqs.requiredRange).toBe('>=1.3.0');
    expect(reqs.pinnedVersion).toBe('1.4.4');
  });

  it('rejects Bun 1.2.14 with a message naming >=1.3.0 and .bun-version', () => {
    const result = checkBunVersion('1.2.14', '>=1.3.0', '1.4.4');
    expect(result.ok).toBe(false);
    expect(result.message).toContain('1.2.14');
    expect(result.message).toContain('>=1.3.0');
    expect(result.message).toContain('.bun-version');
    expect(result.message).toContain('1.4.4');
  });

  it('accepts Bun 1.3.0 and 1.4.4', () => {
    expect(checkBunVersion('1.3.0', '>=1.3.0', '1.4.4')).toEqual({ ok: true });
    expect(checkBunVersion('1.4.4', '>=1.3.0', '1.4.4')).toEqual({ ok: true });
  });

  it('falls back to defaults when repo root is null', () => {
    const reqs = readBunRequirements(null);
    expect(reqs.requiredRange).toBe('>=1.3.0');
    expect(reqs.pinnedVersion).toBe('1.4.4');
  });
});

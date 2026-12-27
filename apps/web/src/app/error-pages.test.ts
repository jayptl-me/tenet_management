import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const globalError = readFileSync(new URL('./global-error.tsx', import.meta.url), 'utf8');
const segmentError = readFileSync(new URL('./error.tsx', import.meta.url), 'utf8');

describe('provider-free error pages', () => {
  it('keeps the root crash page self-contained with its own document and reset action', () => {
    expect(globalError).toContain("'use client'");
    expect(globalError).toContain('<html lang="en">');
    expect(globalError).toContain('<body');
    expect(globalError).toContain('onClick={reset}');
    expect(globalError).not.toContain("from '@/");
  });

  it('keeps the segment crash page free of app providers and hooks', () => {
    expect(segmentError).toContain("'use client'");
    expect(segmentError).toContain('onClick={reset}');
    expect(segmentError).not.toContain("from '@/");
    expect(segmentError).not.toContain('useState');
    expect(segmentError).not.toContain('useEffect');
  });
});

import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./page.tsx', import.meta.url), 'utf8');

describe('rooms denied state copy', () => {
  it('does not print the raw server denial above the human empty state', () => {
    expect(source).toContain("message={(accessDenied ? '' : roomListError) || error}");
  });

  it('hides the explanatory footnote while the room ledger itself is denied', () => {
    expect(source).toContain('{!accessDenied && (');
  });

  it('does not draw the room table frame behind a denial', () => {
    expect(source).toContain('{accessDenied ? (');
    expect(source).toContain(') : viewMode ===');
  });
});

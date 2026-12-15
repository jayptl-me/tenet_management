import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * L-94 hard-coded colour guard (L92-U2): component/page source must use
 * theme tokens (`var(--color-*)` / token utilities), never literal hex or
 * rgba(). The allow-list is the justified-survivor set from the L-94 plan:
 * definition/example data that cannot be tokenised without changing
 * behaviour (global-error's standalone inline palette, the brand-colour
 * picker defaults/examples, AppearanceTab theme-preset swatch data, and
 * BuildingCat's var() fallbacks). Any new literal outside the allow-list
 * fails here; raising a survivor count requires updating this test AND
 * the plan.
 */
const srcRoot = join(__dirname, '../..');

const HEX_ALLOWLIST: Record<string, number> = {
  'app/global-error.tsx': 8,
  'app/(admin)/settings/page.tsx': 13,
  'components/admin/AppearanceTab.tsx': 25,
  'components/ui/BuildingCat.tsx': 3,
};

const RGBA_ALLOWLIST: Record<string, number> = {
  'components/admin/AppearanceTab.tsx': 4,
};

function collect(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collect(path));
    else if (/\.(?:ts|tsx)$/.test(entry.name) && !entry.name.includes('.test.')) {
      files.push(path);
    }
  }
  return files;
}

function countMatches(source: string, pattern: RegExp): number {
  return [...source.matchAll(pattern)].length;
}

describe('hard-coded colour guard (L-94)', () => {
  const files = [...collect(join(srcRoot, 'app')), ...collect(join(srcRoot, 'components'))];

  test('no literal hex outside the survivor allow-list', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const rel = relative(srcRoot, file).split('\\').join('/');
      const count = countMatches(readFileSync(file, 'utf8'), /#[0-9a-fA-F]{6}\b/g);
      const allowed = HEX_ALLOWLIST[rel] ?? 0;
      if (count > allowed) offenders.push(`${rel}: ${count} hex (allowed ${allowed})`);
    }
    expect(offenders).toEqual([]);
  });

  test('no literal rgba() outside the survivor allow-list', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const rel = relative(srcRoot, file).split('\\').join('/');
      const count = countMatches(readFileSync(file, 'utf8'), /rgba\(/g);
      const allowed = RGBA_ALLOWLIST[rel] ?? 0;
      if (count > allowed) offenders.push(`${rel}: ${count} rgba (allowed ${allowed})`);
    }
    expect(offenders).toEqual([]);
  });
});

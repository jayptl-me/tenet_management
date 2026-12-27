import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const docPath = join(__dirname, '../../../../docs/THEMING_ARCHITECTURE.md');
const claimPrefix = 'Each theme defines its colour scales at these lengths:';
const themeFiles = readdirSync(__dirname)
  .filter((name) => name.endsWith('.css'))
  .sort();

type ScaleClaim = { count: number; lo: number; hi: number };

function measuredSteps(file: string): Map<string, Set<number>> {
  const css = readFileSync(join(__dirname, file), 'utf8');
  const families = new Map<string, Set<number>>();
  for (const match of css.matchAll(/--color-([a-z]+)-(\d+)\s*:/g)) {
    const family = match[1];
    if (!families.has(family)) families.set(family, new Set());
    families.get(family)!.add(Number(match[2]));
  }
  return families;
}

describe('published theme scale claim', () => {
  test('the documented families and step ranges match every theme file', () => {
    expect(existsSync(docPath), `${docPath} must exist before it is read`).toBe(true);

    const lines = readFileSync(docPath, 'utf8')
      .split('\n')
      .filter((line) => line.startsWith(claimPrefix));
    expect(
      lines.length,
      'the published claim is missing - the contract must be stated, not implied',
    ).toBeGreaterThan(0);
    expect(lines.length, 'the published claim must be stated exactly once').toBe(1);

    const stated = new Map<string, ScaleClaim>();
    for (const match of lines[0].matchAll(/(\w+)\s+(\d+)\s+steps?\s+\((\d+)-(\d+)\)/g)) {
      stated.set(match[1], {
        count: Number(match[2]),
        lo: Number(match[3]),
        hi: Number(match[4]),
      });
    }
    expect(
      stated.size,
      'the published claim named no parseable colour scale families',
    ).toBeGreaterThan(0);

    const measuredByTheme = new Map(themeFiles.map((file) => [file, measuredSteps(file)]));
    const measuredFamilies = new Set<string>();
    for (const families of measuredByTheme.values()) {
      for (const family of families.keys()) measuredFamilies.add(family);
    }

    const familyFailures: string[] = [];
    for (const family of stated.keys()) {
      if (!measuredFamilies.has(family))
        familyFailures.push(`${family} named in the doc but defined in no theme`);
    }
    for (const family of measuredFamilies) {
      if (!stated.has(family))
        familyFailures.push(`${family} defined in the themes but missing from the doc`);
    }
    expect(familyFailures).toEqual([]);

    const scaleFailures: string[] = [];
    for (const [family, claim] of stated) {
      for (const [file, families] of measuredByTheme) {
        const steps = Array.from(families.get(family) ?? []).sort((a, b) => a - b);
        const count = new Set(steps).size;
        const lo = steps.length ? steps[0] : null;
        const hi = steps.length ? steps[steps.length - 1] : null;
        if (count !== claim.count || lo !== claim.lo || hi !== claim.hi) {
          scaleFailures.push(
            `${family} in ${file}: expected ${claim.count} steps (${claim.lo}-${claim.hi}), measured ${count} steps (${lo ?? 'none'}-${hi ?? 'none'})`,
          );
        }
      }
    }
    expect(scaleFailures).toEqual([]);
  });

  test('@theme registers exactly the colour scale tokens the themes define', () => {
    const globalsPath = join(__dirname, '../app/globals.css');
    expect(existsSync(globalsPath), `${globalsPath} must exist before it is read`).toBe(true);

    const globals = readFileSync(globalsPath, 'utf8');
    const themeBlock = /@theme\s*\{([\s\S]*?)\n\}/.exec(globals)?.[1];
    expect(themeBlock, '@theme block missing from apps/web/src/app/globals.css').toBeTruthy();

    const registered = new Set(
      Array.from(
        themeBlock!.matchAll(/--color-([a-z]+)-(\d+)\s*:/g),
        (match) => `${match[1]}-${match[2]}`,
      ),
    );
    const defined = new Set<string>();
    for (const file of themeFiles) {
      for (const [family, steps] of measuredSteps(file)) {
        for (const step of steps) defined.add(`${family}-${step}`);
      }
    }

    const failures: string[] = [];
    for (const token of defined) {
      if (!registered.has(token))
        failures.push(`${token} defined in the themes but missing from @theme`);
    }
    for (const token of registered) {
      if (!defined.has(token))
        failures.push(`${token} registered in @theme but defined in no theme`);
    }
    expect(failures).toEqual([]);
  });
});

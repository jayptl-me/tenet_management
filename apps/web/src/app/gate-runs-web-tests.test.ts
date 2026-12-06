/**
 * The landing gate runs `bun run test` from the root package.json, so that single script decides
 * whether this app's own guards are checked at all before a branch is allowed to land.
 *
 * On 5 Dec 2026 it read `bun --filter '@pg/api' test` — the API suite alone — while this app held
 * 285 control tests: the searchable dropdown's keyboard, the date field's month, the clear X as a
 * real button, the typed time that must not become a different real time. A branch whose own
 * suite was red passed the gate because the suite was never run. GitHub's `test-api` job called
 * the same script and carried the same gap.
 *
 * This guard reads the script graph rather than one literal line: delegating `test` to
 * `test:unit` is fine, inlining the commands is fine, dropping the web suite is not. The API suite
 * is asserted in the same breath, so the fix cannot be "swap one for the other".
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

type Scripts = Record<string, string | undefined>;

const rootScripts = (): Scripts => {
  const pkg = JSON.parse(
    readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8'),
  );
  return pkg.scripts ?? {};
};

const ciText = (): string =>
  readFileSync(new URL('../../../../.github/workflows/ci.yml', import.meta.url), 'utf8');

/** Does `scripts[name]` reach `want`, directly or by delegating to another script? */
const reaches = (
  scripts: Scripts,
  want: '@pg/api' | '@pg/web',
  name = 'test',
  seen = new Set<string>(),
): boolean => {
  if (seen.has(name)) return false;
  seen.add(name);
  const body = scripts[name];
  if (!body) return false;
  return body.split('&&').some((raw) => {
    const step = raw.trim();
    if (step.includes(want)) return true;
    const delegated = step.match(/^bun run ([\w:.@/-]+)$/);
    return delegated ? reaches(scripts, want, delegated[1], seen) : false;
  });
};

describe('the gate test script runs this app, not just the API', () => {
  it('root `test` reaches the web suite', () => {
    expect(reaches(rootScripts(), '@pg/web')).toBe(true);
  });

  it('root `test` still reaches the API suite', () => {
    expect(reaches(rootScripts(), '@pg/api')).toBe(true);
  });

  it('the gate does not loop on itself', () => {
    // `test: "bun run test"` would recurse forever; the seen-set above reports false, and this
    // asserts the real script is not that shape.
    expect(rootScripts().test?.trim()).not.toBe('bun run test');
  });

  it('goes red on the api-only script that was live until today (negative control)', () => {
    const asItWas: Scripts = { test: "bun --filter '@pg/api' test" };
    expect(reaches(asItWas, '@pg/web')).toBe(false);
    expect(reaches(asItWas, '@pg/api')).toBe(true);
  });

  it('goes red on a web-only script too (negative control)', () => {
    const webOnly: Scripts = { test: "bun --filter '@pg/web' test:unit" };
    expect(reaches(webOnly, '@pg/api')).toBe(false);
  });

  it('accepts delegation to test:unit, which is how the fix is written', () => {
    const delegated: Scripts = {
      test: 'bun run test:unit',
      'test:unit': "bun --filter '@pg/api' test && bun --filter '@pg/web' test:unit",
    };
    expect(reaches(delegated, '@pg/web')).toBe(true);
    expect(reaches(delegated, '@pg/api')).toBe(true);
  });

  it('GitHub CI runs both suites as well, so a green pull request means the same thing', () => {
    const ci = ciText();
    expect(ci).toMatch(/bun --filter '@pg\/api' test/);
    expect(ci).toMatch(/bun --filter '@pg\/web' test:unit/);
  });
});

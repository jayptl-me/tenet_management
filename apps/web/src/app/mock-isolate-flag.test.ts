/**
 * `mock.module()` is process-wide in bun 1.4.x: one test file's stub stays registered for every
 * file that runs after it in the same process (`DateRangePicker.test.ts` stubs `./DatePicker` with
 * a span, and any later file rendering the real picker gets the span and counts 0 ids). It made the
 * same tree grade red on one box and green on another, purely by file order.
 *
 * The fix that removes the class is running each file in a fresh module registry: `bun test src/
 * --isolate`. Paired with the flag, a stub cannot cross a file boundary. Without it the suite is
 * one process and the trap comes back the moment a file registers a stub, so a silent removal of
 * the flag must fail here. The flag is proved to work on this repo's pin (1.4.4): the shared run
 * takes `Received: "Hola"` from another file's stub, the isolated run does not.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const testUnit = (): string => {
  const pkg = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
  ) as { scripts?: Record<string, string | undefined> };
  return pkg.scripts?.['test:unit'] ?? '';
};

/** Is `--isolate` passed to the `bun test src/` step (not merely present somewhere)? */
const runsIsolated = (script: string): boolean => /bun test src\/ --isolate(?:\s|$)/.test(script);

describe('the web unit script runs each test file isolated', () => {
  it('`test:unit` passes --isolate to the src/ run', () => {
    expect(runsIsolated(testUnit())).toBe(true);
  });

  it('goes red when the flag is dropped (negative control)', () => {
    const asItWas =
      'bun test src/ && TZ=America/New_York bun test src/components/ui/date-picker.test.ts';
    expect(runsIsolated(asItWas)).toBe(false);
  });

  it('still re-runs the timezone-pinned date-picker file after the suite', () => {
    expect(testUnit()).toContain(
      'TZ=America/New_York bun test src/components/ui/date-picker.test.ts',
    );
  });
});

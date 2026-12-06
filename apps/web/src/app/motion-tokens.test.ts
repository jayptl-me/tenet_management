import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LADDER_MS, durations, easings } from '../lib/motion-timing';

/**
 * The motion contract, guarded.
 *
 * Jay, 4 Dec: "Each component should open with its proper motion, butter smooth
 * motion. Opening, closing, hovering, any interaction throughout any UI shall be
 * fluid." A sentence that covers every control is a rule, so it needs one place
 * that fails when a component invents its own duration or the shared scale
 * drifts.
 *
 * Three jobs, and the third is what makes this a guard rather than decoration:
 *   1. read the real stylesheet and assert the ladder exists and is ordered;
 *   2. assert reduced motion really neutralises it;
 *   3. feed a deliberately broken copy through the same checks and require the
 *      checks to reject it. A check that has never failed is a claim.
 */

const CSS = readFileSync(join(__dirname, 'globals.css'), 'utf8');

/** Reads a `--name: <n>ms` token. Returns null when it is absent or not a number. */
function ms(css: string, token: string): number | null {
  const match = css.match(new RegExp(`--${token}:\\s*(\\d+)ms`));
  return match ? Number(match[1]) : null;
}

/** The y1 control point of a cubic-bezier easing, or null when it is not one. */
function overshootOf(css: string, token: string): number | null {
  const match = css.match(new RegExp(`--${token}:\\s*cubic-bezier\\(([^)]*)\\)`));
  if (!match) return null;
  const parts = match[1].split(',').map((part) => Number(part.trim()));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return null;
  return parts[1];
}

/**
 * Reduced motion has to be neutralised by the GLOBAL block - the one that
 * reaches `*::before` - not by any small per-component block. Reading the first
 * `@media (prefers-reduced-motion)` in the file would pass on a block that only
 * resets one class, so every block is examined and one of them must do the real
 * work.
 */
function reducedMotionNeutralises(css: string): boolean {
  const blocks = css.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/g) ?? [];
  return blocks.some(
    (block) =>
      /animation-duration:\s*0*\.?0*1ms|animation-duration:\s*0s/.test(block) &&
      /transition-duration:\s*0*\.?0*1ms|transition-duration:\s*0s/.test(block),
  );
}

/**
 * The ordering rule, in one place, so the negative control can run the very
 * same check against a broken copy instead of a hand-written imitation of it.
 */
function ladderOrderHolds(css: string) {
  const press = ms(css, 'duration-press') as number;
  const hover = ms(css, 'duration-hover') as number;
  const surface = ms(css, 'duration-surface') as number;
  const exit = ms(css, 'duration-exit') as number;
  const large = ms(css, 'duration-large') as number;
  if ([press, hover, surface, exit, large].includes(null as unknown as number)) return false;
  return (
    press < hover && // a press is the cheapest thing we do
    hover <= surface &&
    surface < large && // a panel arriving is the most expensive
    exit < surface && // leaving is always quicker than arriving
    large <= 300 // nothing a person does often may run past 300ms
  );
}

/**
 * The seconds copy against the stylesheet, in one place, so the negative control
 * runs this very check instead of a hand-written imitation of it.
 *
 * `durations` is what `motion/react` components pass as a duration; the
 * stylesheet is what CSS-animated components read. The old version of this test
 * divided `LADDER_MS` from the same file, so no edit anywhere could turn it red.
 * This compares the two files instead, which is the pair that can actually
 * drift.
 */
function secondsCopyMatches(css: string): boolean {
  return (Object.entries(durations) as Array<[string, number]>).every(([step, seconds]) => {
    const inStylesheet = ms(css, `duration-${step}`);
    return inStylesheet !== null && Math.abs(inStylesheet / 1000 - seconds) < 1e-9;
  });
}

describe('the interaction ladder', () => {
  test('every step a control may use exists', () => {
    for (const token of ['press', 'hover', 'surface', 'exit', 'large']) {
      expect(ms(CSS, `duration-${token}`)).not.toBeNull();
    }
  });

  test('the ordering says what the motion is for', () => {
    // a press is the cheapest thing we do; a panel arriving is the most expensive,
    // leaving is always quicker than arriving, and nothing frequent passes 300ms
    expect(ladderOrderHolds(CSS)).toBe(true);
  });

  test('there is a decelerate for arrivals and an accelerate for exits', () => {
    // a decelerating curve starts fast and lands softly
    expect(CSS).toContain('--ease-out-soft: cubic-bezier(0.05, 0.7, 0.1, 1)');
    // an accelerating curve starts slow: the right shape for anything leaving
    expect(CSS).toContain('--ease-in-soft: cubic-bezier(0.3, 0, 0.8, 0.15)');
  });

  test('the only overshoot is small enough to settle, not to wobble', () => {
    const overshoot = overshootOf(CSS, 'ease-overshoot');
    expect(overshoot).not.toBeNull();
    expect(overshoot as number).toBeGreaterThan(1);
    expect(overshoot as number).toBeLessThanOrEqual(1.35);
  });

  test('reduced motion actually switches transitions off', () => {
    expect(reducedMotionNeutralises(CSS)).toBe(true);
  });
});

describe('one ladder, two copies', () => {
  // The stylesheet is what CSS-animated components read; motion-timing.ts is
  // what motion/react-animated components read. Neither can read the other, so
  // they are two copies - and two copies that must match need a guard.
  test('the motion/react copy matches the stylesheet, value for value', () => {
    for (const [step, value] of Object.entries(LADDER_MS)) {
      expect([step, ms(CSS, `duration-${step}`)]).toEqual([step, value]);
    }
  });

  test('the seconds copy the components read is the stylesheet, divided by 1000', () => {
    expect(secondsCopyMatches(CSS)).toBe(true);
  });

  test('both copies write the same three curves', () => {
    expect(CSS).toContain(`cubic-bezier(${easings.outSoft.join(', ')})`);
    expect(CSS).toContain(`cubic-bezier(${easings.inSoft.join(', ')})`);
    expect(CSS).toContain(`cubic-bezier(${easings.overshoot.join(', ')})`);
  });

  test('a seconds copy that drifts from the stylesheet is rejected (negative control)', () => {
    // The exit is the step the shortest-lived edit changes, so drift it.
    const drifted = CSS.replace('--duration-exit: 120ms', '--duration-exit: 400ms');
    expect(drifted).not.toBe(CSS);
    // The real check, run on the drifted sheet: it has to notice.
    expect(secondsCopyMatches(drifted)).toBe(false);
  });
});

describe('the guard can fail (negative control)', () => {
  const fasterExitThanEnter = CSS.replace('--duration-exit: 120ms', '--duration-exit: 400ms');
  const wobblingOvershoot = CSS.replace(
    '--ease-overshoot: cubic-bezier(0.34, 1.3, 0.5, 1)',
    '--ease-overshoot: cubic-bezier(0.34, 2.2, 0.5, 1)',
  );
  // Every reduced-motion block gone.
  const noReducedMotion = CSS.replace(/@media \(prefers-reduced-motion: reduce\)[\s\S]*$/, '');
  // The subtle one: the per-component block stays, only the global neutraliser
  // is gone. A guard that reads the first `@media` in the file passes this
  // copy; a guard that reads the right block rejects it.
  const onlyTheClassBlockKept = CSS.replace(
    /@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/g,
    (block) => (/animation-duration/.test(block) ? '' : block),
  );

  test('an exit slower than the surface it closes is rejected', () => {
    // the same ordering check, on a copy whose exit is slower than its surface
    expect(ladderOrderHolds(fasterExitThanEnter)).toBe(false);
  });

  test('a wobbling overshoot is rejected', () => {
    expect(overshootOf(wobblingOvershoot, 'ease-overshoot') as number).toBeGreaterThan(1.35);
  });

  test('a stylesheet that forgets reduced motion is rejected', () => {
    expect(reducedMotionNeutralises(noReducedMotion)).toBe(false);
  });

  test('a stylesheet whose only reduced-motion block is a single class is rejected', () => {
    // it still has one ready-made `@media (prefers-reduced-motion)` block
    expect(onlyTheClassBlockKept).toContain('prefers-reduced-motion');
    expect(reducedMotionNeutralises(onlyTheClassBlockKept)).toBe(false);
  });
});

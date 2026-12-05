/**
 * The common-times popover must stay inside the field it belongs to.
 *
 * It hangs off the clock button, which sits at the field's *right* edge, so anchoring to that
 * button put the panel's right edge on the field's right edge and made it narrower than the field:
 * measured 2026-12-05 at 1440 wide, the chips strip was ~360 px against a 410 px field and read as
 * a detached card sitting on the helper text below. Aligning the button's left edge was worse -
 * the panel opened to the right and ran past the window.
 *
 * Radix positions a popover against its trigger, and the trigger is the button, so the panel needs
 * both a measured width and a measured offset back to the field's left edge. This file pins that
 * shape: the effect really measures on open, the panel really takes its width and its align offset
 * from that measurement, the collision margin is real, and the cap is a viewport cap. A predicate
 * written against the source is the only proof available here (`bun test`, no DOM); the settled
 * picture is the other half and the capture rail refuses a clip whose panel is not the field's
 * width and left edge.
 *
 * The self-review of 2026-12-05 found three ways this file stayed green while the defect returned:
 * deleting the single `measure();` call, a `max-w-fit` standing in for the cap, and a `NOW_LABEL`
 * constant defeating a `not.toContain("label: 'Now'")`. Each of those is now its own control.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = readFileSync(join(__dirname, 'TimePicker.tsx'), 'utf8');

/** Source with block and line comments removed, so a note cannot satisfy a check. */
function withoutComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

const CODE = withoutComments(SOURCE);

/** Which edge of the trigger the panel aligns to. `null` when it says nothing. */
function alignment(source: string): string | null {
  return /<Popover\.Content[\s\S]*?align="(\w+)"/.exec(source)?.[1] ?? null;
}

/** The margin, in px, the panel keeps from the window edge when it has to shift. */
function collisionPadding(source: string): number | null {
  const raw = /<Popover\.Content[\s\S]*?collisionPadding=\{(\d+)\}/.exec(source)?.[1];
  return raw === undefined ? null : Number(raw);
}

/** The cap on the panel's width - a viewport cap, not any `max-w-` at all. */
function widthCap(source: string): string | null {
  const content = /<Popover\.Content[\s\S]*?className="([^"]+)"/.exec(source)?.[1] ?? '';
  return /max-w-\[([^\]]+)\]/.exec(content)?.[1] ?? null;
}

function hasViewportCap(source: string): boolean {
  const cap = widthCap(source);
  // `max-w-fit` is a `max-w-`, but it caps nothing.
  return cap !== null && /(min|calc|clamp)\(/.test(cap) && /vw|100%/.test(cap);
}

/**
 * The panel takes its place from a measurement of the field.
 *
 * All six parts are load-bearing: the effect bails while the popover is shut, measures, reads both
 * rects, turns the difference into an align offset, drives the width from the measurement, and the
 * offset reaches the panel. A missing `measure()` call leaves the width at its initial value and the
 * panel narrower than the field - which is the defect, not a style choice.
 */
function anchoredToField(source: string): boolean {
  const code = withoutComments(source);
  const effect = /useLayoutEffect\(\(\) => \{([\s\S]*?)\}, \[open\]\)/.exec(code)?.[1] ?? '';
  return (
    /if \(!open\) return;/.test(effect) &&
    /measure\(\);/.test(effect) &&
    /fieldRef\.current\?\.getBoundingClientRect\(\)/.test(effect) &&
    /triggerRef\.current\?\.getBoundingClientRect\(\)/.test(effect) &&
    /field\.left - trigger\.left/.test(effect) &&
    /alignOffset=\{geometry\?\.offset/.test(code) &&
    /width: `\$\{geometry\.width\}px`/.test(code)
  );
}

/** The chip row's first chip is built from the clock, not from a literal. */
function readsClockForFirstChip(source: string): boolean {
  const code = withoutComments(source);
  const chips = /const chips = \[([\s\S]*?)\];/.exec(code)?.[1] ?? '';
  return (
    /const now = currentTimeHHmm\(\);/.test(code) &&
    /^\s*\{ label: now, time: now \}/.test(chips.trim()) &&
    // No quoted label anywhere in the row: a `NOW_LABEL` constant is the same defect renamed.
    !/['"][^'"]*['"]/.test(chips.replace(/QUICK_TIMES\.map\([\s\S]*?\)/, '')) &&
    !/['"]Now['"]/.test(code)
  );
}

/** The chip's transition class, whole, so a bare `transition-all` can be detected by name. */
function chipTransition(source: string): string | null {
  return /rounded-full border[^']*?(transition-[a-z[\]()\-.,]+)/.exec(source)?.[1] ?? null;
}

describe('the common-times popover stays inside its field', () => {
  it("aligns to the field's left edge, so the panel sits under the field", () => {
    expect(alignment(SOURCE)).toBe('start');
  });

  it('takes its place from a measurement of the field it belongs to', () => {
    expect(anchoredToField(SOURCE)).toBe(true);
  });

  it('keeps a real margin if it ever has to shift', () => {
    expect(collisionPadding(SOURCE)).not.toBeNull();
    expect(collisionPadding(SOURCE)!).toBeGreaterThanOrEqual(8);
  });

  it('cannot grow past the window', () => {
    expect(hasViewportCap(SOURCE)).toBe(true);
  });

  it('goes red on the old right-edge anchor (negative control)', () => {
    // The prop, not the sentence in the comment above it that also names the edge.
    const old = SOURCE.replace(/(<Popover\.Content\s*\n\s*)align="start"/, '$1align="end"');
    expect(old).not.toBe(SOURCE);
    expect(alignment(old)).toBe('end');
  });

  it('goes red when the width stops being measured (negative control)', () => {
    // Finding 3: deleting the one `measure();` call restored the narrow-panel defect with every
    // geometry assertion still green, because nothing proved the measurement was taken.
    const unmeasured = SOURCE.replace(/\n\s*measure\(\);/, '\n');
    expect(unmeasured).not.toBe(SOURCE);
    expect(anchoredToField(unmeasured)).toBe(false);
  });

  it('goes red when the align offset stops reaching the panel (negative control)', () => {
    const unshifted = SOURCE.replace(/alignOffset=\{geometry\?\.offset \?\? 0\}/, 'align="start"');
    expect(unshifted).not.toBe(SOURCE);
    expect(anchoredToField(unshifted)).toBe(false);
  });

  it('goes red on a zero margin (negative control)', () => {
    const current = collisionPadding(SOURCE)!;
    const flush = SOURCE.replace(`collisionPadding={${current}}`, 'collisionPadding={0}');
    expect(flush).not.toBe(SOURCE);
    expect(collisionPadding(flush)).toBe(0);
  });

  it('goes red when the width cap becomes a cap that caps nothing (negative control)', () => {
    // Finding 8: `max-w-fit` is a `max-w-`, and passed the old "mentions max-w" predicate.
    const cap = widthCap(SOURCE)!;
    expect(hasViewportCap(SOURCE)).toBe(true);
    const loose = SOURCE.replace(`max-w-[${cap}]`, 'max-w-fit');
    expect(loose).not.toBe(SOURCE);
    expect(hasViewportCap(loose)).toBe(false);
  });
});

describe('the first chip names the time it writes', () => {
  /* Two time fields on one form (check-in and check-out) each opened a row whose first chip said
     "Now", so a person could not tell which field the click would fill; and the date-time picker's
     footer already owns the word, where it sets the date too. */
  it('labels the live chip with the clock, not with the word Now', () => {
    expect(readsClockForFirstChip(SOURCE)).toBe(true);
  });

  it('goes red on the duplicate label (negative control)', () => {
    const old = SOURCE.replace(
      '{ label: now, time: now },',
      "{ label: 'Now', time: now },",
    );
    expect(old).not.toBe(SOURCE);
    expect(readsClockForFirstChip(old)).toBe(false);
  });

  it('goes red on the same defect behind a constant (negative control)', () => {
    // Finding 4: `const NOW_LABEL = 'Now'` defeated the old `not.toContain("label: 'Now'")`.
    const hidden = SOURCE.replace(
      '{ label: now, time: now },',
      '{ label: NOW_LABEL, time: now },',
    ).replace('const QUICK_TIMES', "const NOW_LABEL = 'Now';\nconst QUICK_TIMES");
    expect(hidden).not.toBe(SOURCE);
    expect(readsClockForFirstChip(hidden)).toBe(false);
  });

  it('reads the clock when the row is built, not at module load', () => {
    // A module-level constant would freeze at build time and the chip would offer yesterday's time.
    const marker = CODE.indexOf('export function TimeChips');
    expect(marker).toBeGreaterThan(0); // a renamed component must not shrink the region to nothing
    const header = CODE.slice(0, marker);
    expect(header).not.toMatch(/currentTimeHHmm\(\)/);
  });
});

describe('the chips animate on the shared ladder, not on every property', () => {
  it('names the properties it changes', () => {
    const transition = chipTransition(SOURCE);
    expect(transition).not.toBeNull();
    expect(transition).not.toBe('transition-all');
  });

  it('runs at the ladder hover step', () => {
    expect(SOURCE).toContain('duration-(--duration-hover)');
    expect(SOURCE).toContain('ease-(--ease-out-soft)');
  });

  it('goes red if a bare transition-all comes back (negative control)', () => {
    const current = chipTransition(SOURCE)!;
    const lazy = SOURCE.replace(current, 'transition-all');
    expect(lazy).not.toBe(SOURCE);
    expect(chipTransition(lazy)).toBe('transition-all');
  });

  it('still wraps, so five chips fit a narrow panel', () => {
    expect(SOURCE).toContain('flex flex-wrap gap-1.5');
  });
});

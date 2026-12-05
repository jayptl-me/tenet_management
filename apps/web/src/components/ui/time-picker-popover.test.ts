/**
 * The common-times popover must stay inside the field it belongs to.
 *
 * It hangs off the clock button, which sits at the field's *right* edge, so anchoring to that
 * button put the panel's right edge on the field's right edge and made it narrower than the field:
 * measured 2026-12-05 at 1440 wide, the chips strip was ~360 px against a 410 px field and read as
 * a detached card sitting on the helper text below. Anchoring the button's left edge was worse -
 * the panel opened to the right, ran past the window, and Radix shifted it back flush against the
 * window with the last chip clipped.
 *
 * The panel is now measured against the field: same left edge, same width, capped by the viewport.
 *
 * This repo has no DOM environment (`bun test`, no happy-dom or jsdom), so the panel's geometry
 * cannot be measured here. What is pinned instead is the four things that decide it: which edge
 * the panel aligns to, whether its width comes from the field, the margin a collision keeps, and
 * the width it may not exceed. Each check is a predicate over the source with a negative control
 * beside it, because a guard that cannot fail is not a guard.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = readFileSync(join(__dirname, 'TimePicker.tsx'), 'utf8');

/** Which edge of the trigger the panel aligns to. `undefined` when it says nothing. */
function alignment(source: string): string | null {
  return /<Popover\.Content[\s\S]*?align="(\w+)"/.exec(source)?.[1] ?? null;
}

/** The margin, in px, the panel keeps from the window edge when it has to shift. */
function collisionPadding(source: string): number | null {
  const raw = /<Popover\.Content[\s\S]*?collisionPadding=\{(\d+)\}/.exec(source)?.[1];
  return raw === undefined ? null : Number(raw);
}

/** Whether the panel content carries a maximum width at all. */
function hasMaxWidth(source: string): boolean {
  const content = /<Popover\.Content[\s\S]*?className="([^"]+)"/.exec(source)?.[1] ?? '';
  return /\bmax-w-\[/.test(content) || /\bmax-w-/.test(content);
}

/** The chip's transition class, whole, so a bare `transition-all` can be detected by name. */
function chipTransition(source: string): string | null {
  return /rounded-full border[^']*?(transition-[a-z[\]()\-.,]+)/.exec(source)?.[1] ?? null;
}

describe('the common-times popover stays inside its field', () => {
  it("aligns to the field's left edge, so the panel sits under the field", () => {
    expect(alignment(SOURCE)).toBe('start');
  });

  it('takes its width from the field it belongs to', () => {
    expect(SOURCE).toContain('containerRef={fieldRef}');
    expect(SOURCE).toContain("width: `${fieldWidth}px`");
    expect(SOURCE).toContain('fieldRef.current?.getBoundingClientRect().width');
  });

  it('keeps a real margin if it ever has to shift', () => {
    expect(collisionPadding(SOURCE)).not.toBeNull();
    expect(collisionPadding(SOURCE)!).toBeGreaterThanOrEqual(8);
  });

  it('cannot grow past the window', () => {
    expect(hasMaxWidth(SOURCE)).toBe(true);
  });

  it('goes red on the old right-edge anchor (negative control)', () => {
    // The prop, not the sentence in the comment above it that also names the edge.
    const old = SOURCE.replace(/(<Popover\.Content\s*\n\s*)align="start"/, '$1align="end"');
    expect(old).not.toBe(SOURCE);
    expect(alignment(old)).toBe('end');
  });

  it('goes red when the width stops being measured (negative control)', () => {
    // The shape that shipped: a fixed max width and no measurement, so the panel was narrower
    // than the field it belonged to and its right edge hung on the clock button.
    const unmeasured = SOURCE.replace(/style=\{fieldWidth[^}]*\}\s*/, '').replace(
      /getBoundingClientRect\(\)\.width/,
      '0',
    );
    expect(unmeasured).not.toBe(SOURCE);
    expect(unmeasured).not.toContain('getBoundingClientRect().width');
  });

  it('goes red on a zero margin (negative control)', () => {
    const flush = SOURCE.replace('collisionPadding={10}', 'collisionPadding={0}');
    expect(flush).not.toBe(SOURCE);
    expect(collisionPadding(flush)).toBe(0);
  });

  it('goes red when the width limit is taken away (negative control)', () => {
    const wide = SOURCE.replace(/max-w-\[min\([^\]]+\)\]/, '');
    expect(wide).not.toBe(SOURCE);
    expect(hasMaxWidth(wide)).toBe(false);
  });
});

describe('the first chip names the time it writes', () => {
  /* Two time fields on one form (check-in and check-out) each opened a row whose first chip said
     "Now", so a person could not tell which field the click would fill; and the date-time picker's
     footer already owns the word, where it sets the date too. */
  it('labels the live chip with the clock, not with the word Now', () => {
    expect(SOURCE).toContain('const now = currentTimeHHmm();');
    expect(SOURCE).toContain('{ label: now, time: now }');
    expect(SOURCE).not.toContain("label: 'Now'");
  });

  it('goes red on the duplicate label (negative control)', () => {
    const old = SOURCE.replace(
      'const now = currentTimeHHmm();',
      "const now = currentTimeHHmm();\n  const dup = [{ label: 'Now', time: now }];",
    );
    expect(old).not.toBe(SOURCE);
    expect(old).toContain("label: 'Now'");
  });

  it('reads the clock when the row is built, not at module load', () => {
    // A module-level constant would freeze at build time and the chip would offer yesterday's time.
    const header = SOURCE.slice(0, SOURCE.indexOf('export function TimeChips'));
    expect(header).not.toMatch(/^const NOW_TIME/m);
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
    const lazy = SOURCE.replace(
      /transition-\[border-color,background-color,color,box-shadow\]/,
      'transition-all',
    );
    expect(lazy).not.toBe(SOURCE);
    expect(chipTransition(lazy)).toBe('transition-all');
  });

  it('still wraps, so five chips fit a narrow panel', () => {
    expect(SOURCE).toContain('flex flex-wrap gap-1.5');
  });
});

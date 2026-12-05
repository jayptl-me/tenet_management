/**
 * The common-times popover must stay inside the field it belongs to.
 *
 * It hangs off the clock button, which sits at the field's *right* edge. Anchored to that button's
 * left edge the panel opened to the right, ran past the window, and Radix shifted it back to fit -
 * so it landed flush against the window edge, covered the helper text and left the last chip
 * clipped. Both themes showed it at 1440 wide, and in a narrow panel the five chips pushed the
 * panel wider still.
 *
 * This repo has no DOM environment (`bun test`, no happy-dom or jsdom), so the panel's geometry
 * cannot be measured here. What is pinned instead is the three things that decide it: which edge
 * the panel aligns to, the margin a collision keeps, and the width it may not exceed. Each check
 * is a predicate over the source with a negative control beside it, because a guard that cannot
 * fail is not a guard.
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
  it("aligns to the trigger's right edge, so it grows leftwards", () => {
    expect(alignment(SOURCE)).toBe('end');
  });

  it('keeps a real margin if it ever has to shift', () => {
    expect(collisionPadding(SOURCE)).not.toBeNull();
    expect(collisionPadding(SOURCE)!).toBeGreaterThanOrEqual(8);
  });

  it('cannot grow past the window', () => {
    expect(hasMaxWidth(SOURCE)).toBe(true);
  });

  it('goes red on the old left-edge anchor (negative control)', () => {
    const old = SOURCE.replace('align="end"', 'align="start"');
    expect(old).not.toBe(SOURCE);
    expect(alignment(old)).toBe('start');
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

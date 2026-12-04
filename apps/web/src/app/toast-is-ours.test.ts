/**
 * The toast is ours: one entry point, one ladder.
 *
 * Measured at dffcc25d, before this unit: **19** files imported `sonner`
 * directly - the toaster mount in `components/shared/AppProviders.tsx` and 18
 * pages/components calling `toast.success` / `toast.error` / `toast.info` - and
 * our own `components/ui/Toast.tsx` had **0** callers. The product showed
 * sonner's card and sonner's motion while our card sat unused. After this unit:
 * **1** importer, the wrapper, and every call site goes through it.
 *
 * Two jobs, each written to fail before the change and pass after it:
 *   1. exactly one module may know sonner exists (a source scan, in the same
 *      shape as `no-native-time-inputs.test.ts`);
 *   2. the toast's motion lives on the shared ladder, moves only transform and
 *      opacity, keeps sonner's `--y` stacking offset inside every transform,
 *      and collapses to a still frame under reduced motion (the shape of
 *      `motion-tokens.test.ts`, negative controls included).
 */
import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname, '..');
const CSS = readFileSync(join(__dirname, 'globals.css'), 'utf8');
const SOURCE_FILE = /\.(ts|tsx)$/;
const TEST_FILE = /\.test\.tsx?$/;

/** The one module allowed to know sonner exists. */
const WRAPPER = 'components/ui/Toast.tsx';

// Built from parts so this file's own text cannot satisfy or trip its own scan.
const SONNER = new RegExp(`from\\s+['"]${['son', 'ner'].join('')}['"]`);

/** One file's text in, the sonner imports it holds out, as `file:line`. */
function sonnerImportersIn(text: string, file: string): string[] {
  return text
    .split('\n')
    .map((line, index) => (SONNER.test(line) ? `${file}:${index + 1}` : null))
    .filter((hit): hit is string => hit !== null);
}

function sourceFiles(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      sourceFiles(full, found);
      continue;
    }
    if (!SOURCE_FILE.test(entry.name) || TEST_FILE.test(entry.name)) continue;
    found.push(full);
  }
  return found;
}

describe('the toast has exactly one entry point', () => {
  it('only the wrapper imports sonner', () => {
    const importers = sourceFiles(SRC).flatMap((file) =>
      sonnerImportersIn(readFileSync(file, 'utf8'), relative(SRC, file)),
    );

    expect(importers.map((hit) => hit.split(':')[0])).toEqual([WRAPPER]);
  });

  it('the scanner catches a second importer and passes our own module (negative control)', () => {
    const foreign = ['import { toast } ', 'from ', "'sonner';"].join('');
    expect(sonnerImportersIn(foreign, 'page.tsx')).toEqual(['page.tsx:1']);

    const ours = ['import { toast } ', 'from ', "'@/components/ui/Toast';"].join('');
    expect(sonnerImportersIn(ours, 'page.tsx')).toEqual([]);
  });
});

// ── The motion contract, read off the real stylesheet ──────────────────────
//
// The toast block is delimited in globals.css so the guard reads the rules it
// polices, not a copy of them. Sonner owns the outer <li>, the stacking offset
// (`--y`) and the moment the node leaves the DOM (200ms after it marks the
// toast removed), so our exit has to finish inside that window and every
// transform we write has to carry `var(--y)` or the stack collapses.
const TOAST_START = '/* ── M-4 · Toasts';
const TOAST_END = '/* ── end M-4 · Toasts';

function toastBlock(css: string): string {
  const start = css.indexOf(TOAST_START);
  const end = css.indexOf(TOAST_END, start + 1);
  return start === -1 || end === -1 ? '' : css.slice(start, end);
}

/** One keyframe's body, read from the block only. */
function keyframe(block: string, name: string): string {
  return new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`).exec(block)?.[1] ?? '';
}

/** Properties that re-lay-out the page when animated; never allowed here. */
const LAYOUT = /\b(?:width|height|margin|padding|top|right|bottom|left|inset|font-size)\s*:/;

/**
 * The whole motion rule in one place, so the negative control runs the very
 * same check against a broken copy instead of a hand-written imitation.
 */
function motionIsOurs(css: string): boolean {
  const block = toastBlock(css);
  if (!block) return false;

  for (const name of ['toast-in', 'toast-out']) {
    const body = keyframe(block, name);
    if (!body) return false;
    if (LAYOUT.test(body)) return false;
    const transforms = body.match(/transform:\s*[^;]+;/g) ?? [];
    if (transforms.length < 2) return false;
    // The stack: every transform reads sonner's per-toast offset.
    if (!transforms.every((line) => line.includes('var(--y)'))) return false;
  }

  if (
    !/\.pg-toast\[data-mounted='true'\]\s*\{[^}]*animation:\s*toast-in var\(--duration-large\) var\(--ease-overshoot\)/.test(
      block,
    )
  ) {
    return false;
  }

  const removed =
    /\.pg-toast\[data-removed='true'\]\s*\{([^}]*)\}/.exec(block)?.[1] ?? '';
  if (!/animation:\s*toast-out var\(--duration-exit\) var\(--ease-in-soft\)/.test(removed)) {
    return false;
  }
  // Sonner moves --y to its gone position on removal; without this hold the
  // card jumps before it fades.
  if (!/--y:\s*translateY\(0\)/.test(removed)) return false;

  // No hand-written duration: every clock tick comes off the ladder.
  return !/\b(?:animation|transition):[^;]*\d+m?s/.test(block);
}

/** Reduced motion has to leave a still frame, not sonner's own 400ms fade. */
function reducedMotionStills(css: string): boolean {
  const blocks = css.match(/@media \(prefers-reduced-motion: reduce\)\s*\{[\s\S]*?\n\}/g) ?? [];
  return blocks.some(
    (block) => /\.pg-toast\[data-mounted='true'\]/.test(block) && /animation:\s*none/.test(block),
  );
}

/** A copy of the real toast block with one edit, so a control breaks the rules. */
function withToastBlock(edit: (block: string) => string): string {
  const block = toastBlock(CSS);
  return block ? CSS.replace(block, edit(block)) : CSS;
}

describe('the toast moves on the shared ladder', () => {
  it('the block exists and both keyframes are ours', () => {
    const block = toastBlock(CSS);
    expect(block).not.toBe('');
    expect(keyframe(block, 'toast-in')).toContain('opacity');
    expect(keyframe(block, 'toast-out')).toContain('opacity');
  });

  it('animates transform and opacity only, never a layout property', () => {
    expect(motionIsOurs(CSS)).toBe(true);
  });

  it('keeps the stacking offset inside every transform', () => {
    for (const name of ['toast-in', 'toast-out']) {
      const transforms = keyframe(toastBlock(CSS), name).match(/transform:\s*[^;]+;/g) ?? [];
      expect(transforms.length).toBeGreaterThanOrEqual(2);
      for (const line of transforms) expect(line).toContain('var(--y)');
    }
  });

  it('arrives on the large rung and leaves on the exit rung', () => {
    const block = toastBlock(CSS);
    expect(block).toContain('toast-in var(--duration-large) var(--ease-overshoot)');
    expect(block).toContain('toast-out var(--duration-exit) var(--ease-in-soft)');
    expect(block).not.toMatch(/\b(?:animation|transition):[^;]*\d+m?s/);
  });

  it('a still frame under prefers-reduced-motion', () => {
    expect(reducedMotionStills(CSS)).toBe(true);
  });
});

describe('the toast guard can fail (negative control)', () => {
  const movedLayout = withToastBlock((block) =>
    block.replace('opacity: 0;', 'opacity: 0;\n    height: 12px;'),
  );
  const droppedStackOffset = withToastBlock((block) =>
    block.replace(
      'transform: var(--y) translateY(0) scale(1);',
      'transform: translateY(0) scale(1);',
    ),
  );
  const handWrittenDuration = withToastBlock((block) =>
    block.replace('var(--duration-large)', '400ms'),
  );
  const jumpsBeforeFading = withToastBlock((block) => block.replace('--y: translateY(0);', ''));
  const noStillFrame = CSS.replace(
    ".pg-toast[data-mounted='true'],",
    '.pg-toast-in-reduced-motion,',
  );

  it('a keyframe that animates height is rejected', () => {
    expect(movedLayout).not.toBe(CSS);
    expect(motionIsOurs(movedLayout)).toBe(false);
  });

  it('a transform without var(--y) is rejected', () => {
    expect(droppedStackOffset).not.toBe(CSS);
    expect(motionIsOurs(droppedStackOffset)).toBe(false);
  });

  it('an exit that reads the gone offset and jumps before fading is rejected', () => {
    expect(jumpsBeforeFading).not.toBe(CSS);
    expect(motionIsOurs(jumpsBeforeFading)).toBe(false);
  });

  it('a duration written by hand instead of read off the ladder is rejected', () => {
    expect(handWrittenDuration).not.toBe(CSS);
    expect(motionIsOurs(handWrittenDuration)).toBe(false);
  });

  it('a stylesheet with no still frame for the toast is rejected', () => {
    expect(noStillFrame).not.toBe(CSS);
    expect(reducedMotionStills(noStillFrame)).toBe(false);
  });

  it('a stylesheet with no toast block at all is rejected', () => {
    expect(motionIsOurs('/* nothing here */')).toBe(false);
  });
});

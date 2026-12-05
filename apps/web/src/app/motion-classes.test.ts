/**
 * Every motion class the stylesheet declares is a gesture some component
 * actually performs.
 *
 * The round-3 motion audit, F7: `globals.css` documented `.motion-fade` and
 * `.control-lift`, each with a comment explaining the gesture, and no component
 * used either. A stylesheet that names a gesture nobody makes is decoration
 * that reads like coverage - and the audit could not tell them apart from the
 * classes that do work.
 *
 * `.motion-fade` was not reused for the Modal scrim on purpose: the scrim is
 * animated by `motion/react` through the `modalOverlay` variants
 * (`components/ui/Modal.tsx:58-65`), and a CSS keyframe on the same element
 * would beat the inline style and silently replace the JS animation. Where no
 * CSS-animated caller exists, the class goes.
 *
 * `.motion-rise` followed the same way. It was the toast's entrance, and the
 * toast unit (`b17ea8a7`) replaced that with its own `.pg-toast` card driven by
 * the `toast-in` / `toast-out` keyframes on the same ladder tokens, so the
 * class lost its only caller and went with the keyframes it used.
 *
 * The check and the negative control run the same function, so the control
 * proves the scanner rather than a copy of its rules.
 */
import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname, '..');
const CSS_PATH = join(__dirname, 'globals.css');
const SOURCE_FILE = /\.(ts|tsx)$/;
const TEST_FILE = /\.test\.tsx?$/;

/** A class rule that starts a line: `.motion-pop {`, `.control-press:active {`. */
const DECLARED = /^\.((?:motion|control)[a-z-]*)/gm;

function declaredClasses(css: string): Array<{ name: string; line: number }> {
  const found: Array<{ name: string; line: number }> = [];
  for (const match of css.matchAll(DECLARED)) {
    const line = css.slice(0, match.index ?? 0).split('\n').length;
    if (!found.some((entry) => entry.name === match[1])) found.push({ name: match[1], line });
  }
  return found;
}

/** Classes declared in the stylesheet that no source file mentions. */
function unusedClasses(css: string, sources: Iterable<[string, string]>): string[] {
  const texts = [...sources].map(([file, text]) => ({ file, text }));
  return declaredClasses(css)
    .filter((entry) => !texts.some(({ text }) => new RegExp(`\\b${entry.name}\\b`).test(text)))
    .map((entry) => `${entry.name} (globals.css:${entry.line})`);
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

describe('the stylesheet ships only gestures the app performs', () => {
  const css = readFileSync(CSS_PATH, 'utf8');
  const sources = sourceFiles(SRC).map(
    (file) => [relative(SRC, file), readFileSync(file, 'utf8')] as [string, string],
  );

  it('no motion or control class is dead CSS', () => {
    expect(unusedClasses(css, sources)).toEqual([]);
  });

  it('the classes that do work are still declared', () => {
    // Deleting a dead one must not take a performed class with it.
    const names = declaredClasses(css).map((entry) => entry.name);
    for (const performed of ['motion-pop', 'motion-picker', 'control-press']) {
      expect(names).toContain(performed);
    }
  });

  it('catches a class nobody performs (negative control)', () => {
    // The shape that shipped until F7 was fixed: a documented class, no caller.
    const withDeadClass = [
      '.motion-pop {',
      '  transform-origin: top center;',
      '}',
      '.motion-fade[data-state="open"] {',
      '  animation: motion-fade-in 120ms ease-out;',
      '}',
    ].join('\n');
    const performed = new Map([['components/ui/Select.tsx', 'className="motion-pop z-50"']]);

    expect(unusedClasses(withDeadClass, performed)).toEqual(['motion-fade (globals.css:4)']);
    // The class that is performed is not reported.
    expect(unusedClasses(withDeadClass, performed)).not.toContain('motion-pop (globals.css:1)');
  });
});

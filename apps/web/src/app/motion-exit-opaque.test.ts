/**
 * A panel that hangs over a form may not fade its whole opaque surface on the
 * way out, because every frame of that fade prints the form's own labels
 * through the list.
 *
 * Measured 2026-12-05 on /payments/new: mid-close, the tenant list sat at about
 * half opacity and "Select Payable Invoice", "Settlement Details" and the
 * payment time were all legible between the rows. The exit keyframes went
 * straight from opacity 1 to opacity 0, so half way through the exit the panel
 * was a translucent window onto the page underneath it.
 *
 * The rule this guard holds: an exit keeps the surface fully opaque past 60% of
 * its run, and it leaves by changing geometry there - the panel really loses
 * height, or leaves the frame - rather than by dissolving. The fade that is
 * left belongs to the last fraction of the run.
 *
 * Two things make this guard bite rather than describe (self-review 2026-12-05,
 * findings 1, 2, 5, 10, 15, 16):
 *
 *   - the keyframes are **discovered from the stylesheet**, by reading the
 *     `animation:` of every `.motion-*[data-state='closed']` rule. Re-pointing
 *     `.motion-pop[data-state='closed']` at a fade therefore lands a new name in
 *     this list and fails, instead of leaving a four-green fade in place;
 *   - a collapse must be measurable: a `clip-path: inset(...)` counts only if
 *     its bottom edge covers at least 30% of the surface, so the no-op
 *     `inset(0 0 0 0)` that is also written at `from` cannot satisfy it.
 *
 * Exempt by name: `.pg-toast[data-removed='true']` uses `toast-out`, a
 * whole-surface fade. A toast is a small self-contained card that must leave
 * the screen and never sits over a form's own rows; it is listed here so the
 * exemption is a decision with a reason, not an oversight.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const CSS_PATH = join(__dirname, 'globals.css');

/** Panel exits whose surface must not dissolve over the page. */
const PANEL_CLASSES = ['motion-pop', 'motion-picker'] as const;

/** The one documented exemption, with its reason. */
const EXEMPT = {
  'pg-toast': 'a small self-contained card that must leave the screen; it never covers a form',
} as const;

type Stop = { at: number; opacity: number | null; body: string };

/** Strip block comments so a comment inside a block cannot assert a property. */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** The keyframe name a panel class animates to on close, read from the stylesheet. */
function exitKeyframe(css: string, className: string): string {
  const rule = new RegExp(
    `\\.${className}\\[data-state=['"]?closed['"]?\\]\\s*\\{([^{}]*)\\}`,
  ).exec(css);
  if (!rule) throw new Error(`no .${className}[data-state='closed'] rule in globals.css`);
  const animation = /animation\s*:\s*([\w-]+)/.exec(rule[1]);
  if (!animation) throw new Error(`.${className}[data-state='closed'] declares no animation`);
  return animation[1];
}

/** Every `from`, `to` and `NN%` stop of one `@keyframes` block, in order. */
function keyframeStops(css: string, name: string): Stop[] {
  const opener = new RegExp(`@keyframes\\s+${name}\\s*\\{`).exec(css);
  if (!opener) throw new Error(`@keyframes ${name} not found in globals.css`);
  let depth = 0;
  let end = css.length;
  for (let i = opener.index + opener[0].length - 1; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  const block = stripComments(css.slice(opener.index + opener[0].length, end));
  const stops: Stop[] = [];
  const stopRe = /(from|to|\d+(?:\.\d+)?%)\s*\{([^{}]*)\}/g;
  for (const match of block.matchAll(stopRe)) {
    const label = match[1];
    const at = label === 'from' ? 0 : label === 'to' ? 1 : Number(label.slice(0, -1)) / 100;
    const declared = /opacity\s*:\s*([0-9.]+)/.exec(match[2]);
    stops.push({ at, opacity: declared ? Number(declared[1]) : null, body: match[2] });
  }
  return stops;
}

/**
 * How much of the surface a stop has actually taken away, 0 to 1.
 *
 * Geometry only, and only geometry that shrinks the panel: an `inset()` covers
 * the bottom edge, `height: 0` / `max-height: 0` removes it, a `scaleY(0)` or a
 * full `translateY(-100%)` takes it out of frame. A scale of 0.99 is not a
 * collapse and scores 0.
 */
function coveredAt(body: string): number {
  const inset = /clip-path\s*:\s*inset\(([^)]*)\)/.exec(body);
  if (inset) {
    const parts = inset[1]
      .trim()
      .split(/\s+/)
      .map((p) => (p.endsWith('%') ? Number(p.slice(0, -1)) / 100 : 0));
    // inset(top right bottom left): the bottom edge is the third value, or the
    // first when only one is given.
    const bottom = parts.length === 1 ? parts[0] : (parts[2] ?? 0);
    return bottom;
  }
  if (/max-height\s*:\s*0\b/.test(body) || /(^|[^-\w])height\s*:\s*0\b/.test(body)) return 1;
  const scaleY = /scaleY\(\s*([0-9.]+)\s*\)/.exec(body);
  if (scaleY && Number(scaleY[1]) === 0) return 1;
  if (/translateY\(\s*-\s*100%\s*\)/.test(body)) return 1;
  return 0;
}

/**
 * What is wrong with this exit, in a person's words. Empty means the rule holds.
 * Kept as free text so a failure names the defect instead of a line number.
 */
function exitProblems(stops: Stop[]): string[] {
  const problems: string[] = [];
  if (stops.length < 2) {
    problems.push('fewer than two stops: there is no run to judge');
    return problems;
  }
  const early = stops.filter((s) => s.at < 0.6);
  const fadedEarly = early.filter((s) => s.opacity !== null && s.opacity < 1);
  if (fadedEarly.length > 0) {
    problems.push(
      `the surface is translucent at ${fadedEarly.map((s) => `${Math.round(s.at * 100)}%`).join(', ')}: ` +
        'the page behind the panel reads through it',
    );
  }
  const heldOpen = stops.some((s) => s.at > 0.6 && s.opacity === 1);
  if (!heldOpen) {
    problems.push('no stop beyond 60% still holds opacity 1: the whole run is a fade');
  }
  const collapsed = stops.some((s) => s.at > 0.6 && s.opacity === 1 && coveredAt(s.body) >= 0.3);
  if (!collapsed) {
    problems.push(
      'nothing collapses past 60%: the panel sits still and dims (a scale of 0.99 or a ' +
        'zero inset is not a collapse)',
    );
  }
  return problems;
}

describe('a panel exit never shows the page through itself', () => {
  const css = readFileSync(CSS_PATH, 'utf8');

  it('finds the exit keyframe the stylesheet actually wires each panel to', () => {
    // Discovered, never listed: re-pointing a panel at a fade fails this file.
    const wired = PANEL_CLASSES.map((name) => exitKeyframe(css, name));
    expect(wired).toEqual(['motion-pop-out', 'motion-picker-out']);
    for (const name of wired) expect(css).toContain(`@keyframes ${name}`);
  });

  for (const className of PANEL_CLASSES) {
    it(`${className} holds the surface opaque until the panel has mostly gone`, () => {
      const name = exitKeyframe(css, className);
      expect(exitProblems(keyframeStops(css, name))).toEqual([]);
    });
  }

  it('the toast exemption is still the rule it was granted for', () => {
    // If the toast is ever re-pointed at a panel keyframe this still holds; if a
    // panel is ever given the toast's fade, the loop above fails instead.
    for (const className of Object.keys(EXEMPT)) {
      expect(css).toContain(`.${className}[data-removed='true']`);
    }
  });

  it('catches the shape that shipped on 2026-12-05 (negative control)', () => {
    // The exact defect, transcribed: two stops, opaque to invisible.
    const shipped = [
      '@keyframes motion-pop-out {',
      '  from {',
      '    opacity: 1;',
      '    transform: translateY(0) scale(1);',
      '  }',
      '  to {',
      '    opacity: 0;',
      '    transform: translateY(2px) scale(0.98);',
      '  }',
      '}',
    ].join('\n');

    const problems = exitProblems(keyframeStops(shipped, 'motion-pop-out'));
    expect(problems.join(' | ')).toContain('the whole run is a fade');
    expect(problems.join(' | ')).toContain('nothing collapses');
  });

  it('catches a late fade whose only geometry is a no-op inset (negative control)', () => {
    // The shape the previous version of this guard accepted: held opacity 1 and a
    // clip-path that covers nothing, which reads as compliant to a substring test.
    const dimOnly = [
      '@keyframes motion-picker-out {',
      '  from { opacity: 1; transform: scale(1); clip-path: inset(0 0 0 0); }',
      '  80% { opacity: 1; transform: scale(0.99); clip-path: inset(0 0 0 0); }',
      '  to { opacity: 0; transform: scale(0.98); }',
      '}',
    ].join('\n');

    const problems = exitProblems(keyframeStops(dimOnly, 'motion-picker-out'));
    expect(problems.join(' | ')).toContain('nothing collapses');
  });

  it('goes red when a panel is re-pointed at a fade (negative control)', () => {
    // Finding 1: the wiring, not only the keyframe body, has to be read.
    const repointed = css.replace(
      ".motion-pop[data-state='closed'] {\n  animation: motion-pop-out",
      ".motion-pop[data-state='closed'] {\n  animation: toast-out",
    );
    expect(repointed).not.toBe(css);
    expect(exitKeyframe(repointed, 'motion-pop')).toBe('toast-out');
    expect(exitProblems(keyframeStops(repointed, 'toast-out')).join(' | ')).toContain(
      'nothing collapses',
    );
  });

  it('does not read a property out of a comment (negative control)', () => {
    // Finding 10: a block comment naming a clip-path inside the stop must not count.
    const commented = [
      '@keyframes motion-pop-out {',
      '  from { opacity: 1; }',
      '  80% { opacity: 1; /* clip-path: inset(0 0 90% 0) */ }',
      '  to { opacity: 0; }',
      '}',
    ].join('\n');
    const problems = exitProblems(keyframeStops(commented, 'motion-pop-out'));
    expect(problems.join(' | ')).toContain('nothing collapses');
  });
});

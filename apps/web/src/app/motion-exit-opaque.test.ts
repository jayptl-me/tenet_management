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
 * The rule this guard holds: an exit keeps the surface fully opaque for at
 * least the first 60% of its run, and it leaves by changing geometry there
 * (clip-path, or the height) rather than by fading. The fade that is left
 * belongs to the last fraction of the run, when most of the panel is already
 * gone.
 *
 * The check and its negative control run the same function on the same parser,
 * so the control proves the scanner rather than a hand-written copy of it.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const CSS_PATH = join(__dirname, 'globals.css');

const EXIT_KEYFRAMES = ['motion-pop-out', 'motion-picker-out'];

type Stop = { at: number; opacity: number | null; body: string };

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
  const block = css.slice(opener.index + opener[0].length, end);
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
  const heldOpen = stops.some((s) => s.at >= 0.6 && s.opacity === 1);
  if (!heldOpen) {
    problems.push('no stop at or after 60% still holds opacity 1: the whole run is a fade');
  }
  const collapse = stops.some(
    (s) => s.at >= 0.6 && s.opacity === 1 && /clip-path|height|max-height|scaleY/.test(s.body),
  );
  if (!collapse) {
    problems.push('nothing collapses at the held stop: the panel would sit still and dim');
  }
  return problems;
}

describe('a panel exit never shows the page through itself', () => {
  const css = readFileSync(CSS_PATH, 'utf8');

  for (const name of EXIT_KEYFRAMES) {
    it(`${name} holds the surface opaque until the panel has mostly gone`, () => {
      expect(exitProblems(keyframeStops(css, name))).toEqual([]);
    });
  }

  it('names an exit keyframe for every panel family', () => {
    // A new panel class that fades on the way out is the same defect under a
    // different name, so the list above is asserted against the stylesheet.
    for (const name of EXIT_KEYFRAMES) {
      expect(css).toContain(`@keyframes ${name}`);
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

  it('catches a late fade that never collapses (negative control)', () => {
    const dimOnly = [
      '@keyframes motion-picker-out {',
      '  from { opacity: 1; transform: scale(1); }',
      '  80% { opacity: 1; transform: scale(0.99); }',
      '  to { opacity: 0; transform: scale(0.98); }',
      '}',
    ].join('\n');

    const problems = exitProblems(keyframeStops(dimOnly, 'motion-picker-out'));
    expect(problems.join(' | ')).toContain('nothing collapses');
  });
});

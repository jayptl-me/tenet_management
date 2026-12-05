/**
 * Every admin page starts 24px below the top bar.
 *
 * The picture review of the Notices list (2026-12-05) measured the page title sitting flush against
 * the sticky top bar's bottom border, with no room under it. The title is the first thing on every
 * admin page, so the room belongs to the shell's one content band rather than to nine pages.
 *
 * Two things this file pins:
 *   - the outer band carries the top padding, and the bottom padding it always had;
 *   - a page that nests its own `ContentFrame` for a context rail still gets exactly one band, so the
 *     padding cannot be applied twice by a nested frame.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FRAME = readFileSync(join(__dirname, 'ContentFrame.tsx'), 'utf8');

/** The class strings of the outer band, read from the one div that carries `data-content-frame="band"`. */
function bandClasses(source: string): string {
  const at = source.indexOf('data-content-frame="band"');
  if (at < 0) return '';
  const before = source.slice(0, at);
  const start = before.lastIndexOf('className={clsx(');
  if (start < 0) return '';
  // Only the quoted literals count, and a comment may carry an apostrophe ("bar's border"), so the
  // line comments come out before the literals are read.
  const code = before.slice(start).replace(/\/\/[^\n]*/g, '');
  return [...code.matchAll(/'([^']*)'/g)].map((match) => match[1]).join(' ');
}

/** True when a nested frame renders the band div instead of only the grid. */
function nestedRendersBand(source: string): boolean {
  const at = source.indexOf('if (nested) {');
  if (at < 0) return true;
  const body = source.slice(at, source.indexOf('\n  }', at));
  return body.includes('data-content-frame="band"');
}

describe('the admin content band leaves room under the top bar', () => {
  it('carries its own top padding, once, on the outer band', () => {
    const classes = bandClasses(FRAME);
    expect(classes).not.toBe('');
    expect(classes).toContain('pt-6');
    expect(classes).toContain('pb-24');
  });

  it('does not give a nested frame a second band', () => {
    expect(nestedRendersBand(FRAME)).toBe(false);
  });

  it('goes red on the frame that shipped with no top padding (negative control)', () => {
    const flush = FRAME.replace("'mx-auto w-full px-6 pt-6 pb-24'", "'mx-auto w-full px-6 pb-24'");
    expect(flush).not.toBe(FRAME);
    expect(bandClasses(flush)).not.toContain('pt-6');
  });

  it('goes red when a nested frame starts drawing the band again (negative control)', () => {
    const doubled = FRAME.replace(
      'if (nested) {\n    return <NestedFrameContext.Provider value={true}>{grid}</NestedFrameContext.Provider>;',
      'if (nested) {\n    return (\n      <div data-content-frame="band">{grid}</div>\n    );',
    );
    expect(doubled).not.toBe(FRAME);
    expect(nestedRendersBand(doubled)).toBe(true);
  });
});

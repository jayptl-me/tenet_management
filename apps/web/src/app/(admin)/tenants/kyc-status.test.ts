/**
 * The tenant KYC card says two facts, not four sentences.
 *
 * The picture review of 2026-12-05 scored this screen 4 out of 10. The card opened with one grey
 * paragraph — "The identity is not verified yet. The office verifies only when both documents are
 * uploaded: the identity document is missing, the photo is missing. Verification is stamped here and
 * the resident is notified. A resident who uploads their own document from the portal flips the state
 * back to unverified; an upload from the office replaces the file and leaves the verdict as it is." —
 * so the two facts that decide whether anything can be done sat in the middle of the explanation, and
 * the explanation had to be read to find them.
 *
 * What the card shows now: two chips (the identity document, the photo — each uploaded or missing),
 * one sentence with the consequence that stops the wrong upload, and the rest behind a question mark
 * (Jay's rule Q44 = A: one mistake-stopping sentence visible, the rest behind a question mark).
 *
 * Two things this file pins, because either alone would let the paragraph come back:
 *   - the chips are built from the two booleans the page already computes, and both labels are used;
 *   - the old paragraph's closing claim is gone from the page, not merely shortened.
 *
 * The admin top bar is here too: the same review found the bar translucent, with the deposit and
 * unpaid figures of the page scrolled visibly through it.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PAGE = readFileSync(join(__dirname, '[id]', 'page.tsx'), 'utf8');
const LAYOUT = readFileSync(join(__dirname, '..', 'layout.tsx'), 'utf8');
const HINT = readFileSync(
  join(__dirname, '..', '..', '..', 'components', 'ui', 'InfoHint.tsx'),
  'utf8',
);

/** The two facts the card must state as chips rather than as prose. */
function chipLabels(source: string): string[] {
  return [...source.matchAll(/<DocumentStatus label="([^"]+)" present=\{(\w+)\}\s*\/>/g)].map(
    (match) => match[1],
  );
}

/** The paragraph that used to open the card, by a sentence that only it carried. */
function hasOldParagraph(source: string): boolean {
  return /Verification is\s+stamped here and the resident is notified/.test(
    source.replace(/\s+/g, ' '),
  );
}

/** The top bar's class list, read from the one `<header>` the admin layout renders. */
function headerClasses(source: string): string {
  return /<header className="([^"]+)"/.exec(source)?.[1] ?? '';
}

describe('the tenant KYC card states the two facts as chips', () => {
  it('labels both documents and reads each from the page’s own boolean', () => {
    expect(chipLabels(PAGE)).toEqual(['Identity document', 'Photo']);
    expect(PAGE).toContain('present={hasIdDocument}');
    expect(PAGE).toContain('present={hasPhoto}');
  });

  it('no longer carries the paragraph it replaced', () => {
    expect(hasOldParagraph(PAGE)).toBe(false);
  });

  it('keeps the one consequence sentence that stops the wrong upload', () => {
    expect(PAGE).toContain('replaces the file and keeps the verdict');
  });

  it('puts the rest behind a question mark', () => {
    expect(PAGE).toContain('<InfoHint label="How verification works">');
    expect(HINT).toContain('className="motion-pop z-50');
  });

  it('goes red on the paragraph coming back (negative control)', () => {
    const back = PAGE.replace(
      '<DocumentStatus label="Photo" present={hasPhoto} />',
      '<DocumentStatus label="Photo" present={hasPhoto} />{/* Verification is stamped here and the resident is notified. */}',
    );
    expect(back).not.toBe(PAGE);
    expect(hasOldParagraph(back)).toBe(true);
  });

  it('goes red when a chip stops reading its boolean (negative control)', () => {
    const hardcoded = PAGE.replace('present={hasPhoto}', 'present={true}');
    expect(hardcoded).not.toBe(PAGE);
    expect(chipLabels(hardcoded)).toEqual(['Identity document', 'Photo']);
    expect(hardcoded).not.toContain('present={hasPhoto}');
  });
});

describe('the admin top bar is opaque', () => {
  it('paints the bar with a solid surface and no backdrop blur', () => {
    const classes = headerClasses(LAYOUT);
    expect(classes).not.toBe('');
    expect(classes).toContain('bg-(--color-card-bg)');
    expect(classes).not.toContain('backdrop-blur');
    expect(classes).not.toContain('--glass-bg');
  });

  it('goes red on the glass bar that shipped (negative control)', () => {
    const glass = LAYOUT.replace('bg-(--color-card-bg) px-6 py-3', 'bg-(--glass-bg) px-6 py-3');
    expect(glass).not.toBe(LAYOUT);
    expect(headerClasses(glass)).toContain('--glass-bg');
    expect(
      headerClasses(
        glass.replace(
          'bg-(--glass-bg) px-6 py-3',
          'bg-(--glass-bg) px-6 py-3 backdrop-blur-(--glass-blur)',
        ),
      ),
    ).toContain('backdrop-blur');
  });
});

/**
 * The laundry edit screen says one thing about consequences, not three paragraphs.
 *
 * Jay's 5 Dec review of this screen scored it 4 for taste and 4 for look, and asked for two things
 * that are cheap to undo by accident:
 *
 *   - "Replace the three paragraphs with one 'Saves to audit log, resident notified on Confirmed'
 *     line" - the block began "What the save commits." and ran to three paragraphs, most of which
 *     repeated refusals the form's own fields already print when they fire;
 *   - "Move Resident, Room, Phone into a 3-column strip" - three full-width label/value rows took a
 *     third of the card to say a name, a room and a phone number.
 *
 * This repo has no DOM, so the guard reads the page source. It is written against the page that
 * draws the screen (not a copy), and the negative control runs the same predicate over the shipped
 * paragraph block, so the scanner itself is proved rather than assumed.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PAGE = readFileSync(join(__dirname, '[id]/edit/page.tsx'), 'utf8');

/** The three-paragraph block, by its own opening phrase, which no other screen uses here. */
function hasLongExplanation(source: string): boolean {
  return source.includes('What the save commits.');
}

/** The strip: one flat grid with the three facts in it. */
function hasThreeColumnStrip(source: string): boolean {
  return /sm:grid-cols-3/.test(source) && source.includes("label: 'Resident'");
}

/** The single sentence that replaced the paragraphs. */
function hasOneLineConsequence(source: string): boolean {
  return source.includes('Every save writes an audit entry.') && source.includes('confirmed.');
}

describe('the laundry edit screen explains consequences in one line', () => {
  it('does not print the three-paragraph explanation', () => {
    expect(hasLongExplanation(PAGE)).toBe(false);
  });

  it('keeps the facts in one three-column strip', () => {
    expect(hasThreeColumnStrip(PAGE)).toBe(true);
  });

  it('still says who is told, in one sentence', () => {
    expect(hasOneLineConsequence(PAGE)).toBe(true);
  });

  it('goes red on the shipped paragraph block (negative control)', () => {
    const shipped = `${PAGE}\n      <strong>What the save commits.</strong>`;
    expect(hasLongExplanation(shipped)).toBe(true);
  });

  it('goes red when the strip is flattened back to rows (negative control)', () => {
    const rows = PAGE.replace('sm:grid-cols-3', 'sm:grid-cols-1').replace(
      "label: 'Resident'",
      "label: 'Name'",
    );
    expect(hasThreeColumnStrip(rows)).toBe(false);
  });
});

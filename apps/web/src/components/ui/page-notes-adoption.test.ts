/**
 * Every admin list page explains itself in ONE visible sentence, with the rest behind the question
 * mark (Jay, Q44 = A, 4 Dec 2026: "one sentence stays visible, the rest goes behind a question mark"
 * - and the sentence must be the one that stops a mistake, not a summary of the prose).
 *
 * Before this guard the thirteen pages each printed a 100-230 word essay under the table. A rule
 * that is not asserted is a rule the next unit breaks, so this test pins the shape:
 *
 * 1. the roster is thirteen and it is written down, so a page that quietly keeps its essay or a new
 *    page that arrives with one is visible in the diff of this file;
 * 2. every page renders `PageNotes` and no page still carries the old wrapper class;
 * 3. every summary is one sentence and short enough to be read in the open.
 *
 * Negative controls, run by hand when the guard was added: giving one page a two-sentence summary
 * turns assertion 3 red; putting the old wrapper class back on one page turns assertion 2 red.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const OLD_WRAPPER = 'text-2xs space-y-1 font-medium text-(--color-text-muted)';

const PAGES = [
  'assets',
  'attendance',
  'electricity',
  'floors',
  'guardians',
  'laundry',
  'leaves',
  'meals',
  'menus',
  'rooms',
  'services',
  'tenants',
  'washing-machines',
] as const;

function read(page: string): string {
  return readFileSync(join(__dirname, `../../app/(admin)/${page}/page.tsx`), 'utf8');
}

function summaryOf(source: string): string {
  // Either quote style. Prettier switches to single quotes as soon as the sentence itself contains
  // a double quote (meals reads `so "how long has this waited" is not a number`), so a guard that
  // reads only `summary="` reports a page with no summary at all and fails on correctly formatted
  // code. Both spellings mean the same attribute.
  const match = /<PageNotes\s+summary=(?:"([^"]*)"|'([^']*)')/.exec(source);
  return match?.[1] ?? match?.[2] ?? '';
}

function foldOf(source: string): string {
  const start = source.indexOf('<PageNotes');
  if (start < 0) return '';
  return source.slice(start, source.indexOf('</PageNotes>', start));
}

describe('the thirteen admin pages fold their essays behind one sentence', () => {
  it('audits exactly the thirteen pages that carried an essay', () => {
    expect(PAGES.length).toBe(13);
  });

  for (const page of PAGES) {
    describe(`${page}/page.tsx`, () => {
      it('renders PageNotes and no longer prints the essay wrapper', () => {
        const source = read(page);
        expect(source).toContain("import { PageNotes } from '@/components/ui/PageNotes'");
        expect(source).toContain('<PageNotes');
        expect(source).not.toContain(OLD_WRAPPER);
      });

      it('folds exactly one block, so a page cannot silently keep a second essay', () => {
        const source = read(page);
        expect(source.match(/<PageNotes\b/g)?.length ?? 0).toBe(1);
      });

      it('keeps one sentence in the open and the rest folded', () => {
        const source = read(page);
        const summary = summaryOf(source);
        expect(summary.length).toBeGreaterThan(20);
        expect(summary.length).toBeLessThan(200);
        // a period followed by a space starts a second sentence, and a second sentence is exactly
        // what belongs behind the question mark
        expect(summary).not.toMatch(/\.\s/);
        // something must actually be folded, or the disclosure is chrome with nothing behind it
        expect(foldOf(source)).toContain('<p>');
      });
    });
  }
});

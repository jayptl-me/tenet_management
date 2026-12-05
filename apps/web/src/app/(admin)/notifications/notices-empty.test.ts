/**
 * An empty list offers the action that fills it.
 *
 * The picture review of the Notices list (2026-12-05, taste 6) asked for a real prompt under the
 * table instead of a blank body. The empty state was already there and already sat under the table
 * head, but it only said "Compose a notification to get started" — a sentence describing a button
 * that lived in the tab strip above it. `EmptyState` has carried an `action` slot all along, so the
 * prompt is now the button: it switches to the Compose tab, which is the only way to produce the
 * first notification.
 *
 * What this file pins:
 *   - the history table's empty state passes an action, and that action switches to compose;
 *   - the copy describes what a broadcast does rather than telling the reader to get started;
 *   - an error still shows the error, not an empty state pretending nothing went wrong.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PAGE = readFileSync(join(__dirname, 'page.tsx'), 'utf8');

/** The empty state block the history table is handed, as source. */
function emptyStateBlock(source: string): string {
  const at = source.indexOf('emptyState={');
  if (at < 0) return '';
  const end = source.indexOf('mobileCardRenderer', at);
  return source.slice(at, end < 0 ? at + 600 : end);
}

/** True when the empty state offers a button that switches to the compose tab. */
function offersCompose(source: string): boolean {
  const block = emptyStateBlock(source);
  return /action=\{\{[^}]*label:\s*'[^']+'[^}]*onClick:\s*\(\)\s*=>\s*setActiveTab\('compose'\)/s.test(
    block,
  );
}

/** True when an error suppresses the empty state instead of hiding the failure. */
function errorSuppressesEmptyState(source: string): boolean {
  return /emptyState=\{\s*historyError \? null :/.test(source);
}

describe('the Notices empty state offers the first notification', () => {
  it('hands the table an empty state that switches to compose', () => {
    expect(emptyStateBlock(PAGE)).not.toBe('');
    expect(offersCompose(PAGE)).toBe(true);
  });

  it('describes what a broadcast does instead of "get started"', () => {
    expect(PAGE).not.toContain('Compose a notification to get started');
    expect(PAGE).toContain("A broadcast reaches every resident's phone at once");
  });

  it('still lets an error win over the empty state', () => {
    expect(errorSuppressesEmptyState(PAGE)).toBe(true);
  });

  it('goes red on the prompt that shipped without a button (negative control)', () => {
    // Prettier wraps this prop across lines, so the control removes it by its boundaries rather than
    // by its layout: everything from `action={{` to the matching close before the element ends.
    const back = PAGE.replace(/\n\s*action=\{\{[\s\S]*?\}\}(?=\n\s*\/>)/, '');
    expect(back).not.toBe(PAGE);
    expect(offersCompose(back)).toBe(false);
  });

  it('goes red when the get-started line comes back (negative control)', () => {
    const back = PAGE.replace(
      "A broadcast reaches every resident's phone at once.",
      'Compose a notification to get started',
    );
    expect(back).not.toBe(PAGE);
    expect(back).toContain('Compose a notification to get started');
  });
});

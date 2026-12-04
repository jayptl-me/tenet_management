/**
 * The page notes must show one sentence and fold the rest, and the fold must be reachable without
 * a mouse, visible to a screen reader, and closed by default.
 *
 * Proved by rendering to static markup on the server runner, the same way `Input.test.ts` proves
 * its pass-through: there is no DOM here, so behaviour that needs a click is proved through the
 * markup contract the browser acts on - a native `details`/`summary` pair, a labelled control, and
 * no `open` attribute.
 */
import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PageNotes } from './PageNotes';

const html = renderToStaticMarkup(
  createElement(PageNotes, {
    summary: 'The search matches the resident name only.',
    // children go in the props object, not as varargs: `children` is a required prop on PageNotes,
    // and React's createElement overload type-checks the props object against it.
    children: [
      createElement('p', { key: 'a' }, 'A second line nobody needs on the first read.'),
      createElement('p', { key: 'b' }, 'And a third.'),
    ],
  }),
);

describe('PageNotes', () => {
  it('renders the one sentence in the open, before the fold', () => {
    const visible = html.indexOf('The search matches the resident name only.');
    const fold = html.indexOf('<details');
    expect(visible).toBeGreaterThan(-1);
    expect(fold).toBeGreaterThan(visible);
  });

  it('folds every other line behind a native disclosure', () => {
    expect(html).toContain('<details');
    expect(html).toContain('<summary');
    const details = html.slice(html.indexOf('<details'), html.indexOf('</details>'));
    expect(details).toContain('A second line nobody needs on the first read.');
    expect(details).toContain('And a third.');
  });

  it('is closed by default, so the page opens quiet', () => {
    expect(html).not.toContain('<details open');
  });

  it('gives the control an accessible name, so the question mark is not read as a letter', () => {
    const summary = html.slice(html.indexOf('<summary'), html.indexOf('</summary>'));
    expect(summary).toContain('What else this page does');
    expect(summary).toContain('sr-only');
  });
});

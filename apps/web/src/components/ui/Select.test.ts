/**
 * An option whose value is the empty string is a real choice, not a blank.
 *
 * `RELATION_OPTIONS` (`tenants/[id]/edit/page.tsx:36-43`) opens with
 * `{ value: '', label: 'Select relation' }`, and the round-one control audit
 * (#12) found that row could never be the *selected* item: the items map `''`
 * to Radix's `EMPTY` sentinel, while the root value stayed `''`, which Radix
 * reads as "nothing chosen" and paints the trigger as a placeholder.
 *
 * Radix states that verdict in the markup itself - a trigger with no value
 * carries `data-placeholder` - so this is rendered output, not a source match.
 * The second case keeps the fix honest: with no empty option in the list, a
 * blank value must still be the placeholder, or every unfilled select would
 * look filled.
 */
import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Select } from './Select';

const RELATION_OPTIONS = [
  { value: '', label: 'Select relation' },
  { value: 'father', label: 'Father' },
  { value: 'mother', label: 'Mother' },
];

const PLAIN_OPTIONS = [
  { value: 'father', label: 'Father' },
  { value: 'mother', label: 'Mother' },
];

function render(options: Array<{ value: string; label: string }>, value: string): string {
  return renderToStaticMarkup(createElement(Select, { label: 'Relation', options, value }));
}

describe('an empty-string option is a selection', () => {
  it('shows that option’s own label on the trigger', () => {
    const html = render(RELATION_OPTIONS, '');
    expect(html).toContain('Select relation');
  });

  it('does not leave Radix in its placeholder state', () => {
    const html = render(RELATION_OPTIONS, '');
    expect(html).not.toContain('data-placeholder');
  });
});

describe('a blank value with no empty option is still a placeholder', () => {
  it('keeps the generic placeholder', () => {
    const html = render(PLAIN_OPTIONS, '');
    expect(html).toContain('Select...');
  });

  it('keeps Radix in its placeholder state', () => {
    const html = render(PLAIN_OPTIONS, '');
    expect(html).toContain('data-placeholder');
  });
});

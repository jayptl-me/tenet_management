/**
 * A generated id must belong to exactly one control.
 *
 * `Select`, `DatePicker`, `DateTimePicker`, `TimeField` and `SearchableSelect` all built their DOM
 * id as `id ?? label.toLowerCase().replace(/\s+/g, '-') ?? autoId`. The fallback to `useId` could
 * never be reached while a label was present, so two controls with the same label on one page drew
 * the same id - and the second `<label for>` (or `aria-labelledby`) drove the first control.
 *
 * The second half is live on twenty pages: `DatePicker` pointed its visible `<label for>` at the
 * `type="hidden"` input that carries the form value. A hidden input is not a labelable element, so
 * clicking "Move-in date" did nothing and the label named nothing. `DateTimePicker` already points
 * at its trigger; this file holds `DatePicker` to the same rule.
 *
 * Both checks render real markup (no DOM library here), and both carry a negative control on
 * literal old markup, because a guard that cannot fail is not a guard.
 */
import { describe, expect, it } from 'bun:test';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DatePicker } from './DatePicker';
import { DateTimePicker } from './DateTimePicker';
import { SearchableSelect } from './SearchableSelect';
import { Select } from './Select';
import { TimeField } from './TimeField';

const noop = () => {};

/** Two same-labelled copies of one control, rendered into one tree - the collision case. */
function twice(element: ReactElement): string {
  return renderToStaticMarkup(createElement('div', null, element, element));
}

function idsMatching(html: string, pattern: RegExp): string[] {
  return [...html.matchAll(/\bid="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((id) => pattern.test(id));
}

/** Does the first `<label for>` name an element that is a `type="hidden"` input (or nothing)? */
function labelTargetsHidden(html: string): boolean {
  const target = /<label[^>]*\bfor="([^"]+)"/.exec(html)?.[1];
  if (!target) return false;
  const at = html.indexOf(`id="${target}"`);
  if (at < 0) return true; // the label names nothing that exists
  const open = html.lastIndexOf('<', at);
  const tag = html.slice(open, html.indexOf('>', at) + 1);
  return /\btype="hidden"/.test(tag);
}

const cases: Array<{
  name: string;
  element: () => ReactElement;
  /** Ids this control generates from its label, one family per instance. */
  family: RegExp;
  /** How many of those ids one instance draws. */
  perInstance: number;
  /** The slug the old label-only expression produced - the id both copies shared. */
  slug: string;
}> = [
  {
    name: 'DatePicker',
    slug: 'move-in-date',
    element: () => createElement(DatePicker, { label: 'Move-in date', value: '', onChange: noop }),
    family: /^move-in-date/,
    perInstance: 2, // the hidden input and the trigger
  },
  {
    name: 'DateTimePicker',
    slug: 'expected-arrival',
    element: () =>
      createElement(DateTimePicker, { label: 'Expected arrival', value: '', onChange: noop }),
    family: /^expected-arrival/,
    perInstance: 2,
  },
  {
    name: 'Select',
    slug: 'relation',
    element: () =>
      createElement(Select, { label: 'Relation', value: '', onChange: noop, options: [] }),
    family: /^relation/,
    perInstance: 3, // label, hidden native select, trigger
  },
  {
    name: 'SearchableSelect',
    slug: 'searchable-resident',
    element: () =>
      createElement(SearchableSelect, {
        label: 'Resident',
        value: '',
        onChange: noop,
        options: [],
      }),
    family: /^searchable/,
    perInstance: 2, // label and trigger
  },
  {
    name: 'TimeField',
    slug: 'time',
    element: () => createElement(TimeField, { label: 'Time', value: '', onChange: noop }),
    family: /^time/,
    perInstance: 2, // hour and minute segments
  },
];

describe.each(cases)(
  '$name gives each control its own ids',
  ({ element, family, perInstance, slug }) => {
    it('two same-labelled copies share no id', () => {
      const ids = idsMatching(twice(element()), family);
      expect(ids.length).toBe(perInstance * 2);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('goes red on two copies of the old markup (negative control)', () => {
      const old = `<input id="${slug}"/><button id="${slug}-trigger"/>`.repeat(2);
      const ids = idsMatching(old, family);
      expect(new Set(ids).size).toBeLessThan(ids.length);
    });
  },
);

describe('a date field’s label names the control a person can reach', () => {
  it('points its htmlFor at the trigger, not the hidden input', () => {
    const html = renderToStaticMarkup(
      createElement(DatePicker, { label: 'Move-in date', value: '2026-03-01', onChange: noop }),
    );
    expect(labelTargetsHidden(html)).toBe(false);
  });

  it('goes red on a label pointed at a hidden input (negative control)', () => {
    expect(labelTargetsHidden('<label for="date"/><input id="date" type="hidden"/>')).toBe(true);
    expect(labelTargetsHidden('<label for="missing"/>')).toBe(true);
  });
});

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
 * `DatePicker` is read from its source, not rendered: `DateRangePicker.test.ts` replaces
 * `./DatePicker` with a stub for the whole process while it runs, so a render here reaches the stub
 * (a bare `<span>`, no ids) and finds nothing. `native-required.test.ts` records the same trap. The
 * four controls nothing replaces are rendered for real.
 *
 * Every check carries a negative control on literal old markup or the old line, because a guard
 * that cannot fail is not a guard.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DateTimePicker } from './DateTimePicker';
import { SearchableSelect } from './SearchableSelect';
import { Select } from './Select';
import { TimeField } from './TimeField';

const noop = () => {};

/** DatePicker's source, where its ids are declared. See the file header for why it is not rendered. */
const DATE_PICKER = readFileSync(join(__dirname, 'DatePicker.tsx'), 'utf8');

/** Two same-labelled copies of one control, rendered into one tree - the collision case. */
function twice(element: ReactElement): string {
  return renderToStaticMarkup(createElement('div', null, element, element));
}

function idsMatching(html: string, pattern: RegExp): string[] {
  return [...html.matchAll(/\bid="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((id) => pattern.test(id));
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

/**
 * DatePicker cannot be rendered in this suite (see the file header), so its id contract is read
 * from where the ids are declared: the field id is the label slug plus the per-instance `useId`,
 * the hidden input keeps the bare id, and the label and trigger share the `-trigger` id.
 */
describe('DatePicker gives each control its own ids', () => {
  it('appends the per-instance useId, and the label names the trigger', () => {
    // `useId` is unique per render, so two same-labelled copies get different ids.
    expect(DATE_PICKER).toContain('-${autoId}');
    // The label points at the trigger a person can reach, not the hidden input.
    expect(DATE_PICKER).toContain('htmlFor={`${inputId}-trigger`}');
    // Two ids per instance: the hidden input's bare id and the trigger's `-trigger` id.
    expect(DATE_PICKER).toContain('id={inputId}');
    expect(DATE_PICKER).toContain('id={`${inputId}-trigger`}');
  });

  it('goes red on the old label-only expression (negative control)', () => {
    // The line that shipped before: `autoId` was never reached while a label was present, so two
    // controls labelled the same drew one id, and the old label pointed at the hidden input.
    const old = "const inputId = id ?? label?.toLowerCase().replace(/\\s+/g, '-') ?? autoId;";
    expect(old).not.toContain('-${autoId}');
    expect('htmlFor={inputId}').not.toContain('-trigger');
  });

  it('goes red on two copies of the old markup (negative control)', () => {
    const old = `<input id="move-in-date"/><button id="move-in-date-trigger"/>`.repeat(2);
    const ids = idsMatching(old, /^move-in-date/);
    expect(new Set(ids).size).toBeLessThan(ids.length);
  });
});

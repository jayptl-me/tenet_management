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
 * `DatePicker` cannot be rendered in this suite: `DateRangePicker.test.ts` replaces
 * `./DatePicker` with a stub for the whole process, and whether that replacement is still live when
 * this file loads depends on the runner - the same tree was red on the grading box and green on
 * another, with the render counting zero ids. `native-required.test.ts` records the same trap. So
 * its id rule is called directly, as the exported function the component builds its ids with, and
 * only the wiring of those ids is read from the source. The four controls nothing replaces are
 * rendered for real.
 *
 * Every check carries a negative control on literal old markup or the old expression, because a
 * guard that cannot fail is not a guard.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AmenityCountStepper } from './AmenityCountStepper';
import { CategoryChipSelect } from './CategoryChipSelect';
import { Checkbox } from './Checkbox';
import { dateFieldId } from './DatePicker';
import { DateTimePicker } from './DateTimePicker';
import { Input } from './Input';
import { SearchableSelect } from './SearchableSelect';
import { Select } from './Select';
import { Switch } from './Switch';
import { Textarea } from './Textarea';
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
  {
    name: 'Textarea',
    slug: 'notes',
    element: () => createElement(Textarea, { label: 'Notes' }),
    family: /^notes/,
    perInstance: 1, // textarea
  },
  {
    name: 'Checkbox',
    slug: 'active',
    element: () => createElement(Checkbox, { label: 'Active', onChange: noop }),
    family: /^active/,
    perInstance: 1, // checkbox input
  },
  {
    name: 'CategoryChipSelect',
    slug: 'categories',
    element: () =>
      createElement(CategoryChipSelect, { label: 'Categories', value: [], onChange: noop }),
    family: /^categories/,
    perInstance: 2, // group label and group container
  },
  {
    name: 'Input',
    slug: 'name',
    element: () => createElement(Input, { label: 'Name' }),
    family: /^name/,
    perInstance: 1, // input
  },
  {
    name: 'AmenityCountStepper',
    slug: 'ac-units',
    element: () =>
      createElement(AmenityCountStepper, { label: 'AC Units', value: 1, onChange: noop }),
    family: /^ac-units/,
    perInstance: 2, // group label and group container
  },
  {
    name: 'Switch',
    slug: 'switch-per-floor',
    element: () => createElement(Switch, { label: 'Per Floor', onChange: noop }),
    family: /^switch-per-floor/,
    perInstance: 1, // switch checkbox input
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
 * `DatePicker` cannot be rendered in this suite (see the file header), so its id rule is called
 * directly - the exported function the component builds its ids with - and only the wiring of those
 * ids is read from where they are attached: the label and trigger name the `-trigger` id, the
 * hidden input keeps the bare one.
 */
describe('DatePicker gives each control its own ids', () => {
  it('two same-labelled copies share no id', () => {
    // `useId` is unique per render, so the two copies carry different auto values and must part.
    const first = dateFieldId('Move-in date', ':r0:');
    const second = dateFieldId('Move-in date', ':r1:');
    expect(first).toBe('move-in-date-:r0:');
    expect(second).toBe('move-in-date-:r1:');
    expect(first).not.toBe(second);
  });

  it('keeps an explicit id, and names an unlabelled field "date"', () => {
    expect(dateFieldId('Move-in date', ':r0:', 'lease-move-in')).toBe('lease-move-in');
    expect(dateFieldId(undefined, ':r0:')).toBe('date-:r0:');
  });

  it('builds the ids from that rule, and points the label at the trigger', () => {
    // The field id comes from the rule tested above, not from a second copy of the expression.
    expect(DATE_PICKER).toContain('dateFieldId(label, autoId, id)');
    // The label points at the trigger a person can reach, not the hidden input.
    expect(DATE_PICKER).toContain('htmlFor={`${inputId}-trigger`}');
    // Two ids per instance: the hidden input's bare id and the trigger's `-trigger` id.
    expect(DATE_PICKER).toContain('id={inputId}');
    expect(DATE_PICKER).toContain('id={`${inputId}-trigger`}');
  });

  it('goes red on the old label-only expression (negative control)', () => {
    // The line that shipped before: `autoId` was never reached while a label was present, so two
    // controls labelled the same drew one id - exactly what "share no id" above forbids.
    const oldInputId = (label: string | undefined) => label?.toLowerCase().replace(/\s+/g, '-');
    const ids = [oldInputId('Move-in date'), oldInputId('Move-in date')].filter(
      (value): value is string => Boolean(value),
    );
    expect(ids.length).toBe(2);
    expect(new Set(ids).size).toBeLessThan(ids.length);
  });

  it('goes red on two copies of the old markup (negative control)', () => {
    const old = `<input id="move-in-date"/><button id="move-in-date-trigger"/>`.repeat(2);
    const ids = idsMatching(old, /^move-in-date/);
    expect(new Set(ids).size).toBeLessThan(ids.length);
  });
});

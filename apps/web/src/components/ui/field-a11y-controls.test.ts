import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AmenityCountStepper } from './AmenityCountStepper';
import { CategoryChipSelect } from './CategoryChipSelect';
import { Checkbox } from './Checkbox';
import { Input } from './Input';
import { SearchableSelect } from './SearchableSelect';
import { Select } from './Select';
import { Switch } from './Switch';
import { Textarea } from './Textarea';

const noop = () => {};

function matchAttr(tag: string, attr: string): string | undefined {
  const match = tag.match(new RegExp(`\\b${attr}="([^"]+)"`));
  return match?.[1];
}

function findTag(html: string, pattern: RegExp): string {
  const match = html.match(pattern);
  if (!match) throw new Error(`Expected tag matching ${pattern} in:\n${html}`);
  return match[0];
}

describe('Select ARIA error, helper, and caller describedby semantics', () => {
  const options = [
    { value: 'a', label: 'Option A' },
    { value: 'b', label: 'Option B' },
  ];

  it('links error message via aria-describedby, role="alert", and aria-invalid="true"', () => {
    const html = renderToStaticMarkup(
      createElement(Select, {
        label: 'Relation',
        options,
        value: '',
        onChange: noop,
        error: 'Relation is required',
        helperText: 'Choose one',
        'aria-describedby': 'caller-note',
      }),
    );

    const trigger = findTag(html, /<button\b[^>]*role="combobox"[^>]*>/);
    const errorTag = findTag(html, /<p\b[^>]*role="alert"[^>]*>/);
    const errorId = matchAttr(errorTag, 'id');

    expect(errorId).toBeTruthy();
    expect(matchAttr(trigger, 'aria-invalid')).toBe('true');
    expect(matchAttr(trigger, 'aria-describedby')).toBe(`${errorId} caller-note`);
    expect(html).not.toContain('Choose one');
  });

  it('links helperText via aria-describedby and omits aria-invalid when valid', () => {
    const html = renderToStaticMarkup(
      createElement(Select, {
        label: 'Relation',
        options,
        value: 'a',
        onChange: noop,
        helperText: 'Choose one',
      }),
    );

    const trigger = findTag(html, /<button\b[^>]*role="combobox"[^>]*>/);
    const helperTag = findTag(html, /<p\b[^>]*id="[^"]*-helper"[^>]*>/);
    const helperId = matchAttr(helperTag, 'id');

    expect(helperId).toBeTruthy();
    expect(matchAttr(trigger, 'aria-invalid')).toBeUndefined();
    expect(matchAttr(trigger, 'aria-describedby')).toBe(helperId);
  });
});

describe('Textarea ARIA error, helper, and caller describedby semantics', () => {
  it('links error message via aria-describedby, role="alert", and aria-invalid="true"', () => {
    const html = renderToStaticMarkup(
      createElement(Textarea, {
        label: 'Notes',
        error: 'Notes are required',
        helperText: 'Max 500 characters',
        'aria-describedby': 'external-hint',
      }),
    );

    const textarea = findTag(html, /<textarea\b[^>]*>/);
    const errorTag = findTag(html, /<p\b[^>]*role="alert"[^>]*>/);
    const errorId = matchAttr(errorTag, 'id');

    expect(errorId).toBeTruthy();
    expect(matchAttr(textarea, 'aria-invalid')).toBe('true');
    expect(matchAttr(textarea, 'aria-describedby')).toBe(`${errorId} external-hint`);
    expect(html).not.toContain('Max 500 characters');
  });

  it('links helperText via aria-describedby and omits aria-invalid when valid', () => {
    const html = renderToStaticMarkup(
      createElement(Textarea, {
        label: 'Notes',
        helperText: 'Max 500 characters',
      }),
    );

    const textarea = findTag(html, /<textarea\b[^>]*>/);
    const helperTag = findTag(html, /<p\b[^>]*id="[^"]*-helper"[^>]*>/);
    const helperId = matchAttr(helperTag, 'id');

    expect(helperId).toBeTruthy();
    expect(matchAttr(textarea, 'aria-invalid')).toBeUndefined();
    expect(matchAttr(textarea, 'aria-describedby')).toBe(helperId);
  });

  it('renders a visible aria-hidden required indicator when required is true', () => {
    const requiredHtml = renderToStaticMarkup(
      createElement(Textarea, { label: 'Notes', required: true }),
    );
    expect(requiredHtml).toMatch(
      /<label\b[^>]*>Notes<span aria-hidden="true"[^>]*>\*<\/span><\/label>/,
    );

    const optionalHtml = renderToStaticMarkup(createElement(Textarea, { label: 'Notes' }));
    expect(optionalHtml).not.toContain('aria-hidden="true"');
    expect(optionalHtml).not.toContain('>*<');
  });
});

describe('Checkbox ARIA error, description, and caller describedby semantics', () => {
  it('sets aria-invalid, role="alert", and links error, description, and caller describedby', () => {
    const html = renderToStaticMarkup(
      createElement(Checkbox, {
        label: 'Accept terms',
        description: 'Required before onboarding',
        error: 'You must accept the terms',
        'aria-describedby': 'legal-link',
        onChange: noop,
      }),
    );

    const input = findTag(html, /<input\b[^>]*type="checkbox"[^>]*>/);
    const errorTag = findTag(html, /<p\b[^>]*role="alert"[^>]*>/);
    const descTag = findTag(html, /<span\b[^>]*id="[^"]*-description"[^>]*>/);
    const errorId = matchAttr(errorTag, 'id');
    const descId = matchAttr(descTag, 'id');

    expect(errorId).toBeTruthy();
    expect(descId).toBeTruthy();
    expect(matchAttr(input, 'aria-invalid')).toBe('true');
    expect(matchAttr(input, 'aria-describedby')).toBe(`${errorId} ${descId} legal-link`);
  });

  it('links description and omits aria-invalid when valid', () => {
    const html = renderToStaticMarkup(
      createElement(Checkbox, {
        label: 'Active',
        description: 'Visible to residents',
        onChange: noop,
      }),
    );

    const input = findTag(html, /<input\b[^>]*type="checkbox"[^>]*>/);
    const descTag = findTag(html, /<span\b[^>]*id="[^"]*-description"[^>]*>/);
    const descId = matchAttr(descTag, 'id');

    expect(descId).toBeTruthy();
    expect(matchAttr(input, 'aria-invalid')).toBeUndefined();
    expect(matchAttr(input, 'aria-describedby')).toBe(descId);
  });
});

describe('SearchableSelect ARIA error and helper semantics', () => {
  it('sets aria-invalid="true" and links error via aria-describedby', () => {
    const html = renderToStaticMarkup(
      createElement(SearchableSelect, {
        label: 'Resident',
        options: [{ value: '1', label: 'Aarav' }],
        value: '',
        onChange: noop,
        error: 'Resident is required',
        helperText: 'Search by name',
      }),
    );

    const trigger = findTag(html, /<button\b[^>]*aria-haspopup="listbox"[^>]*>/);
    const errorTag = findTag(html, /<p\b[^>]*role="alert"[^>]*>/);
    const errorId = matchAttr(errorTag, 'id');

    expect(errorId).toBeTruthy();
    expect(matchAttr(trigger, 'aria-invalid')).toBe('true');
    expect(matchAttr(trigger, 'aria-describedby')).toBe(errorId);
    expect(html).not.toContain('Search by name');
  });

  it('links helperText via aria-describedby and omits aria-invalid when valid', () => {
    const html = renderToStaticMarkup(
      createElement(SearchableSelect, {
        label: 'Resident',
        options: [{ value: '1', label: 'Aarav' }],
        value: '1',
        onChange: noop,
        helperText: 'Search by name',
      }),
    );

    const trigger = findTag(html, /<button\b[^>]*aria-haspopup="listbox"[^>]*>/);
    const helperTag = findTag(html, /<p\b[^>]*id="[^"]*-helper"[^>]*>/);
    const helperId = matchAttr(helperTag, 'id');

    expect(helperId).toBeTruthy();
    expect(matchAttr(trigger, 'aria-invalid')).toBeUndefined();
    expect(matchAttr(trigger, 'aria-describedby')).toBe(helperId);
  });
});

describe('CategoryChipSelect ARIA group semantics', () => {
  it('renders a labelled role="group" without an unassociated <label> and links error', () => {
    const html = renderToStaticMarkup(
      createElement(CategoryChipSelect, {
        label: 'Categories',
        value: ['taste'],
        onChange: noop,
        error: 'Select at least one category',
      }),
    );

    expect(html).not.toContain('<label');

    const heading = findTag(html, /<span\b[^>]*id="[^"]*-label"[^>]*>/);
    const group = findTag(html, /<div\b[^>]*role="group"[^>]*>/);
    const errorTag = findTag(html, /<p\b[^>]*role="alert"[^>]*>/);
    const labelId = matchAttr(heading, 'id');
    const errorId = matchAttr(errorTag, 'id');

    expect(labelId).toBeTruthy();
    expect(errorId).toBeTruthy();
    expect(matchAttr(group, 'aria-labelledby')).toBe(labelId);
    expect(matchAttr(group, 'aria-describedby')).toBe(errorId);
  });

  it('omits aria-describedby when there is no error', () => {
    const html = renderToStaticMarkup(
      createElement(CategoryChipSelect, {
        label: 'Categories',
        value: [],
        onChange: noop,
      }),
    );

    const group = findTag(html, /<div\b[^>]*role="group"[^>]*>/);
    expect(matchAttr(group, 'aria-describedby')).toBeUndefined();
  });
});

describe('Input ARIA error, helper, required indicator, and naming semantics', () => {
  it('links error message via aria-describedby, role="alert", and aria-invalid="true"', () => {
    const html = renderToStaticMarkup(
      createElement(Input, {
        label: 'Phone Number',
        error: 'Enter a valid 10-digit phone number.',
        helperText: 'Include country code',
        'aria-describedby': 'external-note',
      }),
    );

    const input = findTag(html, /<input\b[^>]*>/);
    const errorTag = findTag(html, /<p\b[^>]*role="alert"[^>]*>/);
    const errorId = matchAttr(errorTag, 'id');

    expect(errorId).toBeTruthy();
    expect(matchAttr(input, 'aria-invalid')).toBe('true');
    expect(matchAttr(input, 'aria-describedby')).toBe(`${errorId} external-note`);
    expect(html).not.toContain('Include country code');
  });

  it('links helperText via aria-describedby and omits aria-invalid when valid', () => {
    const html = renderToStaticMarkup(
      createElement(Input, {
        label: 'Phone Number',
        helperText: 'Include country code',
      }),
    );

    const input = findTag(html, /<input\b[^>]*>/);
    const helperTag = findTag(html, /<p\b[^>]*id="[^"]*-helper"[^>]*>/);
    const helperId = matchAttr(helperTag, 'id');

    expect(helperId).toBeTruthy();
    expect(matchAttr(input, 'aria-invalid')).toBeUndefined();
    expect(matchAttr(input, 'aria-describedby')).toBe(helperId);
  });

  it('merges caller aria-invalid and aria-describedby with helperText', () => {
    const html = renderToStaticMarkup(
      createElement(Input, {
        label: 'New Password',
        helperText: 'At least 8 characters',
        'aria-invalid': true,
        'aria-describedby': 'settings-password-error',
      }),
    );

    const input = findTag(html, /<input\b[^>]*>/);
    const helperTag = findTag(html, /<p\b[^>]*id="[^"]*-helper"[^>]*>/);
    const helperId = matchAttr(helperTag, 'id');

    expect(helperId).toBeTruthy();
    expect(matchAttr(input, 'aria-invalid')).toBe('true');
    expect(matchAttr(input, 'aria-describedby')).toBe(`${helperId} settings-password-error`);
  });

  it('does not emit aria-label from placeholder when label is omitted, preserving external labels', () => {
    const html = renderToStaticMarkup(
      createElement(Input, {
        id: 'modal-payment-amount',
        placeholder: '0.00',
      }),
    );

    const input = findTag(html, /<input\b[^>]*>/);
    expect(matchAttr(input, 'aria-label')).toBeUndefined();

    const explicitHtml = renderToStaticMarkup(
      createElement(Input, {
        placeholder: 'Search...',
        'aria-label': 'Search records',
      }),
    );
    const explicitInput = findTag(explicitHtml, /<input\b[^>]*>/);
    expect(matchAttr(explicitInput, 'aria-label')).toBe('Search records');
  });

  it('renders a visible aria-hidden required indicator when required is true', () => {
    const requiredHtml = renderToStaticMarkup(
      createElement(Input, { label: 'Full Name', required: true }),
    );
    expect(requiredHtml).toMatch(
      /<label\b[^>]*>Full Name<span aria-hidden="true"[^>]*>\*<\/span><\/label>/,
    );

    const optionalHtml = renderToStaticMarkup(createElement(Input, { label: 'Full Name' }));
    expect(optionalHtml).not.toContain('aria-hidden="true"');
    expect(optionalHtml).not.toContain('>*<');
  });
});

describe('AmenityCountStepper ARIA group semantics', () => {
  it('renders a labelled role="group" without an unassociated <label> and links error', () => {
    const html = renderToStaticMarkup(
      createElement(AmenityCountStepper, {
        label: 'AC Units',
        value: 2,
        onChange: noop,
        error: 'Cannot exceed room capacity',
      }),
    );

    expect(html).not.toContain('<label');

    const heading = findTag(html, /<span\b[^>]*id="[^"]*-label"[^>]*>/);
    const group = findTag(html, /<div\b[^>]*role="group"[^>]*>/);
    const errorTag = findTag(html, /<p\b[^>]*role="alert"[^>]*>/);
    const labelId = matchAttr(heading, 'id');
    const errorId = matchAttr(errorTag, 'id');

    expect(labelId).toBeTruthy();
    expect(errorId).toBeTruthy();
    expect(matchAttr(group, 'aria-labelledby')).toBe(labelId);
    expect(matchAttr(group, 'aria-describedby')).toBe(errorId);
  });

  it('omits aria-describedby when there is no error', () => {
    const html = renderToStaticMarkup(
      createElement(AmenityCountStepper, {
        label: 'AC Units',
        value: 2,
        onChange: noop,
      }),
    );

    const group = findTag(html, /<div\b[^>]*role="group"[^>]*>/);
    expect(matchAttr(group, 'aria-describedby')).toBeUndefined();
  });
});

describe('Switch ARIA description and caller describedby semantics', () => {
  it('links description and caller aria-describedby using a switch-prefixed id', () => {
    const html = renderToStaticMarkup(
      createElement(Switch, {
        label: 'Per Floor',
        description: 'One status per floor, not per room',
        'aria-describedby': 'floor-policy-note',
        onChange: noop,
      }),
    );

    const input = findTag(html, /<input\b[^>]*type="checkbox"[^>]*>/);
    const descTag = findTag(html, /<span\b[^>]*id="[^"]*-description"[^>]*>/);
    const inputId = matchAttr(input, 'id');
    const descId = matchAttr(descTag, 'id');

    expect(inputId).toMatch(/^switch-per-floor-/);
    expect(descId).toBe(`${inputId}-description`);
    expect(matchAttr(input, 'aria-describedby')).toBe(`${descId} floor-policy-note`);
  });

  it('omits aria-describedby when no description or caller describedby is provided', () => {
    const html = renderToStaticMarkup(
      createElement(Switch, {
        label: 'Per Floor',
        onChange: noop,
      }),
    );

    const input = findTag(html, /<input\b[^>]*type="checkbox"[^>]*>/);
    expect(matchAttr(input, 'aria-describedby')).toBeUndefined();
  });
});

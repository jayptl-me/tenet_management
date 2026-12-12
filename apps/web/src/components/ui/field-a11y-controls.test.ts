import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CategoryChipSelect } from './CategoryChipSelect';
import { Checkbox } from './Checkbox';
import { SearchableSelect } from './SearchableSelect';
import { Select } from './Select';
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

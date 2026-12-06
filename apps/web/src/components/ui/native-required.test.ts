/**
 * `required` must reach a control the browser can actually validate and point at.
 *
 * The date pickers put the form value on an `<input type="hidden">`, and `Select` on a 1px
 * `sr-only`, `aria-hidden`, `tabIndex={-1}` native `<select>` behind the Radix trigger. `required`
 * on either is inert: a hidden input is barred from constraint validation, so a required date could
 * submit empty; a `sr-only` control the browser is told to focus shows a validation bubble on an
 * element the eye and the screen reader cannot see.
 *
 * The control a person uses is the trigger, so the requirement is announced there with
 * `aria-required`, and the native seam drops the attribute. The `required` prop itself stays - form
 * schemas and callers still pass it, and the asterisk beside the label still reads it.
 *
 * Receipts for "no validation is lost": every `DatePicker` caller that passes `required` validates
 * the same field in zod (`tenants/new` `moveInDate: z.string().min(1)`, `menus/new`,
 * `menus/[id]/edit`), and no caller passes `required` to `Select` today.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DateTimePicker } from './DateTimePicker';
import { Select } from './Select';

const noop = () => {};

/**
 * `DateRangePicker.test.ts` replaces `./DatePicker` with a stub for the whole process while it
 * runs, and bun's test-file order decides whether a render here sees the stub or the control.
 * Rendered, this file passed alone and failed in the suite; so the `DatePicker` wiring is read from
 * its source, and the other two controls - which nothing replaces - are rendered for real.
 */
const DATE_PICKER = readFileSync(join(__dirname, 'DatePicker.tsx'), 'utf8');

/** The opening tag that carries `type="hidden"`, read from its `id` backwards. */
function hiddenTag(html: string): string {
  const at = html.indexOf('type="hidden"');
  if (at < 0) return '';
  const open = html.lastIndexOf('<', at);
  const close = html.indexOf('>', at);
  return html.slice(open, close + 1);
}

/** The opening tag of the trigger button, found by its `-trigger` id. */
function triggerTag(html: string): string {
  return /<button[^>]*-trigger"[^>]*>/.exec(html)?.[0] ?? '';
}

/** Does the native `<select>` seam (Radix's hidden select) still carry the attribute? */
function nativeSelectIsRequired(html: string): boolean {
  const tag = /<select[^>]*>/.exec(html)?.[0] ?? '';
  return /\brequired\b/.test(tag);
}

/** The `<input …>` that carries the hidden form value, taken from the component's own source. */
function hiddenInputSource(source: string): string {
  const at = source.indexOf('type="hidden"');
  if (at < 0) return '';
  const open = source.lastIndexOf('<input', at);
  const close = source.indexOf('/>', at);
  return source.slice(open, close);
}

describe('a required date is announced on the control a person uses', () => {
  it('DatePicker: the hidden input is not required, the trigger says so', () => {
    expect(hiddenInputSource(DATE_PICKER)).not.toMatch(/\brequired\b/);
    expect(DATE_PICKER).toContain('aria-required={required || undefined}');
  });

  it('DateTimePicker: the hidden input is not required, the trigger says so', () => {
    const html = renderToStaticMarkup(
      createElement(DateTimePicker, {
        label: 'Expected arrival',
        value: '',
        onChange: noop,
        required: true,
      }),
    );
    expect(hiddenTag(html)).not.toMatch(/\brequired\b/);
    expect(triggerTag(html)).toContain('aria-required="true"');
  });

  it('Select: the sr-only native select is not required, the trigger says so', () => {
    const html = renderToStaticMarkup(
      createElement(Select, {
        label: 'Relation',
        value: '',
        onChange: noop,
        options: [{ value: 'father', label: 'Father' }],
        required: true,
      }),
    );
    expect(nativeSelectIsRequired(html)).toBe(false);
    expect(/\baria-required="true"/.test(html)).toBe(true);
  });

  it('leaves an optional control unannounced', () => {
    const html = renderToStaticMarkup(
      createElement(DateTimePicker, { label: 'Expected arrival', value: '', onChange: noop }),
    );
    expect(html).not.toContain('aria-required');
  });

  it('goes red on the old seams (negative control)', () => {
    expect(hiddenTag('<input id="d" type="hidden" value="" required/>')).toMatch(/\brequired\b/);
    expect(nativeSelectIsRequired('<select id="s" required class="sr-only"></select>')).toBe(true);
    // The old DatePicker source carried `required` on the hidden input and nothing on the trigger.
    expect(hiddenInputSource('<input id="d" type="hidden" value="" required />')).toMatch(
      /\brequired\b/,
    );
  });
});

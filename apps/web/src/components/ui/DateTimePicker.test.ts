/**
 * The date-time control's label has to name something a person can reach.
 *
 * The visible `<label>` used to point at the `type="hidden"` input that carries
 * the form value, so it labelled nothing and clicking it did nothing - the
 * defect `DocumentUpload.tsx:64-65` documents for the masked-ID field. The
 * control a person opens is the trigger button, so the label points there.
 * That fix lands once for every caller that passes `label` (payments/new,
 * visitors/[id]/edit) because they all go through this same render.
 *
 * A react-hook-form `register()` spread is still not honoured: this control is
 * controlled-only and its `onChange` takes the string, not the event. The
 * comment beside the hidden input now says so instead of promising a seam.
 */
import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DateTimePicker } from './DateTimePicker';

function render(props: Record<string, unknown>): string {
  return renderToStaticMarkup(createElement(DateTimePicker, { onChange: () => {}, ...props }));
}

describe('the label names the trigger', () => {
  it('points its htmlFor at the button a person opens', () => {
    const html = render({ id: 'modal-payment-date', label: 'Payment Date & Time', value: '' });
    expect(html).toContain('id="modal-payment-date-trigger"');
    expect(html).toContain('for="modal-payment-date-trigger"');
  });

  it('never points at the hidden input that carries the value', () => {
    const html = render({ id: 'modal-payment-date', label: 'Payment Date & Time', value: '' });
    expect(html).not.toMatch(/for="modal-payment-date"/);
  });

  it('derives the trigger id from the label plus a unique suffix when no id is given', () => {
    const html = render({ label: 'Expected arrival', value: '' });
    // The label still makes the id readable; `useId` is what keeps two same-labelled controls apart.
    expect(html).toMatch(/for="expected-arrival[^"]*-trigger"/);
    expect(html).toMatch(/id="expected-arrival[^"]*-trigger"/);
  });
});

describe('the hidden input still carries the form value', () => {
  it('renders the name and the value a native form would submit', () => {
    const html = render({ name: 'paidAt', value: '2026-03-14T09:30' });
    expect(html).toContain('name="paidAt"');
    expect(html).toContain('value="2026-03-14T09:30"');
    expect(html).toContain('type="hidden"');
  });
});

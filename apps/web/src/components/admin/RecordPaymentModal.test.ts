/**
 * The payment-date label must name the picker's trigger, not its hidden input.
 *
 * Round-one control audit #18: `<label htmlFor="modal-payment-date">` pointed at
 * the `type="hidden"` input `DateTimePicker` renders, so the label labelled
 * nothing and the visible words were not the control's name. The trigger's id
 * is derived (`${id}-trigger`), so this reads both sides out of the source and
 * compares them: change either and the test says so.
 *
 * This is a source-level check, not a render: `RecordPaymentModal` mounts a
 * motion dialog around an API-backed form, and this suite has no DOM harness for
 * that (the limitation audit #8 records). The mechanism itself - a label whose
 * `htmlFor` is the trigger id - is rendered for real in
 * `components/ui/DateTimePicker.test.ts`.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = readFileSync(join(__dirname, 'RecordPaymentModal.tsx'), 'utf8');

/** The label element whose visible text is the payment-date heading. */
const LABEL_TEXT_AT = SOURCE.indexOf('Payment Date & Time');
const LABEL_AT = SOURCE.lastIndexOf('<label', LABEL_TEXT_AT);
const LABEL = SOURCE.slice(LABEL_AT, SOURCE.indexOf('</label>', LABEL_TEXT_AT));

/** The picker element under that label. */
const PICKER_AT = SOURCE.indexOf('<DateTimePicker', LABEL_TEXT_AT);
const PICKER = SOURCE.slice(PICKER_AT, SOURCE.indexOf('/>', PICKER_AT));

const PICKER_ID = /id="([^"]+)"/.exec(PICKER)?.[1];

describe('the payment date field is labelled by something real', () => {
  it('finds the label and the picker it sits over', () => {
    expect(LABEL).toContain('Payment Date & Time');
    expect(PICKER_ID).toBe('modal-payment-date');
  });

  it('points the label at that picker’s trigger', () => {
    expect(LABEL).toContain(`htmlFor="${PICKER_ID}-trigger"`);
  });

  it('leaves no label pointing at the hidden input', () => {
    expect(LABEL).not.toMatch(/htmlFor="modal-payment-date"/);
    expect(PICKER).not.toContain('htmlFor');
  });
});

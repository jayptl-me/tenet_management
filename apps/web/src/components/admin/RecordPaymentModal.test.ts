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

/**
 * A refusal says "Reload it before recording another collection", so the sheet
 * has to make that true: the 409 branch must invalidate the money queries and
 * re-read the invoice balance before it shows the message.
 *
 * This is a source-level guard only. `RecordPaymentModal` is a client component
 * whose conflict path needs a mounted form, a mocked API and a query client;
 * this suite has no DOM harness for that (the same limitation audit #8 records
 * for the date label). The guard proves the calls are present in the conflict
 * branch; it cannot prove they run, so the branch is separately read by hand.
 */
function moneyRefreshInConflictBranch(source: string, endMarkers: string[]): string {
  const start = source.indexOf("parsed.code === 'PAYMENT_BALANCE_CONFLICT'");
  expect(start).toBeGreaterThan(-1);
  let end = source.length;
  for (const marker of endMarkers) {
    const at = source.indexOf(marker, start);
    if (at !== -1 && at < end) end = at;
  }
  return source.slice(start, end);
}

describe('a conflict re-reads the money before the operator retries', () => {
  const MODAL_BRANCH = moneyRefreshInConflictBranch(SOURCE, ['setError(parsed.message)']);

  it('invalidates the invoice and dues queries in the modal conflict branch', () => {
    expect(MODAL_BRANCH).toContain('invalidateQueries');
    expect(MODAL_BRANCH).toContain('INVOICES_PREFIX');
    expect(MODAL_BRANCH).toContain('TENANT_DUES_KEY');
  });

  it('re-reads the invoice balance and refills the amount from it', () => {
    expect(MODAL_BRANCH).toMatch(/\.get\(\s*`invoices\/\$\{target\.invoiceId\}`\s*\)/);
    expect(MODAL_BRANCH).toContain('setConflictBalance(freshBalance)');
    expect(MODAL_BRANCH).toContain('setAmountInput(');
  });

  it('closes the sheet when the invoice turns out to be settled', () => {
    expect(MODAL_BRANCH).toContain('freshBalance <= 0.001');
    expect(MODAL_BRANCH).toContain('onClose()');
  });

  it('does the same on the full-page form', () => {
    const pageSource = readFileSync(
      join(__dirname, '../../app/(admin)/payments/new/page.tsx'),
      'utf8',
    );
    const branch = moneyRefreshInConflictBranch(pageSource, ['setSubmitError(parsed.message)']);
    expect(branch).toContain('INVOICE_MONEY_KEY(data.invoiceId)');
    expect(branch).toContain('INVOICES_PREFIX');
    expect(branch).toContain('TENANT_DUES_KEY(data.tenantId)');
  });
});

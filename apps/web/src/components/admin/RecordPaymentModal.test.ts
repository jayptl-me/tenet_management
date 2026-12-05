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
 * A refusal says the invoice already carries money, so the sheet has to make
 * the reload true and then stop asking for it: the conflict branch must
 * invalidate the money queries, re-read the balance, and change the typed
 * amount only when it no longer fits.
 *
 * Source-level guard only (the same limitation audit #8 records for the date
 * label): the branch needs a mounted form, a mocked API and a query client.
 * What it can prove is that the calls and the guard are present; the amount
 * rule itself is unit-tested for real in `lib/conflict-amount.test.ts`.
 */
function sliceBetween(source: string, startMarker: string, endMarkers: string[]): string {
  const start = source.indexOf(startMarker);
  if (start === -1) return '';
  let end = source.length;
  for (const marker of endMarkers) {
    const at = source.indexOf(marker, start);
    if (at !== -1 && at < end) end = at;
  }
  return source.slice(start, end);
}

const CONFLICT_BRANCH = "parsed.code === 'PAYMENT_BALANCE_CONFLICT'";

/** The modal's conflict branch: from the code check to its own closing brace. */
const CONFLICT_BRANCH_END = '\n      }\n      setError(parsed.message);';

describe('a conflict re-reads the money before the operator retries', () => {
  const MODAL_BRANCH = sliceBetween(SOURCE, CONFLICT_BRANCH, [CONFLICT_BRANCH_END]);

  it('finds the conflict branch in the modal', () => {
    expect(MODAL_BRANCH).not.toBe('');
  });

  it('invalidates the invoice, payments summary and dues queries in the modal conflict branch', () => {
    expect(MODAL_BRANCH).toContain('invalidateQueries');
    expect(MODAL_BRANCH).toContain('INVOICES_PREFIX');
    expect(MODAL_BRANCH).toContain('PAYMENTS_SUMMARY_PREFIX');
    expect(MODAL_BRANCH).toContain('TENANT_DUES_KEY');
  });

  it('re-reads the invoice balance before deciding what the amount becomes', () => {
    expect(MODAL_BRANCH).toMatch(/\.get\(\s*`invoices\/\$\{target\.invoiceId\}`\s*\)/);
    expect(MODAL_BRANCH).toContain('decideConflictAmount(collected, freshBalance)');
    expect(MODAL_BRANCH).toContain('setConflictBalance(freshBalance)');
  });

  it('closes the sheet when the invoice turns out to be settled', () => {
    expect(MODAL_BRANCH).toContain("outcome.kind === 'settled'");
    expect(MODAL_BRANCH).toContain('onClose()');
    expect(MODAL_BRANCH).toContain('nothing left to collect');
  });

  it('does not ask for the reload it has just performed', () => {
    // The office's own "reload it" sentence survives in exactly one place: the
    // branch where the re-read FAILED, because there the numbers were not
    // refreshed and the instruction is still true.
    expect(MODAL_BRANCH.match(/parsed\.message/g) ?? []).toHaveLength(1);
  });

  it('does the same on the full-page form, and refreshes the payments summary', () => {
    const pageSource = readFileSync(
      join(__dirname, '../../app/(admin)/payments/new/page.tsx'),
      'utf8',
    );
    const branch = sliceBetween(pageSource, CONFLICT_BRANCH, ['setSubmitError(parsed.message)']);
    expect(branch).not.toBe('');
    expect(branch).toContain('INVOICE_MONEY_KEY(data.invoiceId)');
    expect(branch).toContain('INVOICES_PREFIX');
    expect(branch).toContain('PAYMENTS_PREFIX');
    expect(branch).toContain('TENANT_DUES_KEY(data.tenantId)');
  });
});

/**
 * What the record-payment sheet does with the operator's amount when the
 * office answers "this invoice already has a payment recorded against it".
 *
 * The sheet re-reads the balance before it shows that answer, so the reload has
 * already happened by the time this runs: the operator must not be told to do
 * it again. Two things must also stay true:
 *
 * - a number the operator typed is only replaced when it no longer fits the
 *   office's balance, because silently turning ₹3,000 into ₹9,000 is one click
 *   from recording a payment nobody asked for;
 * - an invoice with nothing left due has no amount that fits, so the sheet
 *   closes instead of offering an unusable form.
 *
 * Pure and separately imported so the rules are unit-tested rather than
 * asserted from the component's source text.
 */

/** Half a paisa. Every money value the office reports is rounded to 2 decimals. */
const PAISE = 0.001;

export type ConflictAmountOutcome =
  | { kind: 'settled' }
  | { kind: 'unknown' }
  | { kind: 'keep' }
  | { kind: 'reduce'; amount: string };

/**
 * The amount as an input field should hold it: whole rupees with no decimals,
 * anything else at up to two decimals without trailing zeros.
 */
export function amountInputValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}

export function decideConflictAmount(
  typedAmount: number,
  freshBalance: number | null,
): ConflictAmountOutcome {
  // The office did not report a balance, so there is nothing to clamp against.
  if (freshBalance == null) return { kind: 'unknown' };
  // Nothing left to collect: the sheet has no job.
  if (freshBalance <= PAISE) return { kind: 'settled' };
  // The typed amount no longer fits: reduce it, and say that it was reduced.
  if (typedAmount > freshBalance + PAISE) {
    return { kind: 'reduce', amount: amountInputValue(freshBalance) };
  }
  // It still fits: keep exactly what the operator entered.
  return { kind: 'keep' };
}

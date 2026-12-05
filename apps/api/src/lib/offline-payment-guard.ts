/**
 * The decision behind a refused offline collection.
 *
 * Extracted from the route so every branch can be tested directly. The
 * end-to-end tests can only reach the branches their seed data happens to
 * produce, and the strongest one - the ledger growing between the request's
 * first read and the re-read it makes after refusing the amount - cannot be
 * arranged through the HTTP surface at all. It was therefore the one guard
 * with no test that failed when it was deleted.
 *
 * Pure: no clock, no database, no logger.
 */

/** A tenth of a paisa of float tolerance, inert at 2 dp. Every money value the office reports is rounded to 2 decimals. */
const PAISE = 0.001;

/** Statuses an invoice can still be collected against. */
const PAYABLE_STATUSES = new Set(['draft', 'sent', 'partial', 'overdue']);

/** Statuses whose name claims no money has been collected ("draft"/"sent"/...). */
const UNSETTLED_STATUSES = new Set(['draft', 'sent', 'overdue']);

/** True when the amount asks for more than the balance still owed. */
export function isOverpay(amount: number, balance: number): boolean {
  return amount > balance + PAISE;
}

export type OverpayOutcome =
  | {
      kind: 'conflict';
      reason: 'settled' | 'client-view' | 'ledger-moved' | 'status-moved-paid' | 'status-lag';
    }
  | { kind: 'no-longer-payable'; status: string }
  | { kind: 'not-found' }
  | { kind: 'genuine-overpay' };

export interface OverpayInput {
  /** The balance the request read before refusing the amount. */
  balance: number;
  /** Paid rows that read saw. */
  paidAmount: number;
  /** Invoice status at that read. */
  invoiceStatus: string;
  /**
   * The balance the operator was shown, when the client reports it. Absent
   * does not restore the old answer: the settled, already-paid and
   * lagging-status 409s apply to every client. This field only adds the
   * stale-shown-balance 409.
   */
  expectedBalance?: number;
  /**
   * The same two numbers, read again while the request was in flight. A null
   * status means the invoice no longer exists at that read.
   */
  reread: { paidAmount: number; status: string | null };
}

/**
 * Classify an overpaying collection (`isOverpay` is true for these numbers).
 *
 * A conflict means "someone else's money is on this invoice, reload"; a genuine
 * overpay means "the amount is wrong on a stable invoice". The order matters:
 * the settled ledger is the loudest signal, a stale displayed balance is the
 * only one that survives a completed status re-sync, and the movement guards
 * come last so a stable invoice still gets the honest amount message.
 */
export function classifyOverpay(input: OverpayInput): OverpayOutcome {
  const { balance, paidAmount, invoiceStatus, expectedBalance, reread } = input;

  // The invoice was deleted between the two reads. A request arriving a moment
  // later would find nothing to collect against (404), so this is not a
  // wrong-amount complaint either.
  if (reread.status == null) return { kind: 'not-found' };

  // Nothing left to collect: no amount is valid, and "reload" is the true
  // instruction whatever else moved.
  if (balance <= PAISE && paidAmount > 0) return { kind: 'conflict', reason: 'settled' };

  // The operator typed against a balance the office has since lowered. Their
  // number was valid when they read it, so this is a stale view, not a bad
  // amount. This is the only signal that survives a winner whose status
  // re-sync has already landed.
  if (expectedBalance != null && expectedBalance > balance + PAISE) {
    return { kind: 'conflict', reason: 'client-view' };
  }

  // The ledger grew between the two reads: another collection landed.
  if (reread.paidAmount > paidAmount + PAISE) {
    return { kind: 'conflict', reason: 'ledger-moved' };
  }

  // The invoice status moved between the two reads. Only a move that means
  // money landed ("paid") may answer with the collection sentence: sent ->
  // overdue and sent -> cancelled are not collections, and calling them "a
  // payment recorded" would invent a cause the office can check and disprove.
  // A cancelled (or otherwise uncollectible) invoice gets the refusal the
  // status guard gives a request that arrives a moment later.
  if (reread.status !== invoiceStatus) {
    if (reread.status === 'paid') return { kind: 'conflict', reason: 'status-moved-paid' };
    if (!PAYABLE_STATUSES.has(reread.status)) {
      return { kind: 'no-longer-payable', status: reread.status };
    }
    // Any other move is between payable statuses: not a collection, so the
    // amount is still the thing to answer.
  }

  // Paid money against a row that still claims none is the lagging re-sync the
  // reconciliation sweep tolerates: reload, do not blame the amount. The
  // reload IS actionable even on a stable ledger: the invoice re-read reports
  // total-minus-collected, so the operator sees the remainder a colleague left
  // and can collect that. Preferring a genuine-overpay here would tell the
  // office its amount is malformed while someone else's money is on the
  // invoice - the bug this unit exists to fix.
  if (paidAmount > 0 && UNSETTLED_STATUSES.has(invoiceStatus)) {
    return { kind: 'conflict', reason: 'status-lag' };
  }

  // A genuine overpay on a partly due invoice with a stable ledger.
  return { kind: 'genuine-overpay' };
}

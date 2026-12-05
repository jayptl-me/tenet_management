import { describe, expect, it } from 'vitest';
import { classifyOverpay, isOverpay } from '../lib/offline-payment-guard.js';

/**
 * Every branch of the overpay decision, tested directly.
 *
 * The end-to-end suite reaches the settled, status-lag and genuine-overpay
 * branches, but not the two that need the invoice to change between the
 * request's first read and the re-read it makes after refusing the amount.
 * Those are exactly the branches a regression would silently lose.
 */

const STABLE = (paidAmount: number, status: string) => ({ paidAmount, status });

describe('isOverpay', () => {
  it('refuses an amount a fraction of a paisa above the balance', () => {
    // The tolerance is half a paisa, so a third decimal of float noise is not
    // an overpay while a real extra paisa is.
    expect(isOverpay(5000.001, 5000)).toBe(false);
    expect(isOverpay(5000.005, 5000)).toBe(true);
  });

  it('accepts an amount that fits, including both paise digits', () => {
    expect(isOverpay(4999.99, 5000)).toBe(false);
    expect(isOverpay(5000, 5000)).toBe(false);
  });
});

describe('classifyOverpay', () => {
  it('treats a null re-read (invoice deleted mid-request) as not found, not an overpay', () => {
    // The invoice was deleted between the two reads. A request arriving a
    // moment later would get 404; it must not be told its amount is wrong.
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 0,
        invoiceStatus: 'sent',
        reread: { paidAmount: 0, status: null },
      }),
    ).toEqual({ kind: 'not-found' });
  });

  it('treats a settled ledger as a conflict whatever else moved', () => {
    expect(
      classifyOverpay({
        balance: 0,
        paidAmount: 9000,
        invoiceStatus: 'sent',
        reread: STABLE(9000, 'sent'),
      }),
    ).toEqual({ kind: 'conflict', reason: 'settled' });
  });

  it('treats an amount typed against an older displayed balance as a stale view', () => {
    // The shape no movement guard can see: the winner collected and its status
    // re-sync landed, so both reads agree. The client is the only witness.
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 4000,
        invoiceStatus: 'partial',
        expectedBalance: 9000,
        reread: STABLE(4000, 'partial'),
      }),
    ).toEqual({ kind: 'conflict', reason: 'client-view' });
  });

  it('treats a ledger that grew between the two reads as a conflict', () => {
    // ONLY the ledger moved: status unchanged, no displayed balance to compare.
    // Deleting the ledger guard makes this case answer "genuine overpay".
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 4000,
        invoiceStatus: 'partial',
        reread: STABLE(6000, 'partial'),
      }),
    ).toEqual({ kind: 'conflict', reason: 'ledger-moved' });
  });

  it('ignores ledger movement smaller than a paisa', () => {
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 4000,
        invoiceStatus: 'partial',
        reread: STABLE(4000.001, 'partial'),
      }),
    ).toEqual({ kind: 'genuine-overpay' });
  });

  it('treats a move into paid between the two reads as a conflict', () => {
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 0,
        invoiceStatus: 'sent',
        reread: STABLE(0, 'paid'),
      }),
    ).toEqual({ kind: 'conflict', reason: 'status-moved-paid' });
  });

  it('does not call a move to overdue a collection', () => {
    // The scheduler moving sent -> overdue is not money. Before this split the
    // office was told "someone already collected part of this", a cause it can
    // disprove by looking at the invoice.
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 0,
        invoiceStatus: 'sent',
        reread: STABLE(0, 'overdue'),
      }),
    ).toEqual({ kind: 'genuine-overpay' });
  });

  it('answers a cancel that landed mid-request with the not-payable refusal', () => {
    // Nothing was collected, so the conflict sentence would be a lie; the
    // invoice simply cannot take a payment any more.
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 0,
        invoiceStatus: 'sent',
        reread: STABLE(0, 'cancelled'),
      }),
    ).toEqual({ kind: 'no-longer-payable', status: 'cancelled' });
  });

  it('still flags paid rows when the status moved to partial', () => {
    // A winner's data can arrive as status "partial" while the first read said
    // "sent": the move is payable, so it proves nothing by itself, but the paid
    // rows on the first read do.
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 4000,
        invoiceStatus: 'sent',
        reread: STABLE(4000, 'partial'),
      }),
    ).toEqual({ kind: 'conflict', reason: 'status-lag' });
  });

  it('treats paid rows on a row that still claims none as a lagging re-sync', () => {
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 4000,
        invoiceStatus: 'sent',
        reread: STABLE(4000, 'sent'),
      }),
    ).toEqual({ kind: 'conflict', reason: 'status-lag' });
  });

  it('keeps the genuine overpay when the invoice is fully re-synced and the client agrees', () => {
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 4000,
        invoiceStatus: 'partial',
        expectedBalance: 5000,
        reread: STABLE(4000, 'partial'),
      }),
    ).toEqual({ kind: 'genuine-overpay' });
  });

  it('keeps the genuine overpay when the client sends no expected balance', () => {
    // Absent does not restore the old answer in general (the settled,
    // already-paid and lagging-status branches answer 409 for every client);
    // on this stable, re-synced partial ledger it is still a genuine overpay.
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 4000,
        invoiceStatus: 'partial',
        reread: STABLE(4000, 'partial'),
      }),
    ).toEqual({ kind: 'genuine-overpay' });
  });

  it('does not call a displayed balance stale when it is within half a paisa', () => {
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 0,
        invoiceStatus: 'sent',
        expectedBalance: 5000.001,
        reread: STABLE(0, 'sent'),
      }),
    ).toEqual({ kind: 'genuine-overpay' });
  });

  it('treats a displayed balance above the office one as stale even a paisa above', () => {
    expect(
      classifyOverpay({
        balance: 5000,
        paidAmount: 0,
        invoiceStatus: 'sent',
        expectedBalance: 5000.01,
        reread: STABLE(0, 'sent'),
      }),
    ).toEqual({ kind: 'conflict', reason: 'client-view' });
  });
});

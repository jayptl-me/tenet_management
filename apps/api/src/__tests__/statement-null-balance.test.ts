/**
 * Statement of account: an invoice whose total is not known.
 *
 * The statement must mark that row as unavailable. Printing a zero would read
 * as "nothing due", and adding that zero into the outstanding total would
 * understate what the resident owes. The row keeps `remaining: null` from the
 * settlement helper through to the rendered PDF.
 */
import { describe, expect, it } from 'vitest';
import { settleInvoiceMoney } from '../services/payment-status.service.js';
import {
  statementInvoiceRow,
  statementTotals,
  type StatementInvoiceRow,
} from '../services/statement.service.js';
import { StatementPdf } from '../templates/StatementPdf.js';

/** Every string a React element tree would print, in order. */
function collectText(node: unknown, out: string[] = []): string[] {
  if (node == null || typeof node === 'boolean') return out;
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    for (const child of node) collectText(child, out);
    return out;
  }
  const element = node as { props?: { children?: unknown } };
  if (element.props) collectText(element.props.children, out);
  return out;
}

const unknownInvoice = {
  invoiceNumber: 'INV-202601-009',
  month: '2026-01',
  status: 'sent',
};

describe('Statement of account with an unknown invoice total', () => {
  it('keeps the row balance null and excludes it from outstanding', () => {
    const settlement = settleInvoiceMoney(undefined, 0);
    const row = statementInvoiceRow(unknownInvoice, undefined, settlement);

    expect(row.remaining).toBeNull();
    expect(row.totalAmount).toBeNull();

    const totals = statementTotals([row], 0);
    expect(totals.outstanding).toBe(0);
    expect(totals.unknownInvoices).toBe(1);
  });

  it('marks the row and the totals as unavailable instead of printing zero', () => {
    const settlement = settleInvoiceMoney(undefined, 0);
    const row: StatementInvoiceRow = statementInvoiceRow(unknownInvoice, undefined, settlement);
    const totals = statementTotals([row], 0);

    const text = collectText(
      StatementPdf({
        statement: {
          tenant: { userId: { name: 'Asha' }, roomId: { roomNumber: 'R01' }, bedId: 'A' },
          stay: { moveInDate: '2026-01-01', moveOutDate: null, isActive: true },
          monthlyRent: 12000,
          depositPaid: 0,
          invoices: [row],
          payments: [],
          totals,
          generatedAt: '2026-06-01T00:00:00.000Z',
        },
        appConfig: {},
      }),
    );

    const printed = text.join(' | ');
    expect(printed).toContain('excludes 1');
    // The row's Total and Balance cells both say unavailable: a zero would
    // read as "nothing due", so neither cell prints one.
    const rowAt = text.indexOf('INV-202601-009');
    expect(rowAt).toBeGreaterThanOrEqual(0);
    expect(text[rowAt + 1]).toBe('unavailable');
    expect(text[rowAt + 2]).toBe('unavailable');
  });

  it('D2: draft rows are labelled exclusions from the statement totals', () => {
    const sentSettlement = settleInvoiceMoney(9000, 0);
    const sentRow = statementInvoiceRow(
      { invoiceNumber: 'INV-202602-001', month: '2026-02', status: 'sent' },
      9000,
      sentSettlement,
    );
    const draftSettlement = settleInvoiceMoney(5000, 0);
    const draftRow = statementInvoiceRow(
      { invoiceNumber: 'INV-202602-002', month: '2026-02', status: 'draft' },
      5000,
      draftSettlement,
    );

    const totals = statementTotals([sentRow, draftRow], 0);
    // The draft was never issued: its money is not demand and not outstanding.
    expect(totals.invoiced).toBe(9000);
    expect(totals.outstanding).toBe(9000);
    expect(totals.draftInvoices).toBe(1);

    const text = collectText(
      StatementPdf({
        statement: {
          tenant: { userId: { name: 'Asha' }, roomId: { roomNumber: 'R01' }, bedId: 'A' },
          stay: { moveInDate: '2026-01-01', moveOutDate: null, isActive: true },
          monthlyRent: 12000,
          depositPaid: 0,
          invoices: [sentRow, draftRow],
          payments: [],
          totals,
          generatedAt: '2026-06-01T00:00:00.000Z',
        },
        appConfig: {},
      }),
    );
    const printed = text.join(' | ');
    expect(printed).toContain('draft');
    expect(printed.toLowerCase()).toContain('excluded');
  });
});

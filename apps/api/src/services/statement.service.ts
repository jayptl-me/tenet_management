/**
 * Statement of account rows and totals.
 *
 * The statement reads the same settlement helper as the invoice list and the
 * dues summary, so its money can never disagree with them. A `null` balance
 * means the invoice total is not known: it is still outstanding, never zero.
 * The row keeps the null and the totals leave it out, counting it separately
 * so the PDF can mark it instead of printing a zero that reads as settled.
 */
import { roundMoney, type InvoiceSettlement } from './payment-status.service.js';

export interface StatementInvoiceRow {
  invoiceNumber: string;
  month: string;
  /** The invoice total, or null when it is not known. */
  totalAmount: number | null;
  paidAmount: number;
  /** Amount still due, or null when the total is not known. */
  remaining: number | null;
  status: string;
}

export interface StatementTotals {
  invoiced: number;
  paid: number;
  /** Sum of the known balances only. */
  outstanding: number;
  /** Invoices whose total or balance is unavailable, excluded above. */
  unknownInvoices: number;
  depositHeld: number;
}

/** One statement row straight from the stored invoice and its settlement. */
export function statementInvoiceRow(
  invoice: Record<string, unknown>,
  invoiceTotal: number | undefined,
  settlement: InvoiceSettlement,
): StatementInvoiceRow {
  return {
    invoiceNumber: (invoice.invoiceNumber as string) ?? '--',
    month: (invoice.month as string) ?? '',
    totalAmount: invoiceTotal ?? null,
    paidAmount: settlement.paidAmount,
    remaining: settlement.balance,
    status: (invoice.status as string) ?? 'draft',
  };
}

/** The statement totals. Unknown amounts are counted, never summed as zero. */
export function statementTotals(rows: StatementInvoiceRow[], depositHeld: number): StatementTotals {
  let invoiced = 0;
  let paid = 0;
  let outstanding = 0;
  let unknownInvoices = 0;
  for (const row of rows) {
    if (row.totalAmount == null || row.remaining == null) {
      unknownInvoices += 1;
    }
    if (row.totalAmount != null) invoiced += row.totalAmount;
    paid += row.paidAmount;
    if (row.remaining != null) outstanding += row.remaining;
  }
  return {
    invoiced: roundMoney(invoiced),
    paid: roundMoney(paid),
    outstanding: roundMoney(outstanding),
    unknownInvoices,
    depositHeld,
  };
}

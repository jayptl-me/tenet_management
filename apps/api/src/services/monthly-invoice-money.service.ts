import { Invoice } from '../models/invoice.js';
import { safeFilter } from '../lib/routeUtils.js';
import { getInvoiceSettlements, roundMoney } from './payment-status.service.js';

/** Invoice statuses that represent real billed demand. Drafts are working copies. */
export const BILLABLE_INVOICE_STATUSES = ['sent', 'partial', 'paid', 'overdue'] as const;

export interface MonthInvoiceMoney {
  month: string;
  collected: number;
  expected: number;
  pending: number;
}

/**
 * One definition of month money across dashboard, payments summary and trend:
 * expected is the month's billable invoice demand; collected is the settled paid
 * sum against those invoices; pending is the unpaid invoice balance.
 */
export async function getMonthInvoiceMoney(month: string): Promise<MonthInvoiceMoney> {
  const invoiceRows = (await Invoice.find(
    safeFilter({ month, status: { $in: [...BILLABLE_INVOICE_STATUSES] } }),
  )
    .select('_id totalAmount')
    .lean()) as unknown as Array<Record<string, unknown>>;
  const ids: string[] = [];
  const totals: Record<string, number | undefined> = {};
  for (const row of invoiceRows) {
    const id = String(row._id ?? '');
    if (!id) continue;
    ids.push(id);
    const total = row.totalAmount;
    totals[id] = typeof total === 'number' && Number.isFinite(total) ? total : undefined;
  }
  const settlements = await getInvoiceSettlements(ids, totals);
  let expected = 0;
  let collected = 0;
  let pending = 0;
  for (const id of ids) {
    const settlement = settlements.get(id);
    expected += settlement?.totalAmount ?? 0;
    collected += settlement?.paidAmount ?? 0;
    pending += settlement?.balance ?? 0;
  }
  return {
    month,
    collected: roundMoney(collected),
    expected: roundMoney(expected),
    pending: roundMoney(pending),
  };
}

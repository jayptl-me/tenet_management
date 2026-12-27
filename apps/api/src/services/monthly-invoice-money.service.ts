import { Invoice } from '../models/invoice.js';
import { safeFilter } from '../lib/routeUtils.js';
import {
  getInvoiceSettlements,
  roundMoney,
  MAX_SETTLEMENT_IDS,
  type InvoiceSettlement,
} from './payment-status.service.js';

/** Invoice statuses that represent real billed demand. Drafts are working copies. */
export const BILLABLE_INVOICE_STATUSES = ['sent', 'partial', 'paid', 'overdue'] as const;

export interface MonthInvoiceMoney {
  month: string;
  collected: number;
  expected: number;
  pending: number;
  /** Billable invoices whose total (and therefore balance) is unknown (D3). */
  unknownInvoices: number;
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
  // The settlement helper caps one batch, so chunk like the aging report
  // does (D3): a month past the cap must never silently lose its overflow.
  const settlements = new Map<string, InvoiceSettlement>();
  for (let start = 0; start < ids.length; start += MAX_SETTLEMENT_IDS) {
    const chunk = ids.slice(start, start + MAX_SETTLEMENT_IDS);
    const chunkTotals: Record<string, number | undefined> = {};
    for (const id of chunk) chunkTotals[id] = totals[id];
    const chunkSettlements = await getInvoiceSettlements(chunk, chunkTotals);
    for (const [id, settlement] of chunkSettlements) settlements.set(id, settlement);
  }
  let expected = 0;
  let collected = 0;
  let pending = 0;
  let unknownInvoices = 0;
  for (const id of ids) {
    const settlement = settlements.get(id);
    expected += settlement?.totalAmount ?? 0;
    collected += settlement?.paidAmount ?? 0;
    pending += settlement?.balance ?? 0;
    // After chunking, a null balance means the total itself is unknown:
    // counted here, never summed as zero (mirrors dues/statement).
    if (settlement?.balance == null) unknownInvoices += 1;
  }
  return {
    month,
    collected: roundMoney(collected),
    expected: roundMoney(expected),
    pending: roundMoney(pending),
    unknownInvoices,
  };
}

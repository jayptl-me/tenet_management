import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  formatReconciliationMonth,
  getDriftFlagLabels,
  type InvoiceReconciliationRow,
} from './PaymentReconciliationPanel';

const SOURCE = readFileSync(join(__dirname, 'PaymentReconciliationPanel.tsx'), 'utf8');

function makeRow(overrides: Partial<InvoiceReconciliationRow> = {}): InvoiceReconciliationRow {
  return {
    invoiceId: 'inv-1',
    invoiceNumber: 'INV-2026-11-042',
    tenantId: 'tenant-1',
    month: '2026-11',
    totalAmount: 14500,
    paidAmount: 14500,
    computedBalance: 0,
    storedOutstandingBalance: 0,
    invoiceStatus: 'paid',
    expectedStatus: 'paid',
    balanceDrift: 0,
    statusDrift: false,
    overpaid: false,
    missingReservationBalance: false,
    ...overrides,
  };
}

describe('getDriftFlagLabels', () => {
  it('returns balance and status drift labels together', () => {
    const row = makeRow({
      balanceDrift: 4500,
      statusDrift: true,
      invoiceStatus: 'partial',
      expectedStatus: 'paid',
    });
    expect(getDriftFlagLabels(row)).toEqual(['Balance drift', 'Status drift']);
  });

  it('ignores sub-cent balance rounding noise', () => {
    const row = makeRow({ balanceDrift: 0.01 });
    expect(getDriftFlagLabels(row)).toEqual([]);
  });

  it('labels overpaid invoices', () => {
    const row = makeRow({ overpaid: true, paidAmount: 13500, totalAmount: 12000 });
    expect(getDriftFlagLabels(row)).toEqual(['Overpaid']);
  });

  it('labels missing reservation balance rows', () => {
    const row = makeRow({
      storedOutstandingBalance: null,
      balanceDrift: null,
      missingReservationBalance: true,
    });
    expect(getDriftFlagLabels(row)).toEqual(['Missing balance']);
  });
});

describe('formatReconciliationMonth', () => {
  it('formats YYYY-MM strings into readable month labels', () => {
    expect(formatReconciliationMonth('2026-11')).toContain('2026');
  });

  it('returns empty string for empty month and passes non-ISO month through', () => {
    expect(formatReconciliationMonth('')).toBe('');
    expect(formatReconciliationMonth('Q4 2026')).toBe('Q4 2026');
  });
});

describe('PaymentReconciliationPanel source contract', () => {
  it('calls GET payments/reconciliation and states read-only audit', () => {
    expect(SOURCE).toContain("api\n    .get('payments/reconciliation')");
    expect(SOURCE).toContain('Invoice ledger checked, not modified');
    expect(SOURCE).toContain('Read-only audit');
  });

  it('links drifted rows to /invoices/[id] and /tenants/[id]', () => {
    expect(SOURCE).toContain('href={`/invoices/${row.invoiceId}`}');
    expect(SOURCE).toContain('href={`/tenants/${row.tenantId}`}');
  });

  it('uses tabular monospace formatting for counts and amounts', () => {
    expect(SOURCE).toContain('font-mono');
    expect(SOURCE).toContain('tabular-nums');
  });

  it('shows zero-drift confirmation without an empty list', () => {
    expect(SOURCE).toContain('match settled payments. No balances or statuses were modified.');
  });
});

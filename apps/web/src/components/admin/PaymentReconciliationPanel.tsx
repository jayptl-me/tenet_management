'use client';

import Link from 'next/link';
import { X } from 'lucide-react';
import { api } from '@/lib/api';
import { formatCurrency, formatMonthLabel } from '@/lib/format';

export interface InvoiceReconciliationRow {
  invoiceId: string;
  invoiceNumber: string;
  tenantId: string;
  month: string;
  totalAmount: number | null;
  paidAmount: number;
  computedBalance: number | null;
  storedOutstandingBalance: number | null;
  invoiceStatus: string;
  expectedStatus: string;
  balanceDrift: number | null;
  statusDrift: boolean;
  overpaid: boolean;
  missingReservationBalance: boolean;
}

export interface InvoiceReconciliationReport {
  checked: number;
  driftCount: number;
  rows: InvoiceReconciliationRow[];
}

export function getDriftFlagLabels(row: InvoiceReconciliationRow): string[] {
  const labels: string[] = [];
  if (row.balanceDrift != null && row.balanceDrift > 0.01) {
    labels.push('Balance drift');
  }
  if (row.statusDrift) {
    labels.push('Status drift');
  }
  if (row.overpaid) {
    labels.push('Overpaid');
  }
  if (row.missingReservationBalance) {
    labels.push('Missing balance');
  }
  return labels;
}

export function formatReconciliationMonth(month: string): string {
  if (!month) return '';
  return /^\d{4}-\d{2}$/.test(month) ? formatMonthLabel(month) : month;
}

export async function fetchPaymentReconciliation(): Promise<InvoiceReconciliationReport> {
  const res = await api
    .get('payments/reconciliation')
    .json<{ success: boolean; data: InvoiceReconciliationReport }>();
  return res.data;
}

export interface PaymentReconciliationPanelProps {
  report: InvoiceReconciliationReport;
  onDismiss: () => void;
}

export function PaymentReconciliationPanel({ report, onDismiss }: PaymentReconciliationPanelProps) {
  const hasDrift = report.driftCount > 0;
  const checkedUnit = report.checked === 1 ? 'invoice' : 'invoices';
  const driftHeading = hasDrift
    ? `${report.driftCount} ${report.driftCount === 1 ? 'invoice has' : 'invoices have'} drift`
    : 'No drift found';

  return (
    <section
      aria-label="Ledger reconciliation report"
      className={
        hasDrift
          ? 'rounded-(--radius-lg) border border-(--color-brand-200) bg-(--color-brand-50) p-4'
          : 'rounded-(--radius-lg) border border-(--color-success-200) bg-(--color-success-50) p-4'
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-(--color-text-primary)">
            Invoice ledger checked, not modified · {driftHeading}
          </h2>
          <p className="mt-1 font-mono text-xs text-(--color-text-secondary) tabular-nums">
            Checked {report.checked} recent {checkedUnit} · {report.driftCount} with drift ·
            Read-only audit
          </p>
        </div>
        <button
          type="button"
          aria-label="Dismiss reconciliation report"
          onClick={onDismiss}
          className="shrink-0 rounded-(--radius-md) p-1 text-(--color-text-muted) transition-colors hover:bg-(--color-field-bg) hover:text-(--color-text-primary)"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!hasDrift ? (
        <p className="mt-3 text-xs font-medium text-(--color-text-secondary)">
          All <span className="font-mono tabular-nums">{report.checked}</span> checked invoices
          match settled payments. No balances or statuses were modified.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {report.rows.map((row) => {
            const flags = getDriftFlagLabels(row);
            const monthLabel = formatReconciliationMonth(row.month);
            const storedLabel =
              row.storedOutstandingBalance == null
                ? 'Not set'
                : formatCurrency(row.storedOutstandingBalance);
            const computedLabel =
              row.computedBalance == null ? 'Unknown' : formatCurrency(row.computedBalance);
            const totalLabel =
              row.totalAmount == null ? 'Unknown' : formatCurrency(row.totalAmount);

            return (
              <li
                key={row.invoiceId}
                className="flex flex-col gap-2 rounded-(--radius-md) border border-(--border-color) bg-(--color-card-bg) px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <Link
                    href={`/invoices/${row.invoiceId}`}
                    className="font-mono text-xs font-semibold text-(--color-brand-600) tabular-nums underline-offset-2 hover:underline"
                  >
                    {row.invoiceNumber || 'Invoice'}
                  </Link>
                  {row.tenantId && (
                    <>
                      <span aria-hidden="true" className="text-(--color-text-muted)">
                        ·
                      </span>
                      <Link
                        href={`/tenants/${row.tenantId}`}
                        className="text-xs font-semibold text-(--color-text-primary) underline-offset-2 hover:text-(--color-brand-600) hover:underline"
                      >
                        View resident
                      </Link>
                    </>
                  )}
                  {monthLabel && (
                    <>
                      <span aria-hidden="true" className="text-(--color-text-muted)">
                        ·
                      </span>
                      <span className="text-xs text-(--color-text-secondary)">{monthLabel}</span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="font-mono text-xs text-(--color-text-secondary) tabular-nums">
                    Stored{' '}
                    <span className="font-semibold text-(--color-text-primary)">{storedLabel}</span>{' '}
                    vs Computed{' '}
                    <span className="font-semibold text-(--color-text-primary)">
                      {computedLabel}
                    </span>
                  </span>

                  {row.statusDrift && (
                    <span className="font-mono text-xs text-(--color-text-secondary) tabular-nums">
                      Status{' '}
                      <span className="font-semibold text-(--color-text-primary)">
                        {row.invoiceStatus || 'unknown'} → {row.expectedStatus || 'unknown'}
                      </span>
                    </span>
                  )}

                  {row.overpaid && (
                    <span className="font-mono text-xs text-(--color-text-secondary) tabular-nums">
                      Paid{' '}
                      <span className="font-semibold text-(--color-text-primary)">
                        {formatCurrency(row.paidAmount)} / {totalLabel}
                      </span>
                    </span>
                  )}

                  {flags.length > 0 && (
                    <span className="text-2xs inline-flex items-center rounded-(--radius-sm) border border-(--border-color) bg-(--color-field-bg) px-2 py-0.5 font-semibold text-(--color-text-secondary)">
                      {flags.join(' · ')}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

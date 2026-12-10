'use client';

import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { TableActions } from '@/components/ui/TableActions';
import type { DataTableColumn } from '@/components/ui/DataTable';
import type { VerifyPaymentTarget } from '@/components/admin/VerifyPaymentModal';
import { tenantDisplayName, tenantRoomNumber, tenantBedId } from '@/lib/api-shapes';
import { fmtMoney, invoiceNumberOf, toVerifyTarget, type PaymentRow } from './types';

interface PaymentColumnsConfig {
  onView: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (row: PaymentRow) => void;
  onVerify: (target: VerifyPaymentTarget) => void;
}

export function buildPaymentColumns({
  onView,
  onEdit,
  onDelete,
  onVerify,
}: PaymentColumnsConfig): DataTableColumn<PaymentRow>[] {
  return [
    {
      header: 'Tenant',
      accessor: (row) => (
        <div>
          <span className="font-semibold text-(--color-text-primary)">
            {tenantDisplayName(row.tenantId)}
          </span>
          <span className="block text-xs text-(--color-text-muted)">
            {tenantRoomNumber(row.tenantId) !== 'N/A'
              ? `Room ${tenantRoomNumber(row.tenantId)}${tenantBedId(row.tenantId) ? ` · Bed ${tenantBedId(row.tenantId)}` : ''}`
              : '—'}
          </span>
        </div>
      ),
    },
    {
      header: 'Amount',
      accessor: (row) => (
        <span className="font-semibold text-(--color-text-primary) tabular-nums">
          {fmtMoney(row.amount)}
        </span>
      ),
    },
    {
      header: 'Method',
      accessor: (row) => (
        <span className="capitalize">{row.method ? row.method.replace(/_/g, ' ') : 'N/A'}</span>
      ),
    },
    {
      header: 'UTR / Invoice',
      accessor: (row) => {
        const utr = row.utrNumber;
        const inv = invoiceNumberOf(row);
        return (
          <div className="space-y-0.5">
            {utr ? (
              <span className="block font-mono text-xs font-bold text-(--color-brand-700)">
                {utr}
              </span>
            ) : (
              <span className="block text-xs text-(--color-text-muted)">No UTR</span>
            )}
            {inv && (
              <span className="text-2xs block font-mono text-(--color-text-muted)">{inv}</span>
            )}
          </div>
        );
      },
    },
    {
      header: 'Status',
      accessor: (row) => (
        <StatusBadge
          variant={statusToVariant(row.status)}
          label={row.status ? row.status.replace(/_/g, ' ') : 'Unknown'}
        />
      ),
    },
    {
      header: 'Date',
      accessor: (row) =>
        new Date(row.paidAt || row.createdAt).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
    },
    {
      header: 'Actions',
      accessor: (row) => (
        <TableActions
          onView={() => onView(row._id)}
          onEdit={() => onEdit(row._id)}
          onDelete={row.status === 'paid' ? undefined : () => onDelete(row)}
          showDelete={row.status !== 'paid'}
          extra={
            row.status === 'pending_verification'
              ? [
                  {
                    label: 'Verify UTR',
                    icon: <CheckCircle2 className="h-3.5 w-3.5 text-(--color-success-600)" />,
                    onClick: () => onVerify(toVerifyTarget(row)),
                  },
                ]
              : undefined
          }
        />
      ),
    },
  ];
}

export function PaymentMobileCard({
  row,
  onView,
  onEdit,
  onVerify,
}: {
  row: PaymentRow;
  onView: (id: string) => void;
  onEdit: (id: string) => void;
  onVerify: (target: VerifyPaymentTarget) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-(--color-text-primary)">
          {tenantDisplayName(row.tenantId)}
        </span>
        <StatusBadge
          variant={statusToVariant(row.status)}
          label={row.status ? row.status.replace(/_/g, ' ') : 'Unknown'}
        />
      </div>
      <div className="flex items-center gap-4 text-xs text-(--color-text-muted)">
        <span className="font-semibold text-(--color-text-primary)">{fmtMoney(row.amount)}</span>
        <span className="capitalize">{row.method ? row.method.replace(/_/g, ' ') : 'N/A'}</span>
        <span>
          {new Date(row.paidAt || row.createdAt).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
          })}
        </span>
      </div>
      {row.utrNumber && (
        <p className="text-2xs font-mono font-bold text-(--color-brand-700)">{row.utrNumber}</p>
      )}
      <div className="flex items-center gap-1 pt-1">
        <TableActions
          onView={() => onView(row._id)}
          onEdit={() => onEdit(row._id)}
          showDelete={false}
          extra={
            row.status === 'pending_verification'
              ? [
                  {
                    label: 'Verify',
                    icon: <ShieldCheck className="h-3.5 w-3.5" />,
                    onClick: () => onVerify(toVerifyTarget(row)),
                  },
                ]
              : undefined
          }
        />
      </div>
    </div>
  );
}

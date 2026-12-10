'use client';

import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { TableActions } from '@/components/ui/TableActions';
import type { DataTableColumn } from '@/components/ui/DataTable';
import { fmtMoney, type InvoiceRow } from './types';

interface InvoiceColumnHandlers {
  onView: (row: InvoiceRow) => void;
  onEdit: (row: InvoiceRow) => void;
  onDelete: (row: InvoiceRow) => void;
}

export function buildInvoiceColumns({
  onView,
  onEdit,
  onDelete,
}: InvoiceColumnHandlers): DataTableColumn<InvoiceRow>[] {
  return [
    {
      header: 'Invoice #',
      accessor: (row) => (
        <span className="font-mono font-semibold text-(--color-text-primary)">
          {row.invoiceNumber}
        </span>
      ),
    },
    {
      header: 'Tenant',
      accessor: (row) => (
        <div>
          <span className="font-semibold text-(--color-text-primary)">
            {row.tenantId?.userId?.name ?? 'N/A'}
          </span>
          <span className="block text-xs text-(--color-text-muted)">
            {row.tenantId?.roomId?.roomNumber ? `Room ${row.tenantId.roomId.roomNumber}` : '—'}
          </span>
        </div>
      ),
    },
    {
      header: 'Month',
      accessor: (row) => row.month,
    },
    {
      header: 'Amount',
      accessor: (row) => (
        <span className="font-semibold text-(--color-text-primary) tabular-nums">
          {fmtMoney(row.totalAmount)}
        </span>
      ),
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
      header: 'Actions',
      accessor: (row) => (
        <TableActions
          onView={() => onView(row)}
          onEdit={() => onEdit(row)}
          showDelete={row.status !== 'paid'}
          onDelete={row.status !== 'paid' ? () => onDelete(row) : undefined}
        />
      ),
      className: 'w-[130px]',
    },
  ];
}

export function InvoiceMobileCard({
  row,
  onView,
  onEdit,
  onDelete,
}: {
  row: InvoiceRow;
  onView: (row: InvoiceRow) => void;
  onEdit: (row: InvoiceRow) => void;
  onDelete: (row: InvoiceRow) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-mono text-sm font-semibold text-(--color-text-primary)">
          {row.invoiceNumber}
        </span>
        <StatusBadge
          variant={statusToVariant(row.status)}
          label={row.status ? row.status.replace(/_/g, ' ') : 'Unknown'}
        />
      </div>
      <div className="flex items-center gap-4 text-xs text-(--color-text-muted)">
        <span>{row.tenantId?.userId?.name ?? 'N/A'}</span>
        <span>{row.month}</span>
        <span>{fmtMoney(row.totalAmount)}</span>
      </div>
      <div className="flex items-center gap-1 pt-1">
        <TableActions
          onView={() => onView(row)}
          onEdit={() => onEdit(row)}
          showDelete={row.status !== 'paid'}
          onDelete={row.status !== 'paid' ? () => onDelete(row) : undefined}
        />
      </div>
    </div>
  );
}

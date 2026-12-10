'use client';

import { CheckCircle2 } from 'lucide-react';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { TableActions } from '@/components/ui/TableActions';
import type { DataTableColumn } from '@/components/ui/DataTable';
import type { ComplaintRow } from './types';

interface ComplaintColumnHandlers {
  onView: (row: ComplaintRow) => void;
  onEdit: (row: ComplaintRow) => void;
  onDelete: (row: ComplaintRow) => void;
  onQuickResolve: (row: ComplaintRow) => void;
}

export function buildComplaintColumns({
  onView,
  onEdit,
  onDelete,
  onQuickResolve,
}: ComplaintColumnHandlers): DataTableColumn<ComplaintRow>[] {
  return [
    {
      header: 'Title',
      accessor: (row) => (
        <span className="font-semibold text-(--color-text-primary)">{row.title}</span>
      ),
    },
    {
      header: 'Tenant',
      accessor: (row) => row.tenant?.user?.name ?? 'N/A',
    },
    {
      header: 'Room',
      accessor: (row) =>
        row.tenant?.room?.roomNumber
          ? `${row.tenant.room.roomNumber}${row.tenant.bedId ? ` · Bed ${row.tenant.bedId}` : ''}`
          : 'N/A',
    },
    {
      header: 'Category',
      accessor: (row) => <span className="capitalize">{row.category.replace(/_/g, ' ')}</span>,
    },
    {
      header: 'Severity',
      accessor: (row) => (
        <StatusBadge variant={statusToVariant(row.priority)} label={row.priority} />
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
          onDelete={() => onDelete(row)}
          extra={
            row.status === 'open' || row.status === 'in_progress'
              ? [
                  {
                    label: 'Quick Resolve',
                    icon: <CheckCircle2 className="h-3.5 w-3.5 text-(--color-success-600)" />,
                    onClick: () => onQuickResolve(row),
                  },
                ]
              : undefined
          }
        />
      ),
      className: 'w-[160px]',
    },
  ];
}

export function ComplaintMobileCard({
  row,
  onView,
  onEdit,
  onDelete,
  onQuickResolve,
}: {
  row: ComplaintRow;
  onView: (row: ComplaintRow) => void;
  onEdit: (row: ComplaintRow) => void;
  onDelete: (row: ComplaintRow) => void;
  onQuickResolve: (row: ComplaintRow) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="max-w-[70%] truncate text-sm font-semibold text-(--color-text-primary)">
          {row.title}
        </span>
        <StatusBadge
          variant={statusToVariant(row.status)}
          label={row.status ? row.status.replace(/_/g, ' ') : 'Unknown'}
        />
      </div>
      <div className="flex items-center gap-4 text-xs text-(--color-text-muted)">
        <span>{row.tenant?.user?.name ?? 'N/A'}</span>
        <span className="capitalize">{row.category.replace(/_/g, ' ')}</span>
        <StatusBadge variant={statusToVariant(row.priority)} label={row.priority} />
      </div>
      <div className="flex items-center gap-1 pt-1">
        <TableActions
          onView={() => onView(row)}
          onEdit={() => onEdit(row)}
          onDelete={() => onDelete(row)}
          extra={
            row.status === 'open' || row.status === 'in_progress'
              ? [
                  {
                    label: 'Quick Resolve',
                    icon: <CheckCircle2 className="h-3.5 w-3.5 text-(--color-success-600)" />,
                    onClick: () => onQuickResolve(row),
                  },
                ]
              : undefined
          }
        />
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Plus, Megaphone, Download } from 'lucide-react';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery } from '@/hooks/useApiQuery';
import { useTablePagination } from '@/hooks/useTablePagination';
import { useDeleteAction } from '@/hooks/useDeleteAction';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { Select } from '@/components/ui/Select';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { TableActions } from '@/components/ui/TableActions';
import { EmptyState } from '@/components/ui/EmptyState';
import type { DataTableColumn } from '@/components/ui/DataTable';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { useRouter } from 'next/navigation';

interface NoticeRow {
  _id: string;
  title: string;
  content: string;
  pinned?: boolean;
  targetType?: string;
  targetIds?: string[];
  createdAt: string;
}

const NOTICES_KEY = ['notices', 'list'] as const;

interface NoticesListBody {
  success: boolean;
  data: NoticeRow[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export default function NoticesPage() {
  const router = useRouter();
  const { page, perPage, setPage, getPaginationProps } = useTablePagination();
  const [targetFilter, setTargetFilter] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const { deleteTarget, setDeleteTarget, confirmModalProps } = useDeleteAction<NoticeRow>({
    endpoint: (row) => `notices/${row._id}`,
    invalidateKeys: [NOTICES_KEY],
    onSuccess: () => setError(''),
    onError: (msg) => setError(msg),
  });

  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(perPage));
  if (search) params.set('search', search);
  if (targetFilter) params.set('targetType', targetFilter);

  const {
    data,
    isPending: isLoading,
    error: queryError,
  } = useApiBodyQuery<NoticesListBody>(
    [...NOTICES_KEY, page, perPage, search, targetFilter],
    `notices?${params.toString()}`,
  );

  const notices = data?.data ?? [];
  const total = data?.meta.total ?? 0;

  const handleExportCsv = () => {
    if (notices.length === 0) return;
    const headers = ['Title', 'Content', 'Audience', 'Targets', 'Pinned', 'Created Date'];
    const escapeCsv = (val: unknown) => {
      let str = String(val ?? '');
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = notices.map((n) => [
      escapeCsv(n.title),
      escapeCsv(n.content),
      escapeCsv(n.targetType ?? 'all'),
      escapeCsv((n.targetIds ?? []).join('; ')),
      escapeCsv(n.pinned ? 'Pinned' : 'Normal'),
      escapeCsv(n.createdAt ? new Date(n.createdAt).toISOString().slice(0, 10) : '—'),
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `notices-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const columns: DataTableColumn<NoticeRow>[] = [
    {
      header: 'Title',
      accessor: (row) => (
        <span className="font-semibold text-(--color-text-primary)">{row.title}</span>
      ),
    },
    {
      header: 'Content',
      accessor: (row) => (
        <span className="block max-w-[250px] truncate text-xs text-(--color-text-muted)">
          {row.content}
        </span>
      ),
    },
    {
      header: 'Audience',
      accessor: (row) => (
        <span className="inline-flex items-center gap-1.5">
          <StatusBadge variant="info" label={(row.targetType ?? 'all').replace(/_/g, ' ')} />
          {(row.targetIds?.length ?? 0) > 0 && (
            <span className="text-2xs font-bold text-(--color-text-muted)">
              · {row.targetIds!.length}
            </span>
          )}
        </span>
      ),
    },
    {
      header: 'Pinned',
      accessor: (row) => (
        <StatusBadge
          variant={statusToVariant(row.pinned ? 'published' : 'draft')}
          label={row.pinned ? 'Pinned' : 'Normal'}
        />
      ),
    },
    {
      header: 'Actions',
      accessor: (row) => (
        <TableActions
          onView={() => router.push(`/notices/${row._id}`)}
          onEdit={() => router.push(`/notices/${row._id}/edit`)}
          onDelete={() => setDeleteTarget(row)}
        />
      ),
      className: 'w-[130px]',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notices"
        description="Post announcements for tenants"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="md"
              onClick={handleExportCsv}
              disabled={notices.length === 0}
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button onClick={() => router.push('/notices/new')}>
              <Plus className="h-4 w-4" />
              Post Notice
            </Button>
          </div>
        }
      />
      <ErrorBanner message={errorMessage(queryError) || error} />
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          placeholder="Search by title..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="max-w-xs"
        />
        <Select
          options={[
            { value: '', label: 'All audiences' },
            { value: 'all', label: 'All tenants' },
            { value: 'floor', label: 'By floor' },
            { value: 'room', label: 'By room' },
            { value: 'individual', label: 'Individual' },
          ]}
          value={targetFilter}
          onChange={(e) => {
            setTargetFilter(e.target.value);
            setPage(1);
          }}
          className="max-w-[200px]"
        />
      </div>
      <DataTable
        columns={columns}
        data={notices}
        keyExtractor={(row: NoticeRow) => row._id}
        isLoading={isLoading}
        onRowClick={(row) => router.push(`/notices/${row._id}`)}
        pagination={getPaginationProps(total)}
        emptyState={
          <EmptyState
            icon={<Megaphone className="h-12 w-12" />}
            title="No notices yet"
            description="Post your first announcement to get started"
            action={{ label: 'Post Notice', onClick: () => router.push('/notices/new') }}
          />
        }
        mobileCardRenderer={(row) => (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="max-w-[70%] truncate text-sm font-semibold text-(--color-text-primary)">
                {row.title}
              </span>
              <StatusBadge variant="info" label={(row.targetType ?? 'all').replace(/_/g, ' ')} />
            </div>
            <div className="flex items-center gap-4 text-xs text-(--color-text-muted)">
              <StatusBadge
                variant={statusToVariant(row.pinned ? 'published' : 'draft')}
                label={row.pinned ? 'Pinned' : 'Normal'}
              />
              <span>
                {new Date(row.createdAt).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
            <div className="flex items-center gap-1 pt-1">
              <TableActions
                onView={() => router.push(`/notices/${row._id}`)}
                onEdit={() => router.push(`/notices/${row._id}/edit`)}
                showDelete={false}
              />
            </div>
          </div>
        )}
      />
      <ConfirmModal
        {...confirmModalProps}
        title="Delete Notice"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? This action cannot be undone.`}
      />
    </div>
  );
}

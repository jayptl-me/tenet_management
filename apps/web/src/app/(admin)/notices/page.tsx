'use client';

import { useState, useEffect, Suspense } from 'react';
import { getActiveRegionalProfile } from '@/lib/regional';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Megaphone, Download } from 'lucide-react';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery } from '@/hooks/useApiQuery';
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
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { toast } from '@/components/ui/Toast';
import type { IResolvedTarget } from '@pg/types';

interface NoticeRow {
  _id: string;
  title: string;
  content: string;
  pinned?: boolean;
  targetType?: string;
  targetIds?: string[];
  resolvedTargets?: IResolvedTarget[];
  createdAt: string;
}

const NOTICES_KEY = ['notices', 'list'] as const;

interface NoticesListBody {
  success: boolean;
  data: NoticeRow[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

function NoticesContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const searchParam = searchParams.get('search') ?? '';
  const targetTypeParam = searchParams.get('targetType') ?? '';

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [targetFilter, setTargetFilter] = useState(targetTypeParam);
  const [search, setSearch] = useState(searchParam);
  const [prevSearchParam, setPrevSearchParam] = useState(searchParam);
  const [prevTargetTypeParam, setPrevTargetTypeParam] = useState(targetTypeParam);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<NoticeRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Follow browser back/forward query parameter changes during render.
  if (prevSearchParam !== searchParam) {
    setPrevSearchParam(searchParam);
    setSearch(searchParam);
    setPage(1);
  }
  if (prevTargetTypeParam !== targetTypeParam) {
    setPrevTargetTypeParam(targetTypeParam);
    setTargetFilter(targetTypeParam);
    setPage(1);
  }

  useEffect(() => {
    const next = new URLSearchParams();
    if (search.trim()) next.set('search', search.trim());
    if (targetFilter) next.set('targetType', targetFilter);
    const nextQuery = next.toString();
    const current = new URLSearchParams();
    if (searchParam.trim()) current.set('search', searchParam.trim());
    if (targetTypeParam) current.set('targetType', targetTypeParam);
    if (nextQuery !== current.toString()) {
      router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
    }
  }, [search, targetFilter, searchParam, targetTypeParam, pathname, router]);

  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(perPage));
  if (search) params.set('search', search);
  if (targetFilter) params.set('targetType', targetFilter);

  const {
    data,
    isPending: isLoading,
    error: queryError,
    refetch: refetchNotices,
  } = useApiBodyQuery<NoticesListBody>(
    [...NOTICES_KEY, page, perPage, search, targetFilter],
    `notices?${params.toString()}`,
  );

  const listErrorMessage = errorMessage(queryError);
  const listReadFailed = listErrorMessage !== '';
  const filtersActive = Boolean(search || targetFilter);
  const notices = data?.data ?? [];
  const total = data?.meta.total ?? 0;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`notices/${deleteTarget._id}`).json();
      setDeleteTarget(null);
      toast.success(`Archived notice "${deleteTarget.title}".`);
      queryClient.invalidateQueries({ queryKey: NOTICES_KEY });
    } catch (err) {
      setError((await parseApiError(err)).message);
    } finally {
      setDeleting(false);
    }
  };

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
    const rows = notices.map((n) => {
      const targetsText =
        (n.targetType ?? 'all') === 'all'
          ? 'All tenants'
          : (n.resolvedTargets ?? []).map((t) => t.label).join(', ');
      return [
        escapeCsv(n.title),
        escapeCsv(n.content),
        escapeCsv(n.targetType ?? 'all'),
        escapeCsv(targetsText),
        escapeCsv(n.pinned ? 'Pinned' : 'Normal'),
        escapeCsv(n.createdAt ? new Date(n.createdAt).toISOString().slice(0, 10) : '—'),
      ];
    });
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
          deleteLabel="Archive"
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
      <ErrorBanner
        message={listErrorMessage || error}
        onRetry={listErrorMessage ? () => void refetchNotices() : undefined}
      />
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
          className="max-w-50"
        />
      </div>
      <DataTable
        columns={columns}
        data={notices}
        keyExtractor={(row: NoticeRow) => row._id}
        isLoading={isLoading}
        readFailed={listReadFailed}
        onRetry={listReadFailed ? () => void refetchNotices() : undefined}
        onRowClick={(row) => router.push(`/notices/${row._id}`)}
        pagination={{
          page,
          perPage,
          total,
          onPageChange: setPage,
          onPerPageChange: (pp) => {
            setPerPage(pp);
            setPage(1);
          },
        }}
        emptyState={
          listReadFailed ? null : filtersActive ? (
            <EmptyState
              icon={<Megaphone className="h-12 w-12" />}
              title="No notice in this view"
              description="The office reports no notice for the filters above."
              action={{
                label: 'Clear the filters',
                onClick: () => {
                  setSearch('');
                  setTargetFilter('');
                  setPage(1);
                },
              }}
            />
          ) : (
            <EmptyState
              icon={<Megaphone className="h-12 w-12" />}
              title="No notices yet"
              description="Post your first announcement to get started"
              action={{ label: 'Post Notice', onClick: () => router.push('/notices/new') }}
            />
          )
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
                {new Date(row.createdAt).toLocaleDateString(getActiveRegionalProfile().locale, {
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
        open={!!deleteTarget}
        title="Archive Notice"
        message={`Archive "${deleteTarget?.title}"? The notice leaves the resident feed and stays on file for the office.`}
        confirmLabel="Archive notice"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default function NoticesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-[length:var(--bw-strong)] border-(--border-color) border-t-(--color-brand-500)" />
        </div>
      }
    >
      <NoticesContent />
    </Suspense>
  );
}

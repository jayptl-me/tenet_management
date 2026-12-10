'use client';

import { useState, useCallback, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, LayoutList, Columns3, MessageSquareWarning, Download } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery, useApiQuery } from '@/hooks/useApiQuery';
import { useTablePagination } from '@/hooks/useTablePagination';
import { useDeleteAction } from '@/hooks/useDeleteAction';
import { useSSE } from '@/hooks/useSSE';
import { DataTable } from '@/components/ui/DataTable';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { QuickResolveModal, type QuickResolveTarget } from '@/components/admin/QuickResolveModal';
import {
  EMPTY_COMPLAINTS,
  KANBAN_STATUSES,
  buildComplaintDensity,
  exportComplaintsCsv,
  readUrlDates,
  resolveHeatmapMonth,
  toQuickResolveTarget,
  type ComplaintRow,
  type ComplaintStats,
  type ComplaintsListBody,
  type ViewMode,
} from './_components/types';
import { ComplaintsFiltersAndStats } from './_components/ComplaintsFiltersAndStats';
import { buildComplaintColumns, ComplaintMobileCard } from './_components/ComplaintsTableColumns';
import { ComplaintsKanbanBoard } from './_components/ComplaintsKanbanBoard';

const COMPLAINTS_KEY = ['complaints'] as const;
const COMPLAINTS_STATS_KEY = ['complaints', 'stats'] as const;

function ComplaintsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const urlDates = readUrlDates(searchParams);
  const { page, perPage, setPage, getPaginationProps } = useTablePagination({
    defaultPerPage: 20,
  });
  const [searchFilter, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [fromDate, setFromDate] = useState(urlDates.fromDate);
  const [toDate, setToDate] = useState(urlDates.toDate);
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [quickResolveTarget, setQuickResolveTarget] = useState<QuickResolveTarget | null>(null);

  const { deleteTarget, setDeleteTarget, confirmModalProps } = useDeleteAction<ComplaintRow>({
    endpoint: (row) => `complaints/${row._id}`,
    invalidateKeys: [COMPLAINTS_KEY],
    onSuccess: () => setError(''),
    onError: (msg) => setError(msg),
  });

  const sharedParams = new URLSearchParams();
  if (searchFilter.trim()) sharedParams.set('search', searchFilter.trim());
  if (categoryFilter) sharedParams.set('category', categoryFilter);
  if (priorityFilter) sharedParams.set('priority', priorityFilter);
  if (fromDate) sharedParams.set('fromDate', fromDate);
  if (toDate) sharedParams.set('toDate', toDate);

  const tableParams = new URLSearchParams(sharedParams);
  tableParams.set('page', String(page));
  tableParams.set('limit', String(perPage));
  if (statusFilter) tableParams.set('status', statusFilter);

  const kanbanParams = new URLSearchParams(sharedParams);
  kanbanParams.set('limit', '200');

  const { data: statsBody } = useApiQuery<ComplaintStats>(COMPLAINTS_STATS_KEY, 'complaints/stats');

  const tableQuery = useApiBodyQuery<ComplaintsListBody>(
    [...COMPLAINTS_KEY, 'table', page, perPage, searchFilter, statusFilter, categoryFilter, priorityFilter, fromDate, toDate],
    `complaints?${tableParams.toString()}`,
    { enabled: viewMode === 'table' },
  );

  const kanbanKey = [...COMPLAINTS_KEY, 'kanban', searchFilter, categoryFilter, priorityFilter, fromDate, toDate] as const;
  const kanbanQuery = useApiBodyQuery<ComplaintsListBody>(
    kanbanKey,
    `complaints?${kanbanParams.toString()}`,
    { enabled: viewMode === 'kanban' },
  );

  const activeQuery = viewMode === 'kanban' ? kanbanQuery : tableQuery;
  const complaints = activeQuery.data?.data ?? EMPTY_COMPLAINTS;
  const total = activeQuery.data?.meta.total ?? 0;
  const isLoading = activeQuery.isPending;
  const fetchErrorMessage = errorMessage(activeQuery.error);

  useSSE(
    useCallback(
      (event: string) => {
        if (event === 'new_complaint' || event === 'complaint_updated') {
          void queryClient.invalidateQueries({ queryKey: COMPLAINTS_KEY });
        }
      },
      [queryClient],
    ),
  );

  const handleQuickResolve = async (id: string, status: 'resolved' | 'dismissed', adminNotes: string) => {
    try {
      await api.put(`complaints/${id}/status`, { json: { status, adminNotes } }).json();
      toast.success(`Complaint marked as ${status.replace(/_/g, ' ')}`);
      setQuickResolveTarget(null);
      setError('');
      void queryClient.invalidateQueries({ queryKey: COMPLAINTS_KEY });
    } catch (err) {
      toast.error((await parseApiError(err)).message);
    }
  };

  const handleExportCSV = async () => {
    setIsExporting(true);
    setError('');
    try {
      await exportComplaintsCsv({ searchFilter, statusFilter, categoryFilter, priorityFilter });
    } catch (err) {
      setError((await parseApiError(err)).message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleMoveStatus = async (complaintId: string, newStatus: string) => {
    if (!KANBAN_STATUSES.includes(newStatus as (typeof KANBAN_STATUSES)[number])) return;
    const complaint = complaints.find((c) => c._id === complaintId);
    if (!complaint || complaint.status === newStatus) return;

    queryClient.setQueryData<ComplaintsListBody>(kanbanKey, (old) =>
      old ? { ...old, data: old.data.map((c) => (c._id === complaintId ? { ...c, status: newStatus } : c)) } : old,
    );
    setIsUpdatingStatus(true);
    try {
      await api.put(`complaints/${complaintId}/status`, { json: { status: newStatus } }).json();
      void queryClient.invalidateQueries({ queryKey: COMPLAINTS_STATS_KEY });
    } catch {
      queryClient.setQueryData<ComplaintsListBody>(kanbanKey, (old) =>
        old ? { ...old, data: old.data.map((c) => (c._id === complaintId ? { ...c, status: complaint.status } : c)) } : old,
      );
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const complaintDensity = useMemo(() => buildComplaintDensity(complaints), [complaints]);
  const { heatmapYear, heatmapMonth } = useMemo(
    () => resolveHeatmapMonth(fromDate, toDate),
    [fromDate, toDate],
  );

  const hasActiveFilters = Boolean(
    searchFilter || statusFilter || categoryFilter || priorityFilter || fromDate || toDate,
  );

  const handleClearFilters = () => {
    setSearchFilter('');
    setStatusFilter('');
    setCategoryFilter('');
    setPriorityFilter('');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const handleStatusCardClick = (statusKey: string) => {
    if (statusFilter === statusKey) {
      setStatusFilter('');
    } else {
      setStatusFilter(statusKey);
      setViewMode('table');
    }
    setPage(1);
  };

  const openQuickResolve = (row: ComplaintRow) => setQuickResolveTarget(toQuickResolveTarget(row));

  const columns = buildComplaintColumns({
    onView: (row) => router.push(`/complaints/${row._id}`),
    onEdit: (row) => router.push(`/complaints/${row._id}/edit`),
    onDelete: (row) => setDeleteTarget(row),
    onQuickResolve: openQuickResolve,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Complaints"
        description="Track and resolve tenant complaints"
        action={
          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded-(--radius-md) border-[length:var(--bw-default)] border-(--border-color)">
              <button
                onClick={() => setViewMode('table')}
                className={`font-display px-3 py-1.5 text-xs font-semibold transition-colors duration-(--transition-duration) ${
                  viewMode === 'table'
                    ? 'bg-(--color-text-primary) text-(--color-card-bg)'
                    : 'bg-(--color-field-bg) text-(--color-text-secondary) hover:bg-(--color-surface-100)'
                }`}
                aria-label="Table view mode"
              >
                <LayoutList className="mr-1 inline h-3.5 w-3.5" />
                List
              </button>
              <button
                onClick={() => setViewMode('kanban')}
                className={`font-display px-3 py-1.5 text-xs font-semibold transition-colors duration-(--transition-duration) ${
                  viewMode === 'kanban'
                    ? 'bg-(--color-text-primary) text-(--color-card-bg)'
                    : 'bg-(--color-field-bg) text-(--color-text-secondary) hover:bg-(--color-surface-100)'
                }`}
                aria-label="Kanban view mode"
              >
                <Columns3 className="mr-1 inline h-3.5 w-3.5" />
                Kanban
              </button>
            </div>
            <Button variant="outline" onClick={handleExportCSV} loading={isExporting} aria-label="Export complaints as CSV">
              <Download className="mr-1.5 h-4 w-4" />
              Export CSV
            </Button>
            <Button onClick={() => router.push('/complaints/new')} aria-label="Create new complaint">
              <Plus className="h-4 w-4" />
              New Complaint
            </Button>
          </div>
        }
      />

      <ErrorBanner message={fetchErrorMessage || error} />

      <ComplaintsFiltersAndStats
        stats={statsBody ?? null}
        statusFilter={statusFilter}
        categoryFilter={categoryFilter}
        priorityFilter={priorityFilter}
        searchFilter={searchFilter}
        fromDate={fromDate}
        toDate={toDate}
        isUpdatingStatus={isUpdatingStatus}
        hasActiveFilters={hasActiveFilters}
        complaintDensity={complaintDensity}
        heatmapYear={heatmapYear}
        heatmapMonth={heatmapMonth}
        onStatusCardClick={handleStatusCardClick}
        onSearchChange={(val) => { setSearchFilter(val); setPage(1); }}
        onStatusChange={(val) => { setStatusFilter(val); setPage(1); }}
        onCategoryChange={(val) => { setCategoryFilter(val); setPage(1); }}
        onPriorityChange={(val) => { setPriorityFilter(val); setPage(1); }}
        onFromDateChange={(val) => { setFromDate(val); setPage(1); }}
        onToDateChange={(val) => { setToDate(val); setPage(1); }}
        onDayClick={(date) => { setFromDate(date); setToDate(date); setPage(1); }}
        onClearFilters={handleClearFilters}
      />

      {viewMode === 'table' ? (
        <DataTable
          columns={columns}
          data={complaints}
          keyExtractor={(row: ComplaintRow) => row._id}
          isLoading={isLoading}
          onRowClick={(row) => router.push(`/complaints/${row._id}`)}
          pagination={getPaginationProps(total)}
          emptyState={
            <EmptyState
              icon={<MessageSquareWarning className="h-12 w-12" />}
              title="No complaints found"
              description={
                hasActiveFilters
                  ? 'No complaints match the selected filters. Try clearing filters.'
                  : 'File your first complaint to get started'
              }
              action={
                hasActiveFilters
                  ? { label: 'Reset Filters', onClick: handleClearFilters }
                  : { label: 'New Complaint', onClick: () => router.push('/complaints/new') }
              }
            />
          }
          mobileCardRenderer={(row) => (
            <ComplaintMobileCard
              row={row}
              onView={(r) => router.push(`/complaints/${r._id}`)}
              onEdit={(r) => router.push(`/complaints/${r._id}/edit`)}
              onDelete={(r) => setDeleteTarget(r)}
              onQuickResolve={openQuickResolve}
            />
          )}
        />
      ) : (
        <ComplaintsKanbanBoard
          complaints={complaints}
          isLoading={isLoading}
          onComplaintClick={(row) => router.push(`/complaints/${row._id}`)}
          onQuickResolve={openQuickResolve}
          onMoveStatus={handleMoveStatus}
        />
      )}

      <ConfirmModal
        {...confirmModalProps}
        title="Delete Complaint"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? This action cannot be undone.`}
      />

      <QuickResolveModal
        target={quickResolveTarget}
        onResolve={handleQuickResolve}
        onClose={() => setQuickResolveTarget(null)}
      />
    </div>
  );
}

export default function ComplaintsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-[length:var(--bw-strong)] border-(--border-color) border-t-(--color-brand-500)" />
        </div>
      }
    >
      <ComplaintsContent />
    </Suspense>
  );
}

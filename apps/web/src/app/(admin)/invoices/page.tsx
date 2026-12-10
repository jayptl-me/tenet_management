'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, FileText, Wand2, Download, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery, useApiQuery } from '@/hooks/useApiQuery';
import { useTablePagination } from '@/hooks/useTablePagination';
import { useDeleteAction } from '@/hooks/useDeleteAction';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import type { AgingBucket } from '@/components/ui/AgingBars';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  buildInvoicesListUrl,
  bulkDeleteInvoices,
  bulkMarkSentInvoices,
  exportInvoicesCsv,
  summaryMonths,
  type AgingData,
  type BulkPreviewData,
  type InvoiceRow,
  type InvoicesListBody,
  type SummaryMonth,
  type TrendPoint,
} from './_components/types';
import { InvoicesAnalyticsSection } from './_components/InvoicesAnalyticsSection';
import { buildInvoiceColumns, InvoiceMobileCard } from './_components/InvoicesTableColumns';
import { BulkGenerateModal } from './_components/BulkGenerateModal';
import { InvoicesToolbar } from './_components/InvoicesToolbar';

const INVOICES_PREFIX = ['invoices'] as const;
const INVOICE_STATUS_COUNTS_KEY = ['invoices', 'status-counts'] as const;
const INVOICES_AGING_KEY = ['invoices', 'aging'] as const;
const PAYMENTS_SUMMARY_PREFIX = ['payments', 'summary'] as const;
const PAYMENTS_TREND_KEY = ['payments', 'trend', 6] as const;

function InvoicesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { page, perPage, setPage, getPaginationProps } = useTablePagination();
  const [statusFilter, setStatusFilter] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');
  const [tenantFilterLabel, setTenantFilterLabel] = useState('');
  const [monthFilter, setMonthFilter] = useState(() => searchParams.get('month') ?? '');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [error, setError] = useState('');

  const [bulkMonth, setBulkMonth] = useState('');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkGenerateOpen, setBulkGenerateOpen] = useState(false);

  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const {
    data: listBody,
    isPending: isLoading,
    error: queryError,
  } = useApiBodyQuery<InvoicesListBody>(
    [...INVOICES_PREFIX, 'list', page, perPage, statusFilter, monthFilter, tenantFilter, debouncedSearch],
    buildInvoicesListUrl({ page, perPage, statusFilter, monthFilter, tenantFilter, debouncedSearch }),
  );

  const invoices = listBody?.data ?? [];
  const total = listBody?.meta.total ?? 0;

  const { data: statusCounts = {} } = useApiQuery<Record<string, number>>(
    INVOICE_STATUS_COUNTS_KEY,
    'invoices/status-counts',
  );

  const { thisMonth, prevMonth } = summaryMonths();
  const { data: summary } = useApiQuery<SummaryMonth>([...PAYMENTS_SUMMARY_PREFIX, thisMonth], `payments/summary?month=${thisMonth}`);
  const { data: prevSummary } = useApiQuery<SummaryMonth>([...PAYMENTS_SUMMARY_PREFIX, prevMonth], `payments/summary?month=${prevMonth}`);
  const { data: aging = null, isPending: agingLoading } = useApiQuery<AgingData>(INVOICES_AGING_KEY, 'invoices/aging');
  const { data: trend = [], isPending: trendLoading } = useApiQuery<TrendPoint[]>(PAYMENTS_TREND_KEY, 'payments/trend?months=6');

  const { data: bulkPreview = null, isPending: previewLoading } = useApiQuery<BulkPreviewData>(
    [...INVOICES_PREFIX, 'preview-bulk', bulkGenerateOpen, bulkMonth],
    `invoices/preview-bulk?month=${bulkMonth}`,
    { enabled: bulkGenerateOpen && Boolean(bulkMonth) },
  );

  const refreshAfterMutation = useCallback(() => {
    setError('');
    queryClient.invalidateQueries({ queryKey: INVOICES_PREFIX });
    queryClient.invalidateQueries({ queryKey: PAYMENTS_SUMMARY_PREFIX });
    queryClient.invalidateQueries({ queryKey: PAYMENTS_TREND_KEY });
  }, [queryClient]);

  const { setDeleteTarget, confirmModalProps } = useDeleteAction<InvoiceRow>({
    endpoint: (row) => `invoices/${row._id}`,
    successMessage: 'Invoice deleted',
    onSuccess: () => refreshAfterMutation(),
    onError: (msg) => setError(msg || 'Failed to delete invoice'),
  });

  const handleBulkMarkSent = async () => {
    const { ok, failed } = await bulkMarkSentInvoices(selectedKeys, invoices);
    toast.success(`Marked ${ok} invoice(s) sent${failed ? `, ${failed} failed` : ''}.`);
    setSelectedKeys(new Set());
    refreshAfterMutation();
  };

  const handleBulkDelete = async () => {
    setBulkDeleteLoading(true);
    const { ok, failed } = await bulkDeleteInvoices(selectedKeys);
    setBulkDeleteLoading(false);
    setBulkDeleteOpen(false);
    toast.success(
      `Deleted ${ok} invoice(s)${failed ? `, ${failed} skipped (paid or has payments)` : ''}.`,
    );
    setSelectedKeys(new Set());
    refreshAfterMutation();
  };

  const handleBulkGenerate = async () => {
    if (!bulkMonth) return;
    setBulkLoading(true);
    try {
      const res = await api
        .post('invoices/generate-bulk', { json: { month: bulkMonth } })
        .json<{ success: boolean; data: { generated: number; skipped: number; errors: number } }>();
      if (res.success) {
        toast.success(
          `Generated ${res.data.generated} invoices for ${bulkMonth}. Skipped: ${res.data.skipped}. Errors: ${res.data.errors}.`,
        );
        setBulkMonth('');
        setBulkGenerateOpen(false);
        refreshAfterMutation();
      }
    } catch (err) {
      toast.error((await parseApiError(err)).message);
    } finally {
      setBulkLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setError('');
    try {
      await exportInvoicesCsv({ statusFilter, monthFilter, tenantFilter });
    } catch (err) {
      setError((await parseApiError(err)).message);
    }
  };

  const clearAllFilters = () => {
    setMonthFilter('');
    setTenantFilter('');
    setTenantFilterLabel('');
    setStatusFilter('');
    setSearch('');
    setDebouncedSearch('');
    setPage(1);
  };

  const onAgingSelect = (bucket: AgingBucket) => {
    setStatusFilter(bucket.key === 'current' ? 'sent' : 'overdue');
    setPage(1);
  };

  const columns = buildInvoiceColumns({
    onView: (row) => router.push(`/invoices/${row._id}`),
    onEdit: (row) => router.push(`/invoices/${row._id}/edit`),
    onDelete: (row) => setDeleteTarget(row),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices"
        description="Generate, track, and reconcile tenant invoices"
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setBulkGenerateOpen(true)}>
              <Wand2 className="h-4 w-4" />
              Bulk Generate
            </Button>
            <Button onClick={() => router.push('/invoices/new')}>
              <Plus className="h-4 w-4" />
              Generate Invoice
            </Button>
          </div>
        }
      />

      <ErrorBanner message={errorMessage(queryError) || error} />

      <InvoicesAnalyticsSection
        summary={summary}
        prevSummary={prevSummary}
        aging={aging}
        agingLoading={agingLoading}
        trend={trend}
        trendLoading={trendLoading}
        statusCounts={statusCounts}
        statusFilter={statusFilter}
        total={total}
        onStatusChange={(key) => {
          setStatusFilter(key);
          setPage(1);
        }}
        onAgingSelect={onAgingSelect}
      />

      <DataTable
        columns={columns}
        data={invoices}
        keyExtractor={(row: InvoiceRow) => row._id}
        isLoading={isLoading}
        searchable
        searchPlaceholder="Search invoice, tenant, room, month..."
        searchValue={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        selectable
        selectedKeys={selectedKeys}
        onSelectionChange={setSelectedKeys}
        bulkActions={
          <>
            <Button size="sm" variant="outline" onClick={handleBulkMarkSent}>
              <Send className="h-3.5 w-3.5" />
              Mark sent
            </Button>
            <Button size="sm" variant="outline" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" />
              Export
            </Button>
            <Button size="sm" variant="danger" onClick={() => setBulkDeleteOpen(true)}>
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </>
        }
        onRowClick={(row) => router.push(`/invoices/${row._id}`)}
        pagination={getPaginationProps(total)}
        toolbar={
          <InvoicesToolbar
            monthFilter={monthFilter}
            tenantFilter={tenantFilter}
            tenantFilterLabel={tenantFilterLabel}
            statusFilter={statusFilter}
            debouncedSearch={debouncedSearch}
            onMonthChange={(val) => {
              setMonthFilter(val);
              setPage(1);
            }}
            onTenantChange={(val) => {
              setTenantFilter(val);
              setTenantFilterLabel('');
              setPage(1);
            }}
            onStatusClear={() => {
              setStatusFilter('');
              setPage(1);
            }}
            onSearchClear={() => {
              setSearch('');
              setDebouncedSearch('');
            }}
            onClearAll={clearAllFilters}
          />
        }
        emptyState={
          <EmptyState
            icon={<FileText className="h-12 w-12" />}
            title="No invoices yet"
            description="Generate your first invoice to get started"
            action={{ label: 'Generate Invoice', onClick: () => router.push('/invoices/new') }}
          />
        }
        mobileCardRenderer={(row) => (
          <InvoiceMobileCard
            row={row}
            onView={(r) => router.push(`/invoices/${r._id}`)}
            onEdit={(r) => router.push(`/invoices/${r._id}/edit`)}
            onDelete={(r) => setDeleteTarget(r)}
          />
        )}
      />

      <BulkGenerateModal
        open={bulkGenerateOpen}
        onClose={() => setBulkGenerateOpen(false)}
        bulkMonth={bulkMonth}
        onBulkMonthChange={setBulkMonth}
        bulkLoading={bulkLoading}
        previewLoading={previewLoading}
        bulkPreview={bulkPreview}
        onGenerate={handleBulkGenerate}
      />

      <ConfirmModal
        open={bulkDeleteOpen}
        title={`Delete ${selectedKeys.size} invoice(s)?`}
        message="Paid invoices and invoices with payment records cannot be deleted and will be skipped. This cannot be undone for the rest."
        confirmLabel={`Delete ${selectedKeys.size}`}
        loading={bulkDeleteLoading}
        onConfirm={handleBulkDelete}
        onCancel={() => setBulkDeleteOpen(false)}
      />

      <ConfirmModal
        {...confirmModalProps}
        title="Delete Invoice"
        message="Are you sure you want to delete this invoice? This action cannot be undone."
      />
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-[length:var(--bw-strong)] border-(--border-color) border-t-(--color-brand-500)" />
        </div>
      }
    >
      <InvoicesContent />
    </Suspense>
  );
}

'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Receipt } from 'lucide-react';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery, useApiQuery } from '@/hooks/useApiQuery';
import { useTablePagination } from '@/hooks/useTablePagination';
import { useDeleteAction } from '@/hooks/useDeleteAction';
import { toast } from 'sonner';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import {
  VerifyPaymentModal,
  type VerifyPaymentTarget,
} from '@/components/admin/VerifyPaymentModal';
import { tenantDisplayName, tenantRoomNumber } from '@/lib/api-shapes';
import {
  exportPaymentsCsv,
  invoiceNumberOf,
  summaryMonths,
  type PaymentMonthSummary,
  type PaymentRow,
  type PaymentsListBody,
} from './_components/types';
import { PaymentsMetricsStrip } from './_components/PaymentsMetricsStrip';
import { PaymentMobileCard, buildPaymentColumns } from './_components/PaymentsTableColumns';
import { PaymentsToolbar } from './_components/PaymentsToolbar';

const PAYMENTS_PREFIX = ['payments'] as const;
const PAYMENT_STATUS_COUNTS_KEY = ['payments', 'status-counts'] as const;
const EMPTY_PAYMENTS: PaymentRow[] = [];

const PAYMENTS_LIST_KEY = (
  page: number,
  perPage: number,
  method: string,
  type: string,
  status: string,
  fromDate: string,
  toDate: string,
  search: string,
) => [...PAYMENTS_PREFIX, 'list', page, perPage, method, type, status, fromDate, toDate, search];

const PAYMENTS_SUMMARY_KEY = (month: string) => [...PAYMENTS_PREFIX, 'summary', month];

export default function PaymentsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { page, perPage, setPage, getPaginationProps } = useTablePagination();
  const [methodFilter, setMethodFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [error, setError] = useState('');
  const [verifyTarget, setVerifyTarget] = useState<VerifyPaymentTarget | null>(null);
  const [verifying, setVerifying] = useState(false);
  const searchInit = useRef(false);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const refreshAfterMutation = useCallback(() => {
    setError('');
    queryClient.invalidateQueries({ queryKey: PAYMENTS_PREFIX });
  }, [queryClient]);

  const { setDeleteTarget, confirmModalProps } = useDeleteAction<PaymentRow>({
    endpoint: (row) => `payments/${row._id}`,
    successMessage: 'Payment deleted',
    onSuccess: () => refreshAfterMutation(),
    onError: (msg) => setError(msg),
  });

  const handleVerify = async (approved: boolean, notes: string) => {
    if (!verifyTarget) return;
    setVerifying(true);
    try {
      await api
        .post(`payments/${verifyTarget._id}/verify`, {
          json: { approved, notes: notes || undefined },
        })
        .json();
      toast.success(approved ? 'Payment approved' : 'Payment rejected');
      setVerifyTarget(null);
      refreshAfterMutation();
    } catch (err) {
      toast.error((await parseApiError(err)).message);
    } finally {
      setVerifying(false);
    }
  };

  const listParams = new URLSearchParams();
  listParams.set('page', String(page));
  listParams.set('limit', String(perPage));
  if (methodFilter) listParams.set('method', methodFilter);
  if (typeFilter) listParams.set('type', typeFilter);
  if (statusFilter) listParams.set('status', statusFilter);
  if (fromDate) listParams.set('fromDate', fromDate);
  if (toDate) listParams.set('toDate', toDate);
  if (debouncedSearch) listParams.set('search', debouncedSearch);

  const {
    data: listBody,
    isPending: isLoading,
    error: queryError,
  } = useApiBodyQuery<PaymentsListBody>(
    PAYMENTS_LIST_KEY(
      page,
      perPage,
      methodFilter,
      typeFilter,
      statusFilter,
      fromDate,
      toDate,
      debouncedSearch,
    ),
    `payments?${listParams.toString()}`,
  );

  const payments = listBody?.data ?? EMPTY_PAYMENTS;
  const total = listBody?.meta.total ?? 0;

  const { thisMonth, prevMonth } = summaryMonths();
  const { data: summary } = useApiQuery<PaymentMonthSummary>(
    PAYMENTS_SUMMARY_KEY(thisMonth),
    `payments/summary?month=${thisMonth}`,
  );
  const { data: prevSummary } = useApiQuery<PaymentMonthSummary>(
    PAYMENTS_SUMMARY_KEY(prevMonth),
    `payments/summary?month=${prevMonth}`,
  );
  const { data: statusCounts = {} } = useApiQuery<Record<string, number>>(
    PAYMENT_STATUS_COUNTS_KEY,
    'payments/status-counts',
  );

  const visiblePayments = useMemo(() => {
    if (!debouncedSearch) return payments;
    const q = debouncedSearch.toLowerCase();
    return payments.filter((row) => {
      const name = tenantDisplayName(row.tenantId).toLowerCase();
      const room = tenantRoomNumber(row.tenantId).toLowerCase();
      const utr = (row.utrNumber ?? '').toLowerCase();
      const inv = invoiceNumberOf(row).toLowerCase();
      return (
        name.includes(q) ||
        room.includes(q) ||
        utr.includes(q) ||
        inv.includes(q) ||
        String(row.amount).includes(q)
      );
    });
  }, [payments, debouncedSearch]);

  const handleExportCsv = async () => {
    setError('');
    try {
      await exportPaymentsCsv({ methodFilter, typeFilter, statusFilter, fromDate, toDate });
    } catch (err) {
      setError((await parseApiError(err)).message);
    }
  };

  const clearAllFilters = () => {
    setMethodFilter('');
    setTypeFilter('');
    setStatusFilter('');
    setFromDate('');
    setToDate('');
    setSearch('');
    setDebouncedSearch('');
    setPage(1);
  };

  const columns = buildPaymentColumns({
    onView: (id) => router.push(`/payments/${id}`),
    onEdit: (id) => router.push(`/payments/${id}/edit`),
    onDelete: (row) => setDeleteTarget(row),
    onVerify: (target) => setVerifyTarget(target),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments"
        description="Track, verify, and reconcile tenant payments"
        action={
          <Button onClick={() => router.push('/payments/new')}>
            <Plus className="h-4 w-4" />
            Record Payment
          </Button>
        }
      />

      <ErrorBanner message={errorMessage(queryError) || error} />

      <PaymentsMetricsStrip
        summary={summary}
        prevSummary={prevSummary}
        statusCounts={statusCounts}
        statusFilter={statusFilter}
        onStatusChange={(key) => {
          setStatusFilter(key);
          setPage(1);
        }}
      />

      <DataTable
        columns={columns}
        data={visiblePayments}
        keyExtractor={(row) => row._id}
        isLoading={isLoading}
        searchable
        searchPlaceholder="Search tenant, UTR, invoice, amount..."
        searchValue={search}
        onSearchChange={(v) => {
          setSearch(v);
          if (searchInit.current) setPage(1);
          searchInit.current = true;
        }}
        toolbar={
          <PaymentsToolbar
            methodFilter={methodFilter}
            typeFilter={typeFilter}
            statusFilter={statusFilter}
            fromDate={fromDate}
            toDate={toDate}
            debouncedSearch={debouncedSearch}
            canExport={payments.length > 0}
            onMethodChange={(val) => {
              setMethodFilter(val);
              setPage(1);
            }}
            onTypeChange={(val) => {
              setTypeFilter(val);
              setPage(1);
            }}
            onStatusClear={() => {
              setStatusFilter('');
              setPage(1);
            }}
            onFromDateChange={(val) => {
              setFromDate(val);
              setPage(1);
            }}
            onToDateChange={(val) => {
              setToDate(val);
              setPage(1);
            }}
            onSearchClear={() => {
              setSearch('');
              setDebouncedSearch('');
            }}
            onExportCsv={handleExportCsv}
            onClearAll={clearAllFilters}
          />
        }
        onRowClick={(row) => router.push(`/payments/${row._id}`)}
        pagination={getPaginationProps(total)}
        emptyState={
          <EmptyState
            icon={<Receipt className="h-10 w-10" />}
            title="No payments found"
            description="Record an offline payment or wait for UPI submissions."
            action={{ label: 'Record Payment', onClick: () => router.push('/payments/new') }}
          />
        }
        mobileCardRenderer={(row) => (
          <PaymentMobileCard
            row={row}
            onView={(id) => router.push(`/payments/${id}`)}
            onEdit={(id) => router.push(`/payments/${id}/edit`)}
            onVerify={(target) => setVerifyTarget(target)}
          />
        )}
      />

      <ConfirmModal
        {...confirmModalProps}
        title="Delete payment?"
        message="This cannot be undone. Paid payments may be blocked by the API."
        confirmLabel="Delete"
      />

      <VerifyPaymentModal
        target={verifyTarget}
        loading={verifying}
        onDecide={handleVerify}
        onClose={() => setVerifyTarget(null)}
      />
    </div>
  );
}

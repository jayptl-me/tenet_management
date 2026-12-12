'use client';

import { getActiveRegionalProfile } from '@/lib/regional';
import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  MessageSquareMore,
  Search,
  X,
  PhoneCall,
  UserCheck,
  TrendingUp,
  Inbox,
  RotateCcw,
} from 'lucide-react';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery, useApiQuery } from '@/hooks/useApiQuery';
import {
  useUrlSearch,
  useUrlState,
  useUrlStateWriter,
  readUrlDateRange,
} from '@/hooks/useUrlState';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { TableActions } from '@/components/ui/TableActions';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import type { DataTableColumn } from '@/components/ui/DataTable';
import type { IEnquiryStats } from '@pg/types';
import { toast } from '@/components/ui/Toast';

interface EnquiryRow {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  message?: string;
  status: string;
  source: string;
  preferredSharing?: string;
  convertedTenantId?:
    | string
    | {
        _id?: string;
        bedId?: string | null;
        user?: { name?: string };
        room?: { roomNumber?: string };
      }
    | null;
  createdAt: string;
}

function convertedTenantLink(row: EnquiryRow): { id: string; label: string } | null {
  const c = row.convertedTenantId;
  if (!c || typeof c === 'string') return null;
  const id = c._id ? String(c._id) : '';
  if (!id) return null;
  const parts = [c.user?.name ?? 'Tenant'];
  if (c.room?.roomNumber) parts.push(`Room ${c.room.roomNumber}`);
  if (c.bedId) parts.push(`Bed ${c.bedId}`);
  return { id, label: parts.join(' · ') };
}

function formatPreferredSharing(value?: string): string {
  if (!value) return '—';
  if (value === 'single') return 'Single';
  return `${value}-share`;
}

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'converted', label: 'Converted' },
  { value: 'lost', label: 'Lost' },
];

const SOURCE_OPTIONS = [
  { value: '', label: 'All Sources' },
  { value: 'landing_page', label: 'Landing page' },
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'phone_call', label: 'Phone call' },
  { value: 'referral', label: 'Referral' },
  { value: 'other', label: 'Other' },
];

/**
 * The values each filter may take in the address bar. A parameter outside the
 * list is ignored, so a broken link leaves the list unfiltered instead of
 * filtering it down to nothing.
 */
const STATUS_FILTERS = STATUS_OPTIONS.map((option) => option.value).filter((v) => v !== '');
const SOURCE_FILTERS = SOURCE_OPTIONS.map((option) => option.value).filter((v) => v !== '');

interface EnquiriesListBody {
  success: boolean;
  data: EnquiryRow[];
  meta: { total: number };
}

const ENQUIRIES_KEY = ['enquiries'] as const;
const ENQUIRIES_STATS_KEY = ['enquiries', 'stats'] as const;

export default function EnquiriesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-[length:var(--bw-strong)] border-(--border-color) border-t-(--color-brand-500)" />
        </div>
      }
    >
      <EnquiriesContent />
    </Suspense>
  );
}

function EnquiriesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  // The filters live in the address bar: the "new leads" triage link lands
  // filtered, and the view can be shared, bookmarked and cited.
  const statusState = useUrlState<string>('status', { defaultValue: '', allowed: STATUS_FILTERS });
  const sourceState = useUrlState<string>('source', { defaultValue: '', allowed: SOURCE_FILTERS });
  const searchState = useUrlSearch('search');
  const { write: writeUrl } = useUrlStateWriter();

  const search = searchState.value;
  const statusFilter = statusState.value;
  const sourceFilter = sourceState.value;

  const urlDates = readUrlDateRange(searchParams);
  const fromDate = urlDates.fromDate;
  const toDate = urlDates.toDate;

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<EnquiryRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(perPage));
  if (statusFilter) params.set('status', statusFilter);
  if (sourceFilter) params.set('source', sourceFilter);
  if (search) params.set('search', search);
  if (fromDate) params.set('fromDate', fromDate);
  if (toDate) params.set('toDate', toDate);

  const {
    data: listBody,
    isPending: isLoading,
    error: queryError,
    refetch: refetchEnquiries,
  } = useApiBodyQuery<EnquiriesListBody>(
    [...ENQUIRIES_KEY, 'list', page, perPage, statusFilter, sourceFilter, search, fromDate, toDate],
    `enquiries?${params.toString()}`,
  );
  const fetchErrorMessage = errorMessage(queryError);
  const enquiries = listBody?.data ?? [];
  const total = listBody?.meta.total ?? 0;

  const { data: stats, error: statsError } = useApiQuery<IEnquiryStats>(
    ENQUIRIES_STATS_KEY,
    'enquiries/stats',
  );
  const statsErrorMessage = errorMessage(statsError);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`enquiries/${deleteTarget._id}`).json();
      setDeleteTarget(null);
      toast.success(`Archived the enquiry from ${deleteTarget.name}.`);
      setError('');
      await queryClient.invalidateQueries({ queryKey: ENQUIRIES_KEY });
    } catch (err) {
      setError((await parseApiError(err)).message);
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilters = Boolean(search || statusFilter || sourceFilter || fromDate || toDate);

  const handleClearFilters = () => {
    // One write, one address bar: writing the filters one by one would let a
    // later write be built on an address bar that does not carry the earlier one.
    searchState.cancel();
    writeUrl({
      search: null,
      status: null,
      source: null,
      fromDate: null,
      toDate: null,
      date: null,
    });
    setPage(1);
  };

  /** Writes the date range into the address bar. */
  const handleDateRangeChange = (nextFrom: string, nextTo: string) => {
    writeUrl({ fromDate: nextFrom || null, toDate: nextTo || null, date: null });
  };

  const columns: DataTableColumn<EnquiryRow>[] = [
    {
      header: 'Name',
      accessor: (row) => (
        <span className="font-semibold text-(--color-text-primary)">{row.name}</span>
      ),
    },
    {
      header: 'Phone',
      accessor: (row) => (
        <a
          href={`tel:${row.phone}`}
          className="text-(--color-brand-600) hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          {row.phone}
        </a>
      ),
    },
    {
      header: 'Email',
      accessor: (row) =>
        row.email ? (
          <a
            href={`mailto:${row.email}`}
            className="text-(--color-text-secondary) hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {row.email}
          </a>
        ) : (
          '—'
        ),
    },
    {
      header: 'Source',
      accessor: (row) => <span className="capitalize">{row.source.replace(/_/g, ' ')}</span>,
    },
    {
      header: 'Sharing',
      accessor: (row) => formatPreferredSharing(row.preferredSharing),
    },
    {
      header: 'Status',
      accessor: (row) => {
        const converted = convertedTenantLink(row);
        return (
          <span className="inline-flex flex-col items-start gap-1">
            <StatusBadge
              variant={statusToVariant(row.status)}
              label={row.status ? row.status.replace(/_/g, ' ') : 'Unknown'}
            />
            {converted && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  router.push(`/tenants/${converted.id}`);
                }}
                className="text-2xs font-bold text-(--color-brand-600) underline-offset-2 hover:underline"
              >
                {converted.label}
              </button>
            )}
          </span>
        );
      },
    },
    {
      header: 'Date',
      accessor: (row) =>
        new Date(row.createdAt).toLocaleDateString(getActiveRegionalProfile().locale, {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
    },
    {
      header: 'Actions',
      accessor: (row) => (
        <TableActions
          onView={() => router.push(`/enquiries/${row._id}`)}
          onEdit={() => router.push(`/enquiries/${row._id}/edit`)}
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
        title="Enquiries"
        description="Manage prospective tenant leads, viewings, and conversions"
        action={
          <Button onClick={() => router.push('/enquiries/new')}>
            <Plus className="h-4 w-4" />
            New Enquiry
          </Button>
        }
      />

      {/* ── Stat Cards ────────────────────────────────────────── */}
      {stats && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard
            title="Total Leads"
            value={stats.total}
            icon={<Inbox className="h-4 w-4" />}
            variant="default"
          />
          <StatCard
            title="New / Pending"
            value={stats.byStatus.new}
            icon={<PhoneCall className="h-4 w-4" />}
            variant={stats.byStatus.new > 0 ? 'warning' : 'default'}
          />
          <StatCard
            title="Contacted"
            value={stats.byStatus.contacted}
            icon={<MessageSquareMore className="h-4 w-4" />}
            variant="default"
          />
          <StatCard
            title="Converted"
            value={stats.byStatus.converted}
            icon={<UserCheck className="h-4 w-4" />}
            variant="success"
          />
          <StatCard
            title="Conversion Rate"
            value={`${stats.conversionRate}%`}
            icon={<TrendingUp className="h-4 w-4" />}
            variant="brand"
          />
        </div>
      )}

      <ErrorBanner
        message={fetchErrorMessage || error}
        onRetry={fetchErrorMessage ? () => void refetchEnquiries() : undefined}
      />
      {!fetchErrorMessage && statsErrorMessage ? <ErrorBanner message={statsErrorMessage} /> : null}

      {/* ── Filter Bar ────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Input
            placeholder="Search by name, phone, email..."
            value={searchState.text}
            onChange={(e) => {
              searchState.onChange(e.target.value);
              setPage(1);
            }}
            leftIcon={<Search className="h-4 w-4 text-(--color-text-muted)" />}
            aria-label="Search enquiries"
          />
          {searchState.text && (
            <button
              onClick={() => searchState.clear()}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-(--color-text-muted) hover:text-(--color-text-primary)"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Select
            aria-label="Filter by status"
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(e) => {
              statusState.setValue(e.target.value);
              setPage(1);
            }}
            className="w-full sm:w-45"
          />
          <Select
            aria-label="Filter by source"
            options={SOURCE_OPTIONS}
            value={sourceFilter}
            onChange={(e) => {
              sourceState.setValue(e.target.value);
              setPage(1);
            }}
            className="w-full sm:w-45"
          />
          <DateRangePicker
            compact
            fromDate={fromDate}
            toDate={toDate}
            onFromChange={(value) => {
              handleDateRangeChange(value, toDate);
              setPage(1);
            }}
            onToChange={(value) => {
              handleDateRangeChange(fromDate, value);
              setPage(1);
            }}
            className="w-full sm:w-75"
          />
          {hasActiveFilters && (
            <Button
              variant="muted"
              size="sm"
              onClick={handleClearFilters}
              aria-label="Clear all active filters"
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={enquiries}
        keyExtractor={(row: EnquiryRow) => row._id}
        isLoading={isLoading}
        onRowClick={(row) => router.push(`/enquiries/${row._id}`)}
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
          fetchErrorMessage ? null : (
            <EmptyState
              icon={<MessageSquareMore className="h-12 w-12" />}
              title="No enquiries found"
              description={
                search || statusFilter || sourceFilter || fromDate || toDate
                  ? 'Try adjusting your search or filters'
                  : 'When people reach out or walk in, record them here'
              }
              action={{ label: 'New Enquiry', onClick: () => router.push('/enquiries/new') }}
            />
          )
        }
        mobileCardRenderer={(row) => (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-(--color-text-primary)">{row.name}</span>
              <StatusBadge
                variant={statusToVariant(row.status)}
                label={row.status ? row.status.replace(/_/g, ' ') : 'Unknown'}
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-(--color-text-muted)">
              <span>{row.phone}</span>
              {row.email && <span>{row.email}</span>}
              <span className="capitalize">{row.source.replace(/_/g, ' ')}</span>
              <span>{formatPreferredSharing(row.preferredSharing)}</span>
              <span>
                {new Date(row.createdAt).toLocaleDateString(getActiveRegionalProfile().locale, {
                  day: '2-digit',
                  month: 'short',
                })}
              </span>
            </div>
            <div className="flex items-center justify-end gap-1 pt-1">
              <TableActions
                onView={() => router.push(`/enquiries/${row._id}`)}
                onEdit={() => router.push(`/enquiries/${row._id}/edit`)}
                onDelete={() => setDeleteTarget(row)}
                deleteLabel="Archive"
              />
            </div>
          </div>
        )}
      />

      <ConfirmModal
        open={!!deleteTarget}
        title="Archive Enquiry"
        message={`Archive the enquiry from "${deleteTarget?.name}"? It leaves the active enquiry list and stays on file for the office.`}
        confirmLabel="Archive enquiry"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

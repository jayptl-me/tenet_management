'use client';

import { Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  Plus,
  Search,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import { api } from '@/lib/api';
import { archiveReasonQuery } from '@/lib/archive';
import {
  downloadCsvExport,
  formatExportResultMessage,
  isExportAbortError,
} from '@/lib/exportDownload';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery, useApiQuery } from '@/hooks/useApiQuery';
import { useUrlSearch, useUrlState, useUrlStateWriter } from '@/hooks/useUrlState';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { ExportCsvButton } from '@/components/ui/ExportCsvButton';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { TableActions } from '@/components/ui/TableActions';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageNotes } from '@/components/ui/PageNotes';
import { PageBand } from '@/components/ui/PageBand';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterChips } from '@/components/ui/FilterChips';
import { StatusTabs } from '@/components/ui/StatusTabs';
import {
  AssetCategoryIcon,
  AssetStockMeter,
  assetCategoryLabel,
  formatShortDate,
  isLowStock,
} from '@/components/ui/AssetVisuals';

// ── Shapes ─────────────────────────────────────────────────────────────
// Every field below is read out of the API response, never invented:
//   GET /assets            apps/api/src/routes/assets.ts:158-209
//   GET /assets/low-stock  apps/api/src/routes/assets.ts:212-221
//   GET /assets/service-due apps/api/src/routes/assets.ts:224-236
//   DELETE /assets/:id     apps/api/src/routes/assets.ts:357-384

interface PopulatedRef {
  _id?: string;
  label?: string;
  floorNumber?: number;
  roomNumber?: string;
}

interface AssetRow {
  _id: string;
  name: string;
  category: string;
  location?: string;
  floorId?: PopulatedRef | string | null;
  roomId?: PopulatedRef | string | null;
  quantity?: number;
  lowStockThreshold?: number;
  nextServiceDate?: string | null;
  status: string;
  notes?: string;
  createdAt?: string;
}

interface AssetsListBody {
  success: boolean;
  data: AssetRow[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    statusCounts?: Record<string, number>;
  };
}

// ── Filter vocabulary ──────────────────────────────────────────────────

/** The five states the model holds (apps/api/src/models/asset.ts:63). */
const STATUS_VALUES = ['available', 'in_use', 'under_maintenance', 'damaged', 'retired'] as const;

const STATUS_TABS = [
  { key: '', label: 'All assets' },
  { key: 'available', label: 'Available' },
  { key: 'in_use', label: 'In use' },
  { key: 'under_maintenance', label: 'Under maintenance' },
  { key: 'damaged', label: 'Damaged' },
  { key: 'retired', label: 'Retired' },
];

/** The count keys the tab strip reads, the empty key first (the whole set). */
const COUNT_KEYS = ['', ...STATUS_VALUES] as const;

const CATEGORY_VALUES = ['furniture', 'appliance', 'electronics', 'cleaning', 'other'] as const;

/** The two clocks of this module, read from the office's own endpoints. */
const VIEW_VALUES = ['low', 'due'] as const;

// Stable empty fallbacks. `?? []` would allocate a fresh array on every render
// while the query is pending, breaking referential stability for useMemo deps.
const EMPTY_ASSETS: AssetRow[] = [];

const ASSETS_LIST_KEY = ['assets', 'list'] as const;
const LOW_STOCK_KEY = ['assets', 'low-stock'] as const;
const SERVICE_DUE_KEY = ['assets', 'service-due'] as const;

// ── Helpers ────────────────────────────────────────────────────────────

/** The floor of a row, when the office resolved it. */
function floorOf(row: AssetRow): PopulatedRef | null {
  return row.floorId && typeof row.floorId === 'object' ? row.floorId : null;
}

/** The room of a row, when the office resolved it. */
function roomOf(row: AssetRow): PopulatedRef | null {
  return row.roomId && typeof row.roomId === 'object' ? row.roomId : null;
}

/** The name of the floor, as the office holds it. */
function floorText(row: AssetRow): string | null {
  const floor = floorOf(row);
  if (!floor) return null;
  return floor.label ?? (floor.floorNumber != null ? `Floor ${floor.floorNumber}` : null);
}

/**
 * The service clock of one row.
 *
 * The date is the office's; the comparison is a date, not a money number, and
 * the office sends no flag for it. A retired asset has no service clock: the
 * server leaves it out of the service-due set.
 */
function serviceState(row: AssetRow): {
  label: string;
  variant: 'success' | 'warning' | 'danger' | 'neutral';
} {
  if (row.status === 'retired') return { label: 'Closed', variant: 'neutral' };
  if (!row.nextServiceDate) return { label: 'Unscheduled', variant: 'neutral' };
  if (new Date(row.nextServiceDate).getTime() < Date.now()) {
    return { label: 'Overdue', variant: 'danger' };
  }
  return { label: formatShortDate(row.nextServiceDate), variant: 'success' };
}

function AssetsContent() {
  const router = useRouter();
  const queryClient = useQueryClient();

  // The filters live in the address bar: a view of the register can be
  // linked, cited and reviewed, and a link that carries a query parameter
  // lands filtered.
  const searchState = useUrlSearch('search');
  const statusState = useUrlState<string>('status', { defaultValue: '', allowed: STATUS_VALUES });
  const categoryState = useUrlState<string>('category', {
    defaultValue: '',
    allowed: CATEGORY_VALUES,
  });
  const viewState = useUrlState<string>('view', { defaultValue: '', allowed: VIEW_VALUES });
  const { write: writeUrl } = useUrlStateWriter();

  const search = searchState.value.trim();
  const statusFilter = statusState.value;
  const categoryFilter = categoryState.value;
  const view = viewState.value;

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [error, setError] = useState('');
  // The outcome of the last write, as the office reports it.
  const [writeResult, setWriteResult] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AssetRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportAbortRef = useRef<AbortController | null>(null);

  /**
   * The query parameters of the filtered set.
   *
   * Every read of the register sends the same set: the table, the counts behind
   * the status tabs and the CSV export. A number that answers a different
   * question than the rows would be a number nobody can trust.
   */
  const filterParams = useMemo(() => {
    const params = new URLSearchParams();
    if (categoryFilter) params.set('category', categoryFilter);
    if (search) params.set('search', search);
    return params;
  }, [categoryFilter, search]);

  const listParams = new URLSearchParams(filterParams.toString());
  listParams.set('page', String(page));
  listParams.set('limit', String(perPage));
  listParams.set('include', 'counts');
  if (statusFilter) listParams.set('status', statusFilter);

  const {
    data: listBody,
    isPending: listPending,
    error: listError,
    refetch: refetchAssets,
  } = useApiBodyQuery<AssetsListBody>(
    [...ASSETS_LIST_KEY, page, perPage, statusFilter, categoryFilter, search],
    `assets?${listParams.toString()}`,
    { enabled: view === '' },
  );

  /**
   * The two clocks, read from the office's own endpoints.
   *
   * GET /assets/low-stock returns every asset at or below its threshold and
   * GET /assets/service-due every asset due within thirty days. Neither set
   * takes a filter and neither is paginated, so the two numbers are the
   * register's, not the page's.
   */
  const {
    data: lowStockRows,
    error: lowStockError,
    refetch: refetchLowStock,
  } = useApiQuery<AssetRow[]>(LOW_STOCK_KEY, 'assets/low-stock');
  const {
    data: serviceDueRows,
    error: serviceDueError,
    refetch: refetchServiceDue,
  } = useApiQuery<AssetRow[]>(SERVICE_DUE_KEY, 'assets/service-due');

  /**
   * The counts behind the status tabs.
   *
   * In the register view they arrive in `meta.statusCounts` on the primary list
   * request. In the two clock views they are computed from the already-loaded
   * clock rows under the active category and search filters with zero extra
   * requests.
   */
  const counts = useMemo<Record<string, number | null>>(() => {
    const result: Record<string, number | null> = {};
    if (view === '') {
      const statusCounts = listBody?.meta?.statusCounts;
      COUNT_KEYS.forEach((key) => {
        result[key] = statusCounts
          ? key === ''
            ? (statusCounts.all ?? 0)
            : (statusCounts[key] ?? 0)
          : null;
      });
      return result;
    }
    const source = view === 'low' ? lowStockRows : serviceDueRows;
    if (!source) {
      COUNT_KEYS.forEach((key) => {
        result[key] = null;
      });
      return result;
    }
    const needle = search.toLowerCase();
    const filtered = source.filter((row) => {
      if (categoryFilter && row.category !== categoryFilter) return false;
      if (needle === '') return true;
      return `${row.name ?? ''} ${row.location ?? ''} ${row.notes ?? ''}`
        .toLowerCase()
        .includes(needle);
    });
    const byStatus: Record<string, number> = {};
    for (const row of filtered) {
      byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
    }
    COUNT_KEYS.forEach((key) => {
      result[key] = key === '' ? filtered.length : (byStatus[key] ?? 0);
    });
    return result;
  }, [view, listBody, lowStockRows, serviceDueRows, categoryFilter, search]);

  /**
   * The rows of the table.
   *
   * In the register view the office does the filtering. In the two clock views
   * the office returns the whole set and the page narrows it, because neither
   * endpoint takes a filter: the page says so in the legend.
   */
  const narrowedRows = useMemo(() => {
    const source = view === 'low' ? lowStockRows : serviceDueRows;
    if (!source || source.length === 0) return EMPTY_ASSETS;
    const needle = search.toLowerCase();
    return source.filter((row) => {
      if (statusFilter && row.status !== statusFilter) return false;
      if (categoryFilter && row.category !== categoryFilter) return false;
      if (needle === '') return true;
      return `${row.name ?? ''} ${row.location ?? ''} ${row.notes ?? ''}`
        .toLowerCase()
        .includes(needle);
    });
  }, [view, lowStockRows, serviceDueRows, statusFilter, categoryFilter, search]);

  const rows = view === '' ? (listBody?.data ?? EMPTY_ASSETS) : narrowedRows;
  const serverTotal = listBody?.meta?.total ?? 0;
  const total = view === '' ? serverTotal : narrowedRows.length;

  const displayedRows = useMemo(() => {
    if (view === '') return rows;
    return rows.slice((page - 1) * perPage, page * perPage);
  }, [rows, view, page, perPage]);

  const isLoading =
    view === ''
      ? listPending
      : view === 'low'
        ? lowStockRows === undefined
        : serviceDueRows === undefined;
  const fetchErrorMessage =
    errorMessage(listError) || errorMessage(lowStockError) || errorMessage(serviceDueError);

  const refreshAssets = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ASSETS_LIST_KEY });
    queryClient.invalidateQueries({ queryKey: LOW_STOCK_KEY });
    queryClient.invalidateQueries({ queryKey: SERVICE_DUE_KEY });
  }, [queryClient]);

  /**
   * The retirement.
   *
   * The office keeps the row and sets its status to retired. It writes an
   * update entry in the audit log and sends no message: nobody is told that the
   * item left the register.
   */
  const handleRetire = async (reason?: string) => {
    if (!deleteTarget) return;
    const retired = deleteTarget;
    setDeleting(true);
    setError('');
    try {
      await api.delete(`assets/${retired._id}${archiveReasonQuery(reason)}`).json();
      setDeleteTarget(null);
      // Re-read the office: the list, the band and the status column below
      // show the state the office actually holds.
      refreshAssets();
      // Read the record back so the banner quotes the office's own status.
      let serverStatus = '';
      try {
        const refreshed = await api
          .get(`assets/${retired._id}`)
          .json<{ success: boolean; data?: { status?: string } }>();
        serverStatus = refreshed.data?.status ?? '';
      } catch {
        // The list below still shows the office's state.
      }
      setWriteResult(
        serverStatus
          ? `Retired. "${retired.name}" is now ${serverStatus.replace(/_/g, ' ')}. The record is kept. No resident was told.`
          : `Retired. "${retired.name}" was kept in the register. No resident was told.`,
      );
    } catch (err) {
      setError((await parseApiError(err)).message);
    } finally {
      setDeleting(false);
    }
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  /**
   * Streams the filtered assets register as CSV in one authenticated request.
   */
  const handleExportCsv = async () => {
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setExporting(true);
    setError('');
    try {
      const exportParams = new URLSearchParams(filterParams.toString());
      if (statusFilter) exportParams.set('status', statusFilter);
      if (view !== '') exportParams.set('view', view === 'due' ? 'service' : view);

      const result = await downloadCsvExport({
        resource: 'assets',
        profile: 'summary',
        params: exportParams,
        signal: controller.signal,
      });

      setWriteResult(formatExportResultMessage(result, 'assets'));
    } catch (err) {
      if (isExportAbortError(err)) {
        setWriteResult('CSV export cancelled.');
      } else {
        setError((await parseApiError(err)).message);
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
      }
      setExporting(false);
    }
  };

  const clearAllFilters = () => {
    writeUrl({ search: null, status: null, category: null, view: null });
    setPage(1);
  };

  const chips = [
    ...(statusFilter
      ? [
          {
            key: 'status',
            label: 'State',
            value: statusFilter.replace(/_/g, ' '),
            onRemove: () => {
              statusState.reset();
              setPage(1);
            },
          },
        ]
      : []),
    ...(categoryFilter
      ? [
          {
            key: 'category',
            label: 'Category',
            value: assetCategoryLabel(categoryFilter),
            onRemove: () => {
              categoryState.reset();
              setPage(1);
            },
          },
        ]
      : []),
    ...(search
      ? [
          {
            key: 'search',
            label: 'Search',
            value: search,
            onRemove: () => {
              searchState.clear();
              setPage(1);
            },
          },
        ]
      : []),
    ...(view
      ? [
          {
            key: 'view',
            label: 'View',
            value: view === 'low' ? 'Below threshold' : 'Due for service',
            onRemove: () => {
              viewState.reset();
              setPage(1);
            },
          },
        ]
      : []),
  ];

  const columns: DataTableColumn<AssetRow>[] = [
    {
      header: 'Asset',
      accessor: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-(--radius-md) border border-(--border-color) bg-(--color-field-bg) text-(--color-text-secondary) [&_svg]:h-4 [&_svg]:w-4">
            <AssetCategoryIcon category={row.category} />
          </span>
          <div className="min-w-0">
            <Link
              href={`/assets/${row._id}`}
              onClick={(e) => e.stopPropagation()}
              className="block truncate font-semibold text-(--color-brand-600) hover:underline"
            >
              {row.name}
            </Link>
            <span className="text-2xs block text-(--color-text-muted)">
              {assetCategoryLabel(row.category)}
            </span>
          </div>
        </div>
      ),
    },
    {
      header: 'Where it lives',
      accessor: (row) => {
        const floor = floorOf(row);
        const room = roomOf(row);
        const parts = [
          floor?._id ? (
            <Link
              key="floor"
              href={`/floors/${floor._id}`}
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-(--color-brand-600) hover:underline"
            >
              {floorText(row) ?? 'Floor'}
            </Link>
          ) : null,
          room?._id ? (
            <Link
              key="room"
              href={`/rooms/${room._id}`}
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-(--color-brand-600) hover:underline"
            >
              Room {room.roomNumber ?? ''}
            </Link>
          ) : null,
        ].filter(Boolean);
        return (
          <div>
            {parts.length > 0 ? (
              <span className="text-xs font-medium text-(--color-text-secondary)">
                {parts.map((part, index) => (
                  <span key={index}>
                    {index > 0 ? ' · ' : ''}
                    {part}
                  </span>
                ))}
              </span>
            ) : (
              <span className="text-xs font-medium text-(--color-text-muted)">
                {row.location ?? 'No location'}
              </span>
            )}
            {parts.length > 0 && row.location && (
              <span className="text-2xs block text-(--color-text-muted)">{row.location}</span>
            )}
          </div>
        );
      },
    },
    {
      header: 'Stock',
      accessor: (row) => {
        const low = isLowStock(row.quantity, row.lowStockThreshold);
        return (
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold tabular-nums">{row.quantity ?? '-'}</span>
              {low && <StatusBadge variant="warning" label="Low" />}
            </div>
            <AssetStockMeter
              quantity={row.quantity}
              threshold={row.lowStockThreshold}
              className="mt-1 hidden w-24 xl:block"
            />
          </div>
        );
      },
    },
    {
      header: 'Service',
      accessor: (row) => {
        const service = serviceState(row);
        return (
          <div>
            <StatusBadge variant={service.variant} label={service.label} />
            {row.nextServiceDate && row.status !== 'retired' && (
              <span className="text-2xs block text-(--color-text-muted)">
                next service {formatShortDate(row.nextServiceDate)}
              </span>
            )}
          </div>
        );
      },
    },
    {
      header: 'State',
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
          onView={() => router.push(`/assets/${row._id}`)}
          onEdit={() => router.push(`/assets/${row._id}/edit`)}
          showDelete={row.status !== 'retired'}
          onDelete={() => setDeleteTarget(row)}
        />
      ),
    },
  ];

  const filtersActive = Boolean(search || statusFilter || categoryFilter || view);
  const outOfService = (counts['under_maintenance'] ?? 0) + (counts['damaged'] ?? 0);
  const retireMessage = `Retire "${deleteTarget?.name ?? ''}"? The record is kept, the service schedule closes and nobody is told.`;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Assets"
        description="The register of what the PG owns: what is broken, what is due for service and what is running out"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => {
                viewState.setValue('low');
                setPage(1);
              }}
              disabled={view === 'low'}
              title="Show the assets that are at or below their low stock threshold"
            >
              <AlertTriangle className="h-4 w-4" />
              Below threshold
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                viewState.setValue('due');
                setPage(1);
              }}
              disabled={view === 'due'}
              title="Show the assets whose service is due within thirty days"
            >
              <CalendarClock className="h-4 w-4" />
              Due for service
            </Button>
            <Button onClick={() => router.push('/assets/new')}>
              <Plus className="h-4 w-4" />
              Register an asset
            </Button>
          </div>
        }
      />

      <ErrorBanner
        message={fetchErrorMessage || error}
        onRetry={
          listError
            ? () => void refetchAssets()
            : lowStockError
              ? () => void refetchLowStock()
              : serviceDueError
                ? () => void refetchServiceDue()
                : undefined
        }
      />

      {writeResult && (
        <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-card-bg) px-4 py-3 text-xs font-semibold text-(--color-text-secondary)">
          {writeResult}
        </div>
      )}

      {/* The compact band: the numbers, the status tabs and the filters in one
          surface, so the first data row is reachable without scrolling past
          half a screen of chrome. Every number names the scope it covers. */}
      <PageBand
        metrics={[
          {
            label: 'Assets in view',
            value: String(total),
            hint:
              view === ''
                ? 'matching these filters'
                : view === 'low'
                  ? 'of the low stock set'
                  : 'of the service due set',
            tone: 'brand',
          },
          {
            label: 'Below threshold',
            value: lowStockRows ? String(lowStockRows.length) : '-',
            hint: 'across the whole register',
            tone: lowStockRows && lowStockRows.length > 0 ? 'warning' : 'default',
          },
          {
            label: 'Service due',
            value: serviceDueRows ? String(serviceDueRows.length) : '-',
            hint: 'in the next 30 days, whole register',
            tone: 'default',
          },
          {
            label: 'Out of service',
            value: String(outOfService),
            hint: 'under maintenance and damaged, over the filters',
            tone: outOfService > 0 ? 'danger' : 'success',
          },
        ]}
      >
        {/* The status tabs. The count behind a tab is the number of rows the
            tab would show. */}
        <StatusTabs
          panelId="assets-list-panel"
          tabs={STATUS_TABS.map((tab) => ({
            key: tab.key,
            label: tab.label,
            count: counts[tab.key] ?? null,
            tone:
              tab.key === 'available'
                ? 'success'
                : tab.key === 'under_maintenance'
                  ? 'warning'
                  : tab.key === 'damaged'
                    ? 'danger'
                    : tab.key === 'retired'
                      ? 'default'
                      : 'brand',
          }))}
          active={statusFilter}
          onChange={(key) => {
            statusState.setValue(key);
            setPage(1);
          }}
        />

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <div className="max-w-sm sm:w-72">
            <Input
              placeholder="Search by name, location or notes..."
              aria-label="Search by name, location or notes"
              value={searchState.text}
              onChange={(e) => {
                searchState.onChange(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <Select
            aria-label="Filter by category"
            size="compact"
            options={[
              { value: '', label: 'All categories' },
              { value: 'furniture', label: 'Furniture' },
              { value: 'appliance', label: 'Appliance' },
              { value: 'electronics', label: 'Electronics' },
              { value: 'cleaning', label: 'Cleaning' },
              { value: 'other', label: 'Other' },
            ]}
            value={categoryFilter}
            onChange={(e) => {
              categoryState.setValue(e.target.value);
              setPage(1);
            }}
            className="w-48"
          />
          <ExportCsvButton
            exporting={exporting}
            onExport={() => void handleExportCsv()}
            onCancel={handleCancelExport}
            disabled={total === 0}
            size="md"
          />
          <FilterChips chips={chips} onClearAll={clearAllFilters} />
        </div>
      </PageBand>

      <div id="assets-list-panel" role="tabpanel" className="space-y-4">
        {view !== '' && (
          <div className="flex items-center justify-between gap-3 rounded-(--radius-md) border border-(--border-color) bg-(--color-surface-50) px-3 py-2 text-xs">
            <span className="font-semibold text-(--color-text-secondary)">
              {view === 'low'
                ? `Showing assets at or below their threshold (${total} in low stock)`
                : `Showing assets due for service within 30 days (${total} due)`}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                viewState.reset();
                setPage(1);
              }}
            >
              Show the whole register
            </Button>
          </div>
        )}

        <DataTable
          columns={columns}
          data={displayedRows}
          keyExtractor={(row: AssetRow) => row._id}
          isLoading={isLoading}
          readFailed={fetchErrorMessage !== ''}
          onRetry={
            listError
              ? () => void refetchAssets()
              : lowStockError
                ? () => void refetchLowStock()
                : serviceDueError
                  ? () => void refetchServiceDue()
                  : undefined
          }
          onRowClick={(row) => router.push(`/assets/${row._id}`)}
          pagination={{
            page,
            perPage,
            total,
            onPageChange: (p) => setPage(p),
            onPerPageChange: (pp) => {
              setPerPage(pp);
              setPage(1);
            },
          }}
          emptyState={
            // The empty state answers the question the operator asked. An empty
            // filter is not the same as an empty register.
            view === 'low' ? (
              <EmptyState
                icon={<Boxes className="h-10 w-10" />}
                title="Nothing is running out"
                description="No asset is at or below its low stock threshold."
                action={{ label: 'Show the whole register', onClick: () => viewState.reset() }}
              />
            ) : view === 'due' ? (
              <EmptyState
                icon={<CalendarClock className="h-10 w-10" />}
                title="Nothing is due for service"
                description="No asset is due for service in the next thirty days."
                action={{ label: 'Show the whole register', onClick: () => viewState.reset() }}
              />
            ) : filtersActive ? (
              <EmptyState
                icon={<Wrench className="h-10 w-10" />}
                title="No asset in this view"
                description="No assets match the filters above."
                action={{ label: 'Clear the filters', onClick: clearAllFilters }}
              />
            ) : (
              <EmptyState
                icon={<Boxes className="h-10 w-10" />}
                title="No assets yet"
                description="Register the first item with its state, count and service dates."
                action={{ label: 'Register an asset', onClick: () => router.push('/assets/new') }}
              />
            )
          }
          mobileCardRenderer={(row) => {
            const service = serviceState(row);
            const floor = floorOf(row);
            const room = roomOf(row);
            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/assets/${row._id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="flex min-w-0 items-center gap-2 text-sm font-semibold text-(--color-brand-600) hover:underline"
                  >
                    <AssetCategoryIcon
                      category={row.category}
                      className="h-4 w-4 shrink-0 text-(--color-text-muted)"
                    />
                    <span className="truncate">{row.name}</span>
                  </Link>
                  <StatusBadge
                    variant={statusToVariant(row.status)}
                    label={row.status ? row.status.replace(/_/g, ' ') : 'Unknown'}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-(--color-text-muted)">
                  <span>{assetCategoryLabel(row.category)}</span>
                  <span>{floor?.label ?? room?.roomNumber ?? row.location ?? 'No location'}</span>
                  <span>Qty {row.quantity ?? '-'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge variant={service.variant} label={service.label} />
                  <AssetStockMeter quantity={row.quantity} threshold={row.lowStockThreshold} />
                </div>
                <div className="flex items-center gap-1 pt-1">
                  <TableActions
                    onView={() => router.push(`/assets/${row._id}`)}
                    onEdit={() => router.push(`/assets/${row._id}/edit`)}
                    onDelete={() => setDeleteTarget(row)}
                  />
                </div>
              </div>
            );
          }}
        />

        {/* What the columns and the numbers mean. The register is read fast, and
          a number nobody can place is a number nobody trusts. */}
        <PageNotes summary="Every number in the band covers the whole filtered set, not only the page on screen.">
          <p>{'The filters and view live in the address bar, so this view is a link.'}</p>
          <p>
            <strong className="text-(--color-text-secondary)">Below threshold</strong>
            {
              ' is the low stock set: every asset whose count has reached its own threshold. The set ignores filters and includes retired assets that still have a count.'
            }
          </p>
          <p>
            <strong className="text-(--color-text-secondary)">Service due</strong>
            {
              ' is the service due set: assets with a next service date within thirty days. Retired assets are not included.'
            }
          </p>
          <p>
            <strong className="text-(--color-text-secondary)">Out of service</strong>
            {
              ' counts assets under maintenance and damaged within the current search and category filters. It is not a count of the rows on screen.'
            }
          </p>
          <p>
            <strong className="text-(--color-text-secondary)">Where it lives</strong>
            {
              ' is the floor and room recorded for the row. Clock-view rows show their free-text location only.'
            }
          </p>
          <p>
            <TriangleAlert className="mr-1 inline h-3 w-3" />
            {
              'Placement is read from each row. Every asset links to the room and floor it lives in from its own page.'
            }
          </p>
        </PageNotes>
      </div>

      <ConfirmModal
        open={!!deleteTarget}
        title="Retire this asset"
        message={retireMessage}
        confirmLabel="Retire it"
        requireReason
        loading={deleting}
        onConfirm={handleRetire}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default function AssetsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-[length:var(--bw-strong)] border-(--border-color) border-t-(--color-brand-500)" />
        </div>
      }
    >
      <AssetsContent />
    </Suspense>
  );
}

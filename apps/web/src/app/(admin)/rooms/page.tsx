'use client';

import { useState, useCallback, useMemo, Suspense } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  DoorOpen,
  LayoutList,
  LayoutGrid,
  Download,
  Wrench,
  X,
  BedDouble,
  Users,
  IndianRupee,
  Loader2,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery, useApiQuery } from '@/hooks/useApiQuery';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ResourceSelect } from '@/components/ui/ResourceSelect';
import { Select } from '@/components/ui/Select';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { ServiceStatusIndicator } from '@/components/ui/ServiceStatusIndicator';
import { TableActions } from '@/components/ui/TableActions';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { StatCard } from '@/components/ui/StatCard';
import { OccupancyRing } from '@/components/ui/OccupancyRing';
import { EmptyState } from '@/components/ui/EmptyState';
import { BedOccupancyGrid } from '@/components/ui/BedOccupancyGrid';
import type { DataTableColumn } from '@/components/ui/DataTable';
import { floorLabel } from '@/lib/resource-select-presets';
import { useRouter, useSearchParams } from 'next/navigation';

type ViewMode = 'table' | 'matrix';
type AvailabilityFilter = '' | 'vacant' | 'full';

interface RoomsStats {
  totalRooms: number;
  activeRooms: number;
  totalBeds: number;
  occupiedBeds: number;
  vacantBeds: number;
  occupancyPct: number;
  potentialRent: number;
}

interface RoomRow {
  _id: string;
  roomNumber: string;
  floor?: { _id: string; label: string; floorNumber?: number };
  sharingType: number;
  monthlyRent: number;
  description?: string;
  isActive: boolean;
  beds?: { bedId: string; isOccupied: boolean; tenantId?: string; tenantName?: string }[];
  createdAt: string;
}

interface ReconcileReport {
  dryRun: boolean;
  scannedRooms: number;
  scannedTenants: number;
  fixedRooms: number;
  occupiedBeds: number;
  freedBeds: number;
  conflicts: Array<{
    roomId: string;
    roomNumber: string;
    bedId: string;
    tenantIds: string[];
    tenantNames: string[];
    keptTenantId: string;
  }>;
  orphans: Array<{
    tenantId: string;
    tenantName: string;
    roomId: string;
    bedId: string;
    reason: string;
  }>;
  invalidRooms: Array<{
    roomId: string;
    roomNumber: string;
    sharingType: number;
    bedCount: number;
  }>;
}

interface RoomsListBody {
  success: boolean;
  data: RoomRow[];
  meta: { total: number; page: number; limit: number; totalPages: number; stats: RoomsStats };
}

// Stable empty fallback: `?? []` would allocate a fresh array on every render
// while the query is pending, breaking referential stability for useMemo deps.
const EMPTY_ROOMS: RoomRow[] = [];

const ROOMS_LIST_PREFIX = ['rooms', 'list'] as const;
const ROOMS_AVAILABLE_KEY = ['rooms', 'available'] as const;
const ROOMS_RECONCILE_PREVIEW_KEY = ['rooms', 'reconcile-occupancy', 'preview'] as const;

const ROOMS_LIST_KEY = (
  page: number,
  limit: number,
  search: string,
  sharingFilter: string,
  statusFilter: string,
  floorFilter: string,
) => [...ROOMS_LIST_PREFIX, page, limit, search, sharingFilter, statusFilter, floorFilter];

function RoomsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [sharingFilter, setSharingFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  // Deep-link support: /rooms?floorId=X (from floor detail "View all") seeds
  // the floor filter on first render.
  const [floorFilter, setFloorFilter] = useState(() => searchParams.get('floorId') ?? '');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('');
  // Mutation (delete/reconcile) failures; list failures come from the query.
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<RoomRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reconcileConfirm, setReconcileConfirm] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [reconcileResult, setReconcileResult] = useState<ReconcileReport | null>(null);

  const listParams = new URLSearchParams();
  listParams.set('page', String(page));
  // Matrix view must show every matching room, not just the current page.
  listParams.set('limit', viewMode === 'matrix' ? '500' : String(perPage));
  if (search) listParams.set('roomNumber', search);
  if (sharingFilter) listParams.set('sharingType', sharingFilter);
  if (statusFilter) listParams.set('isActive', statusFilter);
  if (floorFilter) listParams.set('floorId', floorFilter);

  const useAvailableEndpoint = availabilityFilter === 'vacant' && statusFilter !== 'false';

  const {
    data: listBody,
    isPending: isLoading,
    error: queryError,
  } = useApiBodyQuery<RoomsListBody>(
    ROOMS_LIST_KEY(
      page,
      viewMode === 'matrix' ? 500 : perPage,
      search,
      sharingFilter,
      statusFilter,
      floorFilter,
    ),
    `rooms?${listParams.toString()}`,
  );

  const availableRoomsQuery = useApiQuery<RoomRow[]>(ROOMS_AVAILABLE_KEY, 'rooms/available', {
    enabled: useAvailableEndpoint,
  });

  const reconcilePreviewQuery = useApiQuery<ReconcileReport>(
    ROOMS_RECONCILE_PREVIEW_KEY,
    'rooms/reconcile-occupancy',
    { enabled: reconcileConfirm, staleTime: 0 },
  );

  const rooms = listBody?.data ?? EMPTY_ROOMS;
  const availableRooms = availableRoomsQuery.data ?? EMPTY_ROOMS;
  const stats = listBody?.meta.stats ?? null;

  const refreshRooms = useCallback(() => {
    // A fresh list run used to clear the banner along with refetching data.
    setError('');
    queryClient.invalidateQueries({ queryKey: ROOMS_LIST_PREFIX });
    queryClient.invalidateQueries({ queryKey: ROOMS_AVAILABLE_KEY });
  }, [queryClient]);

  const visibleRooms = useMemo(() => {
    if (useAvailableEndpoint) {
      const normalizedSearch = search.trim().toLowerCase();
      return availableRooms.filter((r) => {
        if (normalizedSearch && !r.roomNumber.toLowerCase().includes(normalizedSearch)) {
          return false;
        }
        if (sharingFilter && String(r.sharingType) !== sharingFilter) {
          return false;
        }
        if (floorFilter && r.floor?._id !== floorFilter) {
          return false;
        }
        return true;
      });
    }
    if (!availabilityFilter) return rooms;
    return rooms.filter((r) => {
      const beds = r.beds ?? [];
      const vacant = beds.some((b) => !b.isOccupied);
      return availabilityFilter === 'vacant' ? vacant : !vacant;
    });
  }, [
    useAvailableEndpoint,
    availableRooms,
    search,
    sharingFilter,
    floorFilter,
    availabilityFilter,
    rooms,
  ]);

  const tableRooms = useMemo(() => {
    if (!useAvailableEndpoint) return visibleRooms;
    const start = (page - 1) * perPage;
    return visibleRooms.slice(start, start + perPage);
  }, [useAvailableEndpoint, visibleRooms, page, perPage]);

  const total = useAvailableEndpoint ? visibleRooms.length : (listBody?.meta.total ?? 0);
  const tableLoading = useAvailableEndpoint ? availableRoomsQuery.isPending : isLoading;
  const effectiveQueryError = useAvailableEndpoint ? availableRoomsQuery.error : queryError;

  const handleExportCsv = () => {
    if (visibleRooms.length === 0) return;
    const headers = ['Room', 'Floor', 'Type', 'Monthly Rent', 'Available', 'Total Beds', 'Status'];
    const escapeCsv = (val: unknown) => {
      let str = String(val ?? '');
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = visibleRooms.map((r) => {
      const beds = r.beds ?? [];
      const available = beds.filter((b) => !b.isOccupied).length;
      return [
        escapeCsv(r.roomNumber),
        escapeCsv(r.floor?.label ?? '—'),
        escapeCsv(`${r.sharingType} Sharing`),
        escapeCsv(r.monthlyRent),
        escapeCsv(available),
        escapeCsv(beds.length || r.sharingType),
        escapeCsv(r.isActive ? 'Active' : 'Inactive'),
      ];
    });
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `rooms-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`rooms/${deleteTarget._id}`).json();
      setDeleteTarget(null);
      refreshRooms();
    } catch {
      setError('Failed to delete room');
    } finally {
      setDeleting(false);
    }
  };

  const handleReconcile = async () => {
    setReconciling(true);
    setError('');
    try {
      const res = await api.post('rooms/reconcile-occupancy', { json: {} }).json<{
        success: boolean;
        data: ReconcileReport;
      }>();
      setReconcileConfirm(false);
      setReconcileResult(res.data);
      refreshRooms();
    } catch (err) {
      setReconcileConfirm(false);
      setError((await parseApiError(err)).message);
    } finally {
      setReconciling(false);
    }
  };

  const columns: DataTableColumn<RoomRow>[] = [
    {
      header: 'Room',
      accessor: (row) => (
        <span className="font-semibold text-(--color-text-primary)">{row.roomNumber}</span>
      ),
    },
    {
      header: 'Floor',
      accessor: (row) => row.floor?.label ?? 'N/A',
    },
    {
      header: 'Type',
      accessor: (row) => `${row.sharingType} Sharing`,
    },
    {
      header: 'Rent',
      accessor: (row) => `₹${row.monthlyRent.toLocaleString()}`,
    },
    {
      header: 'Beds',
      accessor: (row) => {
        const beds = row.beds ?? [];
        const available = beds.filter((b) => !b.isOccupied).length;
        return `${available}/${beds.length} available`;
      },
    },
    {
      header: 'Services',
      accessor: (row) => (
        <div onClick={(e) => e.stopPropagation()}>
          <ServiceStatusIndicator floorId={row.floor?._id} compact />
        </div>
      ),
      className: 'w-[100px]',
    },
    {
      header: 'Status',
      accessor: (row) => (
        <StatusBadge
          variant={statusToVariant(row.isActive ? 'active' : 'inactive')}
          label={row.isActive ? 'Active' : 'Inactive'}
        />
      ),
    },
    {
      header: 'Actions',
      accessor: (row) => (
        <TableActions
          onView={() => router.push(`/rooms/${row._id}`)}
          onEdit={() => router.push(`/rooms/${row._id}/edit`)}
          onDelete={() => setDeleteTarget(row)}
        />
      ),
      className: 'w-[130px]',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rooms"
        description="Manage rooms and bed allocations"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setReconcileResult(null);
                setReconcileConfirm(true);
              }}
              title="Rebuild bed assignments from active tenants"
            >
              <Wrench className="h-4 w-4" />
              Reconcile
            </Button>
            <div className="flex overflow-hidden rounded-(--radius-md) border-[length:var(--bw-default)] border-(--border-color)">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`font-display px-3 py-1.5 text-xs font-semibold transition-colors duration-(--transition-duration) ${
                  viewMode === 'table'
                    ? 'bg-(--color-text-primary) text-(--color-card-bg)'
                    : 'bg-(--color-field-bg) text-(--color-text-secondary) hover:bg-(--color-surface-100)'
                }`}
                aria-label="Table view"
              >
                <LayoutList className="mr-1 inline h-3.5 w-3.5" />
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('matrix')}
                className={`font-display px-3 py-1.5 text-xs font-semibold transition-colors duration-(--transition-duration) ${
                  viewMode === 'matrix'
                    ? 'bg-(--color-text-primary) text-(--color-card-bg)'
                    : 'bg-(--color-field-bg) text-(--color-text-secondary) hover:bg-(--color-surface-100)'
                }`}
                aria-label="Bed Matrix view"
              >
                <LayoutGrid className="mr-1 inline h-3.5 w-3.5" />
                Bed Matrix
              </button>
            </div>
            <Button onClick={() => router.push('/rooms/new')}>
              <Plus className="h-4 w-4" />
              Add Room
            </Button>
          </div>
        }
      />
      <ErrorBanner message={errorMessage(effectiveQueryError) || error} />

      {/* Filter-aware KPI strip — aggregates over the full filtered set */}
      {!isLoading && stats && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[auto_1fr]">
          <div className="flex items-center justify-center gap-4 rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) px-6 py-4 shadow-(--shadow-card)">
            <OccupancyRing
              value={stats.occupancyPct}
              caption={`${stats.occupiedBeds} / ${stats.totalBeds} beds`}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Active Rooms"
              value={stats.activeRooms}
              icon={<DoorOpen className="h-4 w-4" />}
              variant="brand"
            />
            <StatCard
              title="Vacant Beds"
              value={stats.vacantBeds}
              icon={<BedDouble className="h-4 w-4" />}
              variant="success"
            />
            <StatCard
              title="Tenants Housed"
              value={stats.occupiedBeds}
              icon={<Users className="h-4 w-4" />}
              variant="default"
            />
            <StatCard
              title="Potential Rent /mo"
              value={`\u20B9${stats.potentialRent.toLocaleString('en-IN')}`}
              icon={<IndianRupee className="h-4 w-4" />}
              variant="default"
            />
          </div>
        </div>
      )}

      {reconcileResult && (
        <div className="rounded-(--radius-lg) border border-(--color-brand-200) bg-(--color-brand-50) p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-(--color-text-primary)">
                Occupancy reconciled — {reconcileResult.fixedRooms} room
                {reconcileResult.fixedRooms === 1 ? '' : 's'} repaired
              </p>
              <p className="mt-1 text-xs font-semibold text-(--color-text-secondary)">
                Scanned {reconcileResult.scannedRooms} rooms · {reconcileResult.scannedTenants}{' '}
                active tenants · {reconcileResult.occupiedBeds} beds occupied ·{' '}
                {reconcileResult.freedBeds} stale beds freed
              </p>
            </div>
            <button
              type="button"
              aria-label="Dismiss reconcile result"
              onClick={() => setReconcileResult(null)}
              className="rounded-(--radius-md) p-1 text-(--color-text-muted) hover:bg-(--color-field-bg)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {reconcileResult.conflicts.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-bold text-(--color-danger-700)">
                Bed conflicts ({reconcileResult.conflicts.length}) — earliest move-in kept, transfer
                the rest manually
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {reconcileResult.conflicts.map((cf) => (
                  <li
                    key={`${cf.roomId}-${cf.bedId}`}
                    className="rounded-(--radius-md) border border-(--color-danger-200) bg-(--color-card-bg) px-3 py-2 text-xs"
                  >
                    <span className="font-bold text-(--color-text-primary)">
                      Room {cf.roomNumber} · Bed {cf.bedId}
                    </span>
                    <span className="ml-2 text-(--color-text-secondary)">
                      {cf.tenantNames.join(', ')}
                    </span>
                    <span className="ml-2">
                      {cf.tenantIds
                        .filter((tid) => tid !== cf.keptTenantId)
                        .map((tid) => (
                          <button
                            key={tid}
                            type="button"
                            onClick={() => router.push(`/tenants/${tid}`)}
                            className="mr-1 font-bold text-(--color-brand-600) underline-offset-2 hover:underline"
                          >
                            Move tenant
                          </button>
                        ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {reconcileResult.orphans.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-bold text-(--color-warning-800)">
                Orphaned tenants ({reconcileResult.orphans.length}) — no valid bed slot found
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {reconcileResult.orphans.map((o) => (
                  <li
                    key={o.tenantId}
                    className="rounded-(--radius-md) border border-(--color-warning-200) bg-(--color-card-bg) px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => router.push(`/tenants/${o.tenantId}`)}
                      className="font-bold text-(--color-brand-600) underline-offset-2 hover:underline"
                    >
                      {o.tenantName}
                    </button>
                    <span className="ml-2 text-(--color-text-secondary)">
                      Bed {o.bedId} · {o.reason.replace(/_/g, ' ')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {reconcileResult.invalidRooms.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-bold text-(--color-warning-800)">
                Invalid rooms ({reconcileResult.invalidRooms.length}) — bed count mismatches sharing
                type
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {reconcileResult.invalidRooms.map((r) => (
                  <li
                    key={r.roomId}
                    className="rounded-(--radius-md) border border-(--border-color) bg-(--color-card-bg) px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => router.push(`/rooms/${r.roomId}`)}
                      className="font-bold text-(--color-brand-600) underline-offset-2 hover:underline"
                    >
                      Room {r.roomNumber}
                    </button>
                    <span className="ml-2 text-(--color-text-secondary)">
                      {r.bedCount} beds for {r.sharingType} sharing
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Input
          placeholder="Search by room number..."
          aria-label="Search by room number"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="max-w-xs"
        />
        <Select
          aria-label="Filter by sharing type"
          options={[
            { value: '', label: 'All Types' },
            { value: '2', label: '2 Sharing' },
            { value: '3', label: '3 Sharing' },
            { value: '4', label: '4 Sharing' },
          ]}
          value={sharingFilter}
          onChange={(e) => {
            setSharingFilter(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-[170px]"
        />
        <Select
          aria-label="Filter by room status"
          options={[
            { value: '', label: 'All Status' },
            { value: 'true', label: 'Active' },
            { value: 'false', label: 'Inactive' },
          ]}
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-[160px]"
        />
        <ResourceSelect
          endpoint="floors"
          value={floorFilter}
          onChange={(val) => {
            setFloorFilter(val);
            setPage(1);
          }}
          placeholder="All Floors"
          valueKey="_id"
          labelKey={floorLabel}
          dataPath="data"
          className="w-full sm:w-[200px]"
        />
        <Select
          aria-label="Filter by bed availability"
          options={[
            { value: '', label: 'All Availability' },
            { value: 'vacant', label: 'Has Vacancy' },
            { value: 'full', label: 'Full' },
          ]}
          value={availabilityFilter}
          onChange={(e) => {
            setAvailabilityFilter(e.target.value as AvailabilityFilter);
            setPage(1);
          }}
          className="w-full sm:w-[195px]"
        />
        <Button variant="outline" onClick={handleExportCsv} disabled={visibleRooms.length === 0}>
          <Download className="h-4 w-4" />
          Export CSV
        </Button>
      </div>

      {viewMode === 'matrix' ? (
        <BedOccupancyGrid rooms={visibleRooms} isLoading={tableLoading} />
      ) : (
        <DataTable
          columns={columns}
          data={tableRooms}
          keyExtractor={(row: RoomRow) => row._id}
          isLoading={tableLoading}
          onRowClick={(row) => router.push(`/rooms/${row._id}`)}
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
            <EmptyState
              icon={<DoorOpen className="h-12 w-12" />}
              title="No rooms yet"
              description="Add your first room to get started"
              action={{ label: 'Add Room', onClick: () => router.push('/rooms/new') }}
            />
          }
          mobileCardRenderer={(row) => (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-(--color-text-primary)">
                  Room {row.roomNumber}
                </span>
                <StatusBadge
                  variant={statusToVariant(row.isActive ? 'active' : 'inactive')}
                  label={row.isActive ? 'Active' : 'Inactive'}
                />
              </div>
              <div className="flex items-center gap-4 text-xs text-(--color-text-muted)">
                <span>{row.floor?.label ?? 'N/A'}</span>
                <span>{row.sharingType} Sharing</span>
                <span>₹{row.monthlyRent.toLocaleString()}</span>
              </div>
              <div className="flex items-center gap-1 pt-1">
                <TableActions
                  onView={() => router.push(`/rooms/${row._id}`)}
                  onEdit={() => router.push(`/rooms/${row._id}/edit`)}
                  onDelete={() => setDeleteTarget(row)}
                />
              </div>
            </div>
          )}
        />
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title="Deactivate Room"
        message={`Deactivate room "${deleteTarget?.roomNumber}"? It will be marked inactive and hidden from new assignments. Active tenants must be moved first.`}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal
        open={reconcileConfirm}
        onClose={() => setReconcileConfirm(false)}
        title="Reconcile Occupancy"
        description="Dry-run preview of bed assignment drift before applying changes"
        size="lg"
        loading={reconciling}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setReconcileConfirm(false)}
              disabled={reconciling}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => void handleReconcile()}
              loading={reconciling}
              disabled={
                reconcilePreviewQuery.isFetching ||
                reconcilePreviewQuery.isError ||
                !reconcilePreviewQuery.data
              }
            >
              <Wrench className="h-4 w-4" />
              Confirm Reconcile
            </Button>
          </>
        }
      >
        {reconcilePreviewQuery.isFetching ? (
          <div className="flex items-center justify-center gap-2 py-8">
            <Loader2 className="h-5 w-5 animate-spin text-(--color-brand-500)" />
            <span className="text-13 font-semibold text-(--color-text-muted)">
              Running dry-run occupancy check...
            </span>
          </div>
        ) : reconcilePreviewQuery.isError ? (
          <div className="space-y-3">
            <div className="text-13 flex items-start gap-2 rounded-(--radius-lg) border border-(--color-danger-300) bg-(--color-danger-50) p-3 font-semibold text-(--color-danger-700)">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {errorMessage(reconcilePreviewQuery.error) ||
                  'Failed to load dry-run reconcile preview. Retry before applying changes.'}
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void reconcilePreviewQuery.refetch()}
            >
              Retry Preview
            </Button>
          </div>
        ) : reconcilePreviewQuery.data ? (
          <div className="space-y-4">
            <p className="text-sm text-(--color-text-secondary)">
              Rebuilding bed assignments from active tenants will scan{' '}
              <span className="font-semibold text-(--color-text-primary)">
                {reconcilePreviewQuery.data.scannedRooms} rooms
              </span>{' '}
              and{' '}
              <span className="font-semibold text-(--color-text-primary)">
                {reconcilePreviewQuery.data.scannedTenants} active tenants
              </span>
              .
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-3">
                <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                  Rooms to Fix
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-(--color-text-primary) tabular-nums">
                  {reconcilePreviewQuery.data.fixedRooms}
                </p>
              </div>
              <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-3">
                <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                  Beds to Free
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-(--color-text-primary) tabular-nums">
                  {reconcilePreviewQuery.data.freedBeds}
                </p>
              </div>
              <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-3">
                <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                  Conflicts
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-(--color-text-primary) tabular-nums">
                  {reconcilePreviewQuery.data.conflicts.length}
                </p>
              </div>
              <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-3">
                <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                  Orphans
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-(--color-text-primary) tabular-nums">
                  {reconcilePreviewQuery.data.orphans.length}
                </p>
              </div>
              <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-3">
                <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                  Invalid Rooms
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-(--color-text-primary) tabular-nums">
                  {reconcilePreviewQuery.data.invalidRooms.length}
                </p>
              </div>
            </div>
            {reconcilePreviewQuery.data.fixedRooms === 0 &&
            reconcilePreviewQuery.data.freedBeds === 0 &&
            reconcilePreviewQuery.data.conflicts.length === 0 &&
            reconcilePreviewQuery.data.orphans.length === 0 &&
            reconcilePreviewQuery.data.invalidRooms.length === 0 ? (
              <div className="text-13 flex items-center gap-2 rounded-(--radius-lg) border border-(--color-success-300) bg-(--color-success-50) p-3 font-semibold text-(--color-success-700)">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                No occupancy drift detected. Bed assignments are already in sync.
              </div>
            ) : (
              <p className="text-xs text-(--color-text-muted)">
                Beds pointing at checked-out or missing tenants will be freed. Rooms with two active
                tenants on one bed keep the earliest move-in; the rest are listed for manual
                transfer.
              </p>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default function RoomsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-(--border-color) border-t-(--color-brand-500)" />
        </div>
      }
    >
      <RoomsContent />
    </Suspense>
  );
}

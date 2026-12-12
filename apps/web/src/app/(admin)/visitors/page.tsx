'use client';

import { useCallback, useEffect, useMemo, useRef, useState, Suspense } from 'react';
import { useQueries, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Plus,
  DoorOpen,
  Download,
  Search,
  LogIn,
  LogOut,
  Ban,
  CheckCircle2,
  ChevronDown,
  Eye,
  Pencil,
  Archive,
} from 'lucide-react';
import { api } from '@/lib/api';
import { archiveReasonQuery } from '@/lib/archive';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage, queryJson } from '@/lib/query';
import { useApiBodyQuery } from '@/hooks/useApiQuery';
import { useUrlSearch, useUrlState, useUrlStateWriter } from '@/hooks/useUrlState';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ResourceSelect } from '@/components/ui/ResourceSelect';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { statusToVariant } from '@/components/ui/StatusBadge';
import type { StatusVariant } from '@pg/types';
import type { TableAction } from '@/components/ui/TableActions';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageBand } from '@/components/ui/PageBand';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterChips } from '@/components/ui/FilterChips';
import { StatusTabs } from '@/components/ui/StatusTabs';
import { tenantLabel } from '@/lib/resource-select-presets';

import { formatDateTime } from '@/lib/format';
// ── Shapes ─────────────────────────────────────────────────────────────
// Every field below is read out of the API response, never invented:
//   GET /visitors          apps/api/src/routes/visitors.ts:191-233
//   POST /visitors/:id/*   apps/api/src/routes/visitors.ts:305-586
//   DELETE /visitors/:id   apps/api/src/routes/visitors.ts:624-641

/** The resident who registered the visit, with the place they sleep. */
interface VisitorHost {
  _id?: string;
  bedId?: string;
  user?: { name?: string; phone?: string };
  room?: {
    _id?: string;
    roomNumber?: string;
    floor?: { label?: string; floorNumber?: number };
  };
}

interface VisitorRow {
  _id: string;
  name: string;
  phone: string;
  purpose: string;
  tenant?: VisitorHost;
  expectedArrival?: string;
  actualArrival?: string;
  actualDeparture?: string;
  status: string;
  createdAt: string;
}

interface VisitorsListBody {
  success: boolean;
  data: VisitorRow[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

/** The answer of a gate write: the record the office returns after the write. */
interface GateWriteResult {
  success: boolean;
  data?: {
    _id?: string;
    status?: string;
    actualArrival?: string;
    actualDeparture?: string;
    expectedArrival?: string;
  };
}

// ── Row actions ───────────────────────────────────────────────────────

function VisitorActionsMenu({ actions }: { actions: TableAction[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block text-left">
      <Button
        variant="outline"
        size="xs"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        Actions
        <ChevronDown className="h-3.5 w-3.5" />
      </Button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1 w-48 overflow-hidden rounded-(--radius-lg) border border-(--border-color) bg-(--color-card-bg) shadow-(--shadow-lg)"
        >
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              disabled={action.disabled}
              onClick={(event) => {
                event.stopPropagation();
                setOpen(false);
                action.onClick();
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-(--color-text-primary) hover:bg-(--color-field-bg) disabled:cursor-not-allowed disabled:opacity-50"
            >
              {action.icon}
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────

function formatDuration(ms: number): string {
  if (ms < 0) ms = 0;
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) {
    const rem = minutes % 60;
    return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
  }
  const days = Math.floor(hours / 24);
  const remH = hours % 24;
  return remH === 0 ? `${days}d` : `${days}d ${remH}h`;
}

/**
 * When the pass is expected, in the words of the gate desk.
 *
 * The hour is the office's (expectedArrival); the words are the office's.
 * A pass whose hour has passed is overdue: nobody stamped the arrival and
 * the gate sheet and the day disagree.
 */
function expectedWindow(value?: string): { label: string; overdue: boolean } {
  if (!value) return { label: 'No hour set', overdue: false };
  const target = new Date(value);
  if (Number.isNaN(target.getTime())) return { label: 'No hour set', overdue: false };
  const now = new Date();
  if (target.getTime() < now.getTime()) {
    return {
      label: `Overdue by ${formatDuration(now.getTime() - target.getTime())}`,
      overdue: true,
    };
  }
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const diffDays = Math.round((startOfTarget.getTime() - startOfToday.getTime()) / 86400000);
  if (diffDays === 0) return { label: 'Today', overdue: false };
  if (diffDays === 1) return { label: 'Tomorrow', overdue: false };
  return { label: `In ${diffDays} days`, overdue: false };
}

/**
 * What the gate knows about this pass right now.
 *
 * The state is the office's; the line under it says what the state means for
 * the desk, so the row answers "is this person inside or not" without a guess.
 */
function gateState(row: VisitorRow): {
  label: string;
  detail: string;
  tone: 'success' | 'warning' | 'neutral' | 'danger';
} {
  if (row.status === 'arrived') {
    return {
      label: 'On site',
      detail: `in since ${formatDateTime(row.actualArrival, { localeOptions: { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' } })}`,
      tone: 'success',
    };
  }
  if (row.status === 'departed') {
    return {
      label: 'Left',
      detail: `out at ${formatDateTime(row.actualDeparture, { localeOptions: { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' } })}`,
      tone: 'neutral',
    };
  }
  if (row.status === 'cancelled') {
    return {
      label: 'Cancelled',
      detail: 'the visit will not happen',
      tone: 'danger',
    };
  }
  const expected = expectedWindow(row.expectedArrival);
  return {
    label: expected.overdue ? 'Overdue' : 'Not stamped',
    detail: `expected ${formatDateTime(row.expectedArrival, { localeOptions: { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' } })}`,
    tone: expected.overdue ? 'warning' : 'neutral',
  };
}

function StatusWord({ variant, label }: { variant: StatusVariant; label: string }) {
  const dotClass =
    variant === 'success'
      ? 'bg-(--color-success-500)'
      : variant === 'warning'
        ? 'bg-(--color-warning-500)'
        : variant === 'danger'
          ? 'bg-(--color-danger-500)'
          : variant === 'info'
            ? 'bg-(--color-brand-500)'
            : 'bg-(--color-text-muted)';
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-(--color-text-secondary)">
      <span aria-hidden className={`h-2 w-2 rounded-full ${dotClass}`} />
      {label}
    </span>
  );
}

// ── Filter vocabulary ──────────────────────────────────────────────────

/** The statuses the model allows (apps/api/src/models/visitor.ts:56). */
const VISITOR_STATUSES = ['expected', 'arrived', 'departed', 'cancelled'] as const;

/**
 * The tabs of the gate desk, in the order the desk works them.
 *
 * The key is the value the address bar carries, so /visitors?status=arrived
 * lands on the on-site list.
 */
const STATUS_TABS = [
  { key: '', label: 'All passes' },
  { key: 'arrived', label: 'On site' },
  { key: 'expected', label: 'Expected' },
  { key: 'departed', label: 'Departed' },
  { key: 'cancelled', label: 'Cancelled' },
] as const;

/** The count keys the tab strip reads, the empty key first (the whole set). */
const COUNT_KEYS = ['', ...VISITOR_STATUSES] as const;

/** The page size the API allows (parsePagination clamps the limit to 100). */
const EXPORT_PAGE_SIZE = 100;

const VISITORS_KEY = ['visitors', 'list'] as const;
const VISITORS_COUNT_KEY = ['visitors', 'count'] as const;

/** A stable empty list, so the memos that read it do not churn. */
const EMPTY_VISITORS: VisitorRow[] = [];

export default function VisitorsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-[length:var(--bw-strong)] border-(--border-color) border-t-(--color-brand-500)" />
        </div>
      }
    >
      <VisitorsContent />
    </Suspense>
  );
}

function VisitorsContent() {
  const router = useRouter();
  const queryClient = useQueryClient();

  // The filters live in the address bar: the gate sheet can be linked,
  // bookmarked and cited, and a link that names a status lands filtered.
  const statusState = useUrlState<string>('status', {
    defaultValue: '',
    allowed: VISITOR_STATUSES,
  });
  const tenantState = useUrlState<string>('tenantId', { defaultValue: '' });
  const searchState = useUrlSearch('search');
  const { write: writeUrl } = useUrlStateWriter();

  const statusFilter = statusState.value;
  const tenantFilter = tenantState.value;
  const search = searchState.value.trim();

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [error, setError] = useState('');
  const [writeResult, setWriteResult] = useState('');
  const [busyVisitor, setBusyVisitor] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<VisitorRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  /**
   * The query parameters of the filtered set, without the status.
   *
   * Every read of the visitor list sends the same set: the table, the counts
   * behind the tabs and the CSV export. A number that answers a different
   * question than the rows would be a number nobody can trust.
   */
  const filterParams = useMemo(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (tenantFilter) params.set('tenantId', tenantFilter);
    return params;
  }, [search, tenantFilter]);

  const listParams = new URLSearchParams(filterParams.toString());
  listParams.set('page', String(page));
  listParams.set('limit', String(perPage));
  if (statusFilter) listParams.set('status', statusFilter);

  const {
    data,
    isPending: isLoading,
    error: queryError,
    refetch: refetchVisitors,
  } = useApiBodyQuery<VisitorsListBody>(
    [...VISITORS_KEY, page, perPage, statusFilter, search, tenantFilter],
    `visitors?${listParams.toString()}`,
  );

  const visitors = data?.data ?? EMPTY_VISITORS;
  const total = data?.meta.total ?? 0;

  /**
   * The counts behind the tabs.
   *
   * They are read from the office for the SAME filtered set the table shows
   * (the search and the resident filter, without the status), so a tab count
   * is exactly the number of rows the operator gets after clicking it.
   */
  const countQueries = useQueries({
    queries: COUNT_KEYS.map((key): UseQueryOptions<VisitorsListBody, Error> => {
      const params = new URLSearchParams(filterParams.toString());
      params.set('page', '1');
      params.set('limit', '1');
      if (key) params.set('status', key);
      return {
        queryKey: [...VISITORS_COUNT_KEY, search, tenantFilter, key],
        queryFn: () => queryJson<VisitorsListBody>(`visitors?${params.toString()}`),
        staleTime: 15_000,
      };
    }),
  });

  const counts: Record<string, number | null> = {};
  COUNT_KEYS.forEach((key, index) => {
    counts[key] = countQueries[index]?.data?.meta?.total ?? null;
  });
  const countErrorMessage = countQueries
    .map((countQuery) => errorMessage(countQuery.error))
    .find((message) => message.length > 0);

  const refreshVisitors = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: VISITORS_KEY });
    queryClient.invalidateQueries({ queryKey: VISITORS_COUNT_KEY });
  }, [queryClient]);

  /**
   * A gate stamp, made from the row the operator is looking at.
   *
   * The office owns the state machine: an arrival is refused on a pass that
   * is not expected, a departure on a pass that did not arrive, a
   * cancellation on a pass that already arrived, and a re-approval on a pass
   * that is not cancelled. The message after the write says what the office
   * committed and what the resident was told.
   */
  const handleGateAction = async (
    visitor: VisitorRow,
    action: 'arrive' | 'depart' | 'cancel' | 'approve',
  ) => {
    setBusyVisitor(visitor._id);
    setError('');
    setWriteResult('');
    try {
      const res = await api
        .post(`visitors/${visitor._id}/${action}`, { json: {} })
        .json<GateWriteResult>();
      const server = res.data ?? {};
      if (action === 'arrive') {
        setWriteResult(
          `${visitor.name} is on site. Arrival was stamped at ${formatDateTime(server.actualArrival ?? visitor.actualArrival, { localeOptions: { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' } })}, written to the audit trail, and the resident who registered the pass was told. The visitor stays on site until the gate stamps the departure.`,
        );
      } else if (action === 'depart') {
        setWriteResult(
          `${visitor.name} has left. Departure was stamped at ${formatDateTime(server.actualDeparture ?? visitor.actualDeparture, { localeOptions: { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' } })}, written to the audit trail, and the resident who registered the pass was told.`,
        );
      } else if (action === 'cancel') {
        setWriteResult(
          `The visit of ${visitor.name} was cancelled and written to the audit trail. No message was sent, so the resident still expects the visitor unless the office tells them.`,
        );
      } else {
        setWriteResult(
          `${visitor.name} is expected again. The re-approval was written to the audit trail and the resident who registered the pass was told.`,
        );
      }
      refreshVisitors();
    } catch (err) {
      setError((await parseApiError(err)).message);
    } finally {
      setBusyVisitor('');
    }
  };

  const handleDelete = async (reason?: string) => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await api.delete(`visitors/${deleteTarget._id}${archiveReasonQuery(reason)}`).json();
      setWriteResult(
        `The pass of ${deleteTarget.name} was archived and written to the audit trail. No message was sent, so the resident still expects the visitor.`,
      );
      setDeleteTarget(null);
      refreshVisitors();
    } catch (err) {
      setError((await parseApiError(err)).message);
    } finally {
      setDeleting(false);
    }
  };

  /**
   * The CSV export of the filtered set.
   *
   * The API clamps a page to 100 visitors, so the export walks the pages of
   * the filtered set instead of asking for one big page that silently arrives
   * truncated. The filters of the view travel with it, and the operator is
   * told how many passes the office reported and how many the file carries.
   */
  const handleExport = async () => {
    setError('');
    try {
      const rows: VisitorRow[] = [];
      let reportedTotal = 0;
      let exportPage = 1;
      for (;;) {
        const params = new URLSearchParams(filterParams.toString());
        if (statusFilter) params.set('status', statusFilter);
        params.set('page', String(exportPage));
        params.set('limit', String(EXPORT_PAGE_SIZE));
        const res = await api.get(`visitors?${params.toString()}`).json<VisitorsListBody>();
        const pageRows = res.data ?? [];
        reportedTotal = res.meta?.total ?? reportedTotal;
        rows.push(...pageRows);
        const totalPages = res.meta?.totalPages ?? 1;
        if (exportPage >= totalPages || pageRows.length === 0) break;
        exportPage += 1;
      }

      if (rows.length === 0) {
        setWriteResult('Nothing to export: no visitors match these filters.');
        return;
      }

      const escapeCsv = (val: unknown) => {
        let str = String(val ?? '');
        if (/^[=+\-@\t\r]/.test(str)) {
          str = `'${str}`;
        }
        return `"${str.replace(/"/g, '""')}"`;
      };

      const headers = [
        'Pass',
        'Visitor',
        'Phone',
        'Purpose',
        'Host resident',
        'Room',
        'Bed',
        'Floor',
        'Expected arrival',
        'Checked in',
        'Checked out',
        'Status',
        'Created at',
      ];
      const exportRows = rows.map((visitor) => [
        escapeCsv(visitor._id),
        escapeCsv(visitor.name),
        escapeCsv(visitor.phone),
        escapeCsv(visitor.purpose),
        escapeCsv(visitor.tenant?.user?.name ?? ''),
        escapeCsv(visitor.tenant?.room?.roomNumber ?? ''),
        escapeCsv(visitor.tenant?.bedId ?? ''),
        escapeCsv(visitor.tenant?.room?.floor?.label ?? ''),
        escapeCsv(visitor.expectedArrival ?? ''),
        escapeCsv(visitor.actualArrival ?? ''),
        escapeCsv(visitor.actualDeparture ?? ''),
        escapeCsv(visitor.status),
        escapeCsv(visitor.createdAt),
      ]);
      const csvContent = [headers.join(','), ...exportRows.map((row) => row.join(','))].join(
        '\r\n',
      );
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `visitors-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setWriteResult(
        rows.length < reportedTotal
          ? `Exported ${rows.length} of ${reportedTotal} passes. Narrow the filters or export again for the remaining pages.`
          : `Exported ${rows.length} passes for these filters.`,
      );
    } catch (err) {
      setError((await parseApiError(err)).message);
    }
  };

  const clearAllFilters = () => {
    writeUrl({ search: null, tenantId: null, status: null });
    setPage(1);
  };

  const chips = [
    ...(statusFilter
      ? [
          {
            key: 'status',
            label: 'State',
            value: STATUS_TABS.find((tab) => tab.key === statusFilter)?.label ?? statusFilter,
            onRemove: () => {
              statusState.reset();
              setPage(1);
            },
          },
        ]
      : []),
    ...(tenantFilter
      ? [
          {
            key: 'tenant',
            label: 'Resident',
            value: 'One resident',
            onRemove: () => {
              tenantState.reset();
              setPage(1);
            },
          },
        ]
      : []),
    ...(search
      ? [
          {
            key: 'search',
            label: 'Visitor',
            value: search,
            onRemove: () => {
              searchState.clear();
              setPage(1);
            },
          },
        ]
      : []),
  ];

  const filtersActive = Boolean(search || tenantFilter || statusFilter);

  /**
   * The gate actions of one row: the ones the office allows for that state.
   *
   * The mapping is the route guards of the office (apps/api/src/routes/visitors.ts:314,
   * :398, :478, :556): an expected pass can arrive or be refused, an arrived pass
   * can leave, a cancelled pass can be approved again, and a departed pass is
   * only read.
   */
  const gateActionsOf = (row: VisitorRow): TableAction[] => {
    const busy = busyVisitor === row._id;
    const actions: TableAction[] = [];
    if (row.status === 'expected') {
      actions.push({
        label: 'Mark in',
        icon: <LogIn className="h-3.5 w-3.5 text-(--color-success-600)" />,
        onClick: () => void handleGateAction(row, 'arrive'),
        disabled: busy,
      });
      actions.push({
        label: 'Refuse',
        icon: <Ban className="h-3.5 w-3.5 text-(--color-danger-600)" />,
        onClick: () => void handleGateAction(row, 'cancel'),
        disabled: busy,
      });
    }
    if (row.status === 'arrived') {
      actions.push({
        label: 'Mark out',
        icon: <LogOut className="h-3.5 w-3.5 text-(--color-brand-600)" />,
        onClick: () => void handleGateAction(row, 'depart'),
        disabled: busy,
      });
    }
    if (row.status === 'cancelled') {
      actions.push({
        label: 'Reapprove',
        icon: <CheckCircle2 className="h-3.5 w-3.5 text-(--color-success-600)" />,
        onClick: () => void handleGateAction(row, 'approve'),
        disabled: busy,
      });
    }
    return actions;
  };

  const columns: DataTableColumn<VisitorRow>[] = [
    {
      header: 'Visitor',
      className: 'min-w-36',
      accessor: (row) => (
        <div>
          <Link
            href={`/visitors/${row._id}`}
            onClick={(e) => e.stopPropagation()}
            className="font-semibold text-(--color-text-primary) hover:underline"
          >
            {row.name}
          </Link>
          <div className="text-2xs text-(--color-text-muted)">
            {row.phone} · <span className="capitalize">{row.purpose}</span>
          </div>
        </div>
      ),
    },
    {
      header: 'Who they visit',
      className: 'min-w-44 whitespace-nowrap',
      accessor: (row) => (
        <div className="text-xs font-semibold whitespace-nowrap text-(--color-text-primary)">
          {row.tenant?._id ? (
            <Link
              href={`/tenants/${row.tenant._id}`}
              onClick={(e) => e.stopPropagation()}
              className="hover:underline"
            >
              {row.tenant.user?.name ?? 'View the resident'}
            </Link>
          ) : (
            <span className="text-(--color-text-muted)">No resident</span>
          )}
          {row.tenant?.room?._id ? (
            <>
              {' · '}
              <Link
                href={`/rooms/${row.tenant.room._id}`}
                onClick={(e) => e.stopPropagation()}
                className="font-mono hover:underline"
              >
                {row.tenant.room.roomNumber ?? '—'}
                {row.tenant?.bedId ? ` / Bed ${row.tenant.bedId}` : ''}
              </Link>
            </>
          ) : null}
        </div>
      ),
    },
    {
      header: 'Expected',
      className: 'min-w-36 whitespace-nowrap',
      accessor: (row) => {
        const expected = expectedWindow(row.expectedArrival);
        return (
          <div className="text-xs font-semibold whitespace-nowrap text-(--color-text-primary)">
            {formatDateTime(row.expectedArrival, {
              localeOptions: { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' },
            })}
            {row.status === 'expected' && expected.overdue ? (
              <span className="text-(--color-warning-700)">
                {' '}
                · overdue {expected.label.replace('Overdue by ', '')}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      header: 'Gate stamp',
      className: 'min-w-32 whitespace-nowrap',
      accessor: (row) => {
        if (row.status === 'arrived') {
          return (
            <div>
              <div className="text-xs font-semibold whitespace-nowrap text-(--color-text-primary)">
                In{' '}
                {formatDateTime(row.actualArrival, {
                  localeOptions: {
                    day: '2-digit',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  },
                })}
              </div>
            </div>
          );
        }
        if (row.status === 'departed') {
          return (
            <div>
              <div className="text-xs font-semibold whitespace-nowrap text-(--color-text-primary)">
                Out{' '}
                {formatDateTime(row.actualDeparture, {
                  localeOptions: {
                    day: '2-digit',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  },
                })}
              </div>
            </div>
          );
        }
        return <span className="text-xs text-(--color-text-muted)">—</span>;
      },
    },
    {
      header: 'Status',
      className: 'whitespace-nowrap',
      accessor: (row) => (
        <StatusWord
          variant={statusToVariant(row.status)}
          label={row.status ? row.status.replace(/_/g, ' ') : 'Unknown'}
        />
      ),
    },
    {
      header: 'Actions',
      className: 'min-w-28 whitespace-nowrap',
      accessor: (row) => (
        <VisitorActionsMenu
          actions={[
            ...gateActionsOf(row),
            {
              label: 'View',
              icon: <Eye className="h-3.5 w-3.5" />,
              onClick: () => router.push(`/visitors/${row._id}`),
            },
            {
              label: 'Edit',
              icon: <Pencil className="h-3.5 w-3.5" />,
              onClick: () => router.push(`/visitors/${row._id}/edit`),
            },
            {
              label: 'Archive',
              icon: <Archive className="h-3.5 w-3.5" />,
              onClick: () => setDeleteTarget(row),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Visitors"
        description="The gate desk: who is expected, who is on site right now, and who has left"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => void handleExport()}
              disabled={visitors.length === 0}
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button onClick={() => router.push('/visitors/new')}>
              <Plus className="h-4 w-4" />
              Register Visitor
            </Button>
          </div>
        }
      />

      <ErrorBanner
        message={errorMessage(queryError) || error}
        onRetry={queryError ? () => void refetchVisitors() : undefined}
      />
      {!queryError && countErrorMessage ? <ErrorBanner message={countErrorMessage} /> : null}

      {writeResult && (
        <div className="rounded-(--radius-lg) border border-(--color-brand-200) bg-(--color-brand-50) px-4 py-3 text-xs font-semibold text-(--color-brand-900)">
          {writeResult}
        </div>
      )}

      {/* The compact band: the numbers of the gate, the tabs that narrow them
          and the filters in one surface, so the first data row is reachable
          without scrolling past half a screen of chrome. */}
      <PageBand
        metrics={[
          {
            label: 'On site now',
            value: counts.arrived == null ? '-' : String(counts.arrived),
            hint: 'counted as arrived over the filters',
            tone: 'success',
          },
          {
            label: 'Expected',
            value: counts.expected == null ? '-' : String(counts.expected),
            hint: 'registered, not stamped at the gate yet',
            tone: 'brand',
          },
          {
            label: 'Passes in view',
            value: String(total),
            hint: 'matching the filters and the tab',
            tone: 'default',
          },
          {
            label: 'Departed',
            value: counts.departed == null ? '-' : String(counts.departed),
            hint: 'stamped out at the gate',
            tone: 'default',
          },
        ]}
      >
        <StatusTabs
          tabs={STATUS_TABS.map((tab) => ({
            key: tab.key,
            label: tab.label,
            count: counts[tab.key] ?? null,
            tone:
              tab.key === 'arrived'
                ? 'success'
                : tab.key === 'expected'
                  ? 'brand'
                  : tab.key === 'cancelled'
                    ? 'danger'
                    : 'default',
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
              placeholder="Search by visitor name or phone..."
              aria-label="Search visitors"
              value={searchState.text}
              onChange={(e) => {
                searchState.onChange(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <ResourceSelect
            endpoint="tenants"
            value={tenantFilter}
            onChange={(val) => {
              tenantState.setValue(val);
              setPage(1);
            }}
            placeholder="All residents"
            valueKey="_id"
            labelKey={tenantLabel}
            dataPath="data"
            className="w-56"
          />
          <FilterChips chips={chips} onClearAll={clearAllFilters} />
        </div>
      </PageBand>

      <DataTable
        columns={columns}
        data={visitors}
        keyExtractor={(row: VisitorRow) => row._id}
        isLoading={isLoading}
        onRowClick={(row) => router.push(`/visitors/${row._id}`)}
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
          // gate and an empty filter are not the same thing. A server failure is
          // never rendered as either one.
          queryError ? null : filtersActive ? (
            <EmptyState
              icon={<DoorOpen className="h-10 w-10" />}
              title="No visitor in this view"
              description="No visitors match the filters and tab above."
              action={{ label: 'Clear the filters', onClick: clearAllFilters }}
            />
          ) : statusFilter === 'arrived' ? (
            <EmptyState
              icon={<DoorOpen className="h-10 w-10" />}
              title="Nobody is on site"
              description="Every visitor who came has been stamped out. The next step is the expected list: the passes that are waiting for their hour."
              action={{
                label: 'See who is expected',
                onClick: () => {
                  statusState.setValue('expected');
                  setPage(1);
                },
              }}
            />
          ) : statusFilter === 'expected' ? (
            <EmptyState
              icon={<DoorOpen className="h-10 w-10" />}
              title="Nobody is expected"
              description="No pass is waiting for its hour. The next step is the on-site list: the visitors who are inside the building right now."
              action={{
                label: 'See who is on site',
                onClick: () => {
                  statusState.setValue('arrived');
                  setPage(1);
                },
              }}
            />
          ) : (
            <EmptyState
              icon={<DoorOpen className="h-10 w-10" />}
              title="No visitor has been registered yet"
              description="A resident registers a guest from the portal, or the office registers one here. The pass lands as expected, and the gate stamps the arrival and the departure."
              action={{ label: 'Register a visitor', onClick: () => router.push('/visitors/new') }}
            />
          )
        }
        mobileCardRenderer={(row) => {
          const gate = gateState(row);
          return (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Link
                  href={`/visitors/${row._id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="text-sm font-semibold text-(--color-text-primary) hover:underline"
                >
                  {row.name}
                </Link>
                <StatusWord
                  variant={statusToVariant(row.status)}
                  label={row.status ? row.status.replace(/_/g, ' ') : 'Unknown'}
                />
              </div>
              <div className="text-xs text-(--color-text-muted)">
                <span className="capitalize">{row.purpose}</span> · {row.phone}
              </div>
              <div className="text-xs text-(--color-text-muted)">
                {row.tenant?._id ? (
                  <Link
                    href={`/tenants/${row.tenant._id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="font-semibold text-(--color-text-primary) hover:underline"
                  >
                    {row.tenant.user?.name ?? 'View the resident'}
                  </Link>
                ) : (
                  'No resident'
                )}
                {row.tenant?.room?._id ? (
                  <>
                    {' · '}
                    <Link
                      href={`/rooms/${row.tenant.room._id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-mono font-semibold text-(--color-text-primary) hover:underline"
                    >
                      Room {row.tenant.room.roomNumber ?? '—'}
                    </Link>
                  </>
                ) : (
                  ''
                )}
                {row.tenant?.bedId ? ` · Bed ${row.tenant.bedId}` : ''}
              </div>
              <div className="text-xs text-(--color-text-muted)">
                Expected{' '}
                {formatDateTime(row.expectedArrival, {
                  localeOptions: {
                    day: '2-digit',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  },
                })}{' '}
                · {gate.label}
              </div>
              <div className="flex items-center gap-1 pt-1">
                <VisitorActionsMenu
                  actions={[
                    ...gateActionsOf(row),
                    {
                      label: 'View',
                      icon: <Eye className="h-3.5 w-3.5" />,
                      onClick: () => router.push(`/visitors/${row._id}`),
                    },
                    {
                      label: 'Edit',
                      icon: <Pencil className="h-3.5 w-3.5" />,
                      onClick: () => router.push(`/visitors/${row._id}/edit`),
                    },
                    {
                      label: 'Archive',
                      icon: <Archive className="h-3.5 w-3.5" />,
                      onClick: () => setDeleteTarget(row),
                    },
                  ]}
                />
              </div>
            </div>
          );
        }}
      />

      <ConfirmModal
        open={!!deleteTarget}
        title="Archive the pass"
        message={`Archive the pass of ${deleteTarget?.name ?? 'this visitor'}? It leaves the active gate sheet, the office keeps the archived record and audit entry, and the resident is not told.${
          deleteTarget?.status === 'arrived'
            ? ' This visitor is on site right now: archiving the pass hides the active record of who is inside.'
            : ''
        }`}
        confirmLabel="Archive the pass"
        requireReason
        loading={deleting}
        onConfirm={(reason) => void handleDelete(reason)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

'use client';

import { useState, useCallback, useMemo, useRef, Suspense } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  LayoutList,
  Columns3,
  Loader2,
  MessageSquareWarning,
  Search,
  AlertCircle,
  Clock,
  CheckCircle2,
  RotateCcw,
  GripVertical,
} from 'lucide-react';
import { api } from '@/lib/api';
import {
  downloadCsvExport,
  formatExportResultMessage,
  isExportAbortError,
} from '@/lib/exportDownload';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery, useApiQuery } from '@/hooks/useApiQuery';
import { DataTable } from '@/components/ui/DataTable';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { Button } from '@/components/ui/Button';
import { ExportCsvButton } from '@/components/ui/ExportCsvButton';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { PageHeader } from '@/components/ui/PageHeader';
import { TableActions } from '@/components/ui/TableActions';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { HeatmapCalendar } from '@/components/ui/HeatmapCalendar';
import { useSSE } from '@/hooks/useSSE';
import {
  useUrlSearch,
  useUrlState,
  useUrlStateWriter,
  readUrlDateRange,
} from '@/hooks/useUrlState';
import type { DataTableColumn } from '@/components/ui/DataTable';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  DndContext,
  DragOverlay,
  useSensor,
  useSensors,
  PointerSensor,
  KeyboardSensor,
  KeyboardCode,
  useDraggable,
  useDroppable,
  type DragStartEvent,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
  type Announcements,
  type ScreenReaderInstructions,
} from '@dnd-kit/core';
import { ActionMenu, type ActionMenuItem } from '@/components/ui/ActionMenu';
import { QuickResolveModal, type QuickResolveTarget } from '@/components/admin/QuickResolveModal';
import { toast } from '@/components/ui/Toast';

// ── Types ──────────────────────────────────────────────

interface ComplaintRow {
  _id: string;
  tenant?: {
    user?: { name: string };
    bedId?: string | null;
    room?: { roomNumber: string; floor?: { label?: string } | null };
  };
  title: string;
  description: string;
  priority: string;
  status: string;
  category: string;
  adminNotes?: string;
  resolvedAt?: string | null;
  createdAt: string;
}

interface ComplaintStats {
  byStatus: Record<string, number>;
  byCategory: Record<string, number>;
}

type ViewMode = 'table' | 'kanban';

const COMPLAINTS_KEY = ['complaints'] as const;
const COMPLAINTS_STATS_KEY = ['complaints', 'stats'] as const;
// Stable empty fallback: `?? []` would allocate a fresh array on every render
// while the query is pending, breaking referential stability for useMemo deps.
const EMPTY_COMPLAINTS: ComplaintRow[] = [];

interface ComplaintsListBody {
  success: boolean;
  data: ComplaintRow[];
  meta: { total: number };
}

const KANBAN_STATUSES = ['open', 'in_progress', 'resolved', 'dismissed'] as const;
type KanbanStatus = (typeof KANBAN_STATUSES)[number];

const KANBAN_SCREEN_READER_INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    'To move a complaint card, press Space or Enter on the drag handle, use arrow keys to choose a status column, and press Space or Enter to drop. You can also use the Move menu on each card.',
};

const kanbanKeyboardCoordinates: KeyboardCoordinateGetter = (
  event,
  { currentCoordinates, context },
) => {
  const direction = event.code;
  const isForward = direction === KeyboardCode.Right || direction === KeyboardCode.Down;
  const isBackward = direction === KeyboardCode.Left || direction === KeyboardCode.Up;
  if (!isForward && !isBackward) return undefined;

  const columnEntries = KANBAN_STATUSES.map((status) => ({
    status,
    rect: context.droppableRects.get(status),
  })).filter((entry): entry is { status: KanbanStatus; rect: NonNullable<typeof entry.rect> } =>
    Boolean(entry.rect),
  );

  if (columnEntries.length === 0) return undefined;

  const activeWidth = context.collisionRect?.width ?? 0;
  const activeHeight = context.collisionRect?.height ?? 0;
  const currentCenterX = currentCoordinates.x + activeWidth / 2;
  const currentCenterY = currentCoordinates.y + activeHeight / 2;

  let currentIndex = context.over
    ? columnEntries.findIndex((entry) => entry.status === String(context.over?.id))
    : -1;

  if (currentIndex === -1) {
    let bestDistance = Number.POSITIVE_INFINITY;
    columnEntries.forEach((entry, index) => {
      const centerX = entry.rect.left + entry.rect.width / 2;
      const centerY = entry.rect.top + entry.rect.height / 2;
      const distance = Math.hypot(centerX - currentCenterX, centerY - currentCenterY);
      if (distance < bestDistance) {
        bestDistance = distance;
        currentIndex = index;
      }
    });
  }

  const nextIndex = isForward
    ? Math.min(columnEntries.length - 1, currentIndex + 1)
    : Math.max(0, currentIndex - 1);
  const targetRect = columnEntries[nextIndex]?.rect;
  if (!targetRect) return undefined;

  event.preventDefault();
  return {
    x: targetRect.left + targetRect.width / 2 - activeWidth / 2,
    y: targetRect.top + targetRect.height / 2 - activeHeight / 2,
  };
};

const kanbanMeta: Record<string, { label: string; color: string }> = {
  open: {
    label: 'Open',
    color: 'border-l-(--color-brand-500) bg-(--color-brand-50)',
  },
  in_progress: {
    label: 'In Progress',
    color: 'border-l-(--color-warning-500) bg-(--color-warning-50)',
  },
  resolved: {
    label: 'Resolved',
    color: 'border-l-(--color-success-500) bg-(--color-success-50)',
  },
  dismissed: {
    label: 'Dismissed',
    color: 'border-l-(--color-surface-400) bg-(--color-field-bg)',
  },
};

const CATEGORY_OPTIONS = [
  { value: '', label: 'All Categories' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'water', label: 'Water' },
  { value: 'geyser', label: 'Geyser' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'food_quality', label: 'Food Quality' },
  { value: 'cleaning_room', label: 'Cleaning (Room)' },
  { value: 'cleaning_washroom', label: 'Cleaning (Washroom)' },
  { value: 'washing_machine', label: 'Washing Machine' },
  { value: 'fridge', label: 'Fridge' },
  { value: 'lights', label: 'Lights' },
  { value: 'noise', label: 'Noise' },
  { value: 'other', label: 'Other' },
];

const PRIORITY_OPTIONS = [
  { value: '', label: 'All Priorities' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];

/**
 * The values each filter may take in the address bar. A parameter outside the
 * list is ignored, so a broken link leaves the list unfiltered instead of
 * filtering it down to nothing.
 */
const STATUS_FILTERS = STATUS_OPTIONS.map((option) => option.value).filter((v) => v !== '');
const CATEGORY_FILTERS = CATEGORY_OPTIONS.map((option) => option.value).filter((v) => v !== '');
const PRIORITY_FILTERS = PRIORITY_OPTIONS.map((option) => option.value).filter((v) => v !== '');

// ── Kanban Sub-Components ───────────────────────────────

function KanbanColumn({
  status,
  complaints,
  onComplaintClick,
  onStatusMove,
  isUpdatingStatus,
  onQuickResolve,
}: {
  status: string;
  complaints: ComplaintRow[];
  onComplaintClick: (row: ComplaintRow) => void;
  onStatusMove: (row: ComplaintRow, newStatus: KanbanStatus) => void;
  isUpdatingStatus: boolean;
  onQuickResolve?: (row: ComplaintRow) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const meta = kanbanMeta[status] ?? {
    label: status,
    color: 'border-l-(--color-surface-300) bg-(--color-field-bg)',
  };

  return (
    <div
      ref={setNodeRef}
      className={`min-h-50 rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) shadow-(--shadow-card) transition-all duration-(--transition-duration) motion-reduce:transform-none motion-reduce:transition-none ${isOver ? 'scale-[1.01] ring-2 ring-(--color-brand-500) ring-offset-2 ring-offset-(--focus-ring-offset-bg)' : ''}`}
    >
      <div
        className={`border-b-[length:var(--bw-strong)] border-b-(--border-color) px-4 py-3 ${meta.color} rounded-t-md`}
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-(--color-text-primary) capitalize">
            {meta.label}
          </h3>
          <span className="rounded-full bg-(--color-text-primary) px-2 py-0.5 font-mono text-xs font-bold text-(--color-card-bg)">
            {complaints.length}
          </span>
        </div>
      </div>
      <div className="max-h-125 space-y-2 overflow-y-auto p-3">
        {complaints.length === 0 ? (
          <p className="py-6 text-center text-xs text-(--color-text-muted)">No complaints</p>
        ) : (
          complaints.map((complaint) => (
            <KanbanCard
              key={complaint._id}
              complaint={complaint}
              onClick={() => onComplaintClick(complaint)}
              onStatusMove={onStatusMove}
              isUpdatingStatus={isUpdatingStatus}
              onQuickResolve={onQuickResolve}
            />
          ))
        )}
      </div>
    </div>
  );
}

function KanbanCard({
  complaint,
  onClick,
  onStatusMove,
  isUpdatingStatus,
  onQuickResolve,
}: {
  complaint: ComplaintRow;
  onClick: () => void;
  onStatusMove: (row: ComplaintRow, newStatus: KanbanStatus) => void;
  isUpdatingStatus: boolean;
  onQuickResolve?: (row: ComplaintRow) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: complaint._id,
  });

  const canQuickResolve =
    (complaint.status === 'open' || complaint.status === 'in_progress') && Boolean(onQuickResolve);

  const moveItems: ActionMenuItem[] = KANBAN_STATUSES.filter(
    (status) => status !== complaint.status,
  ).map((status) => ({
    label: `Move to ${kanbanMeta[status]?.label ?? status}`,
    disabled: isUpdatingStatus,
    onClick: () => onStatusMove(complaint, status),
  }));

  if (canQuickResolve) {
    moveItems.push({
      label: 'Quick Resolve',
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-(--color-success-600)" aria-hidden="true" />,
      disabled: isUpdatingStatus,
      onClick: () => onQuickResolve?.(complaint),
    });
  }

  return (
    <div
      ref={setNodeRef}
      onClick={onClick}
      className={`group cursor-pointer rounded-md border-[length:var(--bw-default)] border-(--border-color) bg-(--color-card-bg) p-3 shadow-sm transition-all duration-(--transition-duration) hover:border-(--color-brand-500) motion-reduce:transition-none ${
        isDragging ? 'opacity-40 shadow-none' : 'hover:shadow-(--shadow-card)'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-1.5">
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...listeners}
            {...attributes}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Drag complaint ${complaint.title}`}
            className="mt-0.5 shrink-0 cursor-grab rounded-(--radius-sm) p-0.5 text-(--color-text-muted) transition-colors duration-(--transition-duration) hover:bg-(--color-field-bg) hover:text-(--color-text-primary) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-brand-500) active:cursor-grabbing motion-reduce:transition-none"
          >
            <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <p className="font-display line-clamp-2 text-xs font-bold text-(--color-text-primary) group-hover:text-(--color-brand-600)">
            {complaint.title}
          </p>
        </div>
        <StatusBadge
          variant={statusToVariant(complaint.priority)}
          label={complaint.priority}
          size="xs"
          className="shrink-0"
        />
      </div>
      <div className="text-2xs mt-2.5 flex items-center justify-between gap-2 text-(--color-text-muted)">
        <div className="min-w-0">
          <div className="truncate">
            {complaint.tenant?.user?.name ?? 'Unknown'}
            {complaint.tenant?.room?.roomNumber ? ` · R-${complaint.tenant.room.roomNumber}` : ''}
          </div>
          <div className="mt-0.5 truncate capitalize">{complaint.category.replace(/_/g, ' ')}</div>
        </div>
        <ActionMenu
          items={moveItems}
          label="Move"
          triggerAriaLabel={`Move status for ${complaint.title}`}
          triggerSize="xs"
          triggerVariant="outline"
          align="end"
          className="shrink-0"
        />
      </div>
    </div>
  );
}

// ── Main Page Component ─────────────────────────────────

function ComplaintsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  // The filters live in the address bar: a triage link lands filtered, and the
  // view can be shared, bookmarked and cited.
  const statusState = useUrlState<string>('status', { defaultValue: '', allowed: STATUS_FILTERS });
  const categoryState = useUrlState<string>('category', {
    defaultValue: '',
    allowed: CATEGORY_FILTERS,
  });
  const priorityState = useUrlState<string>('priority', {
    defaultValue: '',
    allowed: PRIORITY_FILTERS,
  });
  const searchState = useUrlSearch('search');
  const { write: writeUrl } = useUrlStateWriter();

  const searchFilter = searchState.value;
  const statusFilter = statusState.value;
  const categoryFilter = categoryState.value;
  const priorityFilter = priorityState.value;

  const urlDates = readUrlDateRange(searchParams);
  const fromDate = urlDates.fromDate;
  const toDate = urlDates.toDate;

  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [densityOpen, setDensityOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const exportAbortRef = useRef<AbortController | null>(null);
  // Mutation (delete/export/quick-resolve) failures; list failures come from the queries.
  const [error, setError] = useState('');
  // Outcome of the last write, as reported by the office.
  const [writeResult, setWriteResult] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ComplaintRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [quickResolveTarget, setQuickResolveTarget] = useState<QuickResolveTarget | null>(null);

  const tableParams = new URLSearchParams();
  tableParams.set('page', String(page));
  tableParams.set('limit', String(perPage));
  if (searchFilter.trim()) tableParams.set('search', searchFilter.trim());
  if (statusFilter) tableParams.set('status', statusFilter);
  if (categoryFilter) tableParams.set('category', categoryFilter);
  if (priorityFilter) tableParams.set('priority', priorityFilter);
  if (fromDate) tableParams.set('fromDate', fromDate);
  if (toDate) tableParams.set('toDate', toDate);

  const kanbanParams = new URLSearchParams();
  kanbanParams.set('limit', '200');
  if (searchFilter.trim()) kanbanParams.set('search', searchFilter.trim());
  if (categoryFilter) kanbanParams.set('category', categoryFilter);
  if (priorityFilter) kanbanParams.set('priority', priorityFilter);
  if (fromDate) kanbanParams.set('fromDate', fromDate);
  if (toDate) kanbanParams.set('toDate', toDate);

  const { data: statsBody, error: statsError } = useApiQuery<ComplaintStats>(
    COMPLAINTS_STATS_KEY,
    'complaints/stats',
  );

  const tableQuery = useApiBodyQuery<ComplaintsListBody>(
    [
      ...COMPLAINTS_KEY,
      'table',
      page,
      perPage,
      searchFilter,
      statusFilter,
      categoryFilter,
      priorityFilter,
      fromDate,
      toDate,
    ],
    `complaints?${tableParams.toString()}`,
    { enabled: viewMode === 'table' },
  );

  const kanbanKey = [
    ...COMPLAINTS_KEY,
    'kanban',
    searchFilter,
    categoryFilter,
    priorityFilter,
    fromDate,
    toDate,
  ] as const;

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
  const listReadFailed = fetchErrorMessage !== '';
  const statsErrorMessage = errorMessage(statsError);
  const statsUnavailable = statsErrorMessage !== '';
  const stats = statsBody ?? null;

  const handleQuickResolve = async (
    id: string,
    status: 'resolved' | 'dismissed',
    adminNotes: string,
  ) => {
    try {
      const res = await api
        .put(`complaints/${id}/status`, {
          json: { status, adminNotes },
        })
        .json<{ success: boolean; data?: { status?: string } }>();
      setQuickResolveTarget(null);
      setError('');
      // Re-read the office: the list, the stat cards and the status badges
      // below then show the office's own state.
      await queryClient.invalidateQueries({ queryKey: COMPLAINTS_KEY });
      const serverStatus = res.data?.status ?? status;
      setWriteResult(
        `Status saved. The office now reports this complaint as "${serverStatus.replace(/_/g, ' ')}".`,
      );
    } catch (err) {
      toast.error((await parseApiError(err)).message);
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: kanbanKeyboardCoordinates,
    }),
  );

  // Real-time SSE listener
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

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  const handleExportCSV = async () => {
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsExporting(true);
    setError('');
    try {
      const exportParams = new URLSearchParams();
      if (searchFilter.trim()) exportParams.set('search', searchFilter.trim());
      if (statusFilter) exportParams.set('status', statusFilter);
      if (categoryFilter) exportParams.set('category', categoryFilter);
      if (priorityFilter) exportParams.set('priority', priorityFilter);
      if (fromDate) exportParams.set('fromDate', fromDate);
      if (toDate) exportParams.set('toDate', toDate);

      const result = await downloadCsvExport({
        resource: 'complaints',
        profile: 'summary',
        params: exportParams,
        signal: controller.signal,
      });

      setWriteResult(formatExportResultMessage(result, 'complaints'));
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
      setIsExporting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`complaints/${deleteTarget._id}`).json();
      setDeleteTarget(null);
      toast.success(`Archived complaint "${deleteTarget.title}".`);
      setError('');
      void queryClient.invalidateQueries({ queryKey: COMPLAINTS_KEY });
    } catch (err) {
      setError((await parseApiError(err)).message);
    } finally {
      setDeleting(false);
    }
  };

  const kanbanColumns = useMemo(() => {
    const grouped: Record<string, ComplaintRow[]> = {};
    for (const status of KANBAN_STATUSES) {
      grouped[status] = complaints.filter((c) => c.status === status);
    }
    return grouped;
  }, [complaints]);

  const activeComplaint = useMemo(
    () => complaints.find((c) => c._id === activeDragId) ?? null,
    [complaints, activeDragId],
  );

  const complaintDensity = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const complaint of complaints) {
      if (!complaint.createdAt) continue;
      const filed = new Date(complaint.createdAt);
      if (Number.isNaN(filed.getTime())) continue;
      const key = `${filed.getFullYear()}-${String(filed.getMonth() + 1).padStart(2, '0')}-${String(filed.getDate()).padStart(2, '0')}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [complaints]);

  // Mount-stable clock read (react/purity): the fallback must not recompute per render.
  const [fallbackNow] = useState(() => new Date());
  const { heatmapYear, heatmapMonth } = useMemo(() => {
    const focus = /^\d{4}-\d{2}-\d{2}$/.test(fromDate)
      ? fromDate
      : /^\d{4}-\d{2}-\d{2}$/.test(toDate)
        ? toDate
        : '';
    if (focus) {
      const parsedYear = Number(focus.slice(0, 4));
      const parsedMonth = Number(focus.slice(5, 7)) - 1;
      if (!Number.isNaN(parsedYear) && parsedMonth >= 0 && parsedMonth <= 11) {
        return { heatmapYear: parsedYear, heatmapMonth: parsedMonth };
      }
    }
    return { heatmapYear: fallbackNow.getFullYear(), heatmapMonth: fallbackNow.getMonth() };
  }, [fromDate, toDate, fallbackNow]);

  const handleStatusMove = async (complaint: ComplaintRow, newStatus: string) => {
    if (isUpdatingStatus) return;
    if (!KANBAN_STATUSES.includes(newStatus as KanbanStatus)) return;
    if (complaint.status === newStatus) return;

    const complaintId = complaint._id;
    const previousStatus = complaint.status;

    // Optimistic column move on the kanban cache; reverted if the PUT fails.
    queryClient.setQueryData<ComplaintsListBody>(kanbanKey, (old) =>
      old
        ? {
            ...old,
            data: old.data.map((c) => (c._id === complaintId ? { ...c, status: newStatus } : c)),
          }
        : old,
    );

    setIsUpdatingStatus(true);
    try {
      const res = await api
        .put(`complaints/${complaintId}/status`, {
          json: { status: newStatus },
        })
        .json<{ success: boolean; data?: { status?: string } }>();
      setError('');
      // The optimistic move is provisional: re-read the office so the board
      // shows the status the office actually stored.
      void queryClient.invalidateQueries({ queryKey: COMPLAINTS_KEY });
      const serverStatus = res.data?.status ?? newStatus;
      const targetLabel = kanbanMeta[serverStatus]?.label ?? serverStatus.replace(/_/g, ' ');
      setWriteResult(`Moved "${complaint.title}" to ${targetLabel}.`);
    } catch (err) {
      queryClient.setQueryData<ComplaintsListBody>(kanbanKey, (old) =>
        old
          ? {
              ...old,
              data: old.data.map((c) =>
                c._id === complaintId ? { ...c, status: previousStatus } : c,
              ),
            }
          : old,
      );
      toast.error((await parseApiError(err)).message);
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const dndAnnouncements = useMemo<Announcements>(() => {
    const getTitle = (id: string | number) =>
      complaints.find((c) => c._id === String(id))?.title ?? 'complaint';
    const getColumnLabel = (id: string | number) =>
      kanbanMeta[String(id)]?.label ?? String(id).replace(/_/g, ' ');

    return {
      onDragStart({ active }) {
        return `Picked up complaint "${getTitle(active.id)}". Use arrow keys to choose a status column, Space or Enter to drop, or Escape to cancel.`;
      },
      onDragOver({ active, over }) {
        if (over) {
          return `Complaint "${getTitle(active.id)}" is over the ${getColumnLabel(over.id)} column.`;
        }
        return `Complaint "${getTitle(active.id)}" is no longer over a status column.`;
      },
      onDragEnd({ active, over }) {
        if (over) {
          return `Dropped complaint "${getTitle(active.id)}" into the ${getColumnLabel(over.id)} column.`;
        }
        return `Dropped complaint "${getTitle(active.id)}" without changing status.`;
      },
      onDragCancel({ active }) {
        return `Cancelled moving complaint "${getTitle(active.id)}".`;
      },
    };
  }, [complaints]);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const complaintId = String(active.id);
    const newStatus = String(over.id);
    const complaint = complaints.find((c) => c._id === complaintId);
    if (!complaint) return;

    await handleStatusMove(complaint, newStatus);
  };

  const hasActiveFilters = Boolean(
    searchFilter || statusFilter || categoryFilter || priorityFilter || fromDate || toDate,
  );

  const handleClearFilters = () => {
    // One write, one address bar: writing the filters one by one would let a
    // later write be built on an address bar that does not carry the earlier one.
    searchState.cancel();
    writeUrl({
      search: null,
      status: null,
      category: null,
      priority: null,
      fromDate: null,
      toDate: null,
      date: null,
    });
    setPage(1);
  };

  const handleStatusCardClick = (statusKey: string) => {
    if (statusFilter === statusKey) {
      statusState.setValue('');
    } else {
      statusState.setValue(statusKey);
      setViewMode('table');
    }
    setPage(1);
  };

  /** Writes the date range into the address bar. `?date=` is the alias it replaces. */
  const handleDateRangeChange = (nextFrom: string, nextTo: string) => {
    writeUrl({ fromDate: nextFrom || null, toDate: nextTo || null, date: null });
  };

  const columns: DataTableColumn<ComplaintRow>[] = [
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
          onView={() => router.push(`/complaints/${row._id}`)}
          onEdit={() => router.push(`/complaints/${row._id}/edit`)}
          onDelete={() => setDeleteTarget(row)}
          deleteLabel="Archive"
          extra={
            row.status === 'open' || row.status === 'in_progress'
              ? [
                  {
                    label: 'Quick Resolve',
                    icon: <CheckCircle2 className="h-3.5 w-3.5 text-(--color-success-600)" />,
                    onClick: () =>
                      setQuickResolveTarget({
                        _id: row._id,
                        title: row.title,
                        tenantName: row.tenant?.user?.name,
                        roomNumber: row.tenant?.room?.roomNumber,
                        category: row.category,
                        priority: row.priority,
                        status: row.status,
                        adminNotes: row.adminNotes,
                      }),
                  },
                ]
              : undefined
          }
        />
      ),
      className: 'w-40',
    },
  ];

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

            <ExportCsvButton
              exporting={isExporting}
              onExport={() => void handleExportCSV()}
              onCancel={handleCancelExport}
              size="md"
            />

            <Button
              onClick={() => router.push('/complaints/new')}
              aria-label="Create new complaint"
            >
              <Plus className="h-4 w-4" />
              New Complaint
            </Button>
          </div>
        }
      />

      <ErrorBanner
        message={fetchErrorMessage || statsErrorMessage || error}
        onRetry={fetchErrorMessage ? () => void activeQuery.refetch() : undefined}
      />

      {writeResult && (
        <div
          role="status"
          className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-card-bg) px-4 py-3 text-xs font-semibold text-(--color-text-secondary)"
        >
          {writeResult}
        </div>
      )}

      {/* ── Top KPI StatCards Row ────────────────────── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Open Tickets"
          value={statsUnavailable || listReadFailed ? '—' : (stats?.byStatus.open ?? 0)}
          icon={<AlertCircle className="h-5 w-5" />}
          variant="warning"
          selected={statusFilter === 'open'}
          onClick={() => handleStatusCardClick('open')}
        />
        <StatCard
          title="In Progress"
          value={statsUnavailable || listReadFailed ? '—' : (stats?.byStatus.in_progress ?? 0)}
          icon={<Clock className="h-5 w-5" />}
          variant="brand"
          selected={statusFilter === 'in_progress'}
          onClick={() => handleStatusCardClick('in_progress')}
        />
        <StatCard
          title="Resolved"
          value={statsUnavailable || listReadFailed ? '—' : (stats?.byStatus.resolved ?? 0)}
          icon={<CheckCircle2 className="h-5 w-5" />}
          variant="success"
          selected={statusFilter === 'resolved'}
          onClick={() => handleStatusCardClick('resolved')}
        />
        <StatCard
          title="Dismissed"
          value={statsUnavailable || listReadFailed ? '—' : (stats?.byStatus.dismissed ?? 0)}
          icon={<MessageSquareWarning className="h-5 w-5" />}
          variant="default"
          selected={statusFilter === 'dismissed'}
          onClick={() => handleStatusCardClick('dismissed')}
        />
      </div>

      {stats && Object.keys(stats.byCategory).length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter by category"
        >
          <span className="text-xs font-bold tracking-wider text-(--color-text-muted) uppercase">
            By category:
          </span>
          {Object.entries(stats.byCategory)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 8)
            .map(([cat, count]) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    categoryState.setValue(active ? '' : cat);
                    setPage(1);
                  }}
                  className={
                    active
                      ? 'rounded-full border border-(--color-brand-500) bg-(--color-brand-500) px-3 py-1 text-xs font-bold text-(--color-on-brand) shadow-(--shadow-xs)'
                      : 'rounded-full border border-(--border-color) bg-(--color-card-bg) px-3 py-1 text-xs font-semibold text-(--color-text-secondary) hover:border-(--color-brand-300)'
                  }
                >
                  {cat.replace(/_/g, ' ')} · {count}
                </button>
              );
            })}
        </div>
      )}

      {isUpdatingStatus && (
        <div className="flex items-center gap-2 rounded-lg border-[length:var(--bw-strong)] border-(--color-brand-500) bg-(--color-brand-100) p-3 text-sm font-semibold text-(--color-brand-800)">
          <Loader2 className="h-4 w-4 animate-spin" />
          Updating complaint status...
        </div>
      )}

      {/* ── Multi-Attribute Filter Bar ──────────────── */}
      <div className="flex flex-col gap-3 rounded-(--radius-lg) border border-(--border-color) bg-(--color-card-bg) p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-55 flex-1">
            <Input
              placeholder="Search title, description, or tenant..."
              value={searchState.text}
              onChange={(e) => {
                searchState.onChange(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="h-4 w-4 text-(--color-text-muted)" />}
              aria-label="Search complaints"
            />
          </div>

          <Select
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(e) => {
              statusState.setValue(e.target.value);
              setPage(1);
            }}
            className="sm:w-40"
            aria-label="Filter by status"
          />

          <Select
            options={CATEGORY_OPTIONS}
            value={categoryFilter}
            onChange={(e) => {
              categoryState.setValue(e.target.value);
              setPage(1);
            }}
            className="sm:w-45"
            aria-label="Filter by category"
          />

          <Select
            options={PRIORITY_OPTIONS}
            value={priorityFilter}
            onChange={(e) => {
              priorityState.setValue(e.target.value);
              setPage(1);
            }}
            className="sm:w-[150px]"
            aria-label="Filter by priority"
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
            className="sm:w-80 sm:shrink-0"
          />
        </div>

        {hasActiveFilters && (
          <Button
            variant="muted"
            size="sm"
            onClick={handleClearFilters}
            className="self-end sm:self-center"
            aria-label="Clear all active filters"
          >
            <RotateCcw className="mr-1 h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>

      <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-card-bg) px-4 py-3 shadow-sm">
        <button
          type="button"
          onClick={() => setDensityOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-3 text-left"
          aria-expanded={densityOpen}
        >
          <span>
            <span className="font-display block text-sm font-bold text-(--color-text-primary)">
              Complaint density
            </span>
            <span className="text-xs text-(--color-text-muted)">
              Filings per day from the loaded results. Open the calendar to filter one day.
            </span>
          </span>
          <span className="text-xs font-bold text-(--color-brand-600)">
            {densityOpen ? 'Hide calendar' : 'Show calendar'}
          </span>
        </button>
        {densityOpen && (
          <div className="mt-3 flex justify-center border-t border-(--border-color) pt-3">
            <HeatmapCalendar
              data={complaintDensity}
              year={heatmapYear}
              month={heatmapMonth}
              colorScale="danger"
              size={14}
              onDayClick={(date) => {
                handleDateRangeChange(date, date);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>

      {viewMode === 'table' ? (
        <DataTable
          columns={columns}
          data={complaints}
          keyExtractor={(row: ComplaintRow) => row._id}
          isLoading={isLoading}
          onRowClick={(row) => router.push(`/complaints/${row._id}`)}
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
            listReadFailed ? null : (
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
            )
          }
          mobileCardRenderer={(row) => (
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
                  onView={() => router.push(`/complaints/${row._id}`)}
                  onEdit={() => router.push(`/complaints/${row._id}/edit`)}
                  onDelete={() => setDeleteTarget(row)}
                  deleteLabel="Archive"
                  extra={
                    row.status === 'open' || row.status === 'in_progress'
                      ? [
                          {
                            label: 'Quick Resolve',
                            icon: (
                              <CheckCircle2 className="h-3.5 w-3.5 text-(--color-success-600)" />
                            ),
                            onClick: () =>
                              setQuickResolveTarget({
                                _id: row._id,
                                title: row.title,
                                tenantName: row.tenant?.user?.name,
                                roomNumber: row.tenant?.room?.roomNumber,
                                category: row.category,
                                priority: row.priority,
                                status: row.status,
                                adminNotes: row.adminNotes,
                              }),
                          },
                        ]
                      : undefined
                  }
                />
              </div>
            </div>
          )}
        />
      ) : (
        <>
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <div className="h-8 w-8 animate-spin rounded-full border-[length:var(--bw-strong)] border-(--border-color) border-t-(--color-brand-500)" />
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              accessibility={{
                announcements: dndAnnouncements,
                screenReaderInstructions: KANBAN_SCREEN_READER_INSTRUCTIONS,
              }}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {KANBAN_STATUSES.map((status) => (
                  <KanbanColumn
                    key={status}
                    status={status}
                    complaints={kanbanColumns[status] ?? []}
                    onComplaintClick={(row) => router.push(`/complaints/${row._id}`)}
                    onStatusMove={(row, newStatus) => void handleStatusMove(row, newStatus)}
                    isUpdatingStatus={isUpdatingStatus}
                    onQuickResolve={(row) =>
                      setQuickResolveTarget({
                        _id: row._id,
                        title: row.title,
                        tenantName: row.tenant?.user?.name,
                        roomNumber: row.tenant?.room?.roomNumber,
                        category: row.category,
                        priority: row.priority,
                        status: row.status,
                        adminNotes: row.adminNotes,
                      })
                    }
                  />
                ))}
              </div>
              <DragOverlay>
                {activeComplaint ? (
                  <div className="w-64 rotate-2 rounded-md border-[length:var(--bw-strong)] border-(--border-color) bg-(--color-brand-50) p-3 shadow-(--shadow-card) motion-reduce:rotate-0">
                    <p className="font-display truncate text-sm font-bold text-(--color-text-primary)">
                      {activeComplaint.title}
                    </p>
                    <p className="mt-1 text-xs text-(--color-text-muted)">
                      {activeComplaint.tenant?.user?.name ?? 'N/A'}
                    </p>
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          )}
        </>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title="Archive Complaint"
        message={`Archive "${deleteTarget?.title}"? The complaint leaves the resident's active list and stays on file for the office.`}
        confirmLabel="Archive complaint"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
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

'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  DndContext,
  DragOverlay,
  useSensor,
  useSensors,
  PointerSensor,
  useDraggable,
  useDroppable,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { KANBAN_STATUSES, kanbanMeta, type ComplaintRow } from './types';

function KanbanColumn({
  status,
  complaints,
  onComplaintClick,
  onQuickResolve,
}: {
  status: string;
  complaints: ComplaintRow[];
  onComplaintClick: (row: ComplaintRow) => void;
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
      className={`min-h-[200px] rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) shadow-(--shadow-card) transition-all duration-(--transition-duration) ${isOver ? 'scale-[1.01] ring-2 ring-(--color-brand-500) ring-offset-2 ring-offset-(--focus-ring-offset-bg)' : ''}`}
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
      <div className="max-h-[500px] space-y-2 overflow-y-auto p-3">
        {complaints.length === 0 ? (
          <p className="py-6 text-center text-xs text-(--color-text-muted)">No complaints</p>
        ) : (
          complaints.map((complaint) => (
            <KanbanCard
              key={complaint._id}
              complaint={complaint}
              onClick={() => onComplaintClick(complaint)}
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
  onQuickResolve,
}: {
  complaint: ComplaintRow;
  onClick: () => void;
  onQuickResolve?: (row: ComplaintRow) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: complaint._id,
  });

  const canQuickResolve =
    (complaint.status === 'open' || complaint.status === 'in_progress') && Boolean(onQuickResolve);

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={onClick}
      className={`group cursor-grab rounded-md border-[length:var(--bw-default)] border-(--border-color) bg-(--color-card-bg) p-3 shadow-sm transition-all duration-(--transition-duration) hover:border-(--color-brand-500) active:cursor-grabbing ${
        isDragging ? 'opacity-40 shadow-none' : 'hover:shadow-(--shadow-card)'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-display line-clamp-2 text-xs font-bold text-(--color-text-primary) group-hover:text-(--color-brand-500)">
          {complaint.title}
        </p>
        <StatusBadge
          variant={statusToVariant(complaint.priority)}
          label={complaint.priority}
          size="xs"
          className="shrink-0"
        />
      </div>
      <div className="text-2xs mt-2 flex items-center justify-between text-(--color-text-muted)">
        <span className="truncate">
          {complaint.tenant?.user?.name ?? 'Unknown'}
          {complaint.tenant?.room?.roomNumber ? ` · R-${complaint.tenant.room.roomNumber}` : ''}
        </span>
        <div className="flex items-center gap-1.5">
          <span className="capitalize">{complaint.category.replace(/_/g, ' ')}</span>
          {canQuickResolve && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickResolve?.(complaint);
              }}
              className="rounded p-0.5 text-(--color-text-muted) transition-colors hover:bg-(--color-success-50) hover:text-(--color-success-600)"
              title="Quick Resolve"
              aria-label="Quick Resolve"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface ComplaintsKanbanBoardProps {
  complaints: ComplaintRow[];
  isLoading: boolean;
  onComplaintClick: (row: ComplaintRow) => void;
  onQuickResolve: (row: ComplaintRow) => void;
  onMoveStatus: (complaintId: string, newStatus: string) => void;
}

export function ComplaintsKanbanBoard({
  complaints,
  isLoading,
  onComplaintClick,
  onQuickResolve,
  onMoveStatus,
}: ComplaintsKanbanBoardProps) {
  const [activeDragId, setActiveDragId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
  );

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

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onMoveStatus(String(active.id), String(over.id));
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-[length:var(--bw-strong)] border-(--border-color) border-t-(--color-brand-500)" />
      </div>
    );
  }

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {KANBAN_STATUSES.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            complaints={kanbanColumns[status] ?? []}
            onComplaintClick={onComplaintClick}
            onQuickResolve={onQuickResolve}
          />
        ))}
      </div>
      <DragOverlay>
        {activeComplaint ? (
          <div className="w-64 rotate-2 rounded-md border-[length:var(--bw-strong)] border-(--border-color) bg-(--color-brand-50) p-3 shadow-(--shadow-card)">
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
  );
}

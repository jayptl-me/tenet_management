'use client';

import { FloorStackPreview } from '@/components/ui/FloorStackPreview';
import { StatusBadge } from '@/components/ui/StatusBadge';
import {
  formatCurrency,
  type ComputedFloorStats,
  type ExistingFloor,
} from './types';

interface FloorHealthSidebarProps {
  previewFloors: ExistingFloor[];
  watchedFloorNumber: number;
  watchedLabel: string;
  totalRooms: number;
  currentId: string;
  collidingFloor: ExistingFloor | undefined;
  stats: ComputedFloorStats;
  machineCount: number;
}

export function FloorHealthSidebar({
  previewFloors,
  watchedFloorNumber,
  watchedLabel,
  totalRooms,
  currentId,
  collidingFloor,
  stats,
  machineCount,
}: FloorHealthSidebarProps) {
  return (
    <div className="space-y-4">
      <FloorStackPreview
        floors={previewFloors}
        current={{
          floorNumber: watchedFloorNumber,
          label: watchedLabel || 'Unnamed Floor',
          totalRooms,
        }}
        currentId={currentId}
        mode="edit"
      />

      <div className="space-y-3 rounded-(--radius-xl) border border-(--border-color) bg-(--color-field-bg) p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-(--color-text-primary)">
            Floor Health Snapshot
          </span>
          <StatusBadge
            variant={collidingFloor ? 'danger' : 'success'}
            label={collidingFloor ? 'Number Conflict' : 'Operational'}
          />
        </div>
        <div className="space-y-2 text-xs">
          <div className="flex justify-between text-(--color-text-secondary)">
            <span>Active Rooms:</span>
            <span className="font-semibold text-(--color-text-primary)">
              {stats.activeRooms.length} / {totalRooms}
            </span>
          </div>
          <div className="flex justify-between text-(--color-text-secondary)">
            <span>Beds Occupied:</span>
            <span className="font-semibold text-(--color-text-primary)">
              {stats.occupiedBedsDisplay} / {stats.bedsCount}
            </span>
          </div>
          <div className="flex justify-between text-(--color-text-secondary)">
            <span>Washing Machines:</span>
            <span className="font-semibold text-(--color-text-primary)">{machineCount}</span>
          </div>
          <div className="flex justify-between text-(--color-text-secondary)">
            <span>Monthly Yield:</span>
            <span className="font-semibold text-(--color-text-primary)">
              {formatCurrency(stats.potentialRent)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

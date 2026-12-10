'use client';

import { Building2, DoorOpen, BedDouble, IndianRupee } from 'lucide-react';
import { StatCard } from '@/components/ui/StatCard';
import { formatCurrency, type ComputedFloorStats } from './types';

interface FloorTelemetryStripProps {
  stats: ComputedFloorStats;
  totalRooms: number;
}

export function FloorTelemetryStrip({ stats, totalRooms }: FloorTelemetryStripProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard
        title="Occupancy Rate"
        value={`${stats.occupancyPct}%`}
        subtitle={`${stats.occupiedBedsDisplay} of ${stats.bedsCount} beds occupied`}
        icon={<DoorOpen className="h-4 w-4" />}
        variant="brand"
        progress={{
          value: stats.occupancyPct,
          max: 100,
          color: 'var(--color-brand-500)',
        }}
      />
      <StatCard
        title="Active Rooms"
        value={stats.activeRooms.length}
        subtitle={
          stats.inactiveRooms > 0
            ? `${stats.inactiveRooms} inactive room${stats.inactiveRooms !== 1 ? 's' : ''}`
            : `All ${totalRooms} room${totalRooms !== 1 ? 's' : ''} operational`
        }
        icon={<Building2 className="h-4 w-4" />}
        variant="default"
      />
      <StatCard
        title="Available Beds"
        value={stats.vacantBeds}
        subtitle={`${stats.bedsCount} total beds capacity`}
        icon={<BedDouble className="h-4 w-4" />}
        variant={stats.vacantBeds > 0 ? 'success' : 'default'}
      />
      <StatCard
        title="Potential Rent /mo"
        value={formatCurrency(stats.potentialRent)}
        subtitle="Monthly yield from active rooms"
        icon={<IndianRupee className="h-4 w-4" />}
        variant="default"
      />
    </div>
  );
}

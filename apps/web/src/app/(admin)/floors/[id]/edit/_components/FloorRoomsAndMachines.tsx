'use client';

import { useRouter } from 'next/navigation';
import { DoorOpen, BedDouble, Plus, Eye, Pencil, Shirt } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DetailCard } from '@/components/ui/DetailCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { BedMiniGrid, OccupancyBar } from '@/components/ui/BedMiniGrid';
import { surfaceNestedClass } from '@/lib/field-styles';
import { clsx } from 'clsx';
import { formatCurrency, type MachineListing, type RoomListing } from './types';

interface FloorRoomsAndMachinesProps {
  floorId: string;
  activeRooms: RoomListing[];
  machines: MachineListing[];
}

export function FloorRoomsAndMachines({
  floorId,
  activeRooms,
  machines,
}: FloorRoomsAndMachinesProps) {
  const router = useRouter();

  return (
    <>
      <DetailCard
        title={`Rooms on this Floor (${activeRooms.length})`}
        icon={<DoorOpen />}
        action={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push(`/rooms/new?floorId=${floorId}`)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Room
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => router.push(`/rooms?floorId=${floorId}`)}
            >
              View all
            </Button>
          </div>
        }
      >
        {activeRooms.length === 0 ? (
          <EmptyState
            icon={<BedDouble className="h-10 w-10" />}
            title="No active rooms on this floor"
            description="Add a room to assign beds, set rent pricing, and house tenants."
            action={{
              label: 'Add Room to Floor',
              onClick: () => router.push(`/rooms/new?floorId=${floorId}`),
            }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeRooms.map((room) => {
              const totalBeds = room.beds?.length ?? room.sharingType ?? 0;
              const occupied = room.beds?.filter((b) => b.isOccupied).length ?? 0;
              const isFull = totalBeds > 0 && occupied === totalBeds;
              const hasVacancy = totalBeds > occupied;

              return (
                <div
                  key={room._id}
                  className={clsx(
                    surfaceNestedClass,
                    'group flex flex-col justify-between p-4 transition-all duration-(--transition-duration)',
                    'hover:border-(--color-brand-300) hover:shadow-(--shadow-sm)',
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => router.push(`/rooms/${room._id}`)}
                        className="flex items-center gap-1.5 text-sm font-bold text-(--color-text-primary) hover:text-(--color-brand-600)"
                      >
                        <BedDouble className="h-4 w-4 text-(--color-text-muted)" />
                        Room {room.roomNumber}
                      </button>
                      <StatusBadge
                        variant={
                          isFull ? 'danger' : hasVacancy && occupied > 0 ? 'warning' : 'success'
                        }
                        label={
                          isFull ? 'Full' : hasVacancy && occupied > 0 ? 'Available' : 'Vacant'
                        }
                      />
                    </div>
                    <p className="text-2xs mt-1 font-medium text-(--color-text-muted)">
                      {room.sharingType}-sharing · {formatCurrency(room.monthlyRent)}/mo
                    </p>

                    <div className="mt-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <BedMiniGrid beds={room.beds ?? []} />
                        <span
                          className={clsx(
                            'text-2xs font-bold tabular-nums',
                            isFull
                              ? 'text-(--color-danger-600)'
                              : occupied > 0
                                ? 'text-(--color-warning-600)'
                                : 'text-(--color-success-600)',
                          )}
                        >
                          {occupied}/{totalBeds} beds
                        </span>
                      </div>
                      <OccupancyBar occupied={occupied} total={totalBeds} />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-(--border-color)/60 pt-2.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => router.push(`/rooms/${room._id}`)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => router.push(`/rooms/${room._id}/edit`)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </DetailCard>

      {machines.length > 0 && (
        <DetailCard
          title={`Washing Machines on Floor (${machines.length})`}
          icon={<Shirt />}
          action={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => router.push('/washing-machines')}
            >
              Manage Machines
            </Button>
          }
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {machines.map((m) => (
              <div
                key={m._id}
                className={clsx(
                  surfaceNestedClass,
                  'flex items-center justify-between gap-2 p-3.5',
                )}
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-(--radius-md) bg-(--color-brand-100) text-(--color-brand-600)">
                    <Shirt className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-(--color-text-primary)">
                      Machine #{m.machineNumber}
                    </p>
                    {m.label && (
                      <p className="text-2xs font-medium text-(--color-text-muted)">{m.label}</p>
                    )}
                  </div>
                </div>
                <StatusBadge
                  variant={
                    m.status === 'available'
                      ? 'success'
                      : m.status === 'in_use'
                        ? 'warning'
                        : 'danger'
                  }
                  label={m.status.replace(/_/g, ' ')}
                />
              </div>
            ))}
          </div>
        </DetailCard>
      )}
    </>
  );
}

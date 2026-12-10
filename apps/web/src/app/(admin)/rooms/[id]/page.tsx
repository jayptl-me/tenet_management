'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  Home,
  Building,
  Users,
  Banknote,
  Bed,
  Pencil,
  User,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Plus,
  UserPlus,
  AlertTriangle,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { errorMessage } from '@/lib/query';
import { useApiQuery } from '@/hooks/useApiQuery';
import { Button } from '@/components/ui/Button';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { StatCard } from '@/components/ui/StatCard';
import { DonutChart } from '@/components/ui/DonutChart';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { FormPage } from '@/components/ui/FormPage';
import { DetailCard, DetailList, DetailRow } from '@/components/ui/DetailCard';
import { FloorServiceGrid } from '@/components/ui/FloorServiceGrid';
import { QuickBedAssignModal, type BedAssignTarget } from '@/components/admin/QuickBedAssignModal';

interface BedDetail {
  bedId: string;
  isOccupied: boolean;
  tenantId?: string | null;
  tenantName?: string;
}

interface RoomAmenityStatusDoc {
  amenityKey: string;
  status: string;
}

interface RoomDetail {
  _id: string;
  roomNumber: string;
  floor?: { _id?: string; id?: string; label: string; floorNumber?: number };
  sharingType: number;
  monthlyRent: number;
  description?: string;
  isActive: boolean;
  photos?: string[];
  beds?: BedDetail[];
  roomAmenities?: RoomAmenityStatusDoc[];
  createdAt: string;
}

function formatCurrency(amount: number | null | undefined): string {
  if (amount == null) return '₹0';
  try {
    return `₹${amount.toLocaleString('en-IN')}`;
  } catch {
    return `₹${amount}`;
  }
}

const occupiedBedColumns: DataTableColumn<BedDetail>[] = [
  {
    header: 'Bed',
    accessor: (bed) => (
      <span className="font-mono text-sm font-bold text-(--color-text-primary)">{bed.bedId}</span>
    ),
    className: 'w-[120px]',
  },
  {
    header: 'Tenant',
    accessor: (bed) =>
      bed.tenantId ? (
        <Link
          href={`/tenants/${bed.tenantId}`}
          className="font-semibold text-(--color-brand-600) underline-offset-2 hover:underline"
        >
          {bed.tenantName ?? 'View tenant'}
        </Link>
      ) : (
        <span className="font-semibold text-(--color-text-primary)">{bed.tenantName ?? 'N/A'}</span>
      ),
  },
  {
    header: 'Status',
    accessor: () => <StatusBadge variant="success" label="Occupied" />,
    className: 'text-right w-[100px]',
  },
];

interface RoomComplaintItem {
  _id: string;
  title: string;
  category?: string;
  priority?: string;
  status: string;
  createdAt?: string;
}

const ROOM_KEY = (id: string) => ['rooms', id] as const;
const ROOM_COMPLAINTS_KEY = (id: string) => ['rooms', id, 'complaints'] as const;

export default function RoomDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const id = params.id as string;
  const [assignBedTarget, setAssignBedTarget] = useState<BedAssignTarget | null>(null);

  const {
    data: room = null,
    isPending: isLoading,
    error: queryError,
  } = useApiQuery<RoomDetail>(ROOM_KEY(id), `rooms/${id}`, { enabled: Boolean(id) });
  const complaintsQuery = useApiQuery<RoomComplaintItem[]>(
    ROOM_COMPLAINTS_KEY(id),
    `complaints?roomId=${id}&limit=10`,
    { enabled: Boolean(id) },
  );
  const roomComplaints = Array.isArray(complaintsQuery.data) ? complaintsQuery.data : [];
  const queryErrorMessage = errorMessage(queryError);

  if (!isLoading && (queryErrorMessage || !room)) {
    return (
      <FormPage
        title="Room Details"
        description="View room information"
        backHref="/rooms"
        error={queryErrorMessage || 'Room not found'}
        maxWidth="4xl"
      />
    );
  }

  const totalBeds = room?.beds?.length ?? 0;
  const occupiedBeds = room?.beds?.filter((b) => b.isOccupied).length ?? 0;
  const availableBeds = totalBeds - occupiedBeds;
  const occupancyPct = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

  const floorDescription = room
    ? room.floor?._id || room.floor?.id
      ? `${room.floor.label ?? 'Floor'} · ${room.sharingType} Sharing`
      : `${room.floor?.label ?? 'No floor'} · ${room.sharingType} Sharing`
    : undefined;

  return (
    <FormPage
      title={room ? `Room ${room.roomNumber}` : 'Room Details'}
      description={floorDescription}
      backHref="/rooms"
      isLoading={isLoading}
      maxWidth="4xl"
      badge={
        room ? (
          <StatusBadge
            variant={statusToVariant(room.isActive ? 'active' : 'inactive')}
            label={room.isActive ? 'Active' : 'Inactive'}
          />
        ) : undefined
      }
      actions={
        room ? (
          <Button variant="outline" size="sm" onClick={() => router.push(`/rooms/${id}/edit`)}>
            <Pencil className="h-4 w-4" />
            Edit
          </Button>
        ) : undefined
      }
    >
      {room && (
        <div className="space-y-6">
          {room.floor && (room.floor._id || room.floor.id) && (
            <p className="text-sm font-medium text-(--color-text-muted)">
              Floor:{' '}
              <button
                type="button"
                className="font-semibold text-(--color-brand-600) hover:underline"
                onClick={() => router.push(`/floors/${room.floor!._id ?? room.floor!.id}`)}
              >
                {room.floor.label ?? 'Floor'}
              </button>
              {' · '}
              {room.sharingType} Sharing
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Monthly Rent"
              value={formatCurrency(room.monthlyRent)}
              icon={<Banknote className="h-4 w-4" />}
              variant="default"
            />
            <StatCard
              title="Total Beds"
              value={totalBeds.toString()}
              icon={<Bed className="h-4 w-4" />}
              variant="default"
            />
            <StatCard
              title="Available"
              value={availableBeds.toString()}
              icon={<Users className="h-4 w-4" />}
              variant={availableBeds > 0 ? 'success' : 'warning'}
            />
            <StatCard
              title="Occupancy"
              value={`${occupancyPct}%`}
              icon={<Home className="h-4 w-4" />}
              variant="brand"
            />
          </div>

          <DetailCard title="Bed Occupancy" icon={<Users />}>
            {room.beds && room.beds.length > 0 ? (
              <div className="flex flex-col items-center sm:flex-row sm:items-start sm:gap-8">
                <DonutChart
                  segments={[
                    {
                      value: occupiedBeds,
                      color: 'var(--color-brand-500)',
                      label: 'Occupied',
                    },
                    {
                      value: availableBeds,
                      color: 'var(--color-success-400)',
                      label: 'Available',
                    },
                  ]}
                  centerLabel={`${occupancyPct}%`}
                  sublabel="Occupied"
                  size={160}
                  thickness={28}
                />
                <div className="mt-4 sm:mt-0 sm:self-center">
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-(--color-brand-500)" />
                      <span className="font-semibold text-(--color-text-primary)">
                        {occupiedBeds} Occupied
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-(--color-success-500)" />
                      <span className="font-semibold text-(--color-text-primary)">
                        {availableBeds} Available
                      </span>
                    </div>
                    <div className="text-2xs pt-2 font-bold tracking-wider text-(--color-text-muted) uppercase">
                      {totalBeds} Total Beds
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm font-semibold text-(--color-text-muted)">
                No bed data available
              </p>
            )}
          </DetailCard>

          {room.beds && room.beds.filter((b) => b.isOccupied).length > 0 && (
            <DetailCard title="Current Tenants" icon={<User />}>
              <DataTable
                columns={occupiedBedColumns}
                data={room.beds.filter((b) => b.isOccupied)}
                keyExtractor={(bed) => bed.bedId}
              />
            </DetailCard>
          )}

          <DetailCard title="Bed Allocations" icon={<Bed />}>
            {room.beds && room.beds.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {room.beds.map((bed) => (
                  <div
                    key={bed.bedId}
                    className={`rounded-(--radius-lg) border p-4 transition-all duration-(--transition-duration) ${
                      bed.isOccupied
                        ? 'border-(--border-color) bg-(--color-field-bg) shadow-(--shadow-sm)'
                        : 'border-(--color-success-200) bg-(--color-success-50) shadow-(--shadow-sm)'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-bold text-(--color-text-primary)">
                        {bed.bedId}
                      </span>
                      <StatusBadge
                        variant={bed.isOccupied ? 'warning' : 'success'}
                        label={bed.isOccupied ? 'Occupied' : 'Available'}
                      />
                    </div>
                    {bed.isOccupied ? (
                      bed.tenantId ? (
                        <Link
                          href={`/tenants/${bed.tenantId}`}
                          className="block truncate text-xs font-semibold text-(--color-brand-600) underline-offset-2 hover:underline"
                        >
                          {bed.tenantName ?? 'View tenant'}
                        </Link>
                      ) : (
                        <p className="truncate text-xs font-semibold text-(--color-text-secondary)">
                          {bed.tenantName ?? 'Occupied'}
                        </p>
                      )
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setAssignBedTarget({
                              roomId: room._id,
                              roomNumber: room.roomNumber,
                              bedId: bed.bedId,
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-bold text-(--color-brand-600) underline-offset-2 hover:underline"
                        >
                          <UserPlus className="h-3 w-3" />
                          Assign Existing
                        </button>
                        <span className="text-(--color-text-muted)">&middot;</span>
                        <Link
                          href={`/tenants/new?roomId=${room._id}&bedId=${bed.bedId}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-(--color-success-700) underline-offset-2 hover:underline"
                        >
                          <Plus className="h-3 w-3" />
                          New Intake
                        </Link>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm font-semibold text-(--color-text-muted)">
                No bed information available
              </p>
            )}
          </DetailCard>

          {room.floor && (
            <DetailCard title="Floor Details" icon={<Building />}>
              <DetailList>
                <DetailRow
                  label="Label"
                  value={
                    room.floor._id || room.floor.id ? (
                      <Link
                        href={`/floors/${room.floor._id ?? room.floor.id}`}
                        className="inline-flex items-center gap-1 font-semibold text-(--color-brand-600) underline-offset-2 hover:underline"
                      >
                        {room.floor.label}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      room.floor.label
                    )
                  }
                />
                {room.floor.floorNumber != null && (
                  <DetailRow label="Floor #" value={room.floor.floorNumber} />
                )}
              </DetailList>
            </DetailCard>
          )}

          <DetailCard
            title="Room Complaints"
            icon={<AlertTriangle />}
            action={
              <Link
                href={`/complaints/new?roomId=${id}`}
                className="inline-flex items-center gap-1 rounded-(--radius-md) border border-(--border-color) bg-(--color-card-bg) px-3 py-1.5 text-xs font-semibold text-(--color-text-primary) transition-colors hover:bg-(--color-field-bg)"
              >
                <Plus className="h-3.5 w-3.5" />
                Report Issue
              </Link>
            }
          >
            {complaintsQuery.isPending ? (
              <div className="flex items-center gap-2 py-3 text-sm text-(--color-text-muted)">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading room complaints...
              </div>
            ) : complaintsQuery.isError ? (
              <div className="rounded-(--radius-lg) border border-(--color-danger-300) bg-(--color-danger-50) p-3 text-sm font-semibold text-(--color-danger-700)">
                {errorMessage(complaintsQuery.error) || 'Failed to load room complaints'}
              </div>
            ) : roomComplaints.length === 0 ? (
              <div className="space-y-2">
                <p className="text-sm text-(--color-text-muted)">
                  No complaints reported for this room.
                </p>
                <Link
                  href={`/complaints/new?roomId=${id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-(--color-brand-600) underline-offset-2 hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Report Issue
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {roomComplaints.map((complaint) => (
                  <Link
                    key={complaint._id}
                    href={`/complaints/${complaint._id}`}
                    className="group flex w-full items-center justify-between gap-3 rounded-(--radius-md) border border-(--border-color) px-3.5 py-2.5 text-sm transition-colors hover:border-(--border-color-hover) hover:bg-(--color-field-bg)"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-(--color-text-primary) group-hover:text-(--color-brand-600)">
                        {complaint.title}
                      </p>
                      {(complaint.category || complaint.priority) && (
                        <p className="text-xs text-(--color-text-muted) capitalize">
                          {[complaint.category?.replace(/_/g, ' '), complaint.priority]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusBadge
                        variant={statusToVariant(complaint.status)}
                        label={complaint.status.replace(/_/g, ' ')}
                      />
                      <ExternalLink className="h-3.5 w-3.5 text-(--color-text-muted) transition-colors group-hover:text-(--color-brand-600)" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </DetailCard>

          {/* In-room appliance and amenity status */}
          {room.roomAmenities && room.roomAmenities.length > 0 && (
            <DetailCard title="In-Room Amenities & Appliance Health" icon={<CheckCircle2 />}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {room.roomAmenities.map((amenity) => {
                  const statusVariant =
                    amenity.status === 'operational'
                      ? 'success'
                      : amenity.status === 'degraded'
                        ? 'warning'
                        : 'danger';
                  return (
                    <div
                      key={amenity.amenityKey}
                      className="flex items-center justify-between rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-3 shadow-(--shadow-sm)"
                    >
                      <span className="text-xs font-semibold text-(--color-text-primary) capitalize">
                        {amenity.amenityKey.replace(/_/g, ' ')}
                      </span>
                      <StatusBadge
                        variant={statusVariant}
                        label={amenity.status.charAt(0).toUpperCase() + amenity.status.slice(1)}
                      />
                    </div>
                  );
                })}
              </div>
            </DetailCard>
          )}

          {/* Floor-scoped service health with report-issue wiring (replaces the
              abstract amenity stacked bar; per-room amenity states remain in
              the room edit form). */}
          {room.floor?._id && (
            <DetailCard title="Floor Service Health" icon={<CheckCircle2 />}>
              <FloorServiceGrid
                floorId={room.floor._id}
                floorLabel={room.floor.label}
                onReportIssue={(serviceType) => {
                  router.push(
                    `/complaints/new?category=${encodeURIComponent(serviceType)}&roomId=${encodeURIComponent(room._id)}`,
                  );
                }}
              />
            </DetailCard>
          )}

          {room.description && (
            <DetailCard title="Notes" icon={<FileText />} variant="warning">
              <p className="text-sm font-medium text-(--color-text-secondary)">
                {room.description}
              </p>
            </DetailCard>
          )}

          {room.photos && room.photos.length > 0 && (
            <DetailCard title="Photos" icon={<ImageIcon />}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {room.photos.map((photo, index) => (
                  <a
                    key={index}
                    href={photo}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block aspect-square overflow-hidden rounded-(--radius-lg) border border-(--border-color) shadow-(--shadow-sm) transition-all duration-(--transition-duration)"
                  >
                    <Image
                      src={photo}
                      alt={`Room ${room.roomNumber} photo ${index + 1}`}
                      width={600}
                      height={600}
                      unoptimized
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        const t = e.currentTarget;
                        t.style.display = 'none';
                        if (t.parentElement) {
                          t.parentElement.classList.add(
                            'flex',
                            'items-center',
                            'justify-center',
                            'bg-(--color-field-bg)',
                          );
                          t.parentElement.innerHTML =
                            '<svg class="h-8 w-8 text-(--color-text-muted)" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>';
                        }
                      }}
                    />
                  </a>
                ))}
              </div>
            </DetailCard>
          )}
        </div>
      )}

      <QuickBedAssignModal
        target={assignBedTarget}
        onClose={() => setAssignBedTarget(null)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ROOM_KEY(id) });
        }}
      />
    </FormPage>
  );
}

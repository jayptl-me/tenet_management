'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Package,
  Boxes,
  MapPin,
  Calendar,
  Wrench,
  FileText,
  Pencil,
  Trash2,
  CalendarClock,
  History,
  Activity,
  AlertTriangle,
  ExternalLink,
  Loader2,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiQuery } from '@/hooks/useApiQuery';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { StatCard } from '@/components/ui/StatCard';
import { FormPage } from '@/components/ui/FormPage';
import { DetailCard, DetailList, DetailRow } from '@/components/ui/DetailCard';
import {
  AssetCategoryIcon,
  AssetServiceTimeline,
  AssetStockMeter,
  assetCategoryLabel,
  formatShortDate,
  isLowStock,
} from '@/components/ui/AssetVisuals';

interface AssetDetail {
  _id: string;
  name: string;
  category: string;
  location?: string;
  floorId?: { _id?: string; label?: string; floorNumber?: number } | string | null;
  roomId?: { _id?: string; roomNumber?: string } | string | null;
  status: string;
  quantity: number;
  lowStockThreshold?: number;
  purchasedDate?: string;
  lastServicedDate?: string;
  nextServiceDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function serviceHealth(
  status: string,
  nextServiceDate?: string,
): { label: string; variant: 'success' | 'warning' | 'danger' | 'default' } {
  if (status === 'retired') return { label: 'Closed', variant: 'default' };
  if (!nextServiceDate) return { label: 'Unscheduled', variant: 'default' };
  if (new Date(nextServiceDate).getTime() < Date.now())
    return { label: 'Overdue', variant: 'danger' };
  return { label: formatShortDate(nextServiceDate), variant: 'success' };
}

interface RoomComplaintItem {
  _id: string;
  title: string;
  category?: string;
  priority?: string;
  status: string;
  createdAt?: string;
}

const ASSET_KEY = (id: string | undefined) => ['assets', id] as const;
const ASSET_ROOM_COMPLAINTS_KEY = (roomId: string | undefined) =>
  ['assets', 'room-complaints', roomId] as const;

export default function AssetDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [retireModalOpen, setRetireModalOpen] = useState(false);
  const [isRetiring, setIsRetiring] = useState(false);

  const {
    data: asset = null,
    isPending: isLoading,
    error: queryError,
  } = useApiQuery<AssetDetail>(ASSET_KEY(id), `assets/${id}`, { enabled: Boolean(id) });
  const roomId = asset?.roomId && typeof asset.roomId === 'object' ? asset.roomId._id : undefined;
  const roomComplaintsQuery = useApiQuery<RoomComplaintItem[]>(
    ASSET_ROOM_COMPLAINTS_KEY(roomId),
    `complaints?roomId=${roomId}&limit=5`,
    { enabled: Boolean(roomId) },
  );
  const roomComplaints = Array.isArray(roomComplaintsQuery.data) ? roomComplaintsQuery.data : [];
  const queryErrorMessage = errorMessage(queryError);

  const handleRetire = async () => {
    if (!asset) return;
    setIsRetiring(true);
    try {
      await api.delete(`assets/${asset._id}`).json();
      toast.success('Asset retired');
      router.push('/assets');
    } catch (err) {
      toast.error((await parseApiError(err)).message);
    } finally {
      setIsRetiring(false);
      setRetireModalOpen(false);
    }
  };

  if (!isLoading && (queryErrorMessage || !asset)) {
    return (
      <FormPage
        title="Asset Details"
        description="View asset information"
        backHref="/assets"
        error={queryErrorMessage || 'Asset not found'}
        maxWidth="4xl"
      />
    );
  }

  const health = asset ? serviceHealth(asset.status, asset.nextServiceDate) : null;
  const low = asset ? isLowStock(asset.quantity, asset.lowStockThreshold) : false;

  return (
    <FormPage
      title={asset?.name ?? 'Asset Details'}
      description={
        asset
          ? `${assetCategoryLabel(asset.category)} · ${asset.location ?? 'No location'}`
          : 'Asset details'
      }
      backHref="/assets"
      isLoading={isLoading}
      maxWidth="4xl"
      badge={
        asset ? (
          <StatusBadge
            variant={statusToVariant(asset.status)}
            label={asset.status.replace(/_/g, ' ')}
          />
        ) : undefined
      }
      actions={
        asset ? (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push(`/assets/${asset._id}/edit`)}
            >
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
            {asset.status !== 'retired' && (
              <Button variant="danger" size="sm" onClick={() => setRetireModalOpen(true)}>
                <Trash2 className="h-4 w-4" />
                Retire
              </Button>
            )}
          </div>
        ) : undefined
      }
    >
      {asset && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Quantity on hand"
              value={asset.quantity}
              icon={<Boxes className="h-4 w-4" />}
              variant={low ? 'warning' : 'default'}
              trend={
                low
                  ? {
                      value: 'Low',
                      direction: 'down',
                      label: `threshold ${asset.lowStockThreshold ?? 0}`,
                    }
                  : undefined
              }
            />
            <StatCard
              title="Category"
              value={assetCategoryLabel(asset.category)}
              icon={<AssetCategoryIcon category={asset.category} className="h-4 w-4" />}
              variant="default"
            />
            <StatCard
              title="Next service"
              value={health?.label ?? '—'}
              icon={<CalendarClock className="h-4 w-4" />}
              variant={health?.variant ?? 'default'}
            />
            <StatCard
              title="Placement"
              value={
                (asset.roomId && typeof asset.roomId === 'object' && asset.roomId.roomNumber
                  ? `Room ${asset.roomId.roomNumber}`
                  : null) ??
                (asset.floorId && typeof asset.floorId === 'object'
                  ? (asset.floorId.label ??
                    (asset.floorId.floorNumber != null
                      ? `Floor ${asset.floorId.floorNumber}`
                      : null))
                  : null) ??
                (asset.location ? asset.location.slice(0, 18) : null) ??
                'Unassigned'
              }
              icon={<MapPin className="h-4 w-4" />}
              variant="default"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <DetailCard title="Identification" icon={<Package />}>
              <DetailList>
                <DetailRow label="Name" value={asset.name} />
                <DetailRow
                  label="Category"
                  value={
                    <span className="inline-flex items-center gap-1.5">
                      <AssetCategoryIcon
                        category={asset.category}
                        className="h-3.5 w-3.5 text-(--color-text-muted)"
                      />
                      {assetCategoryLabel(asset.category)}
                    </span>
                  }
                />
                <DetailRow
                  label="Location"
                  value={
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-(--color-text-muted)" />
                      {asset.location ?? '—'}
                    </span>
                  }
                />
                {asset.floorId != null && typeof asset.floorId === 'object' && (
                  <DetailRow
                    label="Floor"
                    value={
                      asset.floorId._id ? (
                        <Link
                          href={`/floors/${asset.floorId._id}`}
                          className="inline-flex items-center gap-1 font-bold text-(--color-brand-600) underline-offset-2 hover:underline"
                        >
                          {asset.floorId.label ??
                            (asset.floorId.floorNumber != null
                              ? `Floor ${asset.floorId.floorNumber}`
                              : 'Floor')}
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      ) : (
                        (asset.floorId.label ??
                        (asset.floorId.floorNumber != null
                          ? `Floor ${asset.floorId.floorNumber}`
                          : '—'))
                      )
                    }
                  />
                )}
                {asset.roomId != null && typeof asset.roomId === 'object' && (
                  <DetailRow
                    label="Room"
                    value={
                      <button
                        type="button"
                        onClick={() =>
                          asset.roomId &&
                          typeof asset.roomId === 'object' &&
                          asset.roomId._id &&
                          router.push(`/rooms/${asset.roomId._id}`)
                        }
                        className="font-bold text-(--color-brand-600) underline-offset-2 hover:underline"
                      >
                        {asset.roomId.roomNumber ?? 'Room'}
                      </button>
                    }
                  />
                )}
              </DetailList>
            </DetailCard>

            <DetailCard title="Inventory" icon={<Boxes />}>
              <DetailList>
                <DetailRow
                  label="Status"
                  value={
                    <StatusBadge
                      variant={statusToVariant(asset.status)}
                      label={asset.status.replace(/_/g, ' ')}
                    />
                  }
                />
                <DetailRow
                  label="Quantity"
                  value={
                    <span className="inline-flex items-center gap-2">
                      <span className="tabular-nums">{asset.quantity}</span>
                      {low && (
                        <span className="inline-flex items-center rounded-full bg-(--color-warning-100) px-2 py-0.5 text-xs font-semibold text-(--color-warning-800)">
                          Low Stock
                        </span>
                      )}
                    </span>
                  }
                />
                {asset.lowStockThreshold != null && (
                  <DetailRow label="Low Stock Threshold" value={asset.lowStockThreshold} />
                )}
              </DetailList>
              <AssetStockMeter
                quantity={asset.quantity}
                threshold={asset.lowStockThreshold}
                className="mt-3"
              />
            </DetailCard>
          </div>

          <DetailCard title="Dates & Service" icon={<Wrench />}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-3">
                <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                  Purchase Date
                </p>
                <p className="text-13 mt-0.5 flex items-center gap-1 font-semibold text-(--color-text-primary)">
                  <Calendar className="h-3.5 w-3.5 text-(--color-text-muted)" />
                  {formatShortDate(asset.purchasedDate)}
                </p>
              </div>
              <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-3">
                <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                  Last Service
                </p>
                <p className="text-13 mt-0.5 flex items-center gap-1 font-semibold text-(--color-text-primary)">
                  <Wrench className="h-3.5 w-3.5 text-(--color-text-muted)" />
                  {formatShortDate(asset.lastServicedDate)}
                </p>
              </div>
              <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-3">
                <div className="flex items-center justify-between">
                  <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                    Next Service
                  </p>
                  {health?.variant === 'danger' && (
                    <span className="text-3xs inline-flex items-center rounded-full bg-(--color-danger-100) px-1.5 py-0.5 font-semibold text-(--color-danger-700)">
                      Overdue
                    </span>
                  )}
                </div>
                <p className="text-13 mt-0.5 flex items-center gap-1 font-semibold text-(--color-text-primary)">
                  <Wrench className="h-3.5 w-3.5 text-(--color-text-muted)" />
                  {formatShortDate(asset.nextServiceDate)}
                </p>
                {asset.status !== 'retired' && (
                  <button
                    type="button"
                    onClick={() => router.push(`/assets/${asset._id}/edit`)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-(--color-brand-600) underline-offset-2 hover:underline"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    Reschedule service
                  </button>
                )}
              </div>
            </div>
            <AssetServiceTimeline
              purchasedDate={asset.purchasedDate}
              lastServicedDate={asset.lastServicedDate}
              nextServiceDate={asset.nextServiceDate}
              status={asset.status}
              className="mt-5"
            />
          </DetailCard>

          {roomId && (
            <DetailCard
              title="Related Room Complaints"
              icon={<AlertTriangle />}
              action={
                <Link
                  href={`/complaints/new?roomId=${roomId}`}
                  className="inline-flex items-center gap-1 rounded-(--radius-md) border border-(--border-color) bg-(--color-card-bg) px-3 py-1.5 text-xs font-semibold text-(--color-text-primary) transition-colors hover:bg-(--color-field-bg)"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Report Issue
                </Link>
              }
            >
              {roomComplaintsQuery.isPending ? (
                <div className="flex items-center gap-2 py-3 text-sm text-(--color-text-muted)">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading related room complaints...
                </div>
              ) : roomComplaintsQuery.isError ? (
                <div className="rounded-(--radius-lg) border border-(--color-danger-300) bg-(--color-danger-50) p-3 text-sm font-semibold text-(--color-danger-700)">
                  {errorMessage(roomComplaintsQuery.error) || 'Failed to load room complaints'}
                </div>
              ) : roomComplaints.length === 0 ? (
                <p className="text-sm text-(--color-text-muted)">
                  No complaints reported for this room.
                </p>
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
          )}

          {asset.notes && (
            <DetailCard title="Notes" icon={<FileText />}>
              <p className="text-sm leading-relaxed text-(--color-text-secondary)">{asset.notes}</p>
            </DetailCard>
          )}

          <DetailCard title="Record history" icon={<History />}>
            <DetailList>
              <DetailRow label="Created" value={formatDateTime(asset.createdAt)} />
              <DetailRow label="Last updated" value={formatDateTime(asset.updatedAt)} />
              <DetailRow
                label="Lifecycle"
                value={
                  <span className="inline-flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5 text-(--color-text-muted)" />
                    {asset.status === 'retired' ? 'Retired (terminal)' : 'Active record'}
                  </span>
                }
              />
            </DetailList>
          </DetailCard>

          <ConfirmModal
            open={retireModalOpen}
            title="Retire asset"
            message={`Retire "${asset.name}"? The asset will be marked as retired (not permanently deleted).`}
            loading={isRetiring}
            onConfirm={handleRetire}
            onCancel={() => setRetireModalOpen(false)}
          />
        </div>
      )}
    </FormPage>
  );
}

'use client';

import Link from 'next/link';
import type { FieldErrors, UseFormRegister, UseFormSetValue } from 'react-hook-form';
import {
  Building2,
  Layers,
  Home,
  DoorOpen,
  AlertTriangle,
  Hash,
  ArrowRight,
} from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { FormSection, FormGrid } from '@/components/ui/FormSection';
import { AmenityCountStepper } from '@/components/ui/AmenityCountStepper';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { clsx } from 'clsx';
import {
  FLOOR_PRESETS,
  amenityIcon,
  type ComputedFloorStats,
  type ExistingFloor,
  type PerFloorAmenity,
} from './types';

interface FloorFormFieldsProps {
  floorId: string;
  register: UseFormRegister<Record<string, unknown>>;
  setValue: UseFormSetValue<Record<string, unknown>>;
  errors: FieldErrors<Record<string, unknown>>;
  watchedValues: Record<string, unknown>;
  watchedLabel: string;
  watchedFloorNumber: number;
  collidingFloor: ExistingFloor | undefined;
  totalRooms: number;
  stats: ComputedFloorStats;
  perFloorAmenities: PerFloorAmenity[];
  machineCount: number;
}

export function FloorFormFields({
  floorId,
  register,
  setValue,
  errors,
  watchedValues,
  watchedLabel,
  watchedFloorNumber,
  collidingFloor,
  totalRooms,
  stats,
  perFloorAmenities,
  machineCount,
}: FloorFormFieldsProps) {
  const err = errors as Record<string, { message?: string }>;

  return (
    <div className="space-y-6">
      <FormSection
        title="Floor details"
        icon={<Building2 />}
        description="Physical labeling, level number, and auto-synced capacity"
      >
        <div className="space-y-1.5 pb-1">
          <span className="text-2xs font-semibold tracking-wide text-(--color-text-muted) uppercase">
            Quick Label Presets
          </span>
          <div className="flex flex-wrap gap-1.5">
            {FLOOR_PRESETS.map((preset) => {
              const isActive = watchedLabel === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setValue('label', preset, { shouldValidate: true, shouldDirty: true })
                  }
                  className={clsx(
                    'text-2xs rounded-full border px-2.5 py-1 font-semibold transition-all duration-150',
                    isActive
                      ? 'border-(--badge-info-border) bg-(--badge-info-bg) text-(--badge-info-text) shadow-(--shadow-xs)'
                      : 'border-(--border-color) bg-(--color-field-bg) text-(--color-text-secondary) hover:border-(--border-color-hover) hover:text-(--color-text-primary)',
                  )}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        <FormGrid cols={2}>
          <Input
            label="Floor Label"
            placeholder="e.g. First Floor"
            leftIcon={<Building2 className="h-4 w-4" />}
            error={err.label?.message}
            {...register('label')}
          />
          <div className="space-y-1">
            <Input
              label="Floor Level"
              type="number"
              placeholder="e.g. 1"
              leftIcon={<Hash className="h-4 w-4" />}
              helperText="Level 0 is ground floor. Basements use negative numbers."
              error={err.floorNumber?.message}
              {...register('floorNumber')}
            />
            {collidingFloor && (
              <p className="text-2xs flex items-center gap-1.5 rounded-(--radius-md) border border-(--badge-danger-border) bg-(--badge-danger-bg) px-2.5 py-1.5 font-semibold text-(--badge-danger-text)">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Floor number {watchedFloorNumber} is already used by &quot;
                {collidingFloor.label}&quot;.
              </p>
            )}
          </div>
        </FormGrid>

        <div className="mt-4 flex flex-col justify-between gap-3 rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-3.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-(--radius-md) bg-(--color-brand-100) text-(--color-brand-700)">
              <DoorOpen className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-(--color-text-primary)">
                  Active Capacity: {totalRooms} Room{totalRooms !== 1 ? 's' : ''} ({stats.bedsCount}{' '}
                  Total Beds)
                </span>
                <StatusBadge variant="info" label="Auto-Synced" />
              </div>
              <p className="text-2xs text-(--color-text-muted)">
                Room count and capacity are calculated automatically from active rooms assigned to
                this floor.
              </p>
            </div>
          </div>
          <Link
            href={`/rooms?floorId=${floorId}`}
            className="inline-flex shrink-0 items-center gap-1 self-start text-xs font-medium text-(--color-brand-600) hover:text-(--color-brand-700) hover:underline sm:self-center"
          >
            Manage Rooms <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </FormSection>

      {perFloorAmenities.length > 0 && (
        <FormSection
          title="Per-floor amenity counts"
          icon={<Layers />}
          description="Hardware units assigned and maintained specifically for this floor"
          divided
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {perFloorAmenities.map((a) => {
              const value = Number(watchedValues[a.key]) || 0;
              return (
                <AmenityCountStepper
                  key={a.key}
                  label={a.label}
                  icon={amenityIcon(a.key)}
                  value={value}
                  min={0}
                  max={a.maxPerFloor ?? 10}
                  error={err[a.key]?.message}
                  onChange={(v) => setValue(a.key, v, { shouldValidate: true, shouldDirty: true })}
                />
              );
            })}
          </div>
        </FormSection>
      )}

      <FormSection
        title="Architectural and Safety Advisory"
        icon={<Home />}
        description="Structural consequences of updating or renumbering this level"
        divided
      >
        <div className="text-12 space-y-2 rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-3.5 leading-relaxed font-medium text-(--color-text-secondary)">
          <p>
            <strong className="text-(--color-text-primary)">Level Numbering:</strong> Renumbering
            this floor updates its building elevation index across all {stats.activeRooms.length}{' '}
            room(s) and {machineCount} machine(s). Existing room numbers (e.g., Room 101) and active
            lease contracts remain unaltered.
          </p>
          <p>
            <strong className="text-(--color-text-primary)">Capacity Management:</strong> Room
            capacity on this floor is maintained dynamically. To create new rooms, use the &quot;Add
            Room to Floor&quot; button.
          </p>
          <p>
            <strong className="text-(--color-text-primary)">Deletion Rules:</strong> A floor cannot
            be deleted while it houses active rooms or washing machines.
          </p>
        </div>
      </FormSection>
    </div>
  );
}

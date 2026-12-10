'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Eye, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { useApiQuery } from '@/hooks/useApiQuery';
import { Button } from '@/components/ui/Button';
import { FormPage } from '@/components/ui/FormPage';
import { FormCard } from '@/components/ui/FormCard';
import { FormActions } from '@/components/ui/FormActions';
import type { IAppConfig } from '@pg/types';
import {
  type ComputedFloorStats,
  type ExistingFloor,
  type FloorDetail,
  type FloorStats,
  type MachineListing,
  type PerFloorAmenity,
  type RoomListing,
} from './_components/types';
import { FloorTelemetryStrip } from './_components/FloorTelemetryStrip';
import { FloorFormFields } from './_components/FloorFormFields';
import { FloorHealthSidebar } from './_components/FloorHealthSidebar';
import { FloorRoomsAndMachines } from './_components/FloorRoomsAndMachines';

function buildSchema(perFloorAmenities: PerFloorAmenity[]) {
  const amenityFields: Record<string, z.ZodNumber> = {};
  for (const a of perFloorAmenities) {
    amenityFields[a.key] = z.coerce
      .number()
      .int()
      .min(0, 'Must be >= 0')
      .max(a.maxPerFloor ?? 10, `Max ${a.maxPerFloor ?? 10}`);
  }
  return z.object({
    label: z.string().min(1, 'Label is required').max(50, 'Label cannot exceed 50 characters'),
    floorNumber: z.coerce.number().int().min(0, 'Floor number must be >= 0'),
    ...amenityFields,
  });
}

export default function EditFloorPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const [submitError, setSubmitError] = useState('');

  const {
    data: floor = null,
    isLoading: floorLoading,
    error: floorError,
  } = useApiQuery<FloorDetail>(['floors', id], `floors/${id}`, {
    enabled: Boolean(id),
  });

  const { data: appConfig, isLoading: configLoading } = useApiQuery<IAppConfig>(
    ['app-config'],
    'app-config',
  );

  const { data: rawFloors = [] } = useApiQuery<Array<ExistingFloor & { _id?: string }>>(
    ['floors'],
    'floors',
  );

  const { data: roomsRes } = useApiQuery<{
    floor: FloorDetail;
    rooms: RoomListing[];
    stats: FloorStats;
  }>(['floors', id, 'rooms'], `floors/${id}/rooms`, {
    enabled: Boolean(id),
  });

  const { data: machines = [] } = useApiQuery<MachineListing[]>(
    ['washing-machines', 'floor', id],
    `washing-machines?floorId=${id}`,
    { enabled: Boolean(id) },
  );

  const isLoading = floorLoading || configLoading;
  const totalRooms = floor?.totalRooms ?? 0;

  const perFloorAmenities = useMemo<PerFloorAmenity[]>(
    () =>
      (appConfig?.amenityDefinitions ?? [])
        .filter((d) => d.isPerFloor)
        .map((d) => ({ key: d.key, label: d.label, maxPerFloor: d.maxPerFloor, icon: d.icon })),
    [appConfig],
  );

  const existingFloors = useMemo<ExistingFloor[]>(
    () =>
      rawFloors.map((f) => ({
        id: String(f.id ?? f._id ?? ''),
        floorNumber: f.floorNumber,
        label: f.label,
        totalRooms: f.totalRooms,
      })),
    [rawFloors],
  );

  const rooms = useMemo(() => roomsRes?.rooms ?? [], [roomsRes]);
  const floorStats = roomsRes?.stats ?? null;
  const schema = buildSchema(perFloorAmenities);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
  });

  const watchedValues = useWatch({ control });

  const hydratedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!floor || configLoading) return;
    const key = `${id}:${perFloorAmenities.length}`;
    if (hydratedRef.current === key) return;
    hydratedRef.current = key;

    const defaults: Record<string, number | string> = {
      label: floor.label ?? '',
      floorNumber: floor.floorNumber ?? 0,
    };

    const amenityCounts = floor.amenityCounts ?? [];
    for (const a of perFloorAmenities) {
      const existing = amenityCounts.find((ac) => ac.amenityKey === a.key);
      defaults[a.key] = existing?.count ?? 0;
    }

    reset(defaults);
  }, [id, floor, configLoading, perFloorAmenities, reset]);

  const watchedLabel = (watchedValues.label as string) ?? '';
  const watchedFloorNumber = Number(watchedValues.floorNumber) || 0;

  const collidingFloor = useMemo(
    () =>
      existingFloors.find(
        (f) => f.floorNumber === watchedFloorNumber && String(f.id) !== String(id),
      ),
    [existingFloors, watchedFloorNumber, id],
  );

  const previewFloors = useMemo(
    () =>
      existingFloors.map((f) => ({
        id: f.id,
        floorNumber: f.floorNumber,
        label: f.label,
        totalRooms: f.totalRooms,
      })),
    [existingFloors],
  );

  const stats = useMemo<ComputedFloorStats>(() => {
    const s: FloorStats = floorStats ?? {
      activeRooms: 0,
      inactiveRooms: 0,
      totalBeds: 0,
      occupiedBeds: 0,
      vacantBeds: 0,
      occupancyPct: 0,
      potentialRent: 0,
    };
    const activeRooms = rooms.filter((r) => r.isActive !== false);
    return {
      ...s,
      activeRooms,
      bedsCount: s.totalBeds,
      occupiedBedsDisplay: s.occupiedBeds,
    };
  }, [rooms, floorStats]);

  const onSubmit = async (data: Record<string, unknown>) => {
    if (collidingFloor) {
      setSubmitError(
        `Floor number ${watchedFloorNumber} is already used by "${collidingFloor.label}". Please choose an unused floor number.`,
      );
      return;
    }

    setSubmitError('');
    try {
      const amenityCounts = perFloorAmenities.map((a) => ({
        amenityKey: a.key,
        count: Number(data[a.key]) || 0,
      }));

      await api
        .put(`floors/${id}`, {
          json: {
            label: data.label,
            floorNumber: Number(data.floorNumber),
            amenityCounts,
          },
        })
        .json();
      router.push('/floors');
    } catch (err) {
      setSubmitError((await parseApiError(err)).message);
    }
  };

  return (
    <FormPage
      title={`Edit ${floor?.label ?? 'Floor'}`}
      description={
        floor
          ? `Configure structural details, floor numbering, and amenities for Floor #${floor.floorNumber}`
          : 'Update floor details'
      }
      backHref="/floors"
      error={submitError || (floorError instanceof Error ? floorError.message : '')}
      isLoading={isLoading}
      maxWidth="5xl"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => router.push(`/floors/${id}`)}>
            <Eye className="h-4 w-4" />
            View Details
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => router.push(`/rooms/new?floorId=${id}`)}>
            <Plus className="h-4 w-4" />
            Add Room
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => router.push('/services')}>
            <Wrench className="h-4 w-4" />
            Floor Services
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <FloorTelemetryStrip stats={stats} totalRooms={totalRooms} />

        <FormCard
          onSubmit={handleSubmit(onSubmit)}
          footer={
            <FormActions
              loading={isSubmitting}
              cancelHref="/floors"
              submitLabel="Save Changes"
              disabled={Boolean(collidingFloor)}
              divided={false}
            />
          }
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
            <FloorFormFields
              floorId={id}
              register={register}
              setValue={setValue}
              errors={errors}
              watchedValues={watchedValues as Record<string, unknown>}
              watchedLabel={watchedLabel}
              watchedFloorNumber={watchedFloorNumber}
              collidingFloor={collidingFloor}
              totalRooms={totalRooms}
              stats={stats}
              perFloorAmenities={perFloorAmenities}
              machineCount={machines.length}
            />
            <FloorHealthSidebar
              previewFloors={previewFloors}
              watchedFloorNumber={watchedFloorNumber}
              watchedLabel={watchedLabel}
              totalRooms={totalRooms}
              currentId={id}
              collidingFloor={collidingFloor}
              stats={stats}
              machineCount={machines.length}
            />
          </div>
        </FormCard>

        <FloorRoomsAndMachines floorId={id} activeRooms={stats.activeRooms} machines={machines} />
      </div>
    </FormPage>
  );
}

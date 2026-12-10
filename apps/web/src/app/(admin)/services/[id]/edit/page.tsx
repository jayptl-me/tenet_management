'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { useApiQuery } from '@/hooks/useApiQuery';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { ResourceSelect } from '@/components/ui/ResourceSelect';
import { FormPage } from '@/components/ui/FormPage';
import { FormCard } from '@/components/ui/FormCard';
import { FormActions } from '@/components/ui/FormActions';
import { FormSection, FormGrid } from '@/components/ui/FormSection';
import { floorLabel } from '@/lib/resource-select-presets';

const schema = z.object({
  serviceType: z.string().min(1, 'Service type is required'),
  status: z.enum(['operational', 'degraded', 'down']),
  note: z.string().max(500, 'Note cannot exceed 500 characters').optional(),
});

type FormData = z.infer<typeof schema>;

const FALLBACK_SERVICE_TYPES = [
  { value: 'wifi', label: 'WiFi' },
  { value: 'water_supply', label: 'Water supply' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'geyser', label: 'Geyser' },
  { value: 'washing_machine', label: 'Washing machine' },
  { value: 'fridge', label: 'Fridge' },
];

const serviceStatusOptions = [
  { value: 'operational', label: 'Operational' },
  { value: 'degraded', label: 'Degraded' },
  { value: 'down', label: 'Down' },
];

interface ServiceLoadShape {
  floorId?: string | { _id?: string };
  floor?: { _id?: string };
  serviceType?: string;
  status?: string;
  note?: string;
}

export default function EditServicePage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;
  const [submitError, setSubmitError] = useState('');

  type AmenityDef = { key: string; label: string; isPerFloor?: boolean };

  const {
    data: serviceData,
    isLoading: serviceLoading,
    error: serviceError,
  } = useApiQuery<ServiceLoadShape>(['services', id], `services/${id}`, {
    enabled: Boolean(id),
  });

  const { data: appConfig, isLoading: configLoading } = useApiQuery<{
    amenityDefinitions?: AmenityDef[];
  }>(['app-config'], 'app-config');

  const isLoading = serviceLoading || configLoading;

  const floorView = useMemo(() => {
    if (!serviceData) return '';
    const rawFloor = serviceData.floorId ?? serviceData.floor;
    return typeof rawFloor === 'object' && rawFloor
      ? String(rawFloor._id ?? '')
      : String(rawFloor ?? '');
  }, [serviceData]);

  const serviceTypeOptions = useMemo(() => {
    const defs = (appConfig?.amenityDefinitions ?? []).filter(
      (a: AmenityDef) => a.isPerFloor === true,
    );
    if (defs.length === 0) return FALLBACK_SERVICE_TYPES;
    const opts = defs.map((a: AmenityDef) => ({ value: a.key, label: a.label }));
    if (
      serviceData?.serviceType &&
      !opts.some((o: { value: string }) => o.value === serviceData.serviceType)
    ) {
      opts.unshift({ value: serviceData.serviceType, label: serviceData.serviceType });
    }
    return opts;
  }, [appConfig, serviceData]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  useEffect(() => {
    if (!serviceData) return;
    reset({
      serviceType: serviceData.serviceType ?? '',
      status: (serviceData.status as FormData['status']) ?? 'operational',
      note: serviceData.note ?? '',
    });
  }, [serviceData, reset]);

  const onSubmit = async (data: FormData) => {
    setSubmitError('');
    try {
      // Full admin update path — status-only PUT rejects serviceType/floorId
      await api
        .put(`services/${id}/full`, {
          json: {
            serviceType: data.serviceType,
            status: data.status,
            note: data.note ?? '',
          },
        })
        .json();
      router.push('/services');
    } catch (err) {
      setSubmitError((await parseApiError(err)).message);
    }
  };

  return (
    <FormPage
      title="Edit Service Status"
      description="Update floor-level service status and notes"
      backHref="/services"
      error={submitError || (serviceError instanceof Error ? serviceError.message : '')}
      isLoading={isLoading}
    >
      <FormCard
        onSubmit={handleSubmit(onSubmit)}
        footer={
          <FormActions
            loading={isSubmitting}
            cancelHref="/services"
            submitLabel="Save Changes"
            divided={false}
          />
        }
      >
        <FormSection
          title="Service"
          description="Floor, service type, and current operational status"
        >
          <FormGrid>
            <ResourceSelect
              label="Floor"
              endpoint="floors"
              value={floorView}
              onChange={() => {}}
              placeholder="Select floor..."
              valueKey="_id"
              labelKey={floorLabel}
              dataPath="data"
              helperText="Floor assignment is immutable"
              disabled
            />
            <Controller
              name="serviceType"
              control={control}
              render={({ field }) => (
                <Select
                  label="Service type"
                  options={serviceTypeOptions}
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.serviceType?.message}
                />
              )}
            />
            <Controller
              name="status"
              control={control}
              render={({ field }) => (
                <Select
                  label="Status"
                  options={serviceStatusOptions}
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.status?.message}
                />
              )}
            />
          </FormGrid>
        </FormSection>

        <FormSection title="Notes" description="Optional context for staff" divided>
          <Textarea
            label="Note"
            rows={3}
            placeholder="Optional note..."
            error={errors.note?.message}
            {...register('note')}
          />
        </FormSection>
      </FormCard>
    </FormPage>
  );
}

'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  CalendarDays,
  UserRound,
  Phone,
  DoorOpen,
  Building2,
  BedDouble,
  Check,
  X,
  ExternalLink,
} from 'lucide-react';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { useApiQuery } from '@/hooks/useApiQuery';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { FormPage } from '@/components/ui/FormPage';
import { FormCard } from '@/components/ui/FormCard';
import { FormActions } from '@/components/ui/FormActions';
import { FormSection, FormGrid, FormFullWidth } from '@/components/ui/FormSection';
import { DetailCard, DetailList, DetailRow } from '@/components/ui/DetailCard';
import { LeaveAttendanceImpact } from '@/components/ui/LeaveAttendanceImpact';
import { surfaceNestedClass } from '@/lib/field-styles';
import { clsx } from 'clsx';

const reviewLeaveSchema = z.object({
  adminNotes: z.string().max(500, 'Admin notes must be 500 characters or fewer'),
});

type ReviewLeaveFormValues = z.infer<typeof reviewLeaveSchema>;

interface LeaveDetail {
  _id: string;
  fromDate: string;
  toDate: string;
  startDate?: string;
  endDate?: string;
  reason: string;
  status: string;
  adminNotes?: string;
  tenant?: {
    _id: string;
    bedId?: string | null;
    user?: { _id: string; name: string; phone: string };
    room?: { _id: string; roomNumber: string; floor?: { label?: string } | null };
  };
  approvedAt?: string;
  approvedByName?: string;
  createdAt: string;
}

function formatDate(d: string): string {
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return d;
  }
}

function daysBetween(from: string, to: string): number {
  const f = new Date(from);
  const t = new Date(to);
  return Math.max(1, Math.floor((t.getTime() - f.getTime()) / (1000 * 60 * 60 * 24)) + 1);
}

export default function EditLeavePage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [submitError, setSubmitError] = useState('');
  const [actionLoading, setActionLoading] = useState<'approve' | 'reject' | null>(null);

  const {
    data: leaveData = null,
    isLoading,
    error: fetchError,
  } = useApiQuery<LeaveDetail>(['leaves', id], `leaves/${id}`, {
    enabled: Boolean(id),
  });

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ReviewLeaveFormValues>({
    resolver: zodResolver(reviewLeaveSchema),
    defaultValues: { adminNotes: '' },
  });

  useEffect(() => {
    if (leaveData) {
      reset({ adminNotes: leaveData.adminNotes ?? '' });
    }
  }, [leaveData, reset]);

  const adminNotes = useWatch({ control, name: 'adminNotes' }) ?? '';

  const handleApprove = async () => {
    setActionLoading('approve');
    setSubmitError('');
    try {
      await api.put(`leaves/${id}/approve`, { json: {} }).json();
      router.push(`/leaves/${id}`);
    } catch (err) {
      setSubmitError((await parseApiError(err)).message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = handleSubmit(async (values) => {
    setActionLoading('reject');
    setSubmitError('');
    try {
      await api
        .put(`leaves/${id}/reject`, {
          json: { adminNotes: values.adminNotes.trim() || undefined },
        })
        .json();
      router.push(`/leaves/${id}`);
    } catch (err) {
      setSubmitError((await parseApiError(err)).message);
    } finally {
      setActionLoading(null);
    }
  });

  const tenant = leaveData?.tenant;
  const from = leaveData?.fromDate ?? '';
  const to = leaveData?.toDate ?? '';

  return (
    <FormPage
      title="Review Leave"
      description="Approve or reject this leave request"
      backHref={leaveData ? `/leaves/${leaveData._id}` : '/leaves'}
      error={submitError || (fetchError instanceof Error ? fetchError.message : '')}
      isLoading={isLoading}
      maxWidth="3xl"
    >
      {leaveData && (
        <div className="space-y-5">
          {tenant && (
            <DetailCard title="Applicant" icon={<UserRound />}>
              <DetailList>
                <DetailRow
                  label="Name"
                  value={
                    tenant._id ? (
                      <Link
                        href={`/tenants/${tenant._id}`}
                        className="inline-flex items-center gap-1 font-bold text-(--color-brand-600) underline-offset-2 hover:underline"
                      >
                        {tenant.user?.name ?? 'View tenant'}
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    ) : (
                      (tenant.user?.name ?? 'N/A')
                    )
                  }
                />
                <DetailRow
                  label="Phone"
                  value={
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-(--color-text-muted)" />
                      {tenant.user?.phone ?? 'N/A'}
                    </span>
                  }
                />
                <DetailRow
                  label="Room & Bed"
                  value={
                    <span className="inline-flex items-center gap-1.5">
                      <DoorOpen className="h-3.5 w-3.5 text-(--color-text-muted)" />
                      {tenant.room?.roomNumber ?? 'N/A'} · Bed {tenant.bedId ?? 'N/A'}
                    </span>
                  }
                />
                {tenant.room?.floor?.label && (
                  <DetailRow
                    label="Floor"
                    value={
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-(--color-text-muted)" />
                        {tenant.room.floor.label}
                      </span>
                    }
                  />
                )}
                {tenant.bedId && (
                  <DetailRow
                    label="Bed"
                    value={
                      <span className="inline-flex items-center gap-1.5">
                        <BedDouble className="h-3.5 w-3.5 text-(--color-text-muted)" />
                        {tenant.bedId}
                      </span>
                    }
                  />
                )}
              </DetailList>
            </DetailCard>
          )}

          <FormCard>
            <FormSection title="Leave details" description="Period, reason, and current status">
              <FormGrid cols={2}>
                <div className={clsx(surfaceNestedClass, 'p-4')}>
                  <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                    Period
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-sm font-bold text-(--color-text-primary)">
                    <CalendarDays className="h-4 w-4 text-(--color-text-muted)" />
                    {formatDate(from)} — {formatDate(to)}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-(--color-text-secondary)">
                    {daysBetween(from, to)} day{daysBetween(from, to) !== 1 ? 's' : ''} inclusive
                  </p>
                </div>

                <div className={clsx(surfaceNestedClass, 'p-4')}>
                  <p className="text-2xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
                    Status
                  </p>
                  <div className="mt-1.5">
                    <StatusBadge
                      variant={statusToVariant(leaveData.status)}
                      label={leaveData.status.replace(/_/g, ' ')}
                    />
                  </div>
                  {leaveData.approvedByName && (
                    <p className="mt-1 text-xs font-medium text-(--color-text-muted)">
                      by {leaveData.approvedByName}
                      {leaveData.approvedAt && ` on ${formatDate(leaveData.approvedAt)}`}
                    </p>
                  )}
                </div>
              </FormGrid>
              <div className={clsx(surfaceNestedClass, 'mt-4 p-4')}>
                <LeaveAttendanceImpact
                  tenantId={tenant?._id}
                  fromDate={from}
                  toDate={to}
                  status={leaveData.status}
                />
              </div>
            </FormSection>

            <FormSection title="Reason" divided>
              <div className={clsx(surfaceNestedClass, 'p-4')}>
                <p className="text-sm leading-relaxed text-(--color-text-primary)">
                  {leaveData.reason}
                </p>
              </div>
            </FormSection>

            {leaveData.status === 'pending' && (
              <FormSection
                title="Admin notes"
                description="Optional notes visible to the tenant"
                divided
              >
                <FormFullWidth>
                  <Textarea
                    label="Admin notes"
                    rows={3}
                    placeholder="Reason for rejection or any additional notes..."
                    {...register('adminNotes')}
                    error={errors.adminNotes?.message}
                    maxLength={500}
                  />
                  <p className="text-2xs mt-1 text-right text-(--color-text-muted)">
                    {adminNotes.length}/500
                  </p>
                </FormFullWidth>
              </FormSection>
            )}

            {leaveData.status === 'pending' && (
              <FormActions
                loading={false}
                cancelHref={`/leaves/${leaveData._id}`}
                submitLabel="Approve"
                hideSubmit
                divided
                leading={
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      type="button"
                      loading={actionLoading === 'reject'}
                      onClick={handleReject}
                    >
                      <X className="h-4 w-4 text-(--color-danger-600)" />
                      Reject
                    </Button>
                    <Button
                      variant="primary"
                      type="button"
                      loading={actionLoading === 'approve'}
                      onClick={handleApprove}
                    >
                      <Check className="h-4 w-4" />
                      Approve
                    </Button>
                  </div>
                }
              />
            )}

            {leaveData.status !== 'pending' && (
              <FormActions
                loading={false}
                cancelHref={`/leaves/${leaveData._id}`}
                submitLabel=""
                hideSubmit
                divided
              />
            )}

            {leaveData.adminNotes && (
              <FormSection title="Existing admin notes" divided>
                <div className={clsx(surfaceNestedClass, 'p-4')}>
                  <p className="text-sm leading-relaxed text-(--color-text-secondary)">
                    {leaveData.adminNotes}
                  </p>
                </div>
              </FormSection>
            )}
          </FormCard>
        </div>
      )}
    </FormPage>
  );
}

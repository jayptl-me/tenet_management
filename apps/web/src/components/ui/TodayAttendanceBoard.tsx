'use client';

import { getActiveRegionalProfile } from '@/lib/regional';
import { useEffect, useState } from 'react';
import { Users, CheckCircle, XCircle, Clock, ClipboardCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { StatCard } from '@/components/ui/StatCard';
import type { IAttendanceSummary, IAttendanceTodayResponse } from '@pg/types';

export interface TodayAttendanceBoardProps {
  selectedStatus?: string;
  onSelectStatus?: (status: string) => void;
  refreshKey?: number;
}

export function TodayAttendanceBoard({
  selectedStatus,
  onSelectStatus,
  refreshKey = 0,
}: TodayAttendanceBoardProps) {
  const [summary, setSummary] = useState<IAttendanceSummary | null>(null);
  const [date, setDate] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .get('attendance/today')
      .json<{ success: boolean; data: IAttendanceTodayResponse }>()
      .then((res) => {
        if (!cancelled) {
          setSummary(res.data.summary);
          setDate(res.data.date);
          setError(false);
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-22 animate-pulse rounded-[var(--radius-lg)] border border-(--border-color) bg-(--color-card-bg)"
          />
        ))}
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="rounded-[var(--radius-lg)] border-[length:var(--bw-default)] border-(--color-danger-300) bg-(--color-danger-50) px-4 py-3 text-sm text-(--color-danger-800)">
        Failed to load today&apos;s attendance summary.
      </div>
    );
  }

  const formattedDate = date
    ? new Date(date).toLocaleDateString(getActiveRegionalProfile().locale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <div className="space-y-3">
      {formattedDate && (
        <p className="text-13 font-semibold text-(--color-text-muted)">
          Today&apos;s attendance — {formattedDate}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard
          title="Active Tenants"
          value={summary.total}
          icon={<Users className="h-4 w-4" />}
          variant="brand"
          className={
            selectedStatus === '' ? 'border-(--color-brand-200) bg-(--color-brand-50)' : undefined
          }
          onClick={onSelectStatus ? () => onSelectStatus('') : undefined}
        />
        <StatCard
          title="Present"
          value={summary.present}
          icon={<CheckCircle className="h-4 w-4" />}
          variant="success"
          className={
            selectedStatus === 'present'
              ? 'border-(--color-brand-200) bg-(--color-brand-50)'
              : undefined
          }
          onClick={onSelectStatus ? () => onSelectStatus('present') : undefined}
        />
        <StatCard
          title="Absent"
          value={summary.absent}
          icon={<XCircle className="h-4 w-4" />}
          variant="danger"
          className={
            selectedStatus === 'absent'
              ? 'border-(--color-brand-200) bg-(--color-brand-50)'
              : undefined
          }
          onClick={onSelectStatus ? () => onSelectStatus('absent') : undefined}
        />
        <StatCard
          title="On Leave"
          value={summary.onLeave}
          icon={<Clock className="h-4 w-4" />}
          variant="brand"
          className={
            selectedStatus === 'on_leave'
              ? 'border-(--color-brand-200) bg-(--color-brand-50)'
              : undefined
          }
          onClick={onSelectStatus ? () => onSelectStatus('on_leave') : undefined}
        />
        <StatCard
          title="Desk Review"
          value={summary.pendingReview ?? 0}
          icon={<ClipboardCheck className="h-4 w-4" />}
          variant="warning"
        />
        <StatCard
          title="Not Marked"
          value={summary.notReturned}
          icon={<Clock className="h-4 w-4" />}
          variant="warning"
          className={
            selectedStatus === 'not_returned'
              ? 'border-(--color-brand-200) bg-(--color-brand-50)'
              : undefined
          }
          onClick={onSelectStatus ? () => onSelectStatus('not_returned') : undefined}
        />
      </div>
    </div>
  );
}

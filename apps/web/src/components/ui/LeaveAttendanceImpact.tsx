'use client';

import { getActiveRegionalProfile } from '@/lib/regional';
import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { CalendarDays } from 'lucide-react';
import { api } from '@/lib/api';

export interface LeaveAttendanceImpactProps {
  tenantId?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  /** Current leave status; preview copy adapts for approved vs pending. */
  status?: string | null;
  className?: string;
}

interface AttendanceDay {
  date: string;
  status?: string;
  checkIn?: string | null;
}

function eachDateInclusive(fromDate: string, toDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(`${fromDate}T00:00:00.000Z`);
  const end = new Date(`${toDate}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return dates;
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

function formatShort(dateStr: string): string {
  try {
    return new Date(`${dateStr}T00:00:00.000Z`).toLocaleDateString(
      getActiveRegionalProfile().locale,
      {
        day: '2-digit',
        month: 'short',
      },
    );
  } catch {
    return dateStr;
  }
}

/**
 * Attendance impact preview for a leave window.
 *
 * Reads GET /attendance?tenantId&fromDate&toDate and renders one chip per
 * leave day: days already checked in on-site are preserved on approval,
 * every other day is (or was) marked on leave. Read-only; leaves flow only.
 */
export function LeaveAttendanceImpact({
  tenantId,
  fromDate,
  toDate,
  status,
  className,
}: LeaveAttendanceImpactProps) {
  const [result, setResult] = useState<{
    key: string;
    days: Record<string, AttendanceDay>;
  } | null>(null);

  const window = fromDate && toDate ? eachDateInclusive(fromDate, toDate) : [];
  const approved = (status ?? '').toLowerCase() === 'approved';
  const requestKey =
    tenantId && window.length > 0 ? `${tenantId}|${fromDate ?? ''}|${toDate ?? ''}` : null;
  const days = requestKey && result?.key === requestKey ? result.days : {};
  const loading = Boolean(requestKey) && result?.key !== requestKey;

  useEffect(() => {
    if (!requestKey || !tenantId) return;
    let cancelled = false;
    const params = new URLSearchParams();
    params.set('tenantId', tenantId);
    params.set('fromDate', fromDate ?? '');
    params.set('toDate', toDate ?? '');
    params.set('limit', '62');
    api
      .get(`attendance?${params.toString()}`)
      .json<{ success: boolean; data: AttendanceDay[] }>()
      .then((res) => {
        if (cancelled) return;
        const map: Record<string, AttendanceDay> = {};
        for (const row of res.data ?? []) {
          if (row?.date) map[row.date] = row;
        }
        setResult({ key: requestKey, days: map });
      })
      .catch(() => {
        if (!cancelled) setResult({ key: requestKey, days: {} });
      });
    return () => {
      cancelled = true;
    };
  }, [requestKey, tenantId, fromDate, toDate]);

  if (window.length === 0) return null;

  const preserved = window.filter((d) => days[d]?.status === 'present' && days[d]?.checkIn);
  const toMark = window.length - preserved.length;

  return (
    <div className={className}>
      <div className="flex items-center gap-2">
        <CalendarDays className="h-4 w-4 text-(--color-text-muted)" />
        <p className="text-sm font-bold text-(--color-text-primary)">
          {approved
            ? `${toMark} day${toMark === 1 ? '' : 's'} marked on leave`
            : `Approval marks ${toMark} day${toMark === 1 ? '' : 's'} on leave`}
          {preserved.length > 0 && (
            <span className="font-semibold text-(--color-text-muted)">
              {' '}
              · {preserved.length} on-site check-in{preserved.length === 1 ? '' : 's'} preserved
            </span>
          )}
        </p>
      </div>
      <ul className="mt-2.5 flex list-none flex-wrap gap-1.5 p-0" aria-label="Leave window days">
        {window.map((d) => {
          const record = days[d];
          const kept = record?.status === 'present' && record?.checkIn;
          return (
            <li
              key={d}
              title={
                kept
                  ? `${d}: on-site check-in preserved`
                  : record?.status
                    ? `${d}: currently ${record.status}`
                    : `${d}: no record yet`
              }
              className={clsx(
                'text-11 rounded-full border px-2.5 py-1 font-bold',
                kept
                  ? 'border-(--color-success-300) bg-(--color-success-100) text-(--color-success-800)'
                  : record?.status === 'on_leave'
                    ? 'border-(--color-brand-300) bg-(--color-brand-100) text-(--color-brand-800)'
                    : 'border-(--border-color) bg-(--color-field-bg) text-(--color-text-secondary)',
              )}
            >
              {formatShort(d)}
            </li>
          );
        })}
      </ul>
      {loading && (
        <p className="text-11 mt-2 font-semibold text-(--color-text-muted)">
          Loading attendance rows…
        </p>
      )}
    </div>
  );
}

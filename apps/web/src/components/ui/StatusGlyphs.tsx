'use client';

import { clsx } from 'clsx';

export type AttendanceStatusKey =
  'present' | 'absent' | 'on_leave' | 'not_returned' | 'pending_review';

export type StayEventCategory =
  | 'payment'
  | 'complaint'
  | 'complaint_resolved'
  | 'leave'
  | 'notice'
  | 'move_in'
  | 'checkout'
  | 'other';

export type ServiceHealthStatus = 'operational' | 'degraded' | 'down';

interface GlyphProps {
  className?: string;
}

const SVG_PROPS = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true as const,
};

export const ATTENDANCE_STATUS_META: Record<
  AttendanceStatusKey,
  { label: string; colorClass: string }
> = {
  present: { label: 'Present', colorClass: 'text-(--color-success-700)' },
  absent: { label: 'Absent', colorClass: 'text-(--color-danger-700)' },
  on_leave: { label: 'On leave', colorClass: 'text-(--color-brand-600)' },
  not_returned: { label: 'Not returned', colorClass: 'text-(--color-warning-700)' },
  pending_review: { label: 'Pending review', colorClass: 'text-(--color-brand-600)' },
};

export function AttendanceStatusGlyph({
  status,
  className,
}: GlyphProps & { status: AttendanceStatusKey }) {
  const meta = ATTENDANCE_STATUS_META[status];
  const cls = clsx('h-3.5 w-3.5 shrink-0', meta.colorClass, className);

  switch (status) {
    case 'present':
      return (
        <svg {...SVG_PROPS} data-glyph="present" className={cls}>
          <path d="M5 12.5 9.5 17 19 7.5" />
        </svg>
      );
    case 'absent':
      return (
        <svg {...SVG_PROPS} data-glyph="absent" className={cls}>
          <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />
        </svg>
      );
    case 'on_leave':
      return (
        <svg {...SVG_PROPS} data-glyph="on_leave" className={cls}>
          <path d="M9.5 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h3.5" />
          <path d="M14.5 8.5 19.5 12l-5 3.5" />
          <path d="M9.5 12h10" />
        </svg>
      );
    case 'not_returned':
      return (
        <svg {...SVG_PROPS} data-glyph="not_returned" className={cls}>
          <circle cx="12" cy="12" r="7.5" />
          <path d="M12 8v4l2.75 2" />
        </svg>
      );
    case 'pending_review':
      return (
        <svg {...SVG_PROPS} data-glyph="pending_review" className={cls}>
          <circle cx="12" cy="12" r="6.5" />
        </svg>
      );
  }
}

export function normalizeStayEventCategory(type: string): StayEventCategory {
  if (type === 'payment' || type === 'payment_verified') return 'payment';
  if (type === 'complaint_filed') return 'complaint';
  if (type === 'complaint_resolved') return 'complaint_resolved';
  if (type === 'leave') return 'leave';
  if (type === 'notice') return 'notice';
  if (type === 'move_in') return 'move_in';
  if (type === 'checkout') return 'checkout';
  return 'other';
}

export const STAY_EVENT_META: Record<
  StayEventCategory,
  { label: string; plural: string; colorClass: string }
> = {
  payment: { label: 'Payment', plural: 'payments', colorClass: 'text-(--color-success-700)' },
  complaint: {
    label: 'Complaint',
    plural: 'complaints',
    colorClass: 'text-(--color-warning-700)',
  },
  complaint_resolved: {
    label: 'Resolved complaint',
    plural: 'resolved complaints',
    colorClass: 'text-(--color-success-700)',
  },
  leave: { label: 'Leave', plural: 'leaves', colorClass: 'text-(--color-brand-600)' },
  notice: { label: 'Notice', plural: 'notices', colorClass: 'text-(--color-info-700)' },
  move_in: { label: 'Move-in', plural: 'move-in events', colorClass: 'text-(--color-brand-600)' },
  checkout: {
    label: 'Move-out',
    plural: 'move-out events',
    colorClass: 'text-(--color-danger-700)',
  },
  other: { label: 'Event', plural: 'events', colorClass: 'text-(--color-text-muted)' },
};

export function StayEventGlyph({ type, className }: GlyphProps & { type: string }) {
  const category = normalizeStayEventCategory(type);
  const meta = STAY_EVENT_META[category];
  const cls = clsx('h-3.5 w-3.5 shrink-0', meta.colorClass, className);

  switch (category) {
    case 'payment':
      return (
        <svg {...SVG_PROPS} data-glyph="payment" className={cls}>
          <path d="M12 4.5 19.5 12 12 19.5 4.5 12Z" />
        </svg>
      );
    case 'complaint':
      return (
        <svg {...SVG_PROPS} data-glyph="complaint" className={cls}>
          <path d="M12 4.5 20 18.5H4L12 4.5Z" />
          <path d="M12 10v3.5" />
          <path d="M12 16.25h.01" />
        </svg>
      );
    case 'complaint_resolved':
      return (
        <svg {...SVG_PROPS} data-glyph="complaint_resolved" className={cls}>
          <rect x="4.5" y="4.5" width="15" height="15" rx="2.5" />
          <path d="M8.5 12.25 11 14.75 15.75 9.5" />
        </svg>
      );
    case 'leave':
      return (
        <svg {...SVG_PROPS} data-glyph="leave" className={cls}>
          <path d="M9.5 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h3.5" />
          <path d="M14.5 8.5 19.5 12l-5 3.5" />
          <path d="M9.5 12h10" />
        </svg>
      );
    case 'notice':
      return (
        <svg {...SVG_PROPS} data-glyph="notice" className={cls}>
          <rect x="5.5" y="4.5" width="13" height="15" rx="2" />
          <path d="M9 9.5h6M9 13.5h4" />
        </svg>
      );
    case 'move_in':
      return (
        <svg {...SVG_PROPS} data-glyph="move_in" className={cls}>
          <path d="M4.5 12h11.5" />
          <path d="M11.5 7.5 16 12l-4.5 4.5" />
          <path d="M19.5 5v14" />
        </svg>
      );
    case 'checkout':
      return (
        <svg {...SVG_PROPS} data-glyph="checkout" className={cls}>
          <circle cx="12" cy="12" r="7.5" />
          <path d="M9 9l6 6M15 9l-6 6" />
        </svg>
      );
    default:
      return (
        <svg {...SVG_PROPS} data-glyph="other" className={cls}>
          <circle cx="12" cy="12" r="6" />
        </svg>
      );
  }
}

export const SERVICE_STATUS_META: Record<
  ServiceHealthStatus,
  { shortLabel: string; label: string; colorClass: string }
> = {
  operational: {
    shortLabel: 'OK',
    label: 'Operational',
    colorClass: 'text-(--color-success-700)',
  },
  degraded: {
    shortLabel: 'Degraded',
    label: 'Degraded',
    colorClass: 'text-(--color-warning-700)',
  },
  down: {
    shortLabel: 'Down',
    label: 'Down',
    colorClass: 'text-(--color-danger-700)',
  },
};

export function ServiceStatusGlyph({
  status,
  className,
}: GlyphProps & { status: ServiceHealthStatus }) {
  const meta = SERVICE_STATUS_META[status] ?? SERVICE_STATUS_META.operational;
  const cls = clsx('h-3.5 w-3.5 shrink-0', meta.colorClass, className);

  switch (status) {
    case 'operational':
      return (
        <svg {...SVG_PROPS} data-glyph="service-ok" className={cls}>
          <path d="M5 12.5 9.5 17 19 7.5" />
        </svg>
      );
    case 'degraded':
      return (
        <svg {...SVG_PROPS} data-glyph="service-degraded" className={cls}>
          <path d="M12 4.5 20 18.5H4L12 4.5Z" />
          <path d="M12 10v3.5" />
          <path d="M12 16.25h.01" />
        </svg>
      );
    case 'down':
      return (
        <svg {...SVG_PROPS} data-glyph="service-down" className={cls}>
          <circle cx="12" cy="12" r="7.5" />
          <path d="M9 9l6 6M15 9l-6 6" />
        </svg>
      );
  }
}

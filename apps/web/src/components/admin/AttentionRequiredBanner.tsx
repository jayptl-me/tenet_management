'use client';

import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  LogOut,
  Package,
  PhoneCall,
  Receipt,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import type { IOperationalTriageSummary } from '@pg/types';
import { surfaceCardClass } from '@/lib/field-styles';

export interface AttentionRequiredBannerProps {
  triage?: IOperationalTriageSummary;
  pendingVerificationsCount?: number;
  agingComplaintsCount?: number;
  issuesServicesCount?: number;
  newEnquiriesCount?: number;
  onNavigate: (href: string) => void;
  className?: string;
}

type TriageTone = 'danger' | 'warning' | 'info';

interface TriagePillItem {
  key: string;
  count: number;
  label: string;
  href: string;
  tone: TriageTone;
  icon: React.ReactNode;
}

const MAX_PRIMARY_CRITICAL_PILLS = 4;
const MAX_PRIMARY_REVIEW_PILLS = 3;

const TONE_CLASS_MAP: Record<TriageTone, string> = {
  danger:
    'border-[color:var(--badge-danger-border)] bg-[color:var(--badge-danger-bg)] text-[color:var(--badge-danger-text)]',
  warning:
    'border-[color:var(--badge-warning-border)] bg-[color:var(--badge-warning-bg)] text-[color:var(--badge-warning-text)]',
  info: 'border-[color:var(--badge-info-border)] bg-[color:var(--badge-info-bg)] text-[color:var(--badge-info-text)]',
};

function resolveTriageSummary(props: AttentionRequiredBannerProps): IOperationalTriageSummary {
  if (props.triage) {
    return props.triage;
  }

  const pendingVerifications = props.pendingVerificationsCount ?? 0;
  const agingComplaints = props.agingComplaintsCount ?? 0;
  const serviceIssues = props.issuesServicesCount ?? 0;
  const newEnquiries = props.newEnquiriesCount ?? 0;
  const criticalCount = pendingVerifications + agingComplaints + serviceIssues;
  const reviewCount = newEnquiries;

  return {
    pendingVerifications,
    overdueInvoices: 0,
    agingComplaints,
    serviceIssues,
    pendingLeaves: 0,
    unverifiedKyc: 0,
    assetAlerts: 0,
    upcomingCheckouts: 0,
    newEnquiries,
    totalAlerts: criticalCount + reviewCount,
    criticalCount,
    reviewCount,
  };
}

/**
 * Two-tier Operational Triage Banner (Critical + Needs Review).
 * Displays actionable operational bottlenecks across finance, compliance,
 * and facilities with an overflow popover for secondary review queues.
 */
export function AttentionRequiredBanner(props: AttentionRequiredBannerProps) {
  const { onNavigate, className } = props;
  const [overflowOpen, setOverflowOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!overflowOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setOverflowOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOverflowOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [overflowOpen]);

  const summary = resolveTriageSummary(props);

  const allCriticalItems: TriagePillItem[] = [
    {
      key: 'overdueInvoices',
      count: summary.overdueInvoices,
      label: 'Overdue Invoices',
      href: '/invoices?status=overdue',
      tone: 'danger',
      icon: <Receipt className="h-3.5 w-3.5 opacity-80" />,
    },
    {
      key: 'agingComplaints',
      count: summary.agingComplaints,
      label: 'Overdue Complaints',
      href: '/complaints?status=open',
      tone: 'danger',
      icon: <AlertTriangle className="h-3.5 w-3.5 opacity-80" />,
    },
    {
      key: 'serviceIssues',
      count: summary.serviceIssues,
      label: 'Service Issues',
      href: '/services',
      tone: 'danger',
      icon: <WifiOff className="h-3.5 w-3.5 opacity-80" />,
    },
    {
      key: 'pendingVerifications',
      count: summary.pendingVerifications,
      label: 'Verify UTR',
      href: '/payments?status=pending_verification',
      tone: 'warning',
      icon: <CreditCard className="h-3.5 w-3.5 opacity-80" />,
    },
  ];
  const criticalItems = allCriticalItems.filter((item) => item.count > 0);

  const allReviewItems: TriagePillItem[] = [
    {
      key: 'pendingLeaves',
      count: summary.pendingLeaves,
      label: 'Pending Leaves',
      href: '/leaves?status=pending',
      tone: 'warning',
      icon: <CalendarClock className="h-3.5 w-3.5 opacity-80" />,
    },
    {
      key: 'unverifiedKyc',
      count: summary.unverifiedKyc,
      label: 'Unverified KYC',
      href: '/tenants',
      tone: 'warning',
      icon: <ShieldAlert className="h-3.5 w-3.5 opacity-80" />,
    },
    {
      key: 'assetAlerts',
      count: summary.assetAlerts,
      label: 'Asset Alerts',
      href: '/assets',
      tone: 'info',
      icon: <Package className="h-3.5 w-3.5 opacity-80" />,
    },
    {
      key: 'upcomingCheckouts',
      count: summary.upcomingCheckouts,
      label: 'Upcoming Checkouts',
      href: '/tenants',
      tone: 'info',
      icon: <LogOut className="h-3.5 w-3.5 opacity-80" />,
    },
    {
      key: 'newEnquiries',
      count: summary.newEnquiries,
      label: 'New Leads',
      href: '/enquiries?status=new',
      tone: 'info',
      icon: <PhoneCall className="h-3.5 w-3.5 opacity-80" />,
    },
  ];
  const reviewItems = allReviewItems.filter((item) => item.count > 0);

  const totalAlerts =
    criticalItems.reduce((sum, item) => sum + item.count, 0) +
    reviewItems.reduce((sum, item) => sum + item.count, 0);

  if (totalAlerts === 0) {
    return (
      <div
        className={clsx(
          surfaceCardClass,
          'flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5',
          'border-l-4 border-l-[color:var(--color-success-500)]',
          className,
        )}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--badge-success-border)] bg-[color:var(--badge-success-bg)] text-[color:var(--badge-success-text)]">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[13px] font-semibold text-[color:var(--color-text-primary)]">
              Operational Status: Normal
            </p>
            <p className="text-[11px] font-medium text-[color:var(--color-text-muted)]">
              All operational queues are clear across finance, compliance, and facilities.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-[color:var(--badge-success-border)] bg-[color:var(--badge-success-bg)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--badge-success-text)]">
          <span className="h-2 w-2 rounded-full bg-[color:var(--color-success-500)]" />
          All Checks Passing
        </div>
      </div>
    );
  }

  const visibleCritical = criticalItems.slice(0, MAX_PRIMARY_CRITICAL_PILLS);
  const visibleReview = reviewItems.slice(0, MAX_PRIMARY_REVIEW_PILLS);
  const overflowItems = [
    ...criticalItems.slice(MAX_PRIMARY_CRITICAL_PILLS),
    ...reviewItems.slice(MAX_PRIMARY_REVIEW_PILLS),
  ];

  const renderPill = (item: TriagePillItem) => (
    <button
      key={item.key}
      type="button"
      onClick={() => onNavigate(item.href)}
      className={clsx(
        'group inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums',
        TONE_CLASS_MAP[item.tone],
        'transition-all duration-[var(--transition-duration)] hover:opacity-90 hover:shadow-[var(--shadow-xs)]',
      )}
    >
      {item.icon}
      <span>
        <strong>{item.count}</strong> {item.label}
      </span>
      <ChevronRight className="h-3 w-3 opacity-60 transition-transform group-hover:translate-x-0.5" />
    </button>
  );

  return (
    <section
      aria-label="Attention Required"
      className={clsx(
        surfaceCardClass,
        'relative overflow-visible p-4 sm:p-5',
        'border-l-4 border-l-[color:var(--color-warning-500)] shadow-[var(--shadow-sm)]',
        className,
      )}
    >
      {/* Header row */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[color:var(--badge-warning-border)] bg-[color:var(--badge-warning-bg)] text-[color:var(--badge-warning-text)]">
          <AlertTriangle className="h-4 w-4" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[14px] font-bold text-[color:var(--color-text-primary)]">
            Attention Required
          </h2>
          <span className="inline-flex items-center rounded-full border border-[color:var(--badge-warning-border)] bg-[color:var(--badge-warning-bg)] px-2 py-0.5 text-[11px] font-bold text-[color:var(--badge-warning-text)] tabular-nums">
            {totalAlerts} {totalAlerts === 1 ? 'item' : 'items'}
          </span>
        </div>
      </div>

      {/* Two-tier rows */}
      <div className="mt-3 space-y-2.5">
        {visibleCritical.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 shrink-0 text-[11px] font-semibold tracking-wider text-[color:var(--color-text-muted)] uppercase">
              Critical
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {visibleCritical.map(renderPill)}
            </div>
          </div>
        )}

        {(visibleReview.length > 0 || overflowItems.length > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-24 shrink-0 text-[11px] font-semibold tracking-wider text-[color:var(--color-text-muted)] uppercase">
              Needs Review
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {visibleReview.map(renderPill)}

              {overflowItems.length > 0 && (
                <div ref={popoverRef} className="relative">
                  <button
                    type="button"
                    aria-expanded={overflowOpen}
                    aria-haspopup="menu"
                    onClick={() => setOverflowOpen((prev) => !prev)}
                    className={clsx(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums',
                      'border-[color:var(--border-color)] bg-[color:var(--color-surface-50)] text-[color:var(--color-text-secondary)]',
                      'transition-colors duration-[var(--transition-duration)] hover:bg-[color:var(--color-surface-100)] hover:text-[color:var(--color-text-primary)]',
                    )}
                  >
                    <span>+{overflowItems.length} more</span>
                    <ChevronDown
                      className={clsx(
                        'h-3.5 w-3.5 transition-transform duration-150',
                        overflowOpen && 'rotate-180',
                      )}
                    />
                  </button>

                  {overflowOpen && (
                    <div
                      role="menu"
                      aria-label="Additional operational queues"
                      className="absolute top-full left-0 z-30 mt-2 w-64 rounded-xl border border-[color:var(--border-color)] bg-[color:var(--color-surface-50)] p-1.5 shadow-[var(--shadow-lg)]"
                    >
                      {overflowItems.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOverflowOpen(false);
                            onNavigate(item.href);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[color:var(--color-text-primary)] transition-colors hover:bg-[color:var(--color-surface-100)]"
                        >
                          <span className="flex items-center gap-2">
                            <span className="text-[color:var(--color-text-muted)]">{item.icon}</span>
                            <span>{item.label}</span>
                          </span>
                          <span
                            className={clsx(
                              'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums',
                              TONE_CLASS_MAP[item.tone],
                            )}
                          >
                            {item.count}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default AttentionRequiredBanner;

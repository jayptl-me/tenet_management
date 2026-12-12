'use client';

import { clsx } from 'clsx';
import { SERVICE_STATUS_META, ServiceStatusGlyph, type ServiceHealthStatus } from './StatusGlyphs';

export interface ServiceStatusItem {
  serviceType: string;
  label: string;
  status: ServiceHealthStatus;
  openComplaintCount?: number;
}

export interface ServiceStatusChipProps {
  label: string;
  status: ServiceHealthStatus;
  openComplaintCount?: number;
  className?: string;
}

/**
 * Calm, hairline-bordered floor service chip that always exposes its status
 * glyph, service name, and short status word (`OK`, `Degraded`, `Down`) in the
 * DOM across all viewport widths and themes.
 */
export function ServiceStatusChip({
  label,
  status,
  openComplaintCount,
  className,
}: ServiceStatusChipProps) {
  const meta = SERVICE_STATUS_META[status] ?? SERVICE_STATUS_META.operational;

  return (
    <div
      className={clsx(
        'text-11 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-(--border-color) bg-(--color-card-bg) px-2.5 py-1 leading-tight font-medium whitespace-nowrap text-(--color-text-primary)',
        className,
      )}
    >
      <ServiceStatusGlyph status={status} />
      <span>
        {label}
        <span aria-hidden="true" className="mx-1 text-(--color-text-muted)">
          ·
        </span>
        <span className={clsx('font-semibold', meta.colorClass)}>{meta.shortLabel}</span>
      </span>
      {openComplaintCount ? (
        <span className="text-10 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-(--color-danger-100) px-1 font-mono font-bold text-(--color-danger-700)">
          {openComplaintCount}
          <span className="sr-only"> open complaints</span>
        </span>
      ) : null}
    </div>
  );
}

export interface ServiceStatusIndicatorProps {
  services: ServiceStatusItem[];
  compact?: boolean;
  className?: string;
}

export function ServiceStatusIndicator({
  services,
  compact = false,
  className,
}: ServiceStatusIndicatorProps) {
  if (services.length === 0) return null;

  if (compact) {
    const anyDown = services.some((s) => s.status === 'down');
    const anyDegraded = services.some((s) => s.status === 'degraded');
    const aggregateStatus: ServiceHealthStatus = anyDown
      ? 'down'
      : anyDegraded
        ? 'degraded'
        : 'operational';
    const summaryWord = anyDown ? 'Down' : anyDegraded ? 'Degraded' : 'OK';
    const meta = SERVICE_STATUS_META[aggregateStatus];

    return (
      <div
        className={clsx(
          'text-11 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-(--border-color) bg-(--color-card-bg) px-2.5 py-1 leading-tight font-medium text-(--color-text-primary)',
          className,
        )}
      >
        <ServiceStatusGlyph status={aggregateStatus} />
        <span>
          Services
          <span aria-hidden="true" className="mx-1 text-(--color-text-muted)">
            ·
          </span>
          <span className={clsx('font-semibold', meta.colorClass)}>{summaryWord}</span>
        </span>
      </div>
    );
  }

  return (
    <div
      role="list"
      aria-label="Floor service status"
      className={clsx('flex flex-wrap items-center gap-2', className)}
    >
      {services.map((svc) => (
        <div key={svc.serviceType} role="listitem">
          <ServiceStatusChip
            label={svc.label}
            status={svc.status}
            openComplaintCount={svc.openComplaintCount}
          />
        </div>
      ))}
    </div>
  );
}

export default ServiceStatusIndicator;

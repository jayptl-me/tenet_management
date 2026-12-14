'use client';

import Link from 'next/link';
import { DetailCard } from '@/components/ui/DetailCard';
import { TextSkeleton } from '@/components/ui/Skeleton';
import { useApiBodyQuery } from '@/hooks/useApiQuery';
import { errorMessage } from '@/lib/query';
import { getActiveRegionalProfile } from '@/lib/regional';

export interface RecordAuditEntry {
  _id?: string;
  id?: string;
  action: string;
  resource?: string;
  resourceId?: string;
  userId?: {
    _id?: string;
    name?: string;
    email?: string;
    role?: string;
  };
  details?: Record<string, unknown>;
  timestamp?: string;
}

interface RecordAuditListBody {
  success?: boolean;
  data?: RecordAuditEntry[];
  meta?: {
    total?: number;
  };
}

export interface RecordAuditCardProps {
  /** Audit resource name matching `writeAuditLog` (e.g. `invoice`, `tenant`, `daily_menu`). */
  resource: string;
  /** Record ID to filter server-side via `GET /audit-logs?resource=...&resourceId=...`. */
  resourceId?: string | null;
  /** Card heading. Defaults to `Activity`. */
  title?: string;
  /** Copy shown when no audit entries exist for this record. */
  emptyMessage?: string;
  /** Optional contextual footnote displayed beneath the list. */
  footnote?: string;
  /** Maximum number of recent audit rows to fetch. Defaults to 20. */
  limit?: number;
  /** Additional classes forwarded to DetailCard. */
  className?: string;
  /** Semantic heading level for DetailCard. */
  headingLevel?: 2 | 3;
}

export const RECORD_AUDIT_PREFIX = ['record-audit'] as const;

export function recordAuditQueryKey(resource: string, resourceId: string) {
  return [...RECORD_AUDIT_PREFIX, resource, resourceId] as const;
}

type ActionTone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

const ACTION_META: Record<string, { label: string; tone: ActionTone }> = {
  create: { label: 'Created', tone: 'success' },
  update: { label: 'Updated', tone: 'info' },
  archive: { label: 'Archived', tone: 'warning' },
  withdraw: { label: 'Withdrawn', tone: 'warning' },
  void: { label: 'Voided', tone: 'danger' },
  delete: { label: 'Archived', tone: 'danger' },
  release: { label: 'Released', tone: 'success' },
  claim: { label: 'Claimed', tone: 'info' },
  login: { label: 'Login', tone: 'info' },
  logout: { label: 'Logout', tone: 'neutral' },
  payment_verify: { label: 'Payment Verified', tone: 'success' },
  complaint_status_change: { label: 'Complaint Status', tone: 'warning' },
  tenant_checkout: { label: 'Checkout', tone: 'danger' },
  tenant_transfer: { label: 'Transfer', tone: 'warning' },
  settings_change: { label: 'Settings', tone: 'info' },
  notification_send: { label: 'Notification', tone: 'info' },
  visitor_approve: { label: 'Visitor Approved', tone: 'success' },
  export: { label: 'Export', tone: 'neutral' },
  reconcile: { label: 'Reconciled', tone: 'info' },
};

const TONE_DOT_CLASS: Record<ActionTone, string> = {
  success: 'bg-(--color-success-500)',
  info: 'bg-(--color-brand-500)',
  warning: 'bg-(--color-warning-500)',
  danger: 'bg-(--color-danger-500)',
  neutral: 'bg-(--color-text-muted)',
};

const IGNORED_DETAIL_KEYS = new Set([
  '_id',
  'id',
  'resourceId',
  'userId',
  'tenantId',
  'roomId',
  'floorId',
  'invoiceId',
  'paymentId',
  'ip',
]);

function AuditHistoryIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function OpenAuditArrowIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 shrink-0"
    >
      <path d="M7 17 17 7" />
      <path d="M9 7h8v8" />
    </svg>
  );
}

function resolveActionMeta(action: string): { label: string; tone: ActionTone } {
  const known = ACTION_META[action];
  if (known) return known;
  const label = action.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
  return { label, tone: 'neutral' };
}

function readString(details: Record<string, unknown>, key: string): string | undefined {
  const value = details[key];
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function formatAuditSummary(entry: RecordAuditEntry): string | undefined {
  const details = entry.details;
  if (!details || typeof details !== 'object') return undefined;

  const explicit =
    readString(details, 'note') ??
    readString(details, 'reason') ??
    readString(details, 'summary') ??
    readString(details, 'message');
  if (explicit) return explicit;

  const prevStatus =
    readString(details, 'previousStatus') ??
    readString(details, 'fromStatus') ??
    readString(details, 'from');
  const nextStatus =
    readString(details, 'status') ?? readString(details, 'toStatus') ?? readString(details, 'to');

  if (prevStatus && nextStatus && prevStatus !== nextStatus) {
    return `Status changed from ${prevStatus} to ${nextStatus}`;
  }
  if (nextStatus) {
    return `Status set to ${nextStatus}`;
  }

  const amount = typeof details.amount === 'number' ? details.amount : undefined;
  const method = readString(details, 'method');
  if (amount !== undefined && method) {
    return `${amount.toLocaleString(getActiveRegionalProfile().locale)} via ${method}`;
  }

  const fields = Array.isArray(details.fields)
    ? details.fields.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
    : [];
  if (fields.length > 0) {
    return `Updated ${fields.slice(0, 4).join(', ')}`;
  }

  const pairs: string[] = [];
  for (const [key, value] of Object.entries(details)) {
    if (IGNORED_DETAIL_KEYS.has(key)) continue;
    if (typeof value === 'string' && value.trim()) {
      pairs.push(
        `${key
          .replace(/([A-Z])/g, ' $1')
          .toLowerCase()
          .trim()}: ${value.trim()}`,
      );
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      pairs.push(
        `${key
          .replace(/([A-Z])/g, ' $1')
          .toLowerCase()
          .trim()}: ${String(value)}`,
      );
    }
    if (pairs.length >= 2) break;
  }
  return pairs.length > 0 ? pairs.join(' · ') : undefined;
}

function formatAuditTimestamp(timestamp?: string): string {
  if (!timestamp) return '—';
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString(getActiveRegionalProfile().locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function buildAuditLogHref(resource: string, resourceId: string): string {
  return `/audit-logs?resource=${encodeURIComponent(resource)}&resourceId=${encodeURIComponent(resourceId)}`;
}

export function RecordAuditCard({
  resource,
  resourceId,
  title = 'Activity',
  emptyMessage = 'No audit entries recorded for this record yet.',
  footnote,
  limit = 20,
  className,
  headingLevel = 2,
}: RecordAuditCardProps) {
  const normalizedId = resourceId?.trim() ?? '';
  const enabled = normalizedId.length > 0;
  const path = `audit-logs?resource=${encodeURIComponent(resource)}&resourceId=${encodeURIComponent(normalizedId)}&limit=${limit}`;

  const {
    data: body,
    isPending,
    error,
  } = useApiBodyQuery<RecordAuditListBody>(recordAuditQueryKey(resource, normalizedId), path, {
    enabled,
  });

  const entries = Array.isArray(body?.data) ? body.data : [];
  const total = typeof body?.meta?.total === 'number' ? body.meta.total : entries.length;
  const errMsg = errorMessage(error);
  const auditHref = enabled ? buildAuditLogHref(resource, normalizedId) : null;

  return (
    <DetailCard
      title={title}
      icon={<AuditHistoryIcon />}
      className={className}
      headingLevel={headingLevel}
      action={
        auditHref ? (
          <Link
            href={auditHref}
            className="inline-flex items-center gap-1 text-xs font-semibold text-(--color-brand-600) transition-colors hover:underline"
          >
            <span>Open the audit log</span>
            <OpenAuditArrowIcon />
          </Link>
        ) : undefined
      }
    >
      {enabled && isPending ? (
        <TextSkeleton lines={3} />
      ) : errMsg ? (
        <p className="text-sm font-semibold text-(--color-danger-700)">{errMsg}</p>
      ) : entries.length === 0 ? (
        <p className="text-sm font-medium text-(--color-text-muted)">{emptyMessage}</p>
      ) : (
        <>
          <ol className="divide-y divide-(--border-color)">
            {entries.map((entry, index) => {
              const { label, tone } = resolveActionMeta(entry.action);
              const summary = formatAuditSummary(entry);
              const actor = entry.userId?.name?.trim() || 'System';
              return (
                <li
                  key={entry._id ?? entry.id ?? `${entry.action}-${index}`}
                  className="flex flex-col justify-between gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${TONE_DOT_CLASS[tone]}`}
                    />
                    <span className="text-sm font-semibold text-(--color-text-primary)">
                      {label}
                    </span>
                    {summary ? (
                      <>
                        <span aria-hidden="true" className="text-sm text-(--color-text-muted)">
                          ·
                        </span>
                        <span className="text-sm text-(--color-text-secondary)">{summary}</span>
                      </>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-4 font-mono text-xs tabular-nums sm:text-right">
                    <span className="text-(--color-text-muted)">
                      {formatAuditTimestamp(entry.timestamp)}
                    </span>
                    <span className="font-medium text-(--color-text-primary)">{actor}</span>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="mt-3 border-t border-(--border-color) pt-3">
            <p className="text-xs text-(--color-text-muted) tabular-nums">
              Showing {entries.length} of {total} {total === 1 ? 'entry' : 'entries'}.
            </p>
            {footnote ? (
              <p className="text-2xs mt-1 font-medium text-(--color-text-muted)">{footnote}</p>
            ) : null}
          </div>
        </>
      )}
      {entries.length === 0 && !isPending && !errMsg && footnote ? (
        <p className="text-2xs mt-3 font-medium text-(--color-text-muted)">{footnote}</p>
      ) : null}
    </DetailCard>
  );
}

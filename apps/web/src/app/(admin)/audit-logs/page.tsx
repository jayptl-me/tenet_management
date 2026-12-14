'use client';

import { getActiveRegionalProfile } from '@/lib/regional';
import { Suspense, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ScrollText, Eye, X, Search, RotateCcw, ArrowUpRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { modalContent } from '@/lib/animations';
import { api } from '@/lib/api';
import {
  downloadCsvExport,
  formatExportResultMessage,
  isExportAbortError,
} from '@/lib/exportDownload';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import {
  isObjectId,
  resolveAuditDetailKeyHref,
  resolveAuditResourceHref,
} from '@/lib/auditResourceLinks';
import { useApiBodyQuery } from '@/hooks/useApiQuery';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { ExportCsvButton } from '@/components/ui/ExportCsvButton';
import { toast } from '@/components/ui/Toast';
import { Input } from '@/components/ui/Input';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Select } from '@/components/ui/Select';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterChips } from '@/components/ui/FilterChips';
import type { DataTableColumn } from '@/components/ui/DataTable';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';
import { useUrlSearch, useUrlState, useUrlStateWriter } from '@/hooks/useUrlState';

interface AuditLogRow {
  _id: string;
  userId?: { _id: string; name: string; email: string; role: string };
  action: string;
  resource: string;
  resourceId: string;
  details?: Record<string, unknown>;
  ip?: string;
  timestamp: string;
}

interface AuditLogsListBody {
  success: boolean;
  data: AuditLogRow[];
  meta: { total: number };
}

const DEFAULT_ACTIONS = [
  'create',
  'update',
  'archive',
  'withdraw',
  'void',
  'release',
  'claim',
  'login',
  'logout',
  'payment_verify',
  'complaint_status_change',
  'tenant_checkout',
  'tenant_transfer',
  'settings_change',
  'notification_send',
  'visitor_approve',
  'export',
  'reconcile',
];

const RESOURCE_OPTIONS = [
  { value: '', label: 'All Resources' },
  { value: 'tenant', label: 'Tenant' },
  { value: 'tenant_identity_consent', label: 'Tenant Identity Consent' },
  { value: 'tenant_attendance_location_consent', label: 'Tenant Location Consent' },
  { value: 'tenant_privacy', label: 'Tenant Privacy' },
  { value: 'payment', label: 'Payment' },
  { value: 'invoice', label: 'Invoice' },
  { value: 'complaint', label: 'Complaint' },
  { value: 'service', label: 'Service' },
  { value: 'washing_machine', label: 'Washing Machine' },
  { value: 'notice', label: 'Notice' },
  { value: 'notification', label: 'Notification' },
  { value: 'visitor', label: 'Visitor' },
  { value: 'asset', label: 'Asset' },
  { value: 'guardian', label: 'Guardian' },
  { value: 'room', label: 'Room' },
  { value: 'floor', label: 'Floor' },
  { value: 'user', label: 'User' },
  { value: 'settings', label: 'Settings' },
  { value: 'export', label: 'Export' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'attendance_verification', label: 'Attendance Verification' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'leave_application', label: 'Leave' },
  { value: 'leave', label: 'Leave' },
  { value: 'laundry_slot', label: 'Laundry' },
  { value: 'meal_feedback', label: 'Meals' },
  { value: 'menu', label: 'Menu' },
  { value: 'daily_menu', label: 'Daily Menu' },
  { value: 'auth', label: 'Auth' },
  { value: 'enquiry', label: 'Enquiry' },
];

const ACTION_LABELS: Record<
  string,
  { label: string; variant: 'info' | 'success' | 'danger' | 'warning' | 'neutral' }
> = {
  create: { label: 'Created', variant: 'success' },
  update: { label: 'Updated', variant: 'info' },
  archive: { label: 'Archived', variant: 'warning' },
  withdraw: { label: 'Withdrawn', variant: 'warning' },
  void: { label: 'Voided', variant: 'danger' },
  release: { label: 'Released', variant: 'success' },
  claim: { label: 'Claimed', variant: 'info' },
  login: { label: 'Login', variant: 'info' },
  logout: { label: 'Logout', variant: 'neutral' },
  payment_verify: { label: 'Payment Verified', variant: 'success' },
  complaint_status_change: { label: 'Complaint Status', variant: 'warning' },
  tenant_checkout: { label: 'Checkout', variant: 'danger' },
  tenant_transfer: { label: 'Transfer', variant: 'warning' },
  settings_change: { label: 'Settings', variant: 'info' },
  notification_send: { label: 'Notification', variant: 'info' },
  visitor_approve: { label: 'Visitor Approved', variant: 'success' },
  export: { label: 'Export', variant: 'neutral' },
  reconcile: { label: 'Reconciled', variant: 'info' },
};

function actionDotClass(variant: 'info' | 'success' | 'danger' | 'warning' | 'neutral') {
  if (variant === 'success') return 'bg-(--color-success-500)';
  if (variant === 'warning') return 'bg-(--color-warning-500)';
  if (variant === 'danger') return 'bg-(--color-danger-500)';
  if (variant === 'info') return 'bg-(--color-brand-500)';
  return 'bg-(--color-text-muted)';
}

function ActionWord({ action, label }: { action: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-(--color-text-secondary)">
      <span
        aria-hidden
        className={`h-2 w-2 rounded-full ${actionDotClass(actionVariant(action))}`}
      />
      {label}
    </span>
  );
}

function actionVariant(action: string): 'info' | 'success' | 'danger' | 'warning' | 'neutral' {
  return ACTION_LABELS[action]?.variant ?? 'neutral';
}

function resourceLabel(resource: string) {
  return (
    RESOURCE_OPTIONS.find((option) => option.value === resource)?.label ??
    resource.replace(/_/g, ' ')
  );
}

function humanDetailKey(key: string) {
  return key.replace(/[._-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function detailScalar(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Not recorded';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? '' : 's'}`;
  return 'recorded detail';
}

interface DetailEntry {
  key: string;
  label: string;
  value: string;
  href: string | null;
  mono: boolean;
}

function detailEntries(details: Record<string, unknown>, prefix = '', depth = 0): DetailEntry[] {
  const rows: DetailEntry[] = [];
  for (const [key, value] of Object.entries(details)) {
    const path = prefix ? `${prefix} ${key}` : key;
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      depth < 2 &&
      !(value instanceof Date)
    ) {
      rows.push(...detailEntries(value as Record<string, unknown>, path, depth + 1));
    } else {
      const rendered = detailScalar(value);
      const href = resolveAuditDetailKeyHref(key, value);
      rows.push({
        key: path,
        label: humanDetailKey(path),
        value: rendered,
        href,
        mono:
          href !== null ||
          (typeof value === 'string' && isObjectId(value)) ||
          typeof value === 'number',
      });
    }
  }
  return rows;
}

function RecordIdToken({
  resource,
  resourceId,
  compact = false,
}: {
  resource: string;
  resourceId?: string;
  compact?: boolean;
}) {
  const trimmedId = resourceId?.trim() ?? '';
  const href = resolveAuditResourceHref(resource, trimmedId);

  if (!trimmedId && !href) {
    return <span className="text-2xs font-mono text-(--color-text-muted)">—</span>;
  }

  const label = trimmedId || href || '—';

  if (href) {
    return (
      <Link
        href={href}
        onClick={(e) => e.stopPropagation()}
        title={`Open ${resourceLabel(resource)} (${label})`}
        className={`inline-flex max-w-full items-center gap-1 font-mono text-(--color-brand-600) underline-offset-2 hover:underline ${
          compact ? 'text-2xs' : 'text-xs break-all'
        }`}
      >
        <span className={compact ? 'max-w-48 truncate' : 'break-all'}>{label}</span>
        <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden />
      </Link>
    );
  }

  return (
    <span
      title={label}
      className={`inline-block max-w-full font-mono text-(--color-text-muted) ${
        compact ? 'text-2xs max-w-48 truncate' : 'text-xs break-all'
      }`}
    >
      {label}
    </span>
  );
}

const AUDIT_LOGS_LIST_KEY = ['audit-logs', 'list'] as const;
// Stable empty fallback: `?? []` would allocate a fresh array on every render
// while the query is pending, breaking referential stability for useMemo deps.
const EMPTY_LOGS: AuditLogRow[] = [];

function AuditLogsContent() {
  const [isExporting, setIsExporting] = useState(false);
  const exportAbortRef = useRef<AbortController | null>(null);
  const pageState = useUrlState<string>('page', { defaultValue: '1' });
  const perPageState = useUrlState<string>('perPage', { defaultValue: '25' });
  const actionState = useUrlState<string>('action', { defaultValue: '' });
  const resourceState = useUrlState<string>('resource', { defaultValue: '' });
  const resourceIdState = useUrlState<string>('resourceId', { defaultValue: '' });
  const fromState = useUrlState<string>('from', { defaultValue: '' });
  const toState = useUrlState<string>('to', { defaultValue: '' });
  const searchState = useUrlSearch('search');
  const { write: writeUrl } = useUrlStateWriter();
  const page = Math.max(1, Number(pageState.value) || 1);
  const perPage = Math.max(1, Number(perPageState.value) || 25);
  const actionFilter = actionState.value;
  const resourceFilter = resourceState.value;
  const resourceIdFilter = resourceIdState.value;
  const searchQuery = searchState.value;
  const fromDate = fromState.value;
  const toDate = toState.value;
  const setPage = (next: number) => writeUrl({ page: next === 1 ? null : String(next) });
  const setPerPage = (next: number) =>
    writeUrl({ perPage: next === 25 ? null : String(next), page: null });
  const setActionFilter = (next: string) => writeUrl({ action: next || null, page: null });
  const setResourceFilter = (next: string) => writeUrl({ resource: next || null, page: null });
  const setResourceIdFilter = (next: string) => writeUrl({ resourceId: next || null, page: null });
  const setFromDate = (next: string) => writeUrl({ from: next || null, page: null });
  const setToDate = (next: string) => writeUrl({ to: next || null, page: null });
  const [error, setError] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogRow | null>(null);
  const [availableActions, setAvailableActions] = useState<string[]>(DEFAULT_ACTIONS);
  const detailPanelRef = useModalFocusTrap<HTMLDivElement>(selectedLog != null);

  useEffect(() => {
    api
      .get('audit-logs/actions')
      .json<{ success: boolean; data: string[] }>()
      .then((res) => {
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          const merged = Array.from(new Set([...DEFAULT_ACTIONS, ...res.data]));
          setAvailableActions(merged);
        }
      })
      .catch(() => {});
  }, []);

  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(perPage));
  if (actionFilter) params.set('action', actionFilter);
  if (resourceFilter) params.set('resource', resourceFilter);
  if (resourceIdFilter) params.set('resourceId', resourceIdFilter);
  if (searchQuery.trim()) params.set('search', searchQuery.trim());
  if (fromDate) params.set('fromDate', fromDate);
  if (toDate) params.set('toDate', toDate);

  const {
    data: logsBody,
    isPending: isLoading,
    error: queryError,
    refetch: refetchAuditLogs,
  } = useApiBodyQuery<AuditLogsListBody>(
    [
      ...AUDIT_LOGS_LIST_KEY,
      page,
      perPage,
      actionFilter,
      resourceFilter,
      resourceIdFilter,
      searchQuery,
      fromDate,
      toDate,
    ],
    `audit-logs?${params.toString()}`,
  );
  const fetchErrorMessage = errorMessage(queryError);
  const logs = logsBody?.data ?? EMPTY_LOGS;
  const total = logsBody?.meta.total ?? 0;

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  const handleExportCsv = async () => {
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsExporting(true);
    setError('');
    try {
      const exportParams = new URLSearchParams();
      if (actionFilter) exportParams.set('action', actionFilter);
      if (resourceFilter) exportParams.set('resource', resourceFilter);
      if (resourceIdFilter) exportParams.set('resourceId', resourceIdFilter);
      if (searchQuery.trim()) exportParams.set('search', searchQuery.trim());
      if (fromDate) exportParams.set('fromDate', fromDate);
      if (toDate) exportParams.set('toDate', toDate);

      const result = await downloadCsvExport({
        resource: 'audit-logs',
        profile: 'summary',
        params: exportParams,
        signal: controller.signal,
      });

      const msg = formatExportResultMessage(result, 'audit logs');
      if (result.rowCount === 0 || result.truncated) {
        toast.info(msg);
      } else {
        toast.success(msg);
      }
    } catch (err) {
      if (isExportAbortError(err)) {
        toast.info('CSV export cancelled.');
      } else {
        setError((await parseApiError(err)).message);
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
      }
      setIsExporting(false);
    }
  };

  const handleClearDates = () => {
    writeUrl({ from: null, to: null, page: null });
  };

  const formatAction = (action: string) => {
    return (
      ACTION_LABELS[action]?.label ??
      action.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    );
  };

  const columns: DataTableColumn<AuditLogRow>[] = [
    {
      header: 'Action',
      accessor: (row) => <ActionWord action={row.action} label={formatAction(row.action)} />,
    },
    {
      header: 'Resource',
      accessor: (row) => (
        <div className="space-y-0.5">
          <div className="font-semibold text-(--color-text-primary)">
            {resourceLabel(row.resource)}
          </div>
          <RecordIdToken resource={row.resource} resourceId={row.resourceId} compact />
        </div>
      ),
    },
    {
      header: 'User',
      accessor: (row) => (
        <div>
          <span className="text-sm font-semibold text-(--color-text-primary)">
            {row.userId?.name ?? 'System'}
          </span>
          <p className="text-xs text-(--color-text-muted)">{row.userId?.email ?? '—'}</p>
        </div>
      ),
    },
    {
      header: 'Role',
      accessor: (row) => (
        <span className="text-xs font-semibold text-(--color-text-secondary) capitalize">
          {row.userId?.role ?? '—'}
        </span>
      ),
    },
    {
      header: 'Timestamp',
      accessor: (row) => (
        <span className="text-xs whitespace-nowrap text-(--color-text-secondary)">
          {new Date(row.timestamp).toLocaleString(getActiveRegionalProfile().locale, {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })}
        </span>
      ),
    },
    {
      header: 'IP',
      accessor: (row) => (
        <span className="text-2xs font-mono text-(--color-text-muted)">{row.ip ?? '—'}</span>
      ),
    },
    {
      header: '',
      accessor: (row) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedLog(row);
          }}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-(--color-brand-600) hover:bg-(--color-brand-50)"
          title="Inspect log details"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Details</span>
        </button>
      ),
      className: 'w-[90px] text-right',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit trail"
        description="Track all admin actions across the system"
        action={
          <ExportCsvButton
            exporting={isExporting}
            onExport={() => void handleExportCsv()}
            onCancel={handleCancelExport}
          />
        }
      />

      <ErrorBanner
        message={fetchErrorMessage || error}
        onRetry={fetchErrorMessage ? () => void refetchAuditLogs() : undefined}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Input
          placeholder="Search user, action, resource or record ID..."
          value={searchState.text}
          onChange={(e) => searchState.onChange(e.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
          aria-label="Search audit trail"
          className="w-full sm:w-80"
        />

        <Select
          options={[
            { value: '', label: 'All Actions' },
            ...availableActions.map((act) => ({
              value: act,
              label: formatAction(act),
            })),
          ]}
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-[190px]"
          aria-label="Filter by action"
        />
        <Select
          options={RESOURCE_OPTIONS}
          value={resourceFilter}
          onChange={(e) => {
            setResourceFilter(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-[190px]"
          aria-label="Filter by resource"
        />
        <DateRangePicker
          fromDate={fromDate}
          toDate={toDate}
          onFromChange={(val: string) => {
            setFromDate(val);
            setPage(1);
          }}
          onToChange={(val: string) => {
            setToDate(val);
            setPage(1);
          }}
          compact
        />

        {(fromDate || toDate) && (
          <Button variant="muted" size="sm" onClick={handleClearDates} title="Reset date bounds">
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Clear Dates</span>
          </Button>
        )}
      </div>

      <FilterChips
        chips={
          resourceIdFilter
            ? [
                {
                  key: 'resourceId',
                  label: 'Record ID',
                  value: resourceIdFilter,
                  onRemove: () => setResourceIdFilter(''),
                },
              ]
            : []
        }
      />

      <DataTable
        columns={columns}
        data={logs}
        keyExtractor={(row: AuditLogRow) => row._id}
        isLoading={isLoading}
        readFailed={fetchErrorMessage !== ''}
        onRetry={fetchErrorMessage ? () => void refetchAuditLogs() : undefined}
        onRowClick={(row) => setSelectedLog(row)}
        pagination={{
          page,
          perPage,
          total,
          onPageChange: setPage,
          onPerPageChange: (pp) => {
            setPerPage(pp);
            setPage(1);
          },
        }}
        emptyState={
          <EmptyState
            icon={<ScrollText className="h-12 w-12" />}
            title="No audit entries yet"
            description="Audit logs will appear here as actions are performed"
          />
        }
        mobileCardRenderer={(row) => (
          <div className="cursor-pointer space-y-2" onClick={() => setSelectedLog(row)}>
            <div className="flex items-center justify-between">
              <ActionWord action={row.action} label={formatAction(row.action)} />
              <span className="text-2xs font-mono text-(--color-text-muted)">
                {new Date(row.timestamp).toLocaleDateString(getActiveRegionalProfile().locale, {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-(--color-text-muted)">
              <span className="font-semibold text-(--color-text-primary)">
                {resourceLabel(row.resource)}
              </span>
              <RecordIdToken resource={row.resource} resourceId={row.resourceId} compact />
            </div>
            <div className="flex items-center gap-3 text-xs text-(--color-text-muted)">
              <span>{row.userId?.name ?? 'System'}</span>
              <span className="lowercase">{row.userId?.role ?? '—'}</span>
              <span className="font-mono">{row.ip ?? '—'}</span>
            </div>
          </div>
        )}
      />

      <AnimatePresence>
        {selectedLog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="absolute inset-0 bg-gradient-to-b from-black/30 to-black/50 backdrop-blur-sm"
              onClick={() => setSelectedLog(null)}
            />
            <motion.div
              ref={detailPanelRef}
              role="dialog"
              aria-modal="true"
              aria-label="Audit log details"
              variants={modalContent}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="relative w-full max-w-lg rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) p-6 shadow-(--shadow-modal)"
            >
              <div className="flex items-center justify-between border-b border-b-(--border-color) pb-4">
                <div className="flex items-center gap-2">
                  <ActionWord
                    action={selectedLog.action}
                    label={formatAction(selectedLog.action)}
                  />
                  <h3 className="text-base font-semibold text-(--color-text-primary)">
                    Audit Log Details
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  className="rounded-lg p-1 text-(--color-text-muted) hover:bg-(--color-surface-100) hover:text-(--color-text-primary)"
                  aria-label="Close modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-xs text-(--color-text-muted)">User</span>
                    <p className="font-semibold text-(--color-text-primary)">
                      {selectedLog.userId?.name ?? 'System'}
                    </p>
                    {selectedLog.userId?.email && (
                      <p className="text-xs text-(--color-text-muted)">
                        {selectedLog.userId.email}
                      </p>
                    )}
                  </div>
                  <div>
                    <span className="text-xs text-(--color-text-muted)">Role</span>
                    <p className="font-semibold text-(--color-text-primary) capitalize">
                      {selectedLog.userId?.role ?? '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-(--color-text-muted)">Resource</span>
                    <p className="font-semibold text-(--color-text-primary)">
                      {resourceLabel(selectedLog.resource)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-(--color-text-muted)">Record ID</span>
                    <div className="mt-0.5">
                      <RecordIdToken
                        resource={selectedLog.resource}
                        resourceId={selectedLog.resourceId}
                      />
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-(--color-text-muted)">IP Address</span>
                    <p className="font-mono text-xs text-(--color-text-primary)">
                      {selectedLog.ip ?? '—'}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-(--color-text-muted)">Timestamp</span>
                    <p className="text-xs text-(--color-text-secondary)">
                      {new Date(selectedLog.timestamp).toLocaleString(
                        getActiveRegionalProfile().locale,
                        {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        },
                      )}
                    </p>
                  </div>
                </div>

                {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
                  <div>
                    <span className="text-xs text-(--color-text-muted)">Action Details</span>
                    <div className="mt-1 max-h-48 space-y-2 overflow-auto rounded-(--radius-md) border border-(--border-color) bg-(--color-surface-100) p-3">
                      {detailEntries(selectedLog.details).map((entry) => (
                        <div key={entry.key} className="grid grid-cols-[140px_1fr] gap-3 text-xs">
                          <span className="text-(--color-text-muted)">{entry.label}</span>
                          {entry.href ? (
                            <Link
                              href={entry.href}
                              className="inline-flex items-center gap-1 font-mono break-all text-(--color-brand-600) underline-offset-2 hover:underline"
                            >
                              <span>{entry.value}</span>
                              <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden />
                            </Link>
                          ) : (
                            <span
                              className={`break-words text-(--color-text-primary) ${
                                entry.mono ? 'font-mono break-all' : ''
                              }`}
                            >
                              {entry.value}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 flex justify-end">
                <Button variant="outline" size="sm" onClick={() => setSelectedLog(null)}>
                  Close
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AuditLogsPage() {
  return (
    <Suspense
      fallback={<div className="p-6 text-sm text-(--color-text-muted)">Loading audit trail…</div>}
    >
      <AuditLogsContent />
    </Suspense>
  );
}

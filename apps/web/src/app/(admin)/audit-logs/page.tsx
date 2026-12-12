'use client';

import { getActiveRegionalProfile } from '@/lib/regional';
import { Suspense, useState, useEffect } from 'react';
import { ScrollText, Eye, X, Download, Loader2, Search, RotateCcw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { modalContent } from '@/lib/animations';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiBodyQuery } from '@/hooks/useApiQuery';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Select } from '@/components/ui/Select';
import { PageHeader } from '@/components/ui/PageHeader';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { EmptyState } from '@/components/ui/EmptyState';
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
  { value: 'electricity', label: 'Electricity' },
  { value: 'leave_application', label: 'Leave' },
  { value: 'leave', label: 'Leave' },
  { value: 'laundry_slot', label: 'Laundry' },
  { value: 'meal_feedback', label: 'Meals' },
  { value: 'menu', label: 'Menu' },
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
  if (typeof value === 'string') {
    if (/^[a-f\d]{24}$/i.test(value)) return 'record reference';
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? '' : 's'}`;
  return 'recorded detail';
}

function detailEntries(
  details: Record<string, unknown>,
  prefix = '',
  depth = 0,
): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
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
      rows.push({ label: humanDetailKey(path), value: detailScalar(value) });
    }
  }
  return rows;
}

const AUDIT_LOGS_LIST_KEY = ['audit-logs', 'list'] as const;
// Stable empty fallback: `?? []` would allocate a fresh array on every render
// while the query is pending, breaking referential stability for useMemo deps.
const EMPTY_LOGS: AuditLogRow[] = [];

function AuditLogsContent() {
  const [isExporting, setIsExporting] = useState(false);
  const pageState = useUrlState<string>('page', { defaultValue: '1' });
  const perPageState = useUrlState<string>('perPage', { defaultValue: '25' });
  const actionState = useUrlState<string>('action', { defaultValue: '' });
  const resourceState = useUrlState<string>('resource', { defaultValue: '' });
  const fromState = useUrlState<string>('from', { defaultValue: '' });
  const toState = useUrlState<string>('to', { defaultValue: '' });
  const searchState = useUrlSearch('search');
  const { write: writeUrl } = useUrlStateWriter();
  const page = Math.max(1, Number(pageState.value) || 1);
  const perPage = Math.max(1, Number(perPageState.value) || 25);
  const actionFilter = actionState.value;
  const resourceFilter = resourceState.value;
  const searchQuery = searchState.value;
  const fromDate = fromState.value;
  const toDate = toState.value;
  const setPage = (next: number) => writeUrl({ page: next === 1 ? null : String(next) });
  const setPerPage = (next: number) =>
    writeUrl({ perPage: next === 25 ? null : String(next), page: null });
  const setActionFilter = (next: string) => writeUrl({ action: next || null, page: null });
  const setResourceFilter = (next: string) => writeUrl({ resource: next || null, page: null });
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
      searchQuery,
      fromDate,
      toDate,
    ],
    `audit-logs?${params.toString()}`,
  );
  const fetchErrorMessage = errorMessage(queryError);
  const logs = logsBody?.data ?? EMPTY_LOGS;
  const total = logsBody?.meta.total ?? 0;

  const handleExportCsv = async () => {
    setIsExporting(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('page', '1');
      params.set('limit', '1000');
      if (actionFilter) params.set('action', actionFilter);
      if (resourceFilter) params.set('resource', resourceFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);

      const res = await api.get(`audit-logs?${params.toString()}`).json<{
        success: boolean;
        data: AuditLogRow[];
      }>();

      const headers = [
        'Timestamp',
        'Action',
        'Resource',
        'Resource ID',
        'User Name',
        'User Email',
        'Role',
        'IP Address',
        'Details JSON',
      ];
      const rows = (res.data || []).map((row) => [
        new Date(row.timestamp).toISOString(),
        row.action,
        row.resource,
        row.resourceId || '',
        row.userId?.name || 'System',
        row.userId?.email || '',
        row.userId?.role || '',
        row.ip || '',
        JSON.stringify(row.details || {}),
      ]);

      // Formula-injection guard (CWE-1236): prefix =, +, -, @, tab, CR cells.
      const sanitizeCell = (val: unknown) => {
        let str = String(val ?? '');
        if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
        return `"${str.replace(/"/g, '""')}"`;
      };
      const csvContent = [
        headers.join(','),
        ...rows.map((r) => r.map(sanitizeCell).join(',')),
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Best-effort audit log write for the export action
      api.post('audit-logs/log-export', { json: { resource: 'audit_logs' } }).catch(() => {});
    } catch (err) {
      setError((await parseApiError(err)).message);
    } finally {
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
        <div>
          <span className="font-semibold text-(--color-text-primary)">
            {resourceLabel(row.resource)}
          </span>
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
          <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={isExporting}>
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin text-(--color-brand-600)" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{isExporting ? 'Exporting...' : 'Export CSV'}</span>
          </Button>
        }
      />

      <ErrorBanner
        message={fetchErrorMessage || error}
        onRetry={fetchErrorMessage ? () => void refetchAuditLogs() : undefined}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Input
          placeholder="Search user, action or resource..."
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
            <div className="flex items-center gap-2 text-xs text-(--color-text-muted)">
              <span className="font-semibold text-(--color-text-primary)">
                {resourceLabel(row.resource)}
              </span>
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
                    <span className="text-xs text-(--color-text-muted)">IP Address</span>
                    <p className="font-mono text-xs text-(--color-text-primary)">
                      {selectedLog.ip ?? '—'}
                    </p>
                  </div>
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

                {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
                  <div>
                    <span className="text-xs text-(--color-text-muted)">Action Details</span>
                    <div className="mt-1 max-h-48 space-y-2 overflow-auto rounded-(--radius-md) border border-(--border-color) bg-(--color-surface-100) p-3">
                      {detailEntries(selectedLog.details).map((entry) => (
                        <div key={entry.label} className="grid grid-cols-[140px_1fr] gap-3 text-xs">
                          <span className="text-(--color-text-muted)">{entry.label}</span>
                          <span className="break-words text-(--color-text-primary)">
                            {entry.value}
                          </span>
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

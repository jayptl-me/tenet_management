'use client';

import { getActiveRegionalProfile } from '@/lib/regional';
import { useState, useEffect, useCallback, Suspense } from 'react';
import {
  Bell,
  Send,
  Users,
  Building2,
  DoorOpen,
  User,
  Megaphone,
  AlertTriangle,
  CreditCard,
  Check,
  MessageSquare,
  Wrench,
  Zap,
  Waves,
  Utensils,
  FileCheck,
  Copy,
  Download,
  ExternalLink,
} from 'lucide-react';
import { api } from '@/lib/api';
import { archiveReasonQuery } from '@/lib/archive';
import { parseApiError } from '@/lib/errorParser';
import { notificationTarget } from '@/lib/notificationLinks';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { CheckboxBox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Select } from '@/components/ui/Select';
import { ResourceSelect } from '@/components/ui/ResourceSelect';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { TableActions } from '@/components/ui/TableActions';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { toast } from '@/components/ui/Toast';
import { generateWhatsAppUrl, copyToClipboard } from '@/lib/whatsapp';
import {
  floorLabel,
  roomLabel,
  roomSublabel,
  tenantLabel,
  tenantSublabel,
} from '@/lib/resource-select-presets';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { INotification, INotificationType } from '@pg/types';

type TargetFilter = 'all' | 'floor' | 'room' | 'individual';

interface SelectedTarget {
  id: string;
  label: string;
}

interface NotificationForm {
  targetType: TargetFilter;
  targets: SelectedTarget[];
  title: string;
  body: string;
  type: INotificationType;
  sendPush: boolean;
}

const emptyForm: NotificationForm = {
  targetType: 'all',
  targets: [],
  title: '',
  body: '',
  type: 'announcement',
  sendPush: true,
};

const typeIconsMap: Record<INotificationType, React.ReactNode> = {
  announcement: <Megaphone className="h-4 w-4" />,
  emergency: <AlertTriangle className="h-4 w-4 text-(--color-danger-500)" />,
  payment_reminder: <CreditCard className="h-4 w-4 text-(--color-warning-500)" />,
  payment_verified: <Check className="h-4 w-4 text-(--color-success-500)" />,
  complaint_update: <MessageSquare className="h-4 w-4" />,
  service_update: <Wrench className="h-4 w-4" />,
  electricity_bill: <Zap className="h-4 w-4" />,
  welcome: <Waves className="h-4 w-4" />,
  meal_feedback: <Utensils className="h-4 w-4" />,
  kyc_uploaded: <FileCheck className="h-4 w-4" />,
};

const typeOptions: { value: INotificationType; label: string }[] = [
  { value: 'announcement', label: 'Announcement' },
  { value: 'emergency', label: 'Emergency' },
  { value: 'payment_reminder', label: 'Payment Reminder' },
  { value: 'payment_verified', label: 'Payment Verified' },
  { value: 'complaint_update', label: 'Complaint Update' },
  { value: 'service_update', label: 'Service Update' },
  { value: 'electricity_bill', label: 'Electricity Bill' },
  { value: 'welcome', label: 'Welcome' },
  { value: 'meal_feedback', label: 'Meal Feedback' },
];

function NotificationsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const typeParam = (searchParams.get('type') ?? '') as INotificationType | '';
  const statusParam = (
    searchParams.get('status') === 'unread' || searchParams.get('status') === 'all'
      ? searchParams.get('status')
      : ''
  ) as '' | 'unread' | 'all';

  const [activeTab, setActiveTab] = useState<'compose' | 'history'>(
    tabParam === 'compose' ? 'compose' : 'history',
  );
  const [prevTabParam, setPrevTabParam] = useState<string | null>(tabParam);
  const [prevTypeParam, setPrevTypeParam] = useState<INotificationType | ''>(typeParam);
  const [prevStatusParam, setPrevStatusParam] = useState<'' | 'unread' | 'all'>(statusParam);

  const [form, setForm] = useState<NotificationForm>(emptyForm);
  const [sending, setSending] = useState(false);
  const [sendSuccess, setSendSuccess] = useState(false);
  // Outcome of the last write, as reported by the office.
  const [writeResult, setWriteResult] = useState('');
  const [targetError, setTargetError] = useState('');
  const [pickerValue, setPickerValue] = useState('');

  // History state
  const [notifications, setNotifications] = useState<INotification[]>([]);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [total, setTotal] = useState(0);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [filterType, setFilterType] = useState<INotificationType | ''>(typeParam);
  const [filterStatus, setFilterStatus] = useState<'' | 'unread' | 'all'>(statusParam);
  const [deleteTarget, setDeleteTarget] = useState<INotification | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Follow query parameter changes during render instead of in an effect.
  if (prevTabParam !== tabParam) {
    setPrevTabParam(tabParam);
    if (tabParam === 'history' || tabParam === 'compose') {
      setActiveTab(tabParam);
    }
  }
  if (prevTypeParam !== typeParam) {
    setPrevTypeParam(typeParam);
    setFilterType(typeParam);
    setPage(1);
  }
  if (prevStatusParam !== statusParam) {
    setPrevStatusParam(statusParam);
    setFilterStatus(statusParam);
    setPage(1);
  }

  useEffect(() => {
    const next = new URLSearchParams();
    next.set('tab', activeTab);
    if (filterType) next.set('type', filterType);
    if (filterStatus) next.set('status', filterStatus);
    const nextQuery = next.toString();

    const current = new URLSearchParams();
    if (tabParam === 'compose' || tabParam === 'history') current.set('tab', tabParam);
    if (typeParam) current.set('type', typeParam);
    if (statusParam) current.set('status', statusParam);

    if (nextQuery !== current.toString()) {
      router.replace(`${pathname}?${nextQuery}`, { scroll: false });
    }
  }, [activeTab, filterType, filterStatus, tabParam, typeParam, statusParam, pathname, router]);

  const handleDelete = async (reason?: string) => {
    if (!deleteTarget) return;
    const deleted = deleteTarget;
    setDeleting(true);
    try {
      await api.delete(`notifications/${deleted.id}${archiveReasonQuery(reason)}`).json();
      setDeleteTarget(null);
      // Re-read the office: the history table below is the office's list, so a
      // deleted notification disappears from it only if the office dropped it.
      const remaining = await fetchHistory();
      setWriteResult(
        remaining.some((n) => n.id === deleted.id)
          ? `Deleted. The office still lists "${deleted.title}" in the notification history.`
          : `Deleted. The office no longer lists "${deleted.title}" in the notification history.`,
      );
    } catch {
      toast.error('Failed to delete notification');
    } finally {
      setDeleting(false);
    }
  };
  const fetchHistory = useCallback(async (): Promise<INotification[]> => {
    setLoadingHistory(true);
    try {
      const params: Record<string, string | number> = { page, limit: perPage };
      if (filterType) params.type = filterType;
      if (filterStatus) params.status = filterStatus;
      const res = await api.get('notifications', { searchParams: params }).json<{
        success: boolean;
        data: INotification[];
        meta: { page: number; limit: number; total: number; totalPages: number };
      }>();
      setNotifications(res.data);
      setTotal(res.meta.total);
      setHistoryError('');
      return res.data;
    } catch (err) {
      setNotifications([]);
      setHistoryError((await parseApiError(err)).message);
      return [];
    } finally {
      setLoadingHistory(false);
    }
  }, [page, perPage, filterType, filterStatus]);

  const handleExportCsv = () => {
    if (notifications.length === 0) return;
    const headers = [
      'Title',
      'Type',
      'Target Type',
      'Recipients Count',
      'Unread Count',
      'Sent Date',
    ];
    const escapeCsv = (val: unknown) => {
      let str = String(val ?? '');
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = notifications.map((n) => [
      escapeCsv(n.title),
      escapeCsv(n.type),
      escapeCsv(n.targetType),
      escapeCsv(
        n.targetType === 'all'
          ? (n.recipientUserIds?.length ?? n.unreadBy?.length ?? 0)
          : (n.targetIds?.length ?? 0),
      ),
      escapeCsv(n.unreadBy?.length ?? 0),
      escapeCsv(n.sentAt ? new Date(n.sentAt).toISOString().slice(0, 10) : '—'),
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `notifications-history-${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (activeTab === 'history') {
      fetchHistory();
    }
  }, [activeTab, fetchHistory]);

  const addTarget = (id: string, label?: string) => {
    if (!id) return;
    const displayLabel = label?.trim() || 'Selected target';
    setForm((prev) =>
      prev.targets.some((t) => t.id === id)
        ? prev
        : { ...prev, targets: [...prev.targets, { id, label: displayLabel }] },
    );
    setPickerValue('');
    setTargetError('');
  };

  const removeTarget = (id: string) => {
    setForm((prev) => ({
      ...prev,
      targets: prev.targets.filter((t) => t.id !== id),
    }));
  };

  const handleSend = async () => {
    if (!form.title.trim() || !form.body.trim()) {
      toast.error('Title and message are required');
      return;
    }
    if (form.targetType !== 'all' && form.targets.length === 0) {
      setTargetError(
        form.targetType === 'floor'
          ? 'Select at least one floor'
          : form.targetType === 'room'
            ? 'Select at least one room'
            : 'Select at least one tenant',
      );
      toast.error('Select at least one target for this audience');
      return;
    }
    setTargetError('');
    setSending(true);
    setSendSuccess(false);
    try {
      const res = await api
        .post('notifications', {
          json: {
            targetType: form.targetType,
            targetIds: form.targets.map((t) => t.id),
            title: form.title,
            body: form.body,
            type: form.type,
            sendPush: form.sendPush,
          },
        })
        .json<{ success: boolean; data?: INotification }>();
      setSendSuccess(true);
      setForm(emptyForm);
      setPickerValue('');
      // The office's own answer: how many recipients it matched and how many
      // are still unread. The history tab re-reads the office's list.
      const recipientCount = res.data?.recipientUserIds?.length ?? 0;
      const unreadCount = res.data?.unreadBy?.length ?? 0;
      setWriteResult(
        `Sent. The office delivered this broadcast to ${recipientCount} recipient(s); ${unreadCount} have not read it yet. The history tab shows the office's list.`,
      );
      setTimeout(() => setSendSuccess(false), 3000);
    } catch (err) {
      const parsed = await parseApiError(err);
      toast.error(parsed.message);
    } finally {
      setSending(false);
    }
  };

  const targetIcons: Record<TargetFilter, React.ReactNode> = {
    all: <Users className="h-4 w-4" />,
    floor: <Building2 className="h-4 w-4" />,
    room: <DoorOpen className="h-4 w-4" />,
    individual: <User className="h-4 w-4" />,
  };

  const targetLabels: Record<TargetFilter, string> = {
    all: 'All Tenants',
    floor: 'By Floor',
    room: 'By Room',
    individual: 'Specific Tenant',
  };

  const historyColumns: DataTableColumn<INotification>[] = [
    {
      header: 'Title',
      accessor: (row) => (
        <span className="font-semibold text-(--color-text-primary)">{row.title}</span>
      ),
    },
    {
      header: 'Type',
      accessor: (row) => (
        <span className="inline-flex items-center gap-1.5">
          {typeIconsMap[row.type] ?? <Bell className="h-4 w-4" />}
          <span className="text-(--color-text-secondary) capitalize">
            {row.type.replace(/_/g, ' ')}
          </span>
        </span>
      ),
    },
    {
      header: 'Target',
      accessor: (row) => (
        <span className="text-(--color-text-secondary)">
          {targetLabels[row.targetType as TargetFilter] ?? row.targetType}
          {row.targetIds.length > 0 && (
            <span className="text-(--color-text-muted)"> ({row.targetIds.length})</span>
          )}
        </span>
      ),
    },
    {
      header: 'Sent At',
      accessor: (row) => (
        <span className="text-(--color-text-secondary)">
          {new Date(row.sentAt).toLocaleDateString(getActiveRegionalProfile().locale, {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      ),
    },
    {
      header: 'Status',
      accessor: (row) =>
        row.unreadBy.length > 0 ? (
          <StatusBadge variant="warning" label={`${row.unreadBy.length} unread`} />
        ) : (
          <StatusBadge variant="success" label="All read" />
        ),
    },
    {
      header: 'Actions',
      accessor: (row) => {
        const directTarget = notificationTarget(row);
        return (
          <TableActions
            onView={() => router.push(`/notifications/${row.id}`)}
            onEdit={() => router.push(`/notifications/${row.id}/edit`)}
            onDelete={() => setDeleteTarget(row)}
            extra={
              directTarget
                ? [
                    {
                      label: directTarget.label,
                      icon: <ExternalLink className="h-3.5 w-3.5" />,
                      onClick: () => router.push(directTarget.href),
                    },
                  ]
                : undefined
            }
          />
        );
      },
      className: 'w-[130px]',
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Notifications"
        description="Broadcast announcements and manage notification history"
      />

      {writeResult && (
        <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-card-bg) px-4 py-3 text-xs font-semibold text-(--color-text-secondary)">
          {writeResult}
        </div>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Notification views"
        className="mb-6 flex gap-1 rounded-xl border border-(--border-color) bg-(--color-field-bg) p-1 shadow-(--shadow-xs)"
      >
        <button
          role="tab"
          id="tab-compose"
          aria-selected={activeTab === 'compose'}
          aria-controls="panel-compose"
          onClick={() => setActiveTab('compose')}
          className={`font-display flex-1 rounded-lg px-4 py-2 text-sm font-bold transition-all duration-(--transition-duration) ${
            activeTab === 'compose'
              ? 'bg-(--color-card-bg) text-(--color-text-primary) shadow-(--shadow-button)'
              : 'text-(--color-text-muted) hover:text-(--color-text-secondary)'
          }`}
        >
          <Send className="mr-2 inline-block h-4 w-4" />
          Compose
        </button>
        <button
          role="tab"
          id="tab-history"
          aria-selected={activeTab === 'history'}
          aria-controls="panel-history"
          onClick={() => setActiveTab('history')}
          className={`font-display flex-1 rounded-lg px-4 py-2 text-sm font-bold transition-all duration-(--transition-duration) ${
            activeTab === 'history'
              ? 'bg-(--color-card-bg) text-(--color-text-primary) shadow-(--shadow-button)'
              : 'text-(--color-text-muted) hover:text-(--color-text-secondary)'
          }`}
        >
          <Bell className="mr-2 inline-block h-4 w-4" />
          History
        </button>
      </div>

      {/* Compose Tab */}
      {activeTab === 'compose' && (
        <div
          role="tabpanel"
          id="panel-compose"
          aria-labelledby="tab-compose"
          className="rounded-xl border border-(--border-color) bg-(--color-card-bg) p-6 shadow-(--shadow-card)"
        >
          <div className="grid gap-5">
            {/* Target Type */}
            <div>
              <label className="text-13 mb-2 block font-semibold text-(--color-text-primary)">
                Target Audience
              </label>
              <div className="grid grid-cols-4 gap-2">
                {(Object.keys(targetLabels) as TargetFilter[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setForm({ ...form, targetType: key, targets: [] });
                      setPickerValue('');
                      setTargetError('');
                    }}
                    className={`flex items-center justify-center gap-2 rounded-lg border-[length:var(--bw-default)] border-(--border-color) px-3 py-2 text-xs font-semibold transition-all duration-(--transition-duration) active:scale-(--active-press-scale) ${
                      form.targetType === key
                        ? 'bg-(--color-brand-500) text-(--color-on-brand) shadow-(--shadow-button)'
                        : 'bg-(--color-field-bg) text-(--color-text-secondary) hover:bg-(--color-surface-100)'
                    }`}
                  >
                    {targetIcons[key]}
                    {targetLabels[key]}
                  </button>
                ))}
              </div>
              {form.targetType === 'all' && (
                <p className="mt-2 text-xs text-(--color-text-muted)">
                  Broadcasts facility-wide to all active PG residents (tenants). Excludes staff and
                  guardians.
                </p>
              )}
            </div>

            {/* Target pickers (required when audience is not all) */}
            {form.targetType !== 'all' && (
              <div className="space-y-2">
                {form.targetType === 'floor' && (
                  <ResourceSelect
                    label="Add floor"
                    endpoint="floors"
                    value={pickerValue}
                    onChange={addTarget}
                    placeholder="Select a floor to include..."
                    labelKey={floorLabel}
                    error={targetError}
                    helperText="Required: pick one or more floors. Recipients are tenants on those floors."
                  />
                )}
                {form.targetType === 'room' && (
                  <ResourceSelect
                    label="Add room"
                    endpoint="rooms?isActive=true"
                    value={pickerValue}
                    onChange={addTarget}
                    placeholder="Select a room to include..."
                    labelKey={roomLabel}
                    sublabelFn={roomSublabel}
                    error={targetError}
                    helperText="Required: pick one or more rooms. Recipients are tenants in those rooms."
                  />
                )}
                {form.targetType === 'individual' && (
                  <ResourceSelect
                    label="Add tenant"
                    endpoint="tenants?isActive=true"
                    value={pickerValue}
                    onChange={addTarget}
                    placeholder="Select a tenant to notify..."
                    valueKey="userId"
                    labelKey={(item) => tenantLabel(item as Parameters<typeof tenantLabel>[0])}
                    sublabelFn={(item) =>
                      tenantSublabel(item as Parameters<typeof tenantSublabel>[0])
                    }
                    error={targetError}
                    helperText="Required: pick one or more tenants (uses their user account IDs)."
                  />
                )}
                {form.targets.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {form.targets.map((target) => (
                      <button
                        key={target.id}
                        type="button"
                        onClick={() => removeTarget(target.id)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-(--border-color) bg-(--color-field-bg) px-2.5 py-1 text-xs font-medium text-(--color-text-secondary) hover:border-(--color-danger-300) hover:text-(--color-danger-600)"
                        title={`Remove ${target.label}`}
                        aria-label={`Remove ${target.label}`}
                      >
                        <span className="max-w-[14rem] truncate">{target.label}</span>
                        <span aria-hidden="true">×</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Type */}
            <div>
              <label className="text-13 mb-2 block font-semibold text-(--color-text-primary)">
                Notification Type
              </label>
              <div className="grid grid-cols-3 gap-2">
                {typeOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setForm({ ...form, type: opt.value })}
                    className={`flex items-center gap-2 rounded-lg border-[length:var(--bw-default)] border-(--border-color) px-3 py-2 text-xs font-semibold transition-all duration-(--transition-duration) active:scale-(--active-press-scale) ${
                      form.type === opt.value
                        ? 'bg-(--color-text-primary) text-(--color-card-bg) shadow-(--shadow-button)'
                        : 'bg-(--color-field-bg) text-(--color-text-secondary) hover:bg-(--color-surface-100)'
                    }`}
                  >
                    {typeIconsMap[opt.value]}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Title */}
            <Input
              label="Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              maxLength={200}
              placeholder="Notification title..."
            />

            {/* Body */}
            <Textarea
              label="Message"
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              maxLength={2000}
              rows={4}
              hint={`${form.body.length}/2000`}
              placeholder="Notification message..."
            />

            {/* WhatsApp Share Preview for Emergency */}
            {form.type === 'emergency' &&
              (() => {
                const whatsappUrl = generateWhatsAppUrl(
                  '',
                  `EMERGENCY: ${form.title}\n${form.body}`,
                );
                return (
                  <div className="mt-1 rounded-lg border-[length:var(--bw-default)] border-(--color-warning-500) bg-(--color-warning-50) p-4">
                    <p className="mb-2 text-xs font-semibold tracking-wider text-(--color-text-primary) uppercase">
                      WhatsApp Share Preview
                    </p>
                    <div className="flex items-center gap-2">
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 truncate font-mono text-xs text-(--color-brand-600) underline"
                      >
                        {whatsappUrl}
                      </a>
                      <Button
                        variant="outline"
                        size="sm"
                        type="button"
                        onClick={() => {
                          copyToClipboard(whatsappUrl);
                          toast.success('WhatsApp link copied to clipboard');
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy link
                      </Button>
                    </div>
                  </div>
                );
              })()}

            {/* Send Push Toggle */}
            <div className="flex items-center gap-3">
              <label className="flex cursor-pointer items-center gap-2">
                <CheckboxBox
                  checked={form.sendPush}
                  onChange={(e) => setForm({ ...form, sendPush: e.target.checked })}
                />
                <span className="text-sm text-(--color-text-primary)">
                  Send push notification via ntfy.sh
                </span>
              </label>
            </div>

            {/* Send Button */}
            <div className="flex items-center justify-end gap-3 border-t-[length:var(--bw-strong)] border-t-(--color-surface-200) pt-5">
              <Button
                variant="outline"
                type="button"
                onClick={() => {
                  setForm(emptyForm);
                  setPickerValue('');
                  setTargetError('');
                }}
              >
                Clear
              </Button>
              <Button
                type="button"
                loading={sending}
                disabled={
                  !form.title.trim() ||
                  !form.body.trim() ||
                  (form.targetType !== 'all' && form.targets.length === 0)
                }
                onClick={handleSend}
              >
                <Send className="h-4 w-4" />
                {sendSuccess ? 'Sent Successfully!' : 'Send Notification'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* History Tab */}
      {activeTab === 'history' && (
        <div role="tabpanel" id="panel-history" aria-labelledby="tab-history" className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <Select
              value={filterType}
              onChange={(e) => {
                setFilterType(e.target.value as INotificationType | '');
                setPage(1);
              }}
              size="compact"
              className="w-auto min-w-[13rem]"
              options={[
                { value: '', label: 'All Types' },
                ...typeOptions.map((opt) => ({ value: opt.value, label: opt.label })),
              ]}
            />
            <Select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value as '' | 'unread' | 'all');
                setPage(1);
              }}
              size="compact"
              className="w-auto min-w-[10rem]"
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'unread', label: 'Unread only' },
                { value: 'all', label: 'All (incl. read)' },
              ]}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={notifications.length === 0}
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <span className="ml-auto font-mono text-xs text-(--color-text-muted)">
              {total} notification{total !== 1 ? 's' : ''}
            </span>
          </div>

          {historyError ? (
            <ErrorBanner message={historyError} onRetry={() => void fetchHistory()} />
          ) : null}

          <DataTable
            columns={historyColumns}
            data={notifications}
            keyExtractor={(row) => row.id}
            isLoading={loadingHistory}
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
              historyError ? null : (
                <EmptyState
                  icon={<Bell className="h-12 w-12" />}
                  title="No notifications sent yet"
                  description="A broadcast reaches every resident's phone at once. Compose one and it appears here with its read count."
                  action={{
                    label: 'Compose a notification',
                    onClick: () => setActiveTab('compose'),
                  }}
                />
              )
            }
            mobileCardRenderer={(row) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-sm font-semibold text-(--color-text-primary)">
                    {row.title}
                  </span>
                  {row.unreadBy.length > 0 ? (
                    <StatusBadge variant="warning" label={`${row.unreadBy.length} unread`} />
                  ) : (
                    <StatusBadge variant="success" label="All read" />
                  )}
                </div>
                <p className="line-clamp-2 text-xs text-(--color-text-secondary)">{row.body}</p>
                <div className="flex items-center gap-3 text-xs text-(--color-text-muted)">
                  <span className="inline-flex items-center gap-1 capitalize">
                    {typeIconsMap[row.type] ?? <Bell className="h-3.5 w-3.5" />}
                    {row.type.replace(/_/g, ' ')}
                  </span>
                  <span>{targetLabels[row.targetType as TargetFilter] ?? row.targetType}</span>
                  <span>
                    {new Date(row.sentAt).toLocaleDateString(getActiveRegionalProfile().locale, {
                      day: '2-digit',
                      month: 'short',
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-1 pt-1">
                  {(() => {
                    const directTarget = notificationTarget(row);
                    return (
                      <TableActions
                        onView={() => router.push(`/notifications/${row.id}`)}
                        onEdit={() => router.push(`/notifications/${row.id}/edit`)}
                        onDelete={() => setDeleteTarget(row)}
                        extra={
                          directTarget
                            ? [
                                {
                                  label: directTarget.label,
                                  icon: <ExternalLink className="h-3.5 w-3.5" />,
                                  onClick: () => router.push(directTarget.href),
                                },
                              ]
                            : undefined
                        }
                      />
                    );
                  })()}
                </div>
              </div>
            )}
          />
        </div>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title="Archive notification"
        message={`Archive "${deleteTarget?.title}"? It leaves tenant inboxes and the active notice list. The office keeps the archived notice and its audit entry.`}
        confirmLabel="Archive"
        requireReason
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-[length:var(--bw-strong)] border-(--border-color) border-t-(--color-brand-500)" />
        </div>
      }
    >
      <NotificationsContent />
    </Suspense>
  );
}

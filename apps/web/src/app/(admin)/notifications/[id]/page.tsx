'use client';

import { getActiveRegionalProfile } from '@/lib/regional';
import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Calendar,
  Target,
  Info,
  MessageCircle,
  Pencil,
  Archive,
  Users,
  CheckCircle2,
  Clock,
  Share2,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { api } from '@/lib/api';
import { humanizeMonthText } from '@/lib/format';
import { archiveReasonQuery } from '@/lib/archive';
import { errorMessage } from '@/lib/query';
import { useApiQuery } from '@/hooks/useApiQuery';
import { parseApiError } from '@/lib/errorParser';
import { isRawObjectId, notificationTarget } from '@/lib/notificationLinks';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { FormPage } from '@/components/ui/FormPage';
import { DetailCard, DetailList, DetailRow } from '@/components/ui/DetailCard';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { toast } from '@/components/ui/Toast';
import { generateWhatsAppUrl, copyToClipboard } from '@/lib/whatsapp';
import type { INotification } from '@pg/types';

function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString(getActiveRegionalProfile().locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

const NOTIFICATION_KEY = ['notifications', 'detail'] as const;
// The notification history list and this record live under the same
// `['notifications']` prefix, so one invalidation re-reads every notification view.
const NOTIFICATIONS_PREFIX = ['notifications'] as const;

export default function NotificationDetailPage() {
  const router = useRouter();
  const params = useParams();
  const queryClient = useQueryClient();
  const id = params.id as string;

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    data: notification = null,
    isPending: isLoading,
    error: queryError,
  } = useApiQuery<INotification | null>([NOTIFICATION_KEY, id], `notifications/${id}`, {
    enabled: !!id,
  });

  const error = errorMessage(queryError);

  const handleDelete = async (reason?: string) => {
    setIsDeleting(true);
    try {
      await api.delete(`notifications/${id}${archiveReasonQuery(reason)}`).json();
      // Invalidate before the navigation: the destination history must show
      // the office's list, and a navigation unmounts this page.
      await queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_PREFIX });
      router.push('/notifications?tab=history');
    } catch (err) {
      toast.error((await parseApiError(err)).message);
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  if (!isLoading && (error || !notification)) {
    return (
      <FormPage
        title="Notification Details"
        description="View notification information"
        backHref="/notifications?tab=history"
        error={error || 'Notification not found'}
        maxWidth="full"
      />
    );
  }

  const formatType = (type: string) =>
    type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  const notifId = notification?.id || (notification as unknown as { _id?: string })?._id || id;
  const recipientCount = notification?.recipientUserIds?.length ?? 0;
  const unreadCount = notification?.unreadBy?.length ?? 0;
  const readCount = Math.max(0, recipientCount - unreadCount);
  const readPercent = recipientCount > 0 ? Math.round((readCount / recipientCount) * 100) : 100;
  const primaryTarget = notification ? notificationTarget(notification) : null;

  return (
    <FormPage
      title={notification?.title ?? 'Notification Details'}
      description={notification ? 'Broadcast record' : undefined}
      backHref="/notifications?tab=history"
      isLoading={isLoading}
      maxWidth="full"
      actions={
        notification ? (
          <div className="flex items-center gap-2">
            {primaryTarget && (
              <Button variant="primary" onClick={() => router.push(primaryTarget.href)}>
                <ExternalLink className="h-4 w-4" />
                {primaryTarget.label}
              </Button>
            )}
            <Button variant="outline" onClick={() => router.push(`/notifications/${notifId}/edit`)}>
              <Pencil className="h-4 w-4" />
              Edit Notification
            </Button>
            <Button variant="danger" onClick={() => setShowDeleteModal(true)}>
              <Archive className="h-4 w-4" />
              Archive
            </Button>
          </div>
        ) : undefined
      }
      badge={
        notification ? (
          <StatusBadge
            variant={unreadCount > 0 ? 'warning' : 'success'}
            label={unreadCount > 0 ? `${unreadCount} Unread` : 'All Read'}
          />
        ) : undefined
      }
    >
      {notification && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <DetailCard title="Category & Type" icon={<Bell />}>
              <div className="space-y-1">
                <p className="text-base font-bold text-(--color-text-primary)">
                  {formatType(notification.type)}
                </p>
                <p className="text-xs text-(--color-text-muted)">
                  Sent on {formatDateTime(notification.sentAt || notification.createdAt)}
                </p>
              </div>
            </DetailCard>

            <DetailCard title="Target Audience" icon={<Target />}>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-(--color-text-primary) capitalize">
                    {notification.targetType === 'all'
                      ? 'All Active Tenants'
                      : `By ${notification.targetType}`}
                  </span>
                  {notification.targetIds?.length > 0 && (
                    <span className="rounded-full bg-(--color-surface-100) px-2 py-0.5 font-mono text-xs font-medium text-(--color-text-secondary)">
                      {notification.targetIds.length} target
                      {notification.targetIds.length !== 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                {notification.resolvedTargets && notification.resolvedTargets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {notification.resolvedTargets.map((target) =>
                      target.href ? (
                        <Link
                          key={target.id}
                          href={target.href}
                          className="inline-flex items-center gap-1 rounded-md border border-(--border-color) bg-(--color-field-bg) px-2 py-0.5 text-xs font-semibold text-(--color-brand-600) transition-colors hover:border-(--color-brand-400) hover:underline"
                        >
                          {target.label}
                        </Link>
                      ) : (
                        <span
                          key={target.id}
                          className="inline-flex items-center rounded-md border border-(--border-color) bg-(--color-field-bg) px-2 py-0.5 text-xs font-medium text-(--color-text-muted)"
                        >
                          {target.label}
                        </span>
                      ),
                    )}
                  </div>
                )}
              </div>
            </DetailCard>
          </div>

          <DetailCard title="Delivery & Read Breakdown" icon={<Users />}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-(--border-color) bg-(--color-field-bg) p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-(--color-text-muted)">
                  <Users className="h-3.5 w-3.5" />
                  Total Recipients
                </div>
                <p className="mt-1 text-2xl font-extrabold text-(--color-text-primary)">
                  {recipientCount}
                </p>
                <p className="text-2xs text-(--color-text-muted)">
                  Active tenants matched at broadcast
                </p>
              </div>

              <div className="rounded-lg border border-(--border-color) bg-(--color-field-bg) p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-(--color-success-600)">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Read Receipts
                </div>
                <p className="mt-1 text-2xl font-extrabold text-(--color-success-600)">
                  {readCount}
                </p>
                <p className="text-2xs text-(--color-text-muted)">{readPercent}% completion rate</p>
              </div>

              <div className="rounded-lg border border-(--border-color) bg-(--color-field-bg) p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-(--color-warning-600)">
                  <Clock className="h-3.5 w-3.5" />
                  Pending Read
                </div>
                <p className="mt-1 text-2xl font-extrabold text-(--color-warning-600)">
                  {unreadCount}
                </p>
                <p className="text-2xs text-(--color-text-muted)">Tenants yet to acknowledge</p>
              </div>
            </div>
          </DetailCard>

          <DetailCard title="Notification Message" icon={<MessageCircle />}>
            <div className="rounded-lg border border-(--border-color) bg-(--color-field-bg) p-4">
              <h4 className="text-base font-bold text-(--color-text-primary)">
                {notification.title}
              </h4>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-(--color-text-secondary)">
                {notification.body}
              </p>
            </div>
          </DetailCard>

          {/* WhatsApp share for emergency alerts */}
          {notification.type === 'emergency' && (
            <div className="rounded-xl border border-(--color-warning-500) bg-(--color-warning-50) p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h4 className="flex items-center gap-2 text-sm font-bold text-(--color-text-primary)">
                    <Share2 className="h-4 w-4 text-(--color-warning-600)" />
                    WhatsApp Broadcast Share
                  </h4>
                  <p className="mt-0.5 text-xs text-(--color-text-secondary)">
                    Share this emergency alert via WhatsApp Web or Mobile
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  type="button"
                  onClick={() => {
                    const url = generateWhatsAppUrl(
                      '',
                      `[EMERGENCY] ${notification.title}\n\n${notification.body}`,
                    );
                    copyToClipboard(url);
                    toast.success('WhatsApp link copied to clipboard');
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy WhatsApp Link
                </Button>
              </div>
            </div>
          )}

          <DetailCard title="System Information" icon={<Info />}>
            <DetailList>
              <DetailRow
                label="Sent At"
                value={
                  <span className="inline-flex items-center gap-1 font-mono text-xs">
                    <Calendar className="h-3.5 w-3.5 text-(--color-text-muted)" />
                    {formatDateTime(notification.sentAt || notification.createdAt)}
                  </span>
                }
              />
              <DetailRow
                label="Target Scope"
                value={<span className="font-semibold capitalize">{notification.targetType}</span>}
              />
              <DetailRow
                label="Read Status"
                value={
                  <StatusBadge
                    variant={unreadCount > 0 ? 'warning' : 'success'}
                    label={
                      unreadCount > 0 ? `${unreadCount} unacknowledged` : 'Acknowledged by all'
                    }
                  />
                }
              />
            </DetailList>
          </DetailCard>

          {notification.data && Object.keys(notification.data).length > 0 && (
            <DetailCard title="Payload" icon={<Info />}>
              <DetailList>
                {Object.entries(notification.data).map(([key, value]) => {
                  const resolved = notification.resolvedPayload?.[key];
                  const rowLabel = key
                    .replace(/Id$/, '')
                    .replace(/([A-Z])/g, ' $1')
                    .replace(/^./, (c) => c.toUpperCase());

                  let renderedValue: React.ReactNode;
                  if (resolved) {
                    renderedValue = resolved.href ? (
                      <Link
                        href={resolved.href}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-(--color-brand-600) underline underline-offset-2 hover:text-(--color-brand-700)"
                      >
                        {resolved.label}
                      </Link>
                    ) : (
                      <span className="text-xs font-medium text-(--color-text-muted)">
                        {resolved.label}
                      </span>
                    );
                  } else if (key === 'url' && typeof value === 'string') {
                    renderedValue = (
                      <a
                        href={value}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-xs break-all text-(--color-brand-600) underline underline-offset-2"
                      >
                        {value}
                      </a>
                    );
                  } else if (isRawObjectId(value)) {
                    renderedValue = (
                      <span className="text-xs font-medium text-(--color-text-muted)">
                        Unavailable record
                      </span>
                    );
                  } else {
                    renderedValue = (
                      <span className="font-mono text-xs break-all">
                        {humanizeMonthText(value)}
                      </span>
                    );
                  }

                  return <DetailRow key={key} label={rowLabel} value={renderedValue} />;
                })}
              </DetailList>
            </DetailCard>
          )}
        </div>
      )}

      {notification && (
        <ConfirmModal
          open={showDeleteModal}
          title="Archive notification"
          message={`Archive "${notification.title}"? It leaves tenant inboxes and the active notice list. The office keeps the archived notice and its audit entry.`}
          confirmLabel="Archive"
          requireReason
          variant="danger"
          loading={isDeleting}
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </FormPage>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  CreditCard,
  User,
  Home,
  Calendar,
  FileText,
  Receipt,
  CheckCircle2,
  XCircle,
  MessageCircle,
  History,
  Hash,
  Pencil,
  Copy,
  Check,
  ExternalLink,
  Scale,
} from 'lucide-react';
import { api } from '@/lib/api';
import { parseApiError } from '@/lib/errorParser';
import { errorMessage } from '@/lib/query';
import { useApiQuery } from '@/hooks/useApiQuery';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { StatusStepper } from '@/components/ui/StatusStepper';
import { TextSkeleton } from '@/components/ui/Skeleton';
import { Timeline } from '@/components/ui/Timeline';
import { FormPage } from '@/components/ui/FormPage';
import { ContentFrame } from '@/components/ui/ContentFrame';
import { DetailCard, DetailList, DetailRow } from '@/components/ui/DetailCard';
import { Modal } from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import {
  buildPaymentReceipt,
  ReceiptDocument,
  type PaymentReceiptSource,
} from '@/components/admin/ReceiptDocument';
import {
  VerifyPaymentModal,
  type VerifyPaymentTarget,
} from '@/components/admin/VerifyPaymentModal';
import { StatCard } from '@/components/ui/StatCard';
import { surfaceCardClass, surfaceNestedClass } from '@/lib/field-styles';
import { generateWhatsAppUrl } from '@/lib/whatsapp';
import { clsx } from 'clsx';

interface PaymentDetail {
  _id: string;
  tenant?: {
    _id: string;
    bedId?: string | null;
    user?: { name: string; phone?: string; email?: string };
    userId?: { name: string; phone?: string; email?: string };
    room?: {
      _id: string;
      roomNumber: string;
      floor?: { label?: string; floorNumber?: number } | null;
    };
    roomId?: {
      _id: string;
      roomNumber: string;
      floor?: { label?: string; floorNumber?: number } | null;
    };
  };
  tenantId?:
    | {
        _id: string;
        bedId?: string | null;
        user?: { name: string; phone?: string; email?: string };
        userId?: { name: string; phone?: string; email?: string };
        room?: {
          _id: string;
          roomNumber: string;
          floor?: { label?: string; floorNumber?: number } | null;
        };
        roomId?: {
          _id: string;
          roomNumber: string;
          floor?: { label?: string; floorNumber?: number } | null;
        };
      }
    | string;
  amount: number;
  method: string;
  type: string;
  status: string;
  notes?: string;
  paidAt?: string;
  createdAt: string;
  dueDate?: string;
  invoiceId?:
    | string
    | {
        _id: string;
        invoiceNumber?: string;
        month?: string;
        totalAmount?: number;
      };
  invoiceNumber?: string;
  screenshotUrl?: string;
  utrNumber?: string;
  verifiedBy?: { name?: string } | string;
  voidedBy?: { name?: string } | string;
  voidedAt?: string;
  voidReason?: string;
}

interface AuditEvent {
  id: string;
  action: string;
  userId?: { name?: string } | string;
  timestamp: string;
  details?: Record<string, unknown>;
}

/** The money of the tenant, as the office computes it (GET /tenants/:id/dues). */
interface TenantDues {
  totalDue: number;
  depositHeld?: number;
  unpaidInvoices?: Array<{ _id: string; invoiceNumber: string; remaining?: number | null }>;
}

/** The money of the linked invoice, as the office computes it (GET /invoices/:id). */
interface InvoiceMoney {
  _id: string;
  invoiceNumber?: string;
  month?: string;
  status?: string;
  totalAmount?: number;
  /** The settled sum of the paid rows. */
  paidAmount?: number;
  /** The amount still due; null when the office did not report one. */
  balance?: number | null;
}

function formatCurrency(amount: number | null | undefined): string {
  if (amount == null) return '₹0';
  try {
    return '₹' + amount.toLocaleString('en-IN');
  } catch {
    return '₹' + amount;
  }
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

function formatMethod(method: string) {
  return method.replace(/_/g, ' ');
}

function formatType(type: string) {
  return type.charAt(0).toUpperCase() + type.slice(1);
}

function formatStatusLabel(status: string) {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function paymentStatusLabel(
  payment: Pick<PaymentDetail, 'status' | 'voidedAt' | 'voidedBy' | 'voidReason' | 'notes'>,
): string {
  const reversed =
    payment.status === 'cancelled' &&
    Boolean(
      payment.voidedAt ??
      payment.voidedBy ??
      payment.voidReason ??
      payment.notes?.includes('Void:'),
    );
  return reversed ? 'Reversed' : formatStatusLabel(payment.status);
}

function personName(value: { name?: string } | string | undefined): string | null {
  if (!value || typeof value === 'string') return null;
  return value.name ?? null;
}

function auditTitle(event: AuditEvent): string {
  switch (event.action) {
    case 'payment_verify':
      return event.details?.approved === true || event.details?.status === 'paid'
        ? 'Payment verified'
        : event.details?.source === 'offline'
          ? 'Offline payment recorded'
          : 'Verification updated';
    case 'update':
      return 'Payment updated';
    case 'delete':
      return 'Payment deleted';
    case 'create':
      return 'Payment created';
    default:
      return formatStatusLabel(event.action);
  }
}

function auditDescription(event: AuditEvent): string | undefined {
  const d = event.details;
  if (!d) return undefined;
  const parts: string[] = [];
  if (typeof d.amount === 'number') parts.push(formatCurrency(d.amount));
  if (typeof d.method === 'string') parts.push(String(d.method).replace(/_/g, ' '));
  if (typeof d.status === 'string') parts.push(String(d.status).replace(/_/g, ' '));
  if (typeof d.approved === 'boolean') parts.push(d.approved ? 'approved' : 'rejected');
  if (typeof d.notes === 'string' && d.notes) parts.push(`"${d.notes}"`);
  if (d.source) parts.push(`via ${String(d.source)}`);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

const PAYMENT_KEY = (id: string) => ['payments', id] as const;

const PAYMENT_EVENTS_KEY = (id: string) => ['payments', id, 'audit-logs'] as const;

const INVOICES_PREFIX = ['invoices'] as const;

const TENANT_DUES_KEY = (tenantId: string) => ['tenants', tenantId, 'dues'] as const;

const INVOICE_MONEY_KEY = (invoiceId: string) => ['invoices', invoiceId, 'money'] as const;

export default function PaymentDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receipt, setReceipt] = useState<PaymentReceiptSource | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [copiedUtr, setCopiedUtr] = useState(false);
  // Outcome of the last write, as reported by the office.
  const [writeResult, setWriteResult] = useState('');
  const queryClient = useQueryClient();

  const {
    data: payment = null,
    isPending: isLoading,
    error: queryError,
  } = useApiQuery<PaymentDetail>(PAYMENT_KEY(id), `payments/${id}`, { enabled: Boolean(id) });
  const queryErrorMessage = errorMessage(queryError);

  // Real activity trail from audit logs (falls back silently)
  const { data: eventsData, isPending: eventsLoading } = useApiQuery<AuditEvent[]>(
    PAYMENT_EVENTS_KEY(id),
    `audit-logs?resource=payment&resourceId=${id}&limit=25`,
    { enabled: Boolean(id) },
  );
  const events = Array.isArray(eventsData) ? eventsData : [];

  // The resident and the invoice this payment belongs to, read out of the
  // record the office sent.
  const tenantRaw = payment?.tenantId ?? payment?.tenant;
  const tenantObj = typeof tenantRaw === 'object' && tenantRaw !== null ? tenantRaw : undefined;
  const tenantId = tenantObj?._id ?? (typeof tenantRaw === 'string' ? tenantRaw : undefined);
  const invoiceObj =
    typeof payment?.invoiceId === 'object' && payment?.invoiceId !== null
      ? payment.invoiceId
      : undefined;
  const invoiceId =
    invoiceObj?._id ?? (typeof payment?.invoiceId === 'string' ? payment.invoiceId : undefined);

  /**
   * The money around this payment, read from the office.
   *
   * The tenant's dues answer "how much does this resident owe in total" and the
   * invoice answers "how much is left on the bill this payment settles". Both
   * numbers are the office's; the page never subtracts a paid amount from a
   * total to make them.
   */
  const { data: tenantDues = null, isPending: duesPending } = useApiQuery<TenantDues>(
    TENANT_DUES_KEY(tenantId ?? ''),
    `tenants/${tenantId}/dues`,
    { enabled: Boolean(tenantId) },
  );
  const { data: invoiceMoney = null, isPending: invoicePending } = useApiQuery<InvoiceMoney>(
    INVOICE_MONEY_KEY(invoiceId ?? ''),
    `invoices/${invoiceId}`,
    { enabled: Boolean(invoiceId) },
  );

  const loadReceipt = async () => {
    if (!payment) return;
    setReceiptLoading(true);
    try {
      const res = await api.get(`payments/${payment._id}/receipt`).json<{
        success: boolean;
        data: PaymentReceiptSource;
      }>();
      setReceipt(res.data);
      setReceiptOpen(true);
    } catch (err) {
      toast.error((await parseApiError(err)).message);
    } finally {
      setReceiptLoading(false);
    }
  };

  /**
   * Re-read the payment, its audit trail, the invoice it belongs to and the
   * dues of the resident. The page then renders the office state instead of a
   * locally asserted outcome.
   */
  const refreshAfterMutation = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: PAYMENT_KEY(id) }),
      queryClient.invalidateQueries({ queryKey: PAYMENT_EVENTS_KEY(id) }),
      queryClient.invalidateQueries({ queryKey: INVOICES_PREFIX }),
      ...(tenantId ? [queryClient.invalidateQueries({ queryKey: TENANT_DUES_KEY(tenantId) })] : []),
    ]);
  };

  const printReceipt = () => {
    window.print();
  };

  const copyUtr = async () => {
    if (!payment?.utrNumber) return;
    try {
      await navigator.clipboard.writeText(payment.utrNumber);
      setCopiedUtr(true);
      window.setTimeout(() => setCopiedUtr(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleVoid = async () => {
    if (!payment) return;
    setActionLoading('void');
    try {
      const res = await api
        .post(`payments/${payment._id}/void`, { json: {} })
        .json<{ success: boolean; data?: { status?: string } }>();
      setVoidOpen(false);
      await refreshAfterMutation();
      const serverStatus = res.data?.status?.replace(/_/g, ' ') ?? 'unknown';
      setWriteResult(
        `Void saved. Server status of the payment: ${serverStatus}. The invoice balance was re-read from the office.`,
      );
    } catch (err) {
      toast.error((await parseApiError(err)).message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleVerify = async (approved: boolean, notes: string) => {
    if (!payment) return;
    setVerifying(true);
    try {
      const res = await api
        .post(`payments/${payment._id}/verify`, { json: { approved, notes: notes || undefined } })
        .json<{ success: boolean; data?: { status?: string } }>();
      setVerifyOpen(false);
      await refreshAfterMutation();
      const serverStatus = res.data?.status?.replace(/_/g, ' ') ?? 'unknown';
      setWriteResult(
        approved
          ? `Verification saved. Server status of the payment: ${serverStatus}.`
          : `Rejection saved. Server status of the payment: ${serverStatus}.`,
      );
      // An approved payment earns its receipt: the office artifact, not a toast.
      if (approved) await loadReceipt();
    } catch (err) {
      toast.error((await parseApiError(err)).message);
    } finally {
      setVerifying(false);
    }
  };

  if (!isLoading && (queryErrorMessage || !payment)) {
    return (
      <FormPage
        title="Payment Details"
        description="View payment information"
        backHref="/payments"
        error={queryErrorMessage || 'Payment not found'}
        maxWidth="full"
      />
    );
  }

  const formattedDate = payment?.paidAt || payment?.createdAt;
  const statusVariant = payment ? statusToVariant(payment.status) : 'neutral';
  const isPaid =
    payment &&
    (payment.status === 'paid' || payment.status === 'approved' || payment.status === 'completed');
  const canShowReceipt =
    payment &&
    (payment.status === 'paid' ||
      payment.status === 'approved' ||
      payment.status === 'completed' ||
      payment.status === 'pending_verification');

  const tenantName = tenantObj?.userId?.name ?? tenantObj?.user?.name ?? 'N/A';
  const tenantPhone = tenantObj?.userId?.phone ?? tenantObj?.user?.phone;
  const roomData = tenantObj?.roomId ?? tenantObj?.room;
  const roomId = roomData?._id;
  const roomNumber = roomData?.roomNumber ?? 'N/A';
  const floorLabel =
    roomData?.floor?.label ??
    (roomData?.floor?.floorNumber != null ? `Floor ${roomData.floor.floorNumber}` : undefined);
  const bedId = tenantObj?.bedId;

  const invoiceNumber =
    invoiceObj?.invoiceNumber ??
    payment?.invoiceNumber ??
    (invoiceId ? invoiceId.slice(-6) : undefined);

  // The last verification the office refused. A rejected payment goes back to
  // pending with its UTR cleared, so without this the record looks exactly
  // like one that was never submitted.
  const reversed = paymentStatusLabel(payment ?? { status: '' }) === 'Reversed';
  const reversedBy = personName(payment?.voidedBy);
  const reversalCopy = reversed
    ? `Reversed${reversedBy ? ` by ${reversedBy}` : ' by the office'}${payment?.voidedAt ? ` on ${formatDateTime(payment.voidedAt)}` : ''}. The amount is due again.`
    : null;

  const rejection = events.find(
    (event) => event.action === 'payment_verify' && event.details?.approved === false,
  );
  const rejectionNotes = rejection?.details?.notes;
  const rejectionNote =
    typeof rejectionNotes === 'string' && rejectionNotes.length > 0 ? rejectionNotes : undefined;

  const verifyTarget: VerifyPaymentTarget | null = payment
    ? {
        _id: payment._id,
        tenantName,
        roomNumber,
        amount: payment.amount,
        utrNumber: payment.utrNumber,
        screenshotUrl: payment.screenshotUrl,
        paidAt: payment.paidAt,
        createdAt: payment.createdAt,
        status: payment.status,
        invoiceNumber,
      }
    : null;

  return (
    <FormPage
      title="Payment Details"
      description={payment ? `Transaction ID: ${payment._id}` : undefined}
      backHref="/payments"
      isLoading={isLoading}
      maxWidth="full"
      actions={
        payment ? (
          <div className="flex flex-wrap items-center gap-2">
            {/* The primary action of the record, pinned in the header so it is
                reachable without scrolling. The full action card stays below. */}
            {payment.status === 'pending_verification' && (
              <Button variant="primary" size="sm" onClick={() => setVerifyOpen(true)}>
                <CheckCircle2 className="h-4 w-4" />
                Verify payment
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push(`/payments/${payment._id}/edit`)}
            >
              <Pencil className="h-4 w-4" />
              Edit Payment
            </Button>
          </div>
        ) : undefined
      }
      badge={
        payment ? (
          <StatusBadge variant={statusVariant} label={paymentStatusLabel(payment)} />
        ) : undefined
      }
    >
      {payment && (
        <div className="space-y-6">
          {writeResult && (
            <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-card-bg) px-4 py-3 text-xs font-semibold text-(--color-text-secondary)">
              {writeResult}
            </div>
          )}
          {/* Executive KPI Metric Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Collected Amount"
              value={formatCurrency(payment.amount)}
              subtitle={formatType(payment.type ?? '')}
              tone={isPaid ? 'success' : statusVariant === 'danger' ? 'danger' : 'warning'}
              icon={<CreditCard />}
            />
            <StatCard
              title="Payment Method"
              value={formatMethod(payment.method)}
              subtitle={payment.utrNumber ? `UTR: ${payment.utrNumber}` : 'Direct transaction'}
              tone="default"
              icon={<Receipt />}
            />
            <StatCard
              title="Due Date"
              value={formatDate(payment.dueDate)}
              subtitle={
                payment.paidAt ? `Paid on ${formatDate(payment.paidAt)}` : 'Unpaid obligation'
              }
              tone={isPaid ? 'success' : 'default'}
              icon={<Calendar />}
            />
            <StatCard
              title="Settlement & Audit"
              value={
                typeof payment.verifiedBy === 'object' && payment.verifiedBy?.name
                  ? payment.verifiedBy.name
                  : payment.verifiedBy
                    ? 'Admin'
                    : isPaid
                      ? 'System Verified'
                      : 'Pending'
              }
              subtitle={isPaid ? 'Fully settled & reconciled' : 'Awaiting verification'}
              tone={isPaid ? 'success' : 'warning'}
              icon={<CheckCircle2 />}
            />
          </div>

          {/* The state machine of the record. The states, their order and the
              transitions come from the shared vocabulary, so this page cannot
              drift from the portal. */}
          <DetailCard title="Payment progress" icon={<CheckCircle2 />}>
            {rejection && (
              <div className="mb-4 flex items-start gap-2 rounded-(--radius-md) border border-(--color-danger-200) bg-(--color-danger-50) px-3 py-2">
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-(--color-danger-600)" />
                <div>
                  <p className="text-xs font-bold text-(--color-danger-700)">
                    The last verification was rejected on {formatDate(rejection.timestamp)}.
                  </p>
                  <p className="text-2xs mt-0.5 font-medium text-(--color-danger-700)">
                    The office sent the payment back to {paymentStatusLabel(payment)} and cleared
                    the UTR, so the resident has to send it again.
                    {rejectionNote ? ` Reason: ${rejectionNote}` : ''}
                  </p>
                </div>
              </div>
            )}
            <StatusStepper domain="payment" current={payment.status} />
            <p className="text-2xs mt-3 font-medium text-(--color-text-muted)">
              Paid is server truth: an office-recorded collection is verified when it is saved, and
              a resident transfer becomes paid only when an admin verifies it.
            </p>
          </DetailCard>

          {/* UTR evidence */}
          {payment.utrNumber && (
            <div
              className={clsx(
                surfaceCardClass,
                'flex flex-wrap items-center justify-between gap-3 p-4',
              )}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-(--color-brand-100) text-(--color-brand-700)">
                  <Hash className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-2xs tracking-label font-bold text-(--color-text-muted) uppercase">
                    UTR reference
                  </p>
                  <p className="font-mono text-sm font-bold tracking-wide text-(--color-brand-700)">
                    {payment.utrNumber}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={copyUtr}>
                  {copiedUtr ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedUtr ? 'Copied' : 'Copy UTR'}
                </Button>
              </div>
            </div>
          )}

          {/* The context rail is a slot of the shell frame, not a grid this
              page builds for itself: the tenant stays in view while the
              payment detail scrolls. */}
          <ContentFrame
            rail={
              <DetailCard title="Tenant Information" icon={<User />}>
                <DetailList>
                  <DetailRow
                    label="Name"
                    value={
                      tenantId ? (
                        <Link
                          href={`/tenants/${tenantId}`}
                          className="inline-flex items-center gap-1 font-semibold text-(--color-brand-600) hover:underline"
                        >
                          {tenantName}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      ) : (
                        tenantName
                      )
                    }
                  />
                  <DetailRow
                    label="Room"
                    value={
                      roomId ? (
                        <Link
                          href={`/rooms/${roomId}`}
                          className="inline-flex items-center gap-1 font-semibold text-(--color-brand-600) hover:underline"
                        >
                          <Home className="h-3.5 w-3.5 text-(--color-text-muted)" />
                          Room {roomNumber}
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Home className="h-3.5 w-3.5 text-(--color-text-muted)" />
                          {roomNumber}
                        </span>
                      )
                    }
                  />
                  {bedId && <DetailRow label="Bed" value={bedId} />}
                  {floorLabel && <DetailRow label="Floor" value={floorLabel} />}
                  {tenantPhone && <DetailRow label="Phone" value={tenantPhone} />}
                </DetailList>
              </DetailCard>
            }
          >
            <DetailCard title="Payment Information" icon={<CreditCard />}>
              <DetailList>
                <DetailRow
                  label="Method"
                  value={<span className="capitalize">{formatMethod(payment.method)}</span>}
                />
                <DetailRow label="Category" value={formatType(payment.type)} />
                <DetailRow
                  label="Status"
                  value={
                    <StatusBadge variant={statusVariant} label={paymentStatusLabel(payment)} />
                  }
                />
                {/* The invoice of every payment, not only of the ones that
                    carry a UTR: an offline cash payment settles a bill too. */}
                <DetailRow
                  label="Invoice"
                  value={
                    invoiceId ? (
                      <Link
                        href={`/invoices/${invoiceId}`}
                        className="inline-flex items-center gap-1 font-mono text-xs font-bold text-(--color-brand-600) hover:underline"
                      >
                        {invoiceNumber ?? invoiceId.slice(-6)}
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    ) : (
                      '—'
                    )
                  }
                />
                <DetailRow
                  label="Transaction Date"
                  value={
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-(--color-text-muted)" />
                      {formatDate(formattedDate)}
                    </span>
                  }
                />
                <DetailRow label="Recorded" value={formatDateTime(payment.createdAt)} />
                {reversed && <DetailRow label="Reversal" value={reversalCopy} />}
                {payment?.voidReason && (
                  <DetailRow label="Reversal reason" value={payment.voidReason} />
                )}
              </DetailList>
            </DetailCard>

            {/* The money around this payment, from the office. */}
            <DetailCard title="Balance context" icon={<Scale />}>
              <DetailList>
                <DetailRow
                  label="Tenant owes in total"
                  value={
                    tenantDues ? (
                      <span
                        className={clsx(
                          'tabular-nums',
                          tenantDues.totalDue > 0
                            ? 'text-(--color-danger-600)'
                            : 'text-(--color-success-600)',
                        )}
                      >
                        {formatCurrency(tenantDues.totalDue)}
                      </span>
                    ) : duesPending ? (
                      'loading'
                    ) : (
                      'not reported'
                    )
                  }
                />
                <DetailRow
                  label="Open invoices"
                  value={
                    tenantDues?.unpaidInvoices
                      ? String(tenantDues.unpaidInvoices.length)
                      : duesPending
                        ? 'loading'
                        : 'not reported'
                  }
                />
                <DetailRow
                  label="Invoice balance"
                  value={
                    invoiceMoney
                      ? typeof invoiceMoney.balance === 'number'
                        ? formatCurrency(invoiceMoney.balance)
                        : 'not reported'
                      : invoicePending
                        ? 'loading'
                        : 'not reported'
                  }
                />
                <DetailRow
                  label="Settled on this invoice"
                  value={
                    invoiceMoney && typeof invoiceMoney.paidAmount === 'number'
                      ? formatCurrency(invoiceMoney.paidAmount)
                      : invoicePending
                        ? 'loading'
                        : 'not reported'
                  }
                />
                <DetailRow
                  label="This payment"
                  value={<span className="tabular-nums">{formatCurrency(payment.amount)}</span>}
                />
              </DetailList>
              <p className="text-2xs mt-3 font-medium text-(--color-text-muted)">
                The dues and the invoice balance are the office's numbers. A balance the office did
                not report is never read as zero.
              </p>
            </DetailCard>
          </ContentFrame>

          {payment.notes && (
            <DetailCard title="Notes" icon={<FileText />}>
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-(--color-text-secondary)">
                {payment.notes}
              </p>
            </DetailCard>
          )}

          {payment.screenshotUrl && (
            <DetailCard title="Payment Screenshot" icon={<FileText />}>
              <a
                href={payment.screenshotUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block max-w-sm overflow-hidden rounded-(--radius-lg) border border-(--border-color) shadow-(--shadow-sm) transition-all duration-(--transition-duration)"
              >
                <Image
                  src={payment.screenshotUrl}
                  alt="Payment Screenshot"
                  width={640}
                  height={480}
                  unoptimized
                  className="w-full object-cover"
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.style.display = 'none';
                    const parent = target.parentElement;
                    if (parent) {
                      parent.classList.add('flex', 'items-center', 'justify-center', 'p-10');
                      parent.innerHTML =
                        '<span class="text-(--color-text-muted) flex flex-col items-center gap-2 text-sm font-semibold"><svg class="h-10 w-10" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg><span>Image unavailable</span></span>';
                    }
                  }}
                />
              </a>
            </DetailCard>
          )}

          <DetailCard title="Actions" icon={<CheckCircle2 />}>
            <div className="flex flex-wrap gap-3">
              {payment.status === 'pending_verification' && (
                <>
                  <Button variant="primary" onClick={() => setVerifyOpen(true)}>
                    <CheckCircle2 className="h-4 w-4" />
                    Verify payment
                  </Button>
                </>
              )}
              {isPaid && (
                <Button
                  variant="danger"
                  disabled={actionLoading === 'void'}
                  loading={actionLoading === 'void'}
                  onClick={() => setVoidOpen(true)}
                >
                  <XCircle className="h-4 w-4" />
                  Void payment
                </Button>
              )}
              {canShowReceipt && (
                <Button
                  variant="outline"
                  loading={receiptLoading}
                  disabled={receiptLoading}
                  onClick={() => void loadReceipt()}
                >
                  <Receipt className="h-4 w-4" />
                  View receipt
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => {
                  const phone = payment.tenant?.user?.phone ?? '';
                  const text = `Payment of ${formatCurrency(payment.amount)} received. Status: ${paymentStatusLabel(payment)}`;
                  const url = generateWhatsAppUrl(phone, text);
                  if (phone) window.open(url, '_blank', 'noopener,noreferrer');
                }}
                disabled={!payment.tenant?.user?.phone}
              >
                <MessageCircle className="h-4 w-4" />
                Share via WhatsApp
              </Button>
            </div>
          </DetailCard>

          <DetailCard title="Activity" icon={<History />}>
            {eventsLoading ? (
              <TextSkeleton lines={3} />
            ) : events.length > 0 ? (
              <Timeline
                events={events.map((e) => ({
                  id: e.id,
                  date: e.timestamp,
                  title: auditTitle(e),
                  description: auditDescription(e),
                  status:
                    (e.action === 'payment_verify' &&
                      (e.details?.approved === true || e.details?.status === 'paid')) ||
                    e.action === 'create'
                      ? ('success' as const)
                      : e.action === 'delete'
                        ? ('danger' as const)
                        : ('info' as const),
                }))}
              />
            ) : (
              <div
                className={clsx(
                  surfaceNestedClass,
                  'p-4 text-sm font-medium text-(--color-text-muted)',
                )}
              >
                No audit events recorded for this payment yet.
              </div>
            )}
          </DetailCard>

          <p className="text-right text-xs font-semibold text-(--color-text-muted)">
            Last updated: {formatDateTime(payment.paidAt || payment.createdAt)}
          </p>
        </div>
      )}

      {/* Receipt modal — print-isolated */}
      <Modal
        open={receiptOpen && !!receipt}
        onClose={() => setReceiptOpen(false)}
        title="Payment receipt"
        size="sm"
        loading={false}
      >
        {receipt && (
          <ReceiptDocument
            {...buildPaymentReceipt(receipt)}
            showActions
            onPrint={printReceipt}
            onClose={() => setReceiptOpen(false)}
          />
        )}
      </Modal>

      <ConfirmModal
        open={voidOpen}
        variant="danger"
        title="Void this paid payment?"
        message="The amount returns to owed and the invoice balance is re-synced from the office."
        confirmLabel="Void payment"
        cancelLabel="Keep payment"
        loading={actionLoading === 'void'}
        onConfirm={() => void handleVoid()}
        onCancel={() => setVoidOpen(false)}
      />

      {/* Verify modal (shared) */}
      <VerifyPaymentModal
        target={verifyOpen ? verifyTarget : null}
        loading={verifying}
        onDecide={handleVerify}
        onClose={() => setVerifyOpen(false)}
      />
    </FormPage>
  );
}

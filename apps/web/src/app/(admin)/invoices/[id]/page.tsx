'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  FileDown,
  CreditCard,
  Pencil,
  TriangleAlert,
  IndianRupee,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/query';
import { useApiQuery } from '@/hooks/useApiQuery';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { StatCard } from '@/components/ui/StatCard';
import { FormPage } from '@/components/ui/FormPage';
import {
  RecordPaymentModal,
  type RecordPaymentTarget,
} from '@/components/admin/RecordPaymentModal';
import {
  daysPastDue,
  formatCurrency,
  formatDate,
  formatMonth,
  resolveInvoiceContext,
  type InvoiceDetail,
} from './_components/types';
import { InvoiceDocumentCard } from './_components/InvoiceDocumentCard';
import { InvoiceSideColumn } from './_components/InvoiceSideColumn';

const INVOICE_KEY = (id: string) => ['invoices', id] as const;

export default function InvoiceDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [recordTarget, setRecordTarget] = useState<RecordPaymentTarget | null>(null);

  const {
    data: invoice = null,
    isPending: isLoading,
    error: queryError,
  } = useApiQuery<InvoiceDetail>(INVOICE_KEY(params.id), `invoices/${params.id}`);
  const queryErrorMessage = errorMessage(queryError);

  if (!isLoading && (queryErrorMessage || !invoice)) {
    return (
      <FormPage
        title="Invoice Details"
        description="View invoice information"
        backHref="/invoices"
        error={queryErrorMessage || 'Invoice not found'}
        maxWidth="4xl"
      />
    );
  }

  const ctx = resolveInvoiceContext(invoice);
  const statusLabel = invoice
    ? invoice.status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : '';
  const statusVariant = invoice ? statusToVariant(invoice.status) : 'neutral';
  const overdueDays = daysPastDue(invoice?.dueDate);
  const isOverdue = overdueDays != null && overdueDays > 0 && (invoice?.balance ?? 0) > 0;

  const payProgress =
    invoice && invoice.totalAmount > 0
      ? Math.min(100, Math.round((invoice.paidAmount / invoice.totalAmount) * 100))
      : 0;

  const openRecordModal = () => {
    if (!ctx.tenantId || !invoice) return;
    setRecordTarget({
      tenantId: ctx.tenantId,
      tenantName: ctx.tenantName,
      roomNumber: ctx.roomNumber,
      invoiceId: invoice._id,
      invoiceNumber: invoice.invoiceNumber,
      month: invoice.month,
      totalAmount: invoice.totalAmount,
      balance: invoice.balance,
    });
  };

  const downloadPdf = async () => {
    if (!invoice) return;
    try {
      const blob = await api.get(`invoices/${invoice._id}/pdf`).blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoice.invoiceNumber || 'invoice'}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download PDF. Ensure you are logged in.');
    }
  };

  return (
    <FormPage
      title={invoice?.invoiceNumber ?? 'Invoice Details'}
      description={
        invoice
          ? `${formatMonth(invoice.month)} · Created ${formatDate(invoice.createdAt)}`
          : 'View invoice information'
      }
      backHref="/invoices"
      isLoading={isLoading}
      maxWidth="4xl"
      badge={invoice ? <StatusBadge variant={statusVariant} label={statusLabel} /> : undefined}
      actions={
        invoice ? (
          <div className="flex flex-wrap items-center gap-2">
            {invoice.balance > 0 &&
              invoice.status !== 'paid' &&
              invoice.status !== 'cancelled' &&
              ctx.tenantId && (
                <Button variant="primary" size="sm" onClick={openRecordModal}>
                  <CreditCard className="h-4 w-4" />
                  Record Payment
                </Button>
              )}
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <FileDown className="h-4 w-4" />
              Print
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push(`/invoices/${invoice._id}/edit`)}
            >
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
          </div>
        ) : undefined
      }
    >
      {invoice && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Invoice Total"
              value={formatCurrency(invoice.totalAmount)}
              subtitle={formatMonth(invoice.month)}
              tone="brand"
              icon={<IndianRupee />}
            />
            <StatCard
              title="Settled / Paid"
              value={formatCurrency(invoice.paidAmount)}
              subtitle={`${payProgress}% settled`}
              tone="success"
              icon={<CheckCircle2 />}
            />
            <StatCard
              title="Balance Due"
              value={formatCurrency(invoice.balance)}
              subtitle={invoice.balance > 0 ? 'outstanding' : 'fully cleared'}
              tone={invoice.balance > 0 ? 'danger' : 'success'}
              icon={<TriangleAlert />}
            />
            <StatCard
              title="Due Date"
              value={formatDate(invoice.dueDate)}
              subtitle={
                isOverdue && overdueDays != null ? `${overdueDays} days past due` : 'on schedule'
              }
              tone={isOverdue ? 'danger' : 'default'}
              icon={<Clock />}
            />
          </div>

          {isOverdue && (
            <div className="flex items-start gap-2.5 rounded-(--radius-lg) border border-(--color-danger-200) bg-(--color-danger-50) px-4 py-3 text-sm font-semibold text-(--color-danger-800)">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-(--color-danger-600)" />
              This invoice is {overdueDays} day(s) past its due date with{' '}
              {formatCurrency(invoice.balance)} outstanding.
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <InvoiceDocumentCard invoice={invoice} ctx={ctx} payProgress={payProgress} />
            <InvoiceSideColumn
              invoice={invoice}
              ctx={ctx}
              onOpenRecordModal={openRecordModal}
              onDownloadPdf={downloadPdf}
            />
          </div>

          {invoice.updatedAt && (
            <p className="text-right text-xs font-semibold text-(--color-text-muted)">
              Last updated: {new Date(invoice.updatedAt).toLocaleString('en-IN')}
            </p>
          )}

          <RecordPaymentModal
            target={recordTarget}
            isOpen={!!recordTarget}
            onClose={() => setRecordTarget(null)}
            onSuccess={() => {
              setRecordTarget(null);
              queryClient.invalidateQueries({ queryKey: INVOICE_KEY(params.id) });
            }}
          />
        </div>
      )}
    </FormPage>
  );
}

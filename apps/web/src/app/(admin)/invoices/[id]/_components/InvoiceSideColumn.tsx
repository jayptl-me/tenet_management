'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileDown,
  MessageCircle,
  CreditCard,
  User,
  Hash,
  Receipt,
  ExternalLink,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { Timeline } from '@/components/ui/Timeline';
import { DetailCard, DetailList, DetailRow } from '@/components/ui/DetailCard';
import { generateWhatsAppUrl } from '@/lib/whatsapp';
import {
  formatCurrency,
  formatDate,
  type InvoiceDetail,
  type PaymentRecord,
  type ResolvedInvoiceContext,
} from './types';

const paymentColumns: DataTableColumn<PaymentRecord>[] = [
  {
    header: 'Amount',
    accessor: (p) => (
      <span className="font-bold text-(--color-brand-700) tabular-nums">
        {formatCurrency(p.amount)}
      </span>
    ),
  },
  {
    header: 'Method',
    accessor: (p) => (
      <span className="text-(--color-text-secondary) capitalize">{p.method.replace('_', ' ')}</span>
    ),
  },
  {
    header: 'Status',
    accessor: (p) => (
      <StatusBadge variant={statusToVariant(p.status)} label={p.status.replace('_', ' ')} />
    ),
    className: 'text-right',
  },
];

interface InvoiceSideColumnProps {
  invoice: InvoiceDetail;
  ctx: ResolvedInvoiceContext;
  onOpenRecordModal: () => void;
  onDownloadPdf: () => void;
}

export function InvoiceSideColumn({
  invoice,
  ctx,
  onOpenRecordModal,
  onDownloadPdf,
}: InvoiceSideColumnProps) {
  const router = useRouter();
  const canRecordPayment =
    invoice.balance > 0 && invoice.status !== 'paid' && invoice.status !== 'cancelled' && Boolean(ctx.tenantId);

  return (
    <div className="space-y-6 lg:col-span-2">
      <DetailCard title="Quick Actions" icon={<FileDown />}>
        <div className="flex flex-col gap-3">
          {canRecordPayment && (
            <Button variant="primary" onClick={onOpenRecordModal}>
              <CreditCard className="h-4 w-4" />
              Record Payment (In-Place)
            </Button>
          )}
          {ctx.tenantId && (
            <Button variant="outline" onClick={() => router.push(`/tenants/${ctx.tenantId}`)}>
              <User className="h-4 w-4" />
              View Tenant Profile
            </Button>
          )}
          <Button variant={canRecordPayment ? 'outline' : 'primary'} onClick={onDownloadPdf}>
            <FileDown className="h-4 w-4" />
            Download PDF
          </Button>
          {invoice.electricityDetails?.billId && (
            <Button
              variant="outline"
              onClick={() => router.push(`/electricity/${invoice.electricityDetails?.billId}`)}
            >
              <Zap className="h-4 w-4" />
              View Electricity Bill
            </Button>
          )}
          {ctx.tenantPhone && (
            <Button
              variant="outline"
              onClick={() => {
                const text = [
                  `Invoice ${invoice.invoiceNumber}`,
                  `Amount: ${formatCurrency(invoice.totalAmount)}`,
                  `Balance: ${formatCurrency(invoice.balance)}`,
                  'Please check the resident portal or contact the admin for the PDF copy.',
                ].join('\n');
                window.open(
                  generateWhatsAppUrl(ctx.tenantPhone!, text),
                  '_blank',
                  'noopener,noreferrer',
                );
              }}
            >
              <MessageCircle className="h-4 w-4" />
              Share via WhatsApp
            </Button>
          )}
          <Button variant="ghost" onClick={() => router.push(`/invoices/${invoice._id}/edit`)}>
            Edit Line Items
          </Button>
        </div>
      </DetailCard>

      {invoice.payments && invoice.payments.length > 0 && (
        <DetailCard title="Payment History" icon={<CreditCard />}>
          <DataTable
            columns={paymentColumns}
            data={invoice.payments}
            keyExtractor={(p) => p._id}
            onRowClick={(p) => router.push(`/payments/${p._id}`)}
          />
        </DetailCard>
      )}

      {invoice.payments && invoice.payments.length > 0 && (
        <DetailCard title="Payment Timeline" icon={<Receipt />}>
          <Timeline
            events={invoice.payments.map((p) => ({
              id: p._id,
              date: p.paidAt ?? invoice.createdAt,
              title: `${formatCurrency(p.amount)} via ${p.method.replace(/_/g, ' ')}`,
              description: p.utrNumber ? `UTR: ${p.utrNumber}` : undefined,
              status: (p.status === 'paid' ? 'success' : 'warning') as 'success' | 'warning',
            }))}
          />
        </DetailCard>
      )}

      {invoice.electricityDetails ? (
        <DetailCard
          title="Electricity Meter Breakdown"
          icon={<Zap />}
          action={
            <Link
              href={`/electricity/${invoice.electricityDetails.billId}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-(--color-brand-600) hover:underline"
            >
              View Master Bill
              <ExternalLink className="h-3 w-3" />
            </Link>
          }
        >
          <DetailList>
            <DetailRow
              label="Bill Status"
              value={
                <StatusBadge
                  variant={statusToVariant(invoice.electricityDetails.billStatus)}
                  label={invoice.electricityDetails.billStatus}
                />
              }
            />
            <DetailRow
              label="Meter Readings"
              value={`${invoice.electricityDetails.previousReading} -> ${invoice.electricityDetails.currentReading}`}
            />
            <DetailRow
              label="Units Consumed"
              value={`${invoice.electricityDetails.unitsConsumed} units`}
            />
            <DetailRow
              label="Rate per Unit"
              value={`₹${invoice.electricityDetails.ratePerUnit}`}
            />
            <DetailRow
              label="Room Total"
              value={formatCurrency(invoice.electricityDetails.roomTotalAmount)}
            />
            <DetailRow
              label="Tenant Share"
              value={
                <span className="font-bold text-(--color-brand-600)">
                  {formatCurrency(invoice.electricityDetails.tenantShare)}
                </span>
              }
            />
          </DetailList>
        </DetailCard>
      ) : invoice.electricityAmount > 0 ? (
        <DetailCard title="Electricity Charge" icon={<Zap />}>
          <DetailList>
            <DetailRow
              label="Billed Electricity"
              value={
                <span className="font-bold text-(--color-brand-600)">
                  {formatCurrency(invoice.electricityAmount)}
                </span>
              }
            />
            <DetailRow
              label="Status"
              value="Electricity charge applied to invoice line items"
            />
          </DetailList>
        </DetailCard>
      ) : null}

      <DetailCard title="Invoice Meta" icon={<Hash />}>
        <DetailList>
          <DetailRow label="Invoice #" value={invoice.invoiceNumber} />
          <DetailRow
            label="Tenant"
            value={
              ctx.tenantId ? (
                <Link
                  href={`/tenants/${ctx.tenantId}`}
                  className="inline-flex items-center gap-1 font-semibold text-(--color-brand-600) hover:underline"
                >
                  {ctx.tenantName}
                  <ExternalLink className="h-3 w-3" />
                </Link>
              ) : (
                ctx.tenantName
              )
            }
          />
          <DetailRow
            label="Room"
            value={
              ctx.roomId ? (
                <Link
                  href={`/rooms/${ctx.roomId}`}
                  className="font-semibold text-(--color-brand-600) hover:underline"
                >
                  Room {ctx.roomNumber}
                </Link>
              ) : (
                ctx.roomNumber
              )
            }
          />
          <DetailRow
            label="Floor"
            value={
              ctx.floorId ? (
                <Link
                  href={`/floors/${ctx.floorId}`}
                  className="font-semibold text-(--color-brand-600) hover:underline"
                >
                  {ctx.floorName}
                </Link>
              ) : (
                ctx.floorName
              )
            }
          />
          <DetailRow label="Created" value={formatDate(invoice.createdAt)} />
        </DetailList>
      </DetailCard>
    </div>
  );
}

'use client';

import { Users, CreditCard, Receipt, AlertTriangle, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { DetailCard } from '@/components/ui/DetailCard';
import {
  formatCurrency,
  type GuardianLink,
  type RecentComplaint,
  type RecentInvoice,
  type RecentPayment,
  type TenantDetail,
} from './types';

interface TenantRelatedRecordsProps {
  tenant: TenantDetail;
  guardians: GuardianLink[];
  recentPayments: RecentPayment[];
  recentInvoices: RecentInvoice[];
  recentComplaints: RecentComplaint[];
  relatedError: string;
  onNavigate: (href: string) => void;
}

export function TenantRelatedRecords({
  tenant,
  guardians,
  recentPayments,
  recentInvoices,
  recentComplaints,
  relatedError,
  onNavigate,
}: TenantRelatedRecordsProps) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <DetailCard title="Guardians" icon={<Users />}>
        {relatedError && guardians.length === 0 ? (
          <p className="text-sm text-(--color-text-muted)">{relatedError}</p>
        ) : guardians.length === 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-(--color-text-muted)">No guardians linked.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate(`/guardians/new?tenantId=${tenant._id}`)}
            >
              Add guardian
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {guardians.map((g) => (
              <button
                key={g._id}
                type="button"
                className="flex w-full items-center justify-between rounded-(--radius-md) border border-(--border-color) px-3 py-2 text-left text-sm hover:bg-(--color-field-bg)"
                onClick={() => onNavigate(`/guardians/${g._id}`)}
              >
                <span>
                  <span className="font-semibold text-(--color-text-primary)">{g.name}</span>
                  <span className="ml-2 text-xs text-(--color-text-muted) capitalize">
                    {g.relation ?? ''}
                  </span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-(--color-text-muted)" />
              </button>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate(`/guardians?tenantId=${tenant._id}`)}
            >
              View all guardians
            </Button>
          </div>
        )}
      </DetailCard>

      <DetailCard title="Recent payments" icon={<CreditCard />}>
        {recentPayments.length === 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-(--color-text-muted)">No payments yet.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate(`/payments/new?tenantId=${tenant._id}`)}
            >
              Record payment
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {recentPayments.map((p) => (
              <button
                key={p._id}
                type="button"
                className="flex w-full items-center justify-between rounded-(--radius-md) border border-(--border-color) px-3 py-2 text-left text-sm hover:bg-(--color-field-bg)"
                onClick={() => onNavigate(`/payments/${p._id}`)}
              >
                <span className="font-semibold">{formatCurrency(p.amount)}</span>
                <StatusBadge
                  variant={statusToVariant(p.status)}
                  label={p.status.replace(/_/g, ' ')}
                />
              </button>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate(`/payments/new?tenantId=${tenant._id}`)}
            >
              Record payment
            </Button>
          </div>
        )}
      </DetailCard>

      <DetailCard title="Recent invoices" icon={<Receipt />}>
        {recentInvoices.length === 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-(--color-text-muted)">No invoices yet.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate(`/invoices/new?tenantId=${tenant._id}`)}
            >
              Generate invoice
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {recentInvoices.map((inv) => (
              <button
                key={inv._id}
                type="button"
                className="group flex w-full items-center justify-between rounded-(--radius-md) border border-(--border-color) px-3 py-2 text-left text-sm transition-all hover:border-(--border-color-hover) hover:bg-(--color-field-bg)"
                onClick={() => onNavigate(`/invoices/${inv._id}`)}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="font-mono text-xs font-bold text-(--color-brand-700) group-hover:underline">
                    {inv.invoiceNumber ?? inv._id.slice(-6)}
                  </span>
                  {inv.month && (
                    <span className="text-xs text-(--color-text-muted)">{inv.month}</span>
                  )}
                </span>
                <div className="flex shrink-0 items-center gap-2.5">
                  <span className="font-semibold text-(--color-text-primary) tabular-nums">
                    {formatCurrency(inv.totalAmount ?? 0)}
                  </span>
                  <StatusBadge
                    variant={statusToVariant(inv.status ?? 'pending')}
                    label={inv.status ?? 'pending'}
                  />
                  <ExternalLink className="h-3.5 w-3.5 text-(--color-text-muted) opacity-0 transition-opacity group-hover:opacity-100" />
                </div>
              </button>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate(`/invoices/new?tenantId=${tenant._id}`)}
            >
              Generate invoice
            </Button>
          </div>
        )}
      </DetailCard>

      <DetailCard title="Recent complaints" icon={<AlertTriangle />}>
        {recentComplaints.length === 0 ? (
          <p className="text-sm text-(--color-text-muted)">No complaints.</p>
        ) : (
          <div className="space-y-2">
            {recentComplaints.map((c) => (
              <button
                key={c._id}
                type="button"
                className="flex w-full items-center justify-between rounded-(--radius-md) border border-(--border-color) px-3 py-2 text-left text-sm hover:bg-(--color-field-bg)"
                onClick={() => onNavigate(`/complaints/${c._id}`)}
              >
                <span className="truncate font-semibold">{c.title}</span>
                <StatusBadge
                  variant={statusToVariant(c.status)}
                  label={c.status.replace(/_/g, ' ')}
                />
              </button>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                onNavigate(`/complaints?search=${encodeURIComponent(tenant.user?.name ?? '')}`)
              }
            >
              View all complaints
            </Button>
          </div>
        )}
      </DetailCard>
    </div>
  );
}

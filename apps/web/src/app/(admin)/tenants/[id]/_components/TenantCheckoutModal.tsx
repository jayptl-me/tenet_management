'use client';

import { LogOut, Loader2, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { formatCurrency, type CheckoutDues } from './types';

interface TenantCheckoutModalProps {
  open: boolean;
  tenantName: string;
  duesLoading: boolean;
  duesData: CheckoutDues | null;
  checkoutError: string;
  checkingOut: boolean;
  checkoutBlocked: boolean;
  onClose: () => void;
  onConfirm: () => void;
  onOpenInvoice: (invoiceId: string) => void;
}

export function TenantCheckoutModal({
  open,
  tenantName,
  duesLoading,
  duesData,
  checkoutError,
  checkingOut,
  checkoutBlocked,
  onClose,
  onConfirm,
  onOpenInvoice,
}: TenantCheckoutModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Checkout ${tenantName}`}
      description="All dues must be cleared before a tenant can be checked out"
      size="lg"
      loading={checkingOut}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={checkingOut}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={onConfirm}
            loading={checkingOut}
            disabled={duesLoading || !duesData || checkoutBlocked}
          >
            <LogOut className="h-4 w-4" /> Confirm Checkout
          </Button>
        </>
      }
    >
      {duesLoading ? (
        <div className="flex items-center justify-center gap-2 py-8">
          <Loader2 className="h-5 w-5 animate-spin text-(--color-warning-500)" />
          <span className="text-13 font-semibold text-(--color-text-muted)">Loading dues...</span>
        </div>
      ) : checkoutError ? (
        <div className="text-13 rounded-(--radius-lg) border border-(--color-danger-300) bg-(--color-danger-50) p-3 font-semibold text-(--color-danger-700)">
          {checkoutError}
        </div>
      ) : duesData ? (
        <div className="space-y-4">
          <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-field-bg) p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-(--color-text-primary)">
                Total Pending Dues
              </span>
              <span className="text-lg font-extrabold text-(--color-text-primary)">
                {formatCurrency(duesData.totalDue)}
              </span>
            </div>
            <div className="text-12 mt-2 grid grid-cols-2 gap-2 font-semibold text-(--color-text-muted)">
              <div>Electricity: {formatCurrency(duesData.electricityDues)}</div>
              <div>Deposit Held: {formatCurrency(duesData.depositHeld)}</div>
              <div>Unresolved Payments: {duesData.pendingPayments}</div>
            </div>
          </div>

          {duesData.unpaidInvoices.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-bold text-(--color-text-primary)">
                Unpaid Invoices ({duesData.unpaidInvoices.length})
              </p>
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {duesData.unpaidInvoices.map((inv) => (
                  <button
                    key={inv._id}
                    type="button"
                    onClick={() => onOpenInvoice(inv._id)}
                    className="group flex w-full items-center justify-between rounded-(--radius-lg) border border-(--border-color) px-3 py-2 text-left text-sm transition-all hover:border-(--border-color-hover) hover:bg-(--color-field-bg)"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-(--color-brand-600) group-hover:underline">
                        {inv.invoiceNumber}
                      </span>
                      <span className="text-xs text-(--color-text-muted)">{inv.month}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="text-right">
                        <span className="font-bold text-(--color-text-primary) tabular-nums">
                          {formatCurrency(
                            inv.remaining != null ? inv.remaining : inv.totalAmount,
                          )}
                        </span>
                        {inv.remaining != null && inv.remaining !== inv.totalAmount && (
                          <p className="text-3xs font-semibold text-(--color-text-muted) tabular-nums">
                            of {formatCurrency(inv.totalAmount)}
                          </p>
                        )}
                      </div>
                      <StatusBadge
                        variant={statusToVariant(inv.status ?? 'unpaid')}
                        label={inv.status ?? 'unpaid'}
                      />
                      <ExternalLink className="h-3.5 w-3.5 text-(--color-text-muted) opacity-0 transition-opacity group-hover:opacity-100" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {checkoutBlocked ? (
            <div className="text-13 rounded-(--radius-lg) border border-(--color-danger-300) bg-(--color-danger-50) p-3 font-semibold text-(--color-danger-700)">
              {duesData.totalDue > 0 || duesData.unpaidInvoices.length > 0
                ? 'Clear all unpaid invoice balances before checkout.'
                : 'Resolve pending or overdue payments before checkout.'}
            </div>
          ) : (
            <div className="text-13 rounded-(--radius-lg) border border-(--color-success-300) bg-(--color-success-50) p-3 font-semibold text-(--color-success-700)">
              No pending dues. Safe to checkout.
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}

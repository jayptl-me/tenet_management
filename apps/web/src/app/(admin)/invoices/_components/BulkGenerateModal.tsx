'use client';

import { Wand2, Users, AlertCircle } from 'lucide-react';
import { clsx } from 'clsx';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { DatePicker } from '@/components/ui/DatePicker';
import { surfaceNestedClass } from '@/lib/field-styles';
import { fmtMoney, type BulkPreviewData } from './types';

interface BulkGenerateModalProps {
  open: boolean;
  onClose: () => void;
  bulkMonth: string;
  onBulkMonthChange: (val: string) => void;
  bulkLoading: boolean;
  previewLoading: boolean;
  bulkPreview: BulkPreviewData | null;
  onGenerate: () => void;
}

export function BulkGenerateModal({
  open,
  onClose,
  bulkMonth,
  onBulkMonthChange,
  bulkLoading,
  previewLoading,
  bulkPreview,
  onGenerate,
}: BulkGenerateModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bulk generate invoices"
      description="Creates invoices for all eligible active tenants for the selected month. Existing invoices are automatically skipped."
      loading={bulkLoading}
      footer={
        <>
          <Button variant="outline" disabled={bulkLoading} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={bulkLoading}
            disabled={!bulkMonth || previewLoading || (bulkPreview?.toGenerateCount ?? 0) === 0}
            onClick={onGenerate}
          >
            <Wand2 className="h-4 w-4" />
            Generate All {bulkPreview?.toGenerateCount ? `(${bulkPreview.toGenerateCount})` : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className={clsx(surfaceNestedClass, 'flex items-center gap-3 p-4')}>
          <DatePicker
            type="month"
            aria-label="Bulk invoice month"
            value={bulkMonth}
            onChange={(val: string) => onBulkMonthChange(val)}
            placeholder="Select month..."
            className="w-full"
          />
        </div>

        {bulkMonth && (
          <div className="rounded-(--radius-lg) border border-(--border-color) bg-(--color-surface) p-4">
            {previewLoading ? (
              <div className="flex items-center justify-center py-4 text-xs text-(--color-text-muted)">
                Calculating eligible tenants and billing estimates...
              </div>
            ) : bulkPreview ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold text-(--color-text-primary)">
                  <span className="flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-(--color-brand-500)" />
                    Pre-flight Analysis for {bulkMonth}
                  </span>
                  <span className="font-mono text-(--color-brand-600)">
                    Est. Total: {fmtMoney(bulkPreview.estimatedTotalAmount)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-(--radius-md) border border-(--border-color) bg-(--color-surface-sunken) p-2.5">
                    <span className="text-2xs block text-(--color-text-muted)">Active Tenants</span>
                    <span className="text-base font-bold text-(--color-text-primary)">
                      {bulkPreview.activeTenantsCount}
                    </span>
                  </div>
                  <div className="rounded-(--radius-md) border border-(--border-color) bg-(--color-surface-sunken) p-2.5">
                    <span className="text-2xs block text-(--color-text-muted)">
                      Already Invoiced
                    </span>
                    <span className="text-base font-bold text-(--color-warning-600)">
                      {bulkPreview.alreadyInvoicedCount}
                    </span>
                  </div>
                  <div className="rounded-(--radius-md) border border-(--border-color) bg-(--color-surface-sunken) p-2.5">
                    <span className="text-2xs block text-(--color-text-muted)">To Generate</span>
                    <span className="text-base font-bold text-(--color-success-600)">
                      {bulkPreview.toGenerateCount}
                    </span>
                  </div>
                </div>

                {bulkPreview.toGenerateCount === 0 ? (
                  <div className="flex items-center gap-2 rounded-(--radius-md) border border-(--color-warning-300) bg-(--color-warning-50) p-3 text-xs text-(--color-warning-800)">
                    <AlertCircle className="h-4 w-4 shrink-0 text-(--color-warning-600)" />
                    <span>All active tenants already have an invoice for this month.</span>
                  </div>
                ) : (
                  <p className="text-xs text-(--color-text-muted)">
                    Invoices will be seeded from each tenant&apos;s base rent plus any finalized
                    electricity meter share.
                  </p>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </Modal>
  );
}

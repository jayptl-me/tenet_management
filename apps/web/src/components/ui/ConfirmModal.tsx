'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { modalContent } from '@/lib/animations';
import { Button } from '@/components/ui/Button';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';

// ── Types ──────────────────────────────────────────────

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'info';
  loading?: boolean;
  requireReason?: boolean;
  reasonLabel?: string;
  onConfirm: (reason?: string) => void;
  onCancel: () => void;
}

// ── Style Maps ─────────────────────────────────────────

const iconStyles: Record<string, string> = {
  danger: 'bg-(--color-danger-100) text-(--color-danger-600)',
  warning: 'bg-(--color-warning-100) text-(--color-warning-600)',
  info: 'bg-(--color-brand-100) text-(--color-brand-600)',
};

const confirmVariant: Record<string, 'danger' | 'primary'> = {
  danger: 'danger',
  warning: 'danger',
  info: 'primary',
};

// ── Component ──────────────────────────────────────────

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  requireReason = false,
  reasonLabel = 'Reason',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const panelRef = useModalFocusTrap<HTMLDivElement>(open);
  const [reason, setReason] = useState('');
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setReason('');
    }
  }
  const reasonMissing = requireReason && reason.trim().length === 0;

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          {/* Overlay — fades in from transparent */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={loading ? undefined : onCancel}
          />

          {/* Panel */}
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
            aria-describedby="confirm-modal-desc"
            variants={modalContent}
            initial="hidden"
            animate="visible"
            exit="hidden"
            className="relative z-10 mx-4 w-full max-w-md rounded-[var(--radius-xl)] border border-(--border-color) bg-(--color-card-bg) p-6 shadow-[var(--shadow-modal)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full ${iconStyles[variant]}`}
                >
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="confirm-modal-title"
                    className="text-15 font-bold text-(--color-text-primary)"
                  >
                    {title}
                  </h3>
                  <p
                    id="confirm-modal-desc"
                    className="text-13 mt-1 leading-relaxed text-(--color-text-secondary)"
                  >
                    {message}
                  </p>
                </div>
              </div>
              <button
                onClick={loading ? undefined : onCancel}
                disabled={loading}
                className="flex-shrink-0 rounded-[var(--radius-md)] p-1 text-(--color-text-muted) transition-colors hover:bg-(--color-field-bg-hover) hover:text-(--color-text-secondary) disabled:pointer-events-none disabled:opacity-40"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {requireReason && (
              <div className="mt-5">
                <label
                  htmlFor="confirm-modal-reason"
                  className="text-12 font-semibold tracking-[0.08em] text-(--color-text-muted) uppercase"
                >
                  {reasonLabel} <span className="normal-case">(required)</span>
                </label>
                <p className="text-2xs mt-1 font-medium text-(--color-text-muted)">
                  Kept with the archived record and its audit entry.
                </p>
                <textarea
                  id="confirm-modal-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Write the operational reason the office should keep with this record"
                  className="text-14 mt-2 w-full resize-none rounded-[var(--radius-lg)] border border-(--border-color) bg-(--color-field-bg) px-3 py-2 text-(--color-text-primary) transition-colors outline-none focus:border-(--color-brand-500)"
                />
              </div>
            )}

            {/* Actions */}
            <div className="mt-6 flex items-center justify-end gap-3">
              <Button variant="outline" onClick={onCancel} disabled={loading}>
                {cancelLabel}
              </Button>
              <Button
                variant={confirmVariant[variant]}
                onClick={() => onConfirm(reason.trim() || undefined)}
                loading={loading}
                disabled={reasonMissing}
              >
                {confirmLabel}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

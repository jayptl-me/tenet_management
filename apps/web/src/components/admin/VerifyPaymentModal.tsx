'use client';

import { getActiveRegionalProfile } from '@/lib/regional';
import { formatCurrency } from '@/lib/format';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, ImageOff, ShieldCheck, X } from 'lucide-react';
import { modalContent } from '@/lib/animations';
import { Button } from '@/components/ui/Button';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';

// ── Types ──────────────────────────────────────────────

export interface VerifyPaymentTarget {
  _id: string;
  tenantName?: string;
  roomNumber?: string;
  amount: number;
  utrNumber?: string;
  screenshotUrl?: string;
  paidAt?: string;
  createdAt?: string;
  status: string;
  invoiceNumber?: string;
  month?: string;
}

export interface VerifyPaymentModalProps {
  target: VerifyPaymentTarget | null;
  loading: boolean;
  onDecide: (approved: boolean, notes: string) => void;
  onClose: () => void;
}

// ── Component ──────────────────────────────────────────

function fmtMoney(n: number): string {
  return `${formatCurrency(n)}`;
}

function fmtDateTime(s?: string): string {
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(getActiveRegionalProfile().locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Shared UTR verification modal: evidence block, screenshot preview, notes. */
export function VerifyPaymentModal({
  target,
  loading,
  onDecide,
  onClose,
}: VerifyPaymentModalProps) {
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [prevTarget, setPrevTarget] = useState(target);
  const panelRef = useModalFocusTrap<HTMLDivElement>(target != null);
  const zoomRef = useModalFocusTrap<HTMLDivElement>(zoom && Boolean(target?.screenshotUrl));

  // Reset evidence/notes state when a new payment is targeted (render-time
  // adjustment instead of an effect).
  if (prevTarget !== target) {
    setPrevTarget(target);
    if (target) {
      setNotes('');
      setCopied(false);
      setImgFailed(false);
      setZoom(false);
    }
  }

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (zoom) {
        e.preventDefault();
        setZoom(false);
        return;
      }
      if (!loading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, loading, zoom, onClose]);

  const copyUtr = async () => {
    if (!target?.utrNumber) return;
    try {
      await navigator.clipboard.writeText(target.utrNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable — user can select manually
    }
  };

  return (
    <AnimatePresence>
      {target && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={loading || zoom ? undefined : onClose}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="verify-modal-title"
            variants={modalContent}
            initial="hidden"
            animate="visible"
            exit="hidden"
            className="relative z-10 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[var(--radius-xl)] border border-(--border-color) bg-(--color-card-bg) p-6 shadow-[var(--shadow-modal)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-(--color-brand-100) text-(--color-brand-700)">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="verify-modal-title"
                    className="text-15 font-display font-bold tracking-tight text-(--color-text-primary)"
                  >
                    Verify UPI payment
                  </h3>
                  <p className="text-xs font-medium text-(--color-text-muted)">
                    {target.tenantName ?? 'Tenant'}
                    {target.roomNumber ? ` · Room ${target.roomNumber}` : ''}
                    {target.invoiceNumber ? ` · ${target.invoiceNumber}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="rounded-[var(--radius-md)] p-1 text-(--color-text-muted) transition-colors hover:bg-(--color-field-bg-hover) hover:text-(--color-text-primary)"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Evidence block */}
            <dl className="text-13 mt-4 space-y-2 rounded-[var(--radius-lg)] border border-(--border-color) bg-(--color-field-bg) p-3.5">
              <div className="flex items-center justify-between gap-3">
                <dt className="font-medium text-(--color-text-muted)">Amount</dt>
                <dd className="font-display text-base font-bold text-(--color-text-primary) tabular-nums">
                  {fmtMoney(target.amount)}
                </dd>
              </div>
              {target.utrNumber && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="font-medium text-(--color-text-muted)">UTR</dt>
                  <dd className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold tracking-wide text-(--color-brand-700)">
                      {target.utrNumber}
                    </span>
                    <button
                      type="button"
                      onClick={copyUtr}
                      className="rounded p-1 text-(--color-text-muted) transition-colors hover:bg-(--color-surface-100) hover:text-(--color-text-primary)"
                      aria-label="Copy UTR"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-(--color-success-600)" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <dt className="font-medium text-(--color-text-muted)">Submitted</dt>
                <dd className="text-xs font-semibold text-(--color-text-primary)">
                  {fmtDateTime(target.paidAt || target.createdAt)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="font-medium text-(--color-text-muted)">Status</dt>
                <dd>
                  <StatusBadge
                    variant={statusToVariant(target.status)}
                    label={target.status.replace(/_/g, ' ')}
                  />
                </dd>
              </div>
            </dl>

            {/* Screenshot preview */}
            {target.screenshotUrl && !imgFailed && (
              <div className="mt-3">
                <p className="text-11 mb-1.5 font-semibold tracking-[0.01em] text-(--color-text-secondary)">
                  Payment screenshot
                </p>
                <button
                  type="button"
                  onClick={() => setZoom(true)}
                  className="block w-full overflow-hidden rounded-[var(--radius-lg)] border border-(--border-color) transition-opacity hover:opacity-90"
                  aria-label="Open screenshot full size"
                >
                  <Image
                    src={target.screenshotUrl}
                    alt="Payment screenshot"
                    width={640}
                    height={480}
                    unoptimized
                    className="max-h-48 w-full object-cover"
                    onError={() => setImgFailed(true)}
                  />
                </button>
              </div>
            )}
            {target.screenshotUrl && imgFailed && (
              <div className="mt-3 flex items-center gap-2 rounded-[var(--radius-lg)] border border-(--border-color) bg-(--color-field-bg) p-3 text-xs font-medium text-(--color-text-muted)">
                <ImageOff className="h-4 w-4" />
                Screenshot unavailable — verify against your bank statement UTR.
              </div>
            )}
            {!target.screenshotUrl && (
              <p className="mt-3 text-xs font-medium text-(--color-text-muted)">
                No screenshot attached. Cross-check the UTR against your bank statement before
                approving.
              </p>
            )}

            {/* Notes */}
            <div className="mt-4">
              <label
                htmlFor="verify-notes"
                className="text-13 mb-1 block font-semibold text-(--color-text-primary)"
              >
                Verification note{' '}
                <span className="font-normal text-(--color-text-muted)">(optional)</span>
              </label>
              <input
                id="verify-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Bank statement matched"
                className="w-full rounded-[var(--radius-md)] border border-(--color-field-border) bg-(--color-field-bg) px-3 py-2 text-sm font-medium text-(--color-text-primary) transition-[background-color,border-color,box-shadow] outline-none placeholder:text-(--color-text-muted) focus:border-(--border-color-focus) focus:bg-(--color-card-bg) focus:ring-2 focus:ring-(--focus-ring-color)"
              />
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <Button variant="outline" disabled={loading} onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={loading}
                onClick={() => onDecide(false, notes.trim())}
              >
                <X className="h-4 w-4" />
                Reject
              </Button>
              <Button
                variant="primary"
                disabled={loading}
                loading={loading}
                onClick={() => onDecide(true, notes.trim())}
              >
                <Check className="h-4 w-4" />
                Approve
              </Button>
            </div>
          </motion.div>

          {/* Full-size screenshot */}
          <AnimatePresence>
            {zoom && target.screenshotUrl && (
              <motion.div
                ref={zoomRef}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-6"
                onClick={() => setZoom(false)}
                role="dialog"
                aria-modal="true"
                aria-label="Payment screenshot full size"
              >
                <Image
                  src={target.screenshotUrl}
                  alt="Payment screenshot full size"
                  width={1280}
                  height={960}
                  unoptimized
                  className="max-h-full max-w-full rounded-[var(--radius-lg)] object-contain"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoom(false);
                  }}
                  className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
                  aria-label="Close screenshot"
                >
                  <X className="h-5 w-5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>
  );
}

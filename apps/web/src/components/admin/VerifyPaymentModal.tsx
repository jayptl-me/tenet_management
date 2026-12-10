'use client';

import { useState } from 'react';
import Image from 'next/image';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, ImageOff, ShieldCheck, X } from 'lucide-react';
import { modalContent } from '@/lib/animations';
import { Button } from '@/components/ui/Button';
import { StatusBadge, statusToVariant } from '@/components/ui/StatusBadge';
import { useReturnFocus } from '@/hooks/useReturnFocus';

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
  return `₹${n.toLocaleString('en-IN')}`;
}

function fmtDateTime(s?: string): string {
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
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

  const zoomOpen = zoom && Boolean(target?.screenshotUrl);
  const handleCloseAutoFocus = useReturnFocus(Boolean(target));
  const handleZoomCloseAutoFocus = useReturnFocus(zoomOpen);

  return (
    <Dialog.Root
      open={Boolean(target)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !loading && !zoomOpen) onClose();
      }}
    >
      <AnimatePresence>
        {target && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
              />
            </Dialog.Overlay>
            <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
              <Dialog.Content
                asChild
                forceMount
                aria-modal="true"
                onCloseAutoFocus={handleCloseAutoFocus}
                onEscapeKeyDown={(e) => {
                  if (loading || zoomOpen) e.preventDefault();
                }}
                onPointerDownOutside={(e) => {
                  if (loading || zoomOpen) e.preventDefault();
                }}
                onInteractOutside={(e) => {
                  if (loading || zoomOpen) e.preventDefault();
                }}
              >
                <motion.div
                  variants={modalContent}
                  initial="hidden"
                  animate="visible"
                  exit="hidden"
                  className="pointer-events-auto relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[var(--radius-xl)] border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] p-6 shadow-[var(--shadow-modal)] outline-none"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-100)] text-[color:var(--color-brand-700)]">
                        <ShieldCheck className="h-5 w-5" />
                      </div>
                      <div>
                        <Dialog.Title className="font-display text-[15px] font-bold tracking-tight text-[color:var(--color-text-primary)]">
                          Verify UPI payment
                        </Dialog.Title>
                        <Dialog.Description className="text-xs font-medium text-[color:var(--color-text-muted)]">
                          {target.tenantName ?? 'Tenant'}
                          {target.roomNumber ? ` · Room ${target.roomNumber}` : ''}
                          {target.invoiceNumber ? ` · ${target.invoiceNumber}` : ''}
                        </Dialog.Description>
                      </div>
                    </div>
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        disabled={loading}
                        className="rounded-[var(--radius-md)] p-1 text-[color:var(--color-text-muted)] transition-colors hover:bg-[color:var(--color-field-bg-hover)] hover:text-[color:var(--color-text-primary)]"
                        aria-label="Close"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </Dialog.Close>
                  </div>

                  {/* Evidence block */}
                  <dl className="mt-4 space-y-2 rounded-[var(--radius-lg)] border border-[color:var(--border-color)] bg-[color:var(--color-field-bg)] p-3.5 text-[13px]">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="font-medium text-[color:var(--color-text-muted)]">Amount</dt>
                      <dd className="font-display text-base font-bold text-[color:var(--color-text-primary)] tabular-nums">
                        {fmtMoney(target.amount)}
                      </dd>
                    </div>
                    {target.utrNumber && (
                      <div className="flex items-center justify-between gap-3">
                        <dt className="font-medium text-[color:var(--color-text-muted)]">UTR</dt>
                        <dd className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold tracking-wide text-[color:var(--color-brand-700)]">
                            {target.utrNumber}
                          </span>
                          <button
                            type="button"
                            onClick={copyUtr}
                            className="rounded p-1 text-[color:var(--color-text-muted)] transition-colors hover:bg-[color:var(--color-surface-100)] hover:text-[color:var(--color-text-primary)]"
                            aria-label="Copy UTR"
                          >
                            {copied ? (
                              <Check className="h-3.5 w-3.5 text-[color:var(--color-success-600)]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </dd>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-3">
                      <dt className="font-medium text-[color:var(--color-text-muted)]">
                        Submitted
                      </dt>
                      <dd className="text-xs font-semibold text-[color:var(--color-text-primary)]">
                        {fmtDateTime(target.paidAt || target.createdAt)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="font-medium text-[color:var(--color-text-muted)]">Status</dt>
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
                      <p className="mb-1.5 text-[11px] font-semibold tracking-[0.01em] text-[color:var(--color-text-secondary)]">
                        Payment screenshot
                      </p>
                      <button
                        type="button"
                        onClick={() => setZoom(true)}
                        className="block w-full overflow-hidden rounded-[var(--radius-lg)] border border-[color:var(--border-color)] transition-opacity hover:opacity-90"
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
                    <div className="mt-3 flex items-center gap-2 rounded-[var(--radius-lg)] border border-[color:var(--border-color)] bg-[color:var(--color-field-bg)] p-3 text-xs font-medium text-[color:var(--color-text-muted)]">
                      <ImageOff className="h-4 w-4" />
                      Screenshot unavailable — verify against your bank statement UTR.
                    </div>
                  )}
                  {!target.screenshotUrl && (
                    <p className="mt-3 text-xs font-medium text-[color:var(--color-text-muted)]">
                      No screenshot attached. Cross-check the UTR against your bank statement before
                      approving.
                    </p>
                  )}

                  {/* Notes */}
                  <div className="mt-4">
                    <label
                      htmlFor="verify-notes"
                      className="mb-1 block text-[13px] font-semibold text-[color:var(--color-text-primary)]"
                    >
                      Verification note{' '}
                      <span className="font-normal text-[color:var(--color-text-muted)]">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="verify-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Bank statement matched"
                      className="w-full rounded-[var(--radius-md)] border border-[color:var(--color-field-border)] bg-[color:var(--color-field-bg)] px-3 py-2 text-sm font-medium text-[color:var(--color-text-primary)] transition-[background-color,border-color,box-shadow] outline-none placeholder:text-[color:var(--color-text-muted)] focus:border-[color:var(--border-color-focus)] focus:bg-[color:var(--color-card-bg)] focus:ring-2 focus:ring-[color:var(--focus-ring-color)]"
                    />
                  </div>

                  <div className="mt-5 flex items-center justify-end gap-2">
                    <Dialog.Close asChild>
                      <Button variant="outline" disabled={loading}>
                        Cancel
                      </Button>
                    </Dialog.Close>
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

                  {/* Full-size screenshot nested dialog */}
                  <Dialog.Root open={zoomOpen} onOpenChange={setZoom}>
                    <AnimatePresence>
                      {zoomOpen && target.screenshotUrl && (
                        <Dialog.Portal forceMount>
                          <Dialog.Overlay asChild forceMount>
                            <motion.div
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="fixed inset-0 z-[60] bg-black/80"
                            />
                          </Dialog.Overlay>
                          <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center p-6">
                            <Dialog.Content
                              asChild
                              forceMount
                              aria-modal="true"
                              aria-describedby={undefined}
                              onCloseAutoFocus={handleZoomCloseAutoFocus}
                            >
                              <motion.div
                                initial={{ opacity: 0, scale: 0.96 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.96 }}
                                transition={{ duration: 0.15 }}
                                className="pointer-events-auto relative flex max-h-full max-w-full items-center justify-center outline-none"
                              >
                                <Dialog.Title className="sr-only">
                                  Payment screenshot full size
                                </Dialog.Title>
                                <Image
                                  src={target.screenshotUrl}
                                  alt="Payment screenshot full size"
                                  width={1280}
                                  height={960}
                                  unoptimized
                                  className="max-h-[90vh] max-w-[90vw] rounded-[var(--radius-lg)] object-contain"
                                />
                                <Dialog.Close asChild>
                                  <button
                                    type="button"
                                    className="fixed top-4 right-4 rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
                                    aria-label="Close screenshot"
                                  >
                                    <X className="h-5 w-5" />
                                  </button>
                                </Dialog.Close>
                              </motion.div>
                            </Dialog.Content>
                          </div>
                        </Dialog.Portal>
                      )}
                    </AnimatePresence>
                  </Dialog.Root>
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

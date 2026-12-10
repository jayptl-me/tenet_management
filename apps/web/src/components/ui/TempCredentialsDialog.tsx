'use client';

import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { KeyRound, Copy, Check, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { modalContent } from '@/lib/animations';
import { Button } from '@/components/ui/Button';
import { useReturnFocus } from '@/hooks/useReturnFocus';

// ── Types ──────────────────────────────────────────────

interface TempCredentialsDialogProps {
  open: boolean;
  temporaryPassword: string | null;
  onClose: () => void;
  entityLabel?: string;
}

// ── Component ──────────────────────────────────────────

export function TempCredentialsDialog({
  open,
  temporaryPassword,
  onClose,
  entityLabel = 'Tenant',
}: TempCredentialsDialogProps) {
  const [copied, setCopied] = useState(false);
  const isOpen = open && Boolean(temporaryPassword);
  const handleCloseAutoFocus = useReturnFocus(isOpen);

  const handleCopy = async () => {
    if (!temporaryPassword) return;
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be unavailable in non-secure contexts
    }
  };

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <AnimatePresence>
        {isOpen && temporaryPassword && (
          <Dialog.Portal forceMount>
            {/* Overlay */}
            <Dialog.Overlay asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
              />
            </Dialog.Overlay>

            <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
              {/* Panel */}
              <Dialog.Content
                asChild
                forceMount
                aria-modal="true"
                onCloseAutoFocus={handleCloseAutoFocus}
              >
                <motion.div
                  variants={modalContent}
                  initial="hidden"
                  animate="visible"
                  exit="hidden"
                  className="pointer-events-auto relative mx-4 w-full max-w-md rounded-[var(--radius-xl)] border border-[color:var(--border-color)] bg-[color:var(--color-card-bg)] p-6 shadow-[var(--shadow-modal)] outline-none"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[color:var(--color-warning-100)] text-[color:var(--color-warning-600)]">
                        <KeyRound className="h-5 w-5" />
                      </div>
                      <div>
                        <Dialog.Title className="text-[15px] font-bold text-[color:var(--color-text-primary)]">
                          {entityLabel} created
                        </Dialog.Title>
                        <Dialog.Description className="mt-1 text-[13px] leading-relaxed text-[color:var(--color-text-secondary)]">
                          A login account was created for this {entityLabel.toLowerCase()}.
                        </Dialog.Description>
                      </div>
                    </div>
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        className="flex-shrink-0 rounded-[var(--radius-md)] p-1 text-[color:var(--color-text-muted)] transition-colors hover:bg-[color:var(--color-field-bg-hover)] hover:text-[color:var(--color-text-secondary)]"
                        aria-label="Close"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </Dialog.Close>
                  </div>

                  {/* Warning + password display */}
                  <div className="mt-5 rounded-[var(--radius-lg)] border border-[color:var(--color-warning-300)] bg-[color:var(--color-warning-50)] p-4">
                    <p className="text-[13px] font-semibold text-[color:var(--color-warning-800)]">
                      Share this temporary password once. It will not be shown again.
                    </p>
                    <div className="mt-3 flex items-center gap-2">
                      <code className="flex-1 rounded-[var(--radius-md)] border border-[color:var(--color-warning-200)] bg-[color:var(--color-card-bg)] px-3 py-2.5 font-mono text-base font-bold tracking-wide text-[color:var(--color-text-primary)]">
                        {temporaryPassword}
                      </code>
                      <Button variant="outline" size="sm" onClick={handleCopy} animate={false}>
                        {copied ? (
                          <>
                            <Check className="h-4 w-4" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" />
                            Copy
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-6 flex items-center justify-end gap-3">
                    <Dialog.Close asChild>
                      <Button variant="primary">Done</Button>
                    </Dialog.Close>
                  </div>
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

'use client';

import { useState, useEffect } from 'react';
import { AlertTriangle, Send, X, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAppConfigPublic } from '@/hooks/useAppConfig';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { useModalFocusTrap } from '@/hooks/useModalFocusTrap';

/**
 * The emergency broadcast, as a dialog somebody else opens.
 *
 * It used to draw its own trigger: a filled red "Emergency" pill pinned in the admin top bar, so the
 * loudest control in the product sat in the header of every page including the laundry rota. The
 * picture review (2026-12-05) asked for it out of every page header and into the bell, which is where
 * a broadcast already belongs - one place for everything the office sends out. The dialog keeps its
 * own form, its own guard and its own copy; only the trigger moved, so this takes `open` and
 * `onOpenChange` from `NotificationBell`.
 */
export function EmergencyAlertDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: appConfig } = useAppConfigPublic();
  const enabled = appConfig?.features?.emergencyAlertsEnabled !== false;
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const panelRef = useModalFocusTrap<HTMLDivElement>(open);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange, sending]);

  const handleSend = async () => {
    if (!title.trim() || !body.trim()) return;
    if (!enabled) {
      setError('Emergency alerts are disabled in Settings.');
      return;
    }
    setSending(true);
    setError('');
    try {
      await api
        .post('notifications', {
          json: {
            targetType: 'all',
            targetIds: [],
            title: `[EMERGENCY] ${title}`,
            body,
            type: 'emergency',
            sendPush: true,
          },
        })
        .json();
      setSent(true);
      setTimeout(() => {
        onOpenChange(false);
        setSent(false);
        setTitle('');
        setBody('');
      }, 2000);
    } catch {
      setError('Failed to send. Try again.');
    } finally {
      setSending(false);
    }
  };

  if (!enabled) return null;

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="emergency-alert-title"
            aria-describedby="emergency-alert-desc"
            className="animate-fade-in-up mx-4 w-full max-w-md rounded-[var(--radius-xl)] border-[length:var(--bw-strong)] border-(--border-color) bg-(--color-card-bg) p-6 shadow-[var(--shadow-modal)]"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border-[length:var(--bw-default)] border-(--color-danger-300) bg-(--color-danger-100)">
                  <AlertTriangle className="h-5 w-5 text-(--color-danger-600)" />
                </div>
                <div>
                  <h3
                    id="emergency-alert-title"
                    className="font-display text-lg font-bold text-(--color-surface-900)"
                  >
                    Emergency Alert
                  </h3>
                  <p id="emergency-alert-desc" className="text-sm text-(--color-surface-500)">
                    This will notify ALL tenants immediately via push + in-app
                  </p>
                </div>
              </div>
              <button
                onClick={() => onOpenChange(false)}
                className="rounded-md p-1 text-(--color-surface-400) transition-colors hover:text-(--color-surface-600)"
                disabled={sending}
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-[var(--radius-md)] border-[length:var(--bw-default)] border-(--color-danger-500) bg-(--color-danger-100) p-3 text-sm font-semibold text-(--color-danger-800)">
                {error}
              </div>
            )}

            {sent ? (
              <div className="mt-4 rounded-[var(--radius-md)] border-[length:var(--bw-default)] border-(--color-success-500) bg-(--color-success-100) p-4 text-center text-(--color-success-800)">
                <p className="font-display text-lg font-bold">Alert Sent!</p>
                <p className="text-sm">All active tenants have been notified immediately.</p>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <Input
                  id="emergency-alert-title-input"
                  label="Alert Title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Fire Drill -- Exit Immediately"
                  maxLength={150}
                  autoFocus
                />
                <Textarea
                  id="emergency-alert-body-input"
                  label="Message"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Describe the emergency and what tenants should do..."
                  rows={3}
                  maxLength={500}
                />
              </div>
            )}

            {!sent && (
              <div className="mt-6 flex items-center justify-end gap-3">
                <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={sending}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  onClick={() => void handleSend()}
                  disabled={sending || !title.trim() || !body.trim()}
                >
                  {sending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Send Emergency Alert
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

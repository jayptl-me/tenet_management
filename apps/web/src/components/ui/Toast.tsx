'use client';

import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle, Info, X, XCircle } from 'lucide-react';
import { Toaster as SonnerToaster, toast as sonner } from 'sonner';

/**
 * The toast, ours.
 *
 * This is the only module in the app allowed to import `sonner`
 * (`app/toast-is-ours.test.ts` fails if a second one appears). Every call site
 * imports `toast` from here and nothing else changes: same names, same copy.
 *
 * Sonner keeps the jobs it is genuinely good at - queueing, stacking offsets,
 * swipe, the pause while the tab is hidden, and the moment a toast leaves the
 * DOM - and we keep the card and the motion. `toast.custom` renders our own
 * element inside sonner's `<li>`, and `unstyled` turns its visual layer off;
 * its movement rules all sit inside `:where()`, so the classes in
 * `app/globals.css` under "M-4 · Toasts" replace them without `!important`.
 */

type ToastType = 'success' | 'error' | 'warning' | 'info';

const ICONS: Record<ToastType, ReactNode> = {
  success: <CheckCircle className="h-5 w-5" />,
  error: <XCircle className="h-5 w-5" />,
  warning: <AlertTriangle className="h-5 w-5" />,
  info: <Info className="h-5 w-5" />,
};

const BORDER_COLORS: Record<ToastType, string> = {
  success: 'border-(--color-success-500)',
  error: 'border-(--color-danger-500)',
  warning: 'border-(--color-warning-500)',
  info: 'border-(--color-brand-500)',
};

const TEXT_COLORS: Record<ToastType, string> = {
  success: 'text-(--color-success-700)',
  error: 'text-(--color-danger-700)',
  warning: 'text-(--color-warning-700)',
  info: 'text-(--color-brand-700)',
};

const BG_COLORS: Record<ToastType, string> = {
  success: 'bg-(--color-success-50)',
  error: 'bg-(--color-danger-50)',
  warning: 'bg-(--color-warning-50)',
  info: 'bg-(--color-brand-50)',
};

function ToastCard({
  type,
  message,
  onDismiss,
}: {
  type: ToastType;
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div
      className={`flex w-full items-start gap-3 rounded-[var(--radius-lg)] border-[length:var(--bw-default)] p-4 shadow-[var(--shadow-dropdown)] ${BG_COLORS[type]} ${BORDER_COLORS[type]}`}
    >
      <span className={`flex-shrink-0 ${TEXT_COLORS[type]}`}>{ICONS[type]}</span>
      <p className={`font-body flex-1 text-sm leading-snug font-semibold ${TEXT_COLORS[type]}`}>
        {message}
      </p>
      <button
        type="button"
        onClick={onDismiss}
        className={`flex-shrink-0 rounded-[var(--radius-md)] p-0.5 transition-opacity duration-[var(--duration-hover)] hover:opacity-70 ${TEXT_COLORS[type]}`}
        aria-label="Dismiss notification"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function show(type: ToastType, message: string) {
  return sonner.custom((id) => (
    <ToastCard type={type} message={message} onDismiss={() => sonner.dismiss(id)} />
  ));
}

/**
 * The same surface the app already calls: `toast.success('...')`,
 * `toast.error('...')`, `toast.info('...')`. Only the import path changed.
 */
export const toast = {
  success: (message: string) => show('success', message),
  error: (message: string) => show('error', message),
  warning: (message: string) => show('warning', message),
  info: (message: string) => show('info', message),
};

/**
 * Mounted once in `AppProviders`. Sonner still owns where a toast sits and how
 * it stacks; `classNames.toast` is how our card's box (and its motion, keyed on
 * `data-mounted` / `data-removed`) reaches sonner's `<li>`.
 */
export function ToastToaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      gap={8}
      offset={16}
      duration={5000}
      toastOptions={{ unstyled: true, classNames: { toast: 'pg-toast' } }}
    />
  );
}

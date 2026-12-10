'use client';

import { AlertTriangle, XCircle, AlertCircle } from 'lucide-react';
import { clsx } from 'clsx';
import { motion } from 'motion/react';
import { fadeInUp } from '@/lib/animations';
import type { ReactNode } from 'react';

type ErrorBannerVariant = 'error' | 'warning' | 'info';

const iconMap: Record<ErrorBannerVariant, ReactNode> = {
  error: <XCircle className="h-5 w-5" aria-hidden="true" />,
  warning: <AlertTriangle className="h-5 w-5" aria-hidden="true" />,
  info: <AlertCircle className="h-5 w-5" aria-hidden="true" />,
};

const styles: Record<ErrorBannerVariant, string> = {
  error:
    'border-[color:var(--color-danger-400)] bg-[color:var(--color-danger-50)] text-[color:var(--color-danger-800)]',
  warning:
    'border-[color:var(--color-warning-400)] bg-[color:var(--color-warning-50)] text-[color:var(--color-warning-800)]',
  info: 'border-[color:var(--color-brand-400)] bg-[color:var(--color-brand-50)] text-[color:var(--color-brand-800)]',
};

export interface ErrorBannerProps {
  message: string;
  description?: ReactNode;
  children?: ReactNode;
  variant?: ErrorBannerVariant;
  animate?: boolean;
  className?: string;
}

export function ErrorBanner({
  message,
  description,
  children,
  variant = 'error',
  animate = true,
  className,
}: ErrorBannerProps) {
  if (!message) return null;

  const hasSecondary = Boolean(description || children);
  const role = variant === 'info' ? 'status' : 'alert';

  const content = (
    <div
      role={role}
      aria-atomic="true"
      className={clsx(
        'flex gap-3 rounded-lg border px-4 py-3 text-sm font-semibold',
        hasSecondary ? 'items-start' : 'items-center',
        styles[variant],
        className,
      )}
    >
      <span className={clsx('flex-shrink-0', hasSecondary && 'mt-0.5')} aria-hidden="true">
        {iconMap[variant]}
      </span>
      <div className="min-w-0 flex-1">
        <p>{message}</p>
        {description && <p className="mt-1 text-xs font-medium opacity-90">{description}</p>}
        {children}
      </div>
    </div>
  );

  if (!animate) return content;

  return <motion.div variants={fadeInUp}>{content}</motion.div>;
}

'use client';

import { AlertTriangle, XCircle, AlertCircle } from 'lucide-react';
import { clsx } from 'clsx';
import { motion } from 'motion/react';
import { fadeInUp } from '@/lib/animations';
import type { ReactNode } from 'react';
import { Button } from './Button';

type ErrorBannerVariant = 'error' | 'warning' | 'info';

const iconMap: Record<ErrorBannerVariant, ReactNode> = {
  error: <XCircle className="h-5 w-5" />,
  warning: <AlertTriangle className="h-5 w-5" />,
  info: <AlertCircle className="h-5 w-5" />,
};

const styles: Record<ErrorBannerVariant, string> = {
  error: 'border-(--color-danger-400) bg-(--color-danger-50) text-(--color-danger-800)',
  warning: 'border-(--color-warning-400) bg-(--color-warning-50) text-(--color-warning-800)',
  info: 'border-(--color-brand-400) bg-(--color-brand-50) text-(--color-brand-800)',
};

export interface ErrorBannerProps {
  message: string;
  title?: string;
  variant?: ErrorBannerVariant;
  animate?: boolean;
  className?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorBanner({
  message,
  title,
  variant = 'error',
  animate = true,
  className,
  onRetry,
  retryLabel = 'Try again',
}: ErrorBannerProps) {
  if (!message) return null;

  const content = (
    <div
      className={clsx(
        'flex items-center gap-3 rounded-lg border px-4 py-3 text-sm font-semibold',
        styles[variant],
        className,
      )}
    >
      <span className="flex-shrink-0">{iconMap[variant]}</span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold">{title}</p>}
        <p>{message}</p>
      </div>
      {onRetry && (
        <Button variant="outline" size="xs" onClick={onRetry} animate={false}>
          {retryLabel}
        </Button>
      )}
    </div>
  );

  if (!animate) return content;

  return <motion.div variants={fadeInUp}>{content}</motion.div>;
}

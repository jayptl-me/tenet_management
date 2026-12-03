'use client';

import { clsx } from 'clsx';
import { motion } from 'motion/react';
import { fadeScaleIn } from '@/lib/animations';
import { Button } from '@/components/ui/Button';

// ── Types ──────────────────────────────────────────────

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
  /** Table and list bodies use the bare variant: no second frame inside the container. */
  variant?: 'bare' | 'framed';
}

// ── Component ──────────────────────────────────────────

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  variant = 'bare',
}: EmptyStateProps) {
  return (
    <motion.div
      variants={fadeScaleIn}
      initial="hidden"
      animate="visible"
      className={clsx(
        'flex flex-col items-center justify-center px-8 py-12 text-center',
        variant === 'framed' &&
          'rounded-[var(--radius-xl)] border border-(--border-color) bg-(--color-card-bg) py-14 shadow-[var(--shadow-card)]',
        className,
      )}
    >
      {icon && (
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-(--color-surface-100) text-(--color-text-muted) [&_svg]:h-7 [&_svg]:w-7">
          {icon}
        </div>
      )}
      <h3 className="font-display text-lg font-bold tracking-tight text-(--color-text-primary)">
        {title}
      </h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-(--color-text-muted)">
          {description}
        </p>
      )}
      {action && (
        <div className="mt-6">
          <Button variant="primary" onClick={action.onClick}>
            {action.label}
          </Button>
        </div>
      )}
    </motion.div>
  );
}

'use client';

import { clsx } from 'clsx';
import { motion } from 'motion/react';
import { fadeScaleIn } from '@/lib/animations';
import { surfaceCardClass } from '@/lib/field-styles';

// ── Types ──────────────────────────────────────────────

export interface FormCardProps {
  title?: string;
  description?: string;
  children: React.ReactNode;
  /** Footer slot (typically FormActions). Rendered below a divider. */
  footer?: React.ReactNode;
  className?: string;
  /** When provided, renders as <form>. */
  onSubmit?: React.FormEventHandler<HTMLFormElement>;
  /** Optional id for the form element. */
  id?: string;
  /** Disable default max-width (parent FormPage already constrains). */
  fullWidth?: boolean;
}

// ── Component ──────────────────────────────────────────

/**
 * Elevated form container with optional header and footer.
 * Uses CSS variable surfaces so all theme presets render correctly.
 *
 * The footer stays in document order. A viewport-sticky footer can cover the
 * final label or field before the operator has scrolled, which makes the end
 * of long forms read as broken.
 */
export function FormCard({
  title,
  description,
  children,
  footer,
  className,
  onSubmit,
  id,
  fullWidth = true,
}: FormCardProps) {
  const body = (
    <>
      {(title || description) && (
        <div className="border-b border-(--border-color) bg-(--color-field-bg) px-5 py-4 sm:px-6">
          {title && (
            <h2 className="font-display text-base font-bold tracking-tight text-(--color-text-primary) sm:text-lg">
              {title}
            </h2>
          )}
          {description && (
            <p className="mt-1 text-sm leading-relaxed text-(--color-text-secondary)">
              {description}
            </p>
          )}
        </div>
      )}

      <div className="px-5 py-5 sm:px-6 sm:py-6">{children}</div>

      {footer && (
        <div className="border-t border-(--border-color) bg-(--color-card-bg) px-5 py-4 sm:px-6">
          {footer}
        </div>
      )}
    </>
  );

  const classes = clsx(
    surfaceCardClass,
    'overflow-clip',
    !fullWidth && 'mx-auto max-w-2xl',
    className,
  );

  if (onSubmit) {
    return (
      <motion.form
        id={id}
        variants={fadeScaleIn}
        initial="hidden"
        animate="visible"
        onSubmit={onSubmit}
        className={classes}
        noValidate
      >
        {body}
      </motion.form>
    );
  }

  return (
    <motion.div variants={fadeScaleIn} initial="hidden" animate="visible" className={classes}>
      {body}
    </motion.div>
  );
}

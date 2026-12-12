'use client';

import { useCallback, useEffect } from 'react';
import { clsx } from 'clsx';
import { motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { fadeScaleIn } from '@/lib/animations';
import { formatDocumentTitle, sanitizeDocumentTitle } from '@/lib/route-titles';
import { Button } from '@/components/ui/Button';

// ── Types ──────────────────────────────────────────────

export interface PageHeaderProps {
  title: string;
  /** Optional browser title override; pass `false` to disable automatic title sync. */
  documentTitle?: string | false;
  description?: string;
  backHref?: string;
  action?: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
}

// ── Component ──────────────────────────────────────────

export function PageHeader({
  title,
  documentTitle,
  description,
  backHref,
  action,
  badge,
  className,
}: PageHeaderProps) {
  const router = useRouter();

  useEffect(() => {
    if (documentTitle === false) return;
    if (document.querySelector('title[data-error-title]')) return;
    const safeTitle = sanitizeDocumentTitle(documentTitle ?? title);
    if (safeTitle) {
      document.title = formatDocumentTitle(safeTitle);
    }
  }, [documentTitle, title]);

  const handleBack = useCallback(() => {
    if (backHref) {
      router.push(backHref);
    } else {
      router.back();
    }
  }, [backHref, router]);

  return (
    <motion.div
      variants={fadeScaleIn}
      initial="hidden"
      animate="visible"
      className={clsx(
        'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      {/* Left side */}
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {backHref !== undefined && (
          <Button
            variant="outline"
            size="icon"
            onClick={handleBack}
            aria-label="Go back"
            className="flex-shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-balance text-(--color-text-primary)">
            {title}
          </h1>
          {description && (
            <p className="mt-1 max-w-2xl text-sm leading-relaxed font-medium text-(--color-text-secondary)">
              {description}
            </p>
          )}
        </div>
      </div>

      {/* Right side */}
      {(action || badge) && (
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-3 sm:flex-shrink-0">
          {badge && <span className="flex-shrink-0">{badge}</span>}
          {action && <span className="max-w-full min-w-0">{action}</span>}
        </div>
      )}
    </motion.div>
  );
}

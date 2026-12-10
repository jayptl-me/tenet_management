import type { ReactNode } from 'react';

interface SkipLinkProps {
  href?: string;
  children?: ReactNode;
}

export function SkipLink({
  href = '#main-content',
  children = 'Skip to main content',
}: SkipLinkProps) {
  return (
    <a
      href={href}
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:inline-flex focus:items-center focus:rounded-lg focus:bg-[color:var(--color-brand-600)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[color:var(--color-on-brand)] focus:shadow-[var(--shadow-lg)] focus:outline-2 focus:outline-offset-2 focus:outline-[color:var(--border-color-focus)]"
    >
      {children}
    </a>
  );
}

'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight, Home } from 'lucide-react';
import { getSegmentLabel } from '@/lib/route-titles';

interface BreadcrumbSegment {
  label: string;
  href: string;
  isLast: boolean;
}

export function Breadcrumbs() {
  const pathname = usePathname();

  if (pathname === '/dashboard' || pathname === '/') return null;

  const segments = pathname.split('/').filter(Boolean);

  const breadcrumbs: BreadcrumbSegment[] = segments.map((segment, index) => {
    const href = '/' + segments.slice(0, index + 1).join('/');
    const parent = index > 0 ? segments[index - 1] : undefined;
    const label = getSegmentLabel(segment, parent);
    return {
      label,
      href,
      isLast: index === segments.length - 1,
    };
  });

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 py-1">
      <Link
        href="/dashboard"
        className="rounded-md p-1 text-(--color-text-muted) transition-colors duration-[var(--transition-duration)] hover:bg-(--color-surface-100) hover:text-(--color-text-secondary)"
        aria-label="Dashboard"
      >
        <Home className="h-3.5 w-3.5" />
      </Link>
      {breadcrumbs.map((crumb) => (
        <div key={crumb.href} className="flex items-center gap-1.5">
          <ChevronRight className="h-3 w-3 text-(--color-text-muted)" />
          {crumb.isLast ? (
            <span className="text-13 font-semibold text-(--color-text-primary)">{crumb.label}</span>
          ) : (
            <Link
              href={crumb.href}
              className="text-13 rounded-md px-1.5 py-0.5 font-medium text-(--color-text-muted) transition-colors duration-[var(--transition-duration)] hover:bg-(--color-surface-100) hover:text-(--color-text-secondary)"
            >
              {crumb.label}
            </Link>
          )}
        </div>
      ))}
    </nav>
  );
}

'use client';

import Link from 'next/link';
import { Menu, X, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface LandingHeaderProps {
  pgName: string;
  scrolled: boolean;
  mobileOpen: boolean;
  onToggleMobile: () => void;
  onCloseMobile: () => void;
  tenantAppUrl: string;
  onTenantApp: () => void;
}

const NAV_LINKS = ['amenities', 'rooms', 'gallery', 'testimonials', 'contact'] as const;

export function LandingHeader({
  pgName,
  scrolled,
  mobileOpen,
  onToggleMobile,
  onCloseMobile,
  tenantAppUrl,
  onTenantApp,
}: LandingHeaderProps) {
  return (
    <header
      className={`sticky top-0 z-50 border-b transition-all duration-(--transition-duration-slow) ${
        scrolled
          ? 'border-b-(--border-color) bg-(--glass-bg-strong) shadow-(--shadow-sm) backdrop-blur-(--glass-blur-strong)'
          : 'border-b-transparent bg-(--glass-bg) backdrop-blur-(--glass-blur)'
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="group flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-(--color-brand-500) shadow-(--shadow-sm) transition-all duration-(--transition-duration) group-hover:scale-105 group-hover:shadow-(--shadow-md)">
            <span className="text-xs font-bold tracking-tight text-white">A</span>
          </div>
          <span className="text-lg font-bold tracking-tight text-(--color-text-primary)">
            {pgName}
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link}
              href={`#${link}`}
              className="text-13 rounded-lg px-3 py-1.5 font-medium text-(--color-text-secondary) transition-colors duration-(--transition-duration) hover:bg-(--color-surface-100) hover:text-(--color-text-primary)"
            >
              {link.charAt(0).toUpperCase() + link.slice(1)}
            </a>
          ))}
          {tenantAppUrl && (
            <Button variant="primary" size="sm" onClick={onTenantApp} className="ml-2">
              <ExternalLink className="h-3.5 w-3.5" />
              Tenants & Guardians
            </Button>
          )}
        </nav>

        <button
          className="rounded-lg border border-(--border-color) p-2 text-(--color-text-secondary) transition-colors hover:bg-(--color-surface-100) md:hidden"
          onClick={onToggleMobile}
          aria-label="Toggle menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="space-y-1 border-t border-t-(--border-color) bg-(--color-surface-100) px-4 py-4 md:hidden">
          {NAV_LINKS.map((link) => (
            <a
              key={link}
              href={`#${link}`}
              className="text-13 block rounded-lg px-3 py-2.5 font-medium text-(--color-text-secondary) transition-colors hover:bg-(--color-surface-50) hover:text-(--color-text-primary)"
              onClick={onCloseMobile}
            >
              {link.charAt(0).toUpperCase() + link.slice(1)}
            </a>
          ))}
          {tenantAppUrl && (
            <div className="pt-2">
              <Button
                variant="primary"
                className="w-full"
                onClick={() => {
                  onCloseMobile();
                  onTenantApp();
                }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Tenants & Guardians
              </Button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

import Link from 'next/link';
import { FileQuestion, Home, LayoutDashboard } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-(--color-page-bg) p-6">
      <div className="w-full max-w-md rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) p-8 text-center shadow-(--shadow-card)">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-(--border-color) bg-(--color-surface-100)">
          <FileQuestion className="h-8 w-8 text-(--color-brand-600)" />
        </div>
        <p className="font-mono text-xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
          404 Not Found
        </p>
        <h1 className="font-display mt-1 mb-2 text-xl font-bold text-(--color-text-primary)">
          Page not found
        </h1>
        <p className="font-body mb-6 text-sm leading-relaxed text-(--color-text-secondary)">
          The page you are looking for does not exist or may have been moved.
        </p>
        <div className="flex flex-col justify-center gap-2 sm:flex-row">
          <Link
            href="/dashboard"
            className="font-display inline-flex items-center justify-center gap-2 rounded-(--radius-md) border border-(--border-color) bg-(--color-brand-500) px-5 py-2.5 text-sm font-bold text-(--color-on-brand)"
          >
            <LayoutDashboard className="h-4 w-4" />
            Go to Dashboard
          </Link>
          <Link
            href="/"
            className="font-display inline-flex items-center justify-center gap-2 rounded-(--radius-md) border border-(--border-color) bg-(--color-card-bg) px-5 py-2.5 text-sm font-bold text-(--color-text-primary)"
          >
            <Home className="h-4 w-4" />
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}

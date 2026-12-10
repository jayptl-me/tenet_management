import Link from 'next/link';
import { FileQuestion, LayoutDashboard } from 'lucide-react';

export default function AdminNotFound() {
  return (
    <div className="flex min-h-96 items-center justify-center p-6">
      <div className="w-full max-w-md rounded-(--radius-xl) border border-(--border-color) bg-(--color-card-bg) p-8 text-center shadow-(--shadow-card)">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-(--border-color) bg-(--color-surface-100)">
          <FileQuestion className="h-8 w-8 text-(--color-brand-600)" />
        </div>
        <p className="font-mono text-xs font-semibold tracking-wider text-(--color-text-muted) uppercase">
          404 Not Found
        </p>
        <h2 className="font-display mt-1 mb-2 text-xl font-bold text-(--color-text-primary)">
          Admin page not found
        </h2>
        <p className="font-body mb-6 text-sm leading-relaxed text-(--color-text-secondary)">
          The admin route you requested does not exist. Use the sidebar or return to the dashboard.
        </p>
        <Link
          href="/dashboard"
          className="font-display inline-flex items-center justify-center gap-2 rounded-(--radius-md) border border-(--border-color) bg-(--color-brand-500) px-5 py-2.5 text-sm font-bold text-(--color-on-brand)"
        >
          <LayoutDashboard className="h-4 w-4" />
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}

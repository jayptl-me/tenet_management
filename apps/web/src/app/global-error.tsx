'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import './globals.css';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      console.error('[GlobalError]', error);
    }
  }, [error]);

  return (
    <html lang="en" className="h-full antialiased" data-theme="saas" data-mode="light">
      <body className="flex min-h-full flex-col bg-(--color-page-bg) text-(--color-text-primary)">
        <div className="flex min-h-screen items-center justify-center p-6">
          <div className="w-full max-w-md rounded-(--radius-xl) border border-(--color-danger-300) bg-(--color-card-bg) p-8 text-center shadow-(--shadow-card)">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-(--color-danger-300) bg-(--color-danger-100)">
              <AlertTriangle className="h-8 w-8 text-(--color-danger-600)" />
            </div>
            <h1 className="font-display mb-2 text-xl font-bold text-(--color-text-primary)">
              Application Error
            </h1>
            <p className="font-body mb-6 text-sm leading-relaxed text-(--color-text-secondary)">
              A critical error occurred while loading the application. Try again or return to the
              dashboard.
            </p>
            <div className="flex flex-col justify-center gap-2 sm:flex-row">
              <button
                type="button"
                onClick={reset}
                className="font-display inline-flex items-center justify-center gap-2 rounded-(--radius-md) border border-(--border-color) bg-(--color-brand-500) px-5 py-2.5 text-sm font-bold text-(--color-on-brand)"
              >
                <RefreshCw className="h-4 w-4" />
                Try Again
              </button>
              <Link
                href="/dashboard"
                className="font-display inline-flex items-center justify-center gap-2 rounded-(--radius-md) border border-(--border-color) bg-(--color-card-bg) px-5 py-2.5 text-sm font-bold text-(--color-text-primary)"
              >
                <Home className="h-4 w-4" />
                Go to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}

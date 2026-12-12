'use client';

import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { shouldRetry } from '@/lib/query';
import { DocumentTitleSync } from './DocumentTitleSync';
import { ErrorBoundary } from './ErrorBoundary';
import { ToastToaster } from '@/components/ui/Toast';

/**
 * Wraps all children with QueryClientProvider, ErrorBoundary and the toast
 * layer. Import this in the root layout to provide data fetching, error
 * handling, and toast notifications across all pages without making the
 * layout a client component.
 */
export default function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Always refetch on mount so an admin never edits a stale row, but
            // paint immediately from cache when a payload is already there.
            staleTime: 0,
            // One retry for network/5xx only; 4xx fails fast (see lib/query).
            retry: shouldRetry,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <ErrorBoundary>
          <DocumentTitleSync />
          <ToastToaster />
          {children}
        </ErrorBoundary>
      </MotionConfig>
    </QueryClientProvider>
  );
}

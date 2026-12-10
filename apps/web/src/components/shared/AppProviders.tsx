'use client';

import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CACHE_STALE_TIME, shouldRetry } from '@/lib/query';
import { ErrorBoundary } from './ErrorBoundary';
import { ToastProvider, useGlobalToastListener } from '@/components/ui/Toast';

function ToastListener() {
  useGlobalToastListener();
  return null;
}

/**
 * Wraps all children with QueryClientProvider, ToastProvider, ErrorBoundary,
 * and global toast listener. Import this in the root layout to provide
 * data fetching, error handling, and toast notifications across all pages
 * without making the layout a client component.
 */
export default function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Operational lists and summaries stay fresh for 30 seconds so
            // back-and-forth navigation paints from cache without redundant
            // network refetches. Mutations invalidate affected keys immediately,
            // and edit forms override with CACHE_STALE_TIME.EDIT_FORM (0).
            staleTime: CACHE_STALE_TIME.OPERATIONAL,
            // One retry for network/5xx only; 4xx fails fast (see lib/query).
            retry: shouldRetry,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <ToastProvider>
          <ToastListener />
          {children}
        </ToastProvider>
      </ErrorBoundary>
    </QueryClientProvider>
  );
}

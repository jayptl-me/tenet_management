'use client';

import { useEffect } from 'react';
import { PageErrorFallback } from '@/components/shared/ErrorBoundary';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      console.error('[AdminError]', error);
    }
  }, [error]);

  return <PageErrorFallback error={error} reset={reset} />;
}

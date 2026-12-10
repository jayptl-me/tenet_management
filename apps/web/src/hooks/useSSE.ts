'use client';

import { useEffect, useRef } from 'react';
import { useAdminSSEContext } from '@/components/admin/AdminSSEProvider';
import type { SSEEventHandler } from '@/lib/admin-sse';

/**
 * Hook that subscribes to real-time events from the shared AdminSSEProvider.
 */
export function useSSE(onEvent: SSEEventHandler) {
  const ctx = useAdminSSEContext();
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe((event, data) => {
      onEventRef.current(event, data);
    });
  }, [ctx]);
}

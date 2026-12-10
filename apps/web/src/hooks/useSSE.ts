'use client';

import { useEffect, useRef } from 'react';
import { useAdminSSESubscribeContext } from '@/components/admin/AdminSSEProvider';
import type { SSEEventHandler } from '@/lib/admin-sse-client';

export type { SSEEventHandler };

/**
 * Hook that subscribes to real-time events from the shared AdminSSEProvider.
 */
export function useSSE(onEvent: SSEEventHandler) {
  const subscribe = useAdminSSESubscribeContext();
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!subscribe) return;
    return subscribe((event, data) => {
      onEventRef.current(event, data);
    });
  }, [subscribe]);
}

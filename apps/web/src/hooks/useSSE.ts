'use client';

import { useEffect, useRef } from 'react';
import { useAdminSSEContext, type SSEEventHandler } from '@/components/admin/AdminSSEProvider';

/**
 * Subscribes to the shared admin SSE stream managed by `AdminSSEProvider`.
 * Does not open an additional `EventSource` connection.
 */
export function useSSE(onEvent: SSEEventHandler) {
  const sseContext = useAdminSSEContext();
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!sseContext) return;
    return sseContext.subscribe((event, data) => {
      onEventRef.current(event, data);
    });
  }, [sseContext]);
}

'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { SSE_EVENT_TYPES, type SidebarBadges } from '@pg/types';
import { useAuthStore } from '@/store/auth';
import { SIDEBAR_BADGES_KEY } from '@/hooks/useSidebarBadges';
import {
  DEFAULT_REFRESH_BUFFER_MS,
  getMsUntilRefresh,
  isTokenExpiringSoon,
  refreshAccessToken,
} from '@/lib/token-refresh';

export type SSEEventHandler = (event: string, data: unknown) => void;

interface AdminSSEContextValue {
  subscribe: (handler: SSEEventHandler) => () => void;
}

const AdminSSEContext = createContext<AdminSSEContextValue | null>(null);

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1';
const MAX_RETRY_DELAY_MS = 30_000;
const NAMED_SSE_EVENTS: readonly string[] = ['connected', ...SSE_EVENT_TYPES, 'ping'];

function buildAdminSseUrl(token: string): string {
  const originBase = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  return `${originBase}/api/v1/sse/admin?token=${encodeURIComponent(token)}`;
}

function isSidebarBadgesPayload(value: unknown): value is SidebarBadges {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.unreadNotifications === 'number' &&
    typeof candidate.openComplaints === 'number' &&
    typeof candidate.pendingEnquiries === 'number'
  );
}

/**
 * Manages a single admin EventSource connection per tab at the AdminLayout level.
 * - Broadcasts incoming SSE events to all `useSSE` subscribers without reopening the stream.
 * - Updates the TanStack Query `SIDEBAR_BADGES_KEY` cache in place on `badges-update`.
 * - Coordinates proactive and reconnect token refreshes through the shared single-flight lock.
 */
export function AdminSSEProvider({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hasAccessToken = useAuthStore((s) => Boolean(s.accessToken));
  const queryClient = useQueryClient();
  const listenersRef = useRef<Set<SSEEventHandler>>(new Set());

  const subscribe = useCallback((handler: SSEEventHandler) => {
    listenersRef.current.add(handler);
    return () => {
      listenersRef.current.delete(handler);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !hasAccessToken) return;
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;

    let eventSource: EventSource | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let proactiveRefreshTimeout: ReturnType<typeof setTimeout> | null = null;
    let isMounted = true;
    let retryCount = 0;
    let lastAttemptedToken: string | null = null;

    const clearTimers = () => {
      if (reconnectTimeout !== null) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
      }
      if (proactiveRefreshTimeout !== null) {
        clearTimeout(proactiveRefreshTimeout);
        proactiveRefreshTimeout = null;
      }
    };

    const dispatchEvent = (eventName: string, data: unknown) => {
      if (eventName === 'badges-update' && isSidebarBadgesPayload(data)) {
        queryClient.setQueryData<SidebarBadges>(SIDEBAR_BADGES_KEY, data);
      }
      for (const listener of listenersRef.current) {
        try {
          listener(eventName, data);
        } catch {
          // Isolate subscriber errors so one listener never breaks the stream
        }
      }
    };

    const scheduleProactiveRefresh = (token: string) => {
      if (proactiveRefreshTimeout !== null) {
        clearTimeout(proactiveRefreshTimeout);
        proactiveRefreshTimeout = null;
      }

      const msUntilRefresh = getMsUntilRefresh(token, DEFAULT_REFRESH_BUFFER_MS);
      if (msUntilRefresh === null) return;

      proactiveRefreshTimeout = setTimeout(() => {
        if (!isMounted) return;
        void (async () => {
          const freshToken = await refreshAccessToken();
          if (!isMounted) return;
          if (freshToken) {
            scheduleProactiveRefresh(freshToken);
          }
        })();
      }, msUntilRefresh);
    };

    const scheduleReconnect = (forceRefreshOnReconnect: boolean) => {
      if (!isMounted) return;
      if (reconnectTimeout !== null) {
        clearTimeout(reconnectTimeout);
      }

      const baseDelay = Math.min(1000 * Math.pow(2, retryCount), MAX_RETRY_DELAY_MS);
      const jitter = baseDelay * (0.5 + Math.random() * 0.5);
      retryCount++;

      reconnectTimeout = setTimeout(() => {
        reconnectTimeout = null;
        void connect(forceRefreshOnReconnect);
      }, jitter);
    };

    async function connect(forceRefresh = false): Promise<void> {
      if (!isMounted) return;

      let token = useAuthStore.getState().accessToken;
      if (!token) return;

      // Refresh proactively if the token is expired/expiring soon, or if a prior
      // connection attempt failed with this exact token.
      const needsRefresh =
        isTokenExpiringSoon(token, DEFAULT_REFRESH_BUFFER_MS) ||
        (forceRefresh && token === lastAttemptedToken);

      if (needsRefresh) {
        const refreshed = await refreshAccessToken();
        if (!isMounted) return;
        if (!refreshed) {
          // If auth was revoked (logout), stop reconnecting; otherwise back off and retry
          if (useAuthStore.getState().isAuthenticated && useAuthStore.getState().accessToken) {
            scheduleReconnect(true);
          }
          return;
        }
        token = refreshed;
      }

      if (!isMounted) return;

      lastAttemptedToken = token;
      const source = new EventSource(buildAdminSseUrl(token));
      eventSource = source;

      source.onopen = () => {
        retryCount = 0;
        scheduleProactiveRefresh(token);
      };

      source.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          dispatchEvent(event.type === 'message' ? 'message' : event.type, parsed);
        } catch {
          dispatchEvent(event.type, event.data);
        }
      };

      for (const eventName of NAMED_SSE_EVENTS) {
        source.addEventListener(eventName, (event: MessageEvent) => {
          try {
            const parsed = JSON.parse(event.data);
            dispatchEvent(eventName, parsed);
          } catch {
            dispatchEvent(eventName, event.data);
          }
        });
      }

      source.onerror = () => {
        source.close();
        if (eventSource === source) {
          eventSource = null;
        }
        if (isMounted && useAuthStore.getState().isAuthenticated) {
          scheduleReconnect(true);
        }
      };
    }

    void connect(false);

    return () => {
      isMounted = false;
      clearTimers();
      eventSource?.close();
      eventSource = null;
    };
  }, [isAuthenticated, hasAccessToken, queryClient]);

  const contextValue = useMemo<AdminSSEContextValue>(() => ({ subscribe }), [subscribe]);

  return <AdminSSEContext.Provider value={contextValue}>{children}</AdminSSEContext.Provider>;
}

export function useAdminSSEContext(): AdminSSEContextValue | null {
  return useContext(AdminSSEContext);
}

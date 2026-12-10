'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import {
  createAdminSSEConnection,
  EMPTY_SIDEBAR_BADGES,
  type SidebarBadges,
  type SSEEventHandler,
} from '@/lib/admin-sse-client';
import { useAuthStore } from '@/store/auth';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1';

type SSESubscribeFn = (listener: SSEEventHandler) => () => void;

const AdminBadgesContext = createContext<SidebarBadges>(EMPTY_SIDEBAR_BADGES);
const AdminSSESubscribeContext = createContext<SSESubscribeFn | null>(null);

export function useAdminBadgesContext(): SidebarBadges {
  return useContext(AdminBadgesContext);
}

export function useAdminSSESubscribeContext(): SSESubscribeFn | null {
  return useContext(AdminSSESubscribeContext);
}

/**
 * Provides a single shared EventSource connection to /api/v1/sse/admin
 * and shared sidebar badge state for all admin routes in a browser tab.
 */
export function AdminSSEProvider({ children }: { children: React.ReactNode }) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [badges, setBadges] = useState<SidebarBadges>(EMPTY_SIDEBAR_BADGES);
  const listenersRef = useRef<Set<SSEEventHandler>>(new Set());

  const subscribe = useCallback<SSESubscribeFn>((listener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !accessToken) {
      return;
    }

    const connection = createAdminSSEConnection({
      apiBaseUrl: API_BASE_URL,
      accessToken,
      fetchBadges: async () => {
        const res = await api
          .get('dashboard/badges')
          .json<{ success: boolean; data: SidebarBadges }>();
        return res.data;
      },
      onBadgesUpdate: setBadges,
      getListeners: () => listenersRef.current,
    });

    connection.start();

    return () => {
      connection.stop();
    };
  }, [isAuthenticated, accessToken]);

  const visibleBadges = isAuthenticated && accessToken ? badges : EMPTY_SIDEBAR_BADGES;

  return (
    <AdminSSESubscribeContext.Provider value={subscribe}>
      <AdminBadgesContext.Provider value={visibleBadges}>{children}</AdminBadgesContext.Provider>
    </AdminSSESubscribeContext.Provider>
  );
}

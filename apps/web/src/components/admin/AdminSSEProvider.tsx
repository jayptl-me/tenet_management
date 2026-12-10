'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api } from '@/lib/api';
import {
  AdminSSEManager,
  EMPTY_SIDEBAR_BADGES,
  type SidebarBadges,
  type SSEEventHandler,
} from '@/lib/admin-sse';
import { useAuthStore } from '@/store/auth';

interface AdminSSEContextValue {
  subscribe: (handler: SSEEventHandler) => () => void;
  badges: SidebarBadges;
}

const AdminSSEContext = createContext<AdminSSEContextValue | null>(null);

export function AdminSSEProvider({ children }: { children: React.ReactNode }) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [badges, setBadges] = useState<SidebarBadges>(EMPTY_SIDEBAR_BADGES);
  const managerRef = useRef<AdminSSEManager | null>(null);

  if (managerRef.current === null) {
    managerRef.current = new AdminSSEManager();
  }

  useEffect(() => {
    const manager = managerRef.current;
    if (!manager) return;

    const unsubscribeBadges = manager.subscribe((event, data) => {
      if (event === 'badges-update' && data && typeof data === 'object') {
        const payload = data as Partial<SidebarBadges>;
        if (
          typeof payload.unreadNotifications === 'number' &&
          typeof payload.openComplaints === 'number' &&
          typeof payload.pendingEnquiries === 'number'
        ) {
          setBadges({
            unreadNotifications: payload.unreadNotifications,
            openComplaints: payload.openComplaints,
            pendingEnquiries: payload.pendingEnquiries,
          });
        }
      }
    });

    return () => {
      unsubscribeBadges();
    };
  }, []);

  useEffect(() => {
    const manager = managerRef.current;
    if (!manager) return;

    if (!accessToken) {
      manager.setToken(null);
      return;
    }

    manager.setToken(accessToken);

    let cancelled = false;
    api
      .get('dashboard/badges')
      .json<{ success: boolean; data: SidebarBadges }>()
      .then((res) => {
        if (!cancelled) {
          setBadges(res.data);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  useEffect(() => {
    const manager = managerRef.current;
    return () => {
      manager?.destroy();
      managerRef.current = null;
    };
  }, []);

  const subscribe = useCallback((handler: SSEEventHandler) => {
    return managerRef.current?.subscribe(handler) ?? (() => {});
  }, []);

  const activeBadges = accessToken ? badges : EMPTY_SIDEBAR_BADGES;

  const value = useMemo<AdminSSEContextValue>(
    () => ({ subscribe, badges: activeBadges }),
    [subscribe, activeBadges],
  );

  return <AdminSSEContext.Provider value={value}>{children}</AdminSSEContext.Provider>;
}

export function useAdminSSEContext(): AdminSSEContextValue | null {
  return useContext(AdminSSEContext);
}

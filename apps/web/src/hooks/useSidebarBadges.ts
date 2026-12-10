'use client';

import { useQuery } from '@tanstack/react-query';
import type { SidebarBadges } from '@pg/types';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export const SIDEBAR_BADGES_KEY = ['admin', 'sidebar-badges'] as const;

const empty: SidebarBadges = {
  unreadNotifications: 0,
  openComplaints: 0,
  pendingEnquiries: 0,
};

/**
 * Reads admin sidebar badge counts from the shared TanStack Query cache.
 * Live updates are pushed in place by `AdminSSEProvider` on `badges-update` events.
 */
export function useSidebarBadges(): SidebarBadges {
  const accessToken = useAuthStore((s) => s.accessToken);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const { data } = useQuery<SidebarBadges>({
    queryKey: SIDEBAR_BADGES_KEY,
    queryFn: async () => {
      const res = await api
        .get('dashboard/badges')
        .json<{ success: boolean; data: SidebarBadges }>();
      return res.data;
    },
    enabled: Boolean(accessToken) && isAuthenticated,
    staleTime: 60_000,
  });

  return data ?? empty;
}

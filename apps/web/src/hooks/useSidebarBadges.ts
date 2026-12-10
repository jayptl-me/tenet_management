'use client';

import { useAdminSSEContext } from '@/components/admin/AdminSSEProvider';
import { EMPTY_SIDEBAR_BADGES, type SidebarBadges } from '@/lib/admin-sse';

export function useSidebarBadges(): SidebarBadges {
  const ctx = useAdminSSEContext();
  return ctx?.badges ?? EMPTY_SIDEBAR_BADGES;
}

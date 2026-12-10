'use client';

import { useAdminBadgesContext } from '@/components/admin/AdminSSEProvider';
import type { SidebarBadges } from '@/lib/admin-sse-client';

export type { SidebarBadges };

export function useSidebarBadges(): SidebarBadges {
  return useAdminBadgesContext();
}

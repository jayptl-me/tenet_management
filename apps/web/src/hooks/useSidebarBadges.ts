'use client';

import { useState, useEffect } from 'react';
import type { ISidebarBadges } from '@pg/types';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

const EMPTY_BADGES: Required<ISidebarBadges> = {
  unreadNotifications: 0,
  openComplaints: 0,
  pendingEnquiries: 0,
  pendingVerifications: 0,
  overdueInvoices: 0,
  pendingLeaves: 0,
  unverifiedKyc: 0,
  assetAlerts: 0,
  upcomingCheckouts: 0,
};

function normalizeBadges(data?: Partial<ISidebarBadges> | null): Required<ISidebarBadges> {
  return {
    unreadNotifications: data?.unreadNotifications ?? 0,
    openComplaints: data?.openComplaints ?? 0,
    pendingEnquiries: data?.pendingEnquiries ?? 0,
    pendingVerifications: data?.pendingVerifications ?? 0,
    overdueInvoices: data?.overdueInvoices ?? 0,
    pendingLeaves: data?.pendingLeaves ?? 0,
    unverifiedKyc: data?.unverifiedKyc ?? 0,
    assetAlerts: data?.assetAlerts ?? 0,
    upcomingCheckouts: data?.upcomingCheckouts ?? 0,
  };
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1';

export function useSidebarBadges(): Required<ISidebarBadges> {
  const [badges, setBadges] = useState<Required<ISidebarBadges>>(EMPTY_BADGES);
  const accessToken = useAuthStore((s) => s.accessToken);

  useEffect(() => {
    // Initial fetch
    api
      .get('dashboard/badges')
      .json<{ success: boolean; data: ISidebarBadges }>()
      .then((res) => setBadges(normalizeBadges(res.data)))
      .catch(() => {});

    // SSE for live updates — needs auth token as query param (EventSource doesn't support custom headers)
    if (!accessToken) return;
    const url = `${API_BASE_URL.replace(/\/api\/v1\/?$/, '')}/api/v1/sse/admin?token=${encodeURIComponent(accessToken)}`;
    const eventSource = new EventSource(url);

    eventSource.addEventListener('badges-update', (e) => {
      try {
        const data = JSON.parse(e.data) as Partial<ISidebarBadges>;
        setBadges(normalizeBadges(data));
      } catch {
        // ignore malformed SSE data
      }
    });

    eventSource.addEventListener('connected', () => {
      // SSE stream established — no action needed
    });

    eventSource.onerror = () => {
      // EventSource auto-reconnects; no action needed
    };

    return () => eventSource.close();
  }, [accessToken]);

  return badges;
}

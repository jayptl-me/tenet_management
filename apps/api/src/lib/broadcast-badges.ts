import { Complaint } from '../models/complaint.js';
import { Notification } from '../models/notification.js';
import { getOperationalTriageSummary } from '../services/triage.service.js';
import { broadcast } from './eventBus.js';
import { logger } from './logger.js';
import type { ISidebarBadges, SSEMessage } from '@pg/types';

export type SidebarBadges = ISidebarBadges;

/** Recompute admin sidebar badge counts (same shape as GET /dashboard/badges). */
export async function getBadgeCounts(): Promise<ISidebarBadges> {
  const [unreadNotifications, openComplaints, triage] = await Promise.all([
    Notification.countDocuments({ 'unreadBy.0': { $exists: true } } as Record<string, unknown>),
    Complaint.countDocuments({ status: 'open' } as Record<string, unknown>),
    getOperationalTriageSummary(),
  ]);

  return {
    unreadNotifications,
    openComplaints,
    pendingEnquiries: triage.newEnquiries,
    pendingVerifications: triage.pendingVerifications,
    overdueInvoices: triage.overdueInvoices,
    pendingLeaves: triage.pendingLeaves,
    unverifiedKyc: triage.unverifiedKyc,
    assetAlerts: triage.assetAlerts,
    upcomingCheckouts: triage.upcomingCheckouts,
  };
}

/**
 * D2: Push live badge counts to admin SSE clients as event `badges-update`.
 * Failures are logged only -- never break primary mutation flows.
 */
export async function broadcastBadgesUpdate(): Promise<void> {
  try {
    const data = await getBadgeCounts();
    const message: SSEMessage = {
      event: 'badges-update',
      data,
      timestamp: new Date().toISOString(),
    };
    broadcast(message);
  } catch (err) {
    logger.error({ err }, 'Failed to broadcast badges-update');
  }
}

import { Complaint } from '../models/complaint.js';
import { Enquiry } from '../models/enquiry.js';
import { Notification } from '../models/notification.js';
import { broadcast } from './eventBus.js';
import { logger } from './logger.js';
import type { SSEMessage } from '@pg/types';

export interface SidebarBadges {
  unreadNotifications: number;
  openComplaints: number;
  pendingEnquiries: number;
}

/** Recompute admin sidebar badge counts (same shape as GET /dashboard/badges). */
export async function getBadgeCounts(): Promise<SidebarBadges> {
  const [unreadNotifications, openComplaints, pendingEnquiries] = await Promise.all([
    Notification.countDocuments({
      'unreadBy.0': { $exists: true },
      isArchived: { $ne: true },
    } as Record<string, unknown>),
    Complaint.countDocuments({ status: 'open', archivedAt: null } as Record<string, unknown>),
    Enquiry.countDocuments({ status: 'new', archivedAt: null } as Record<string, unknown>),
  ]);

  return { unreadNotifications, openComplaints, pendingEnquiries };
}

let inFlightBroadcast: Promise<void> | null = null;
let pendingFollowUp = false;

async function executeBadgesBroadcast(): Promise<void> {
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

/**
 * D2: Push live badge counts to admin SSE clients as event `badges-update`.
 * Concurrent calls share the active in-flight query and schedule at most one
 * trailing-edge follow-up pass so burst mutations never stampede MongoDB.
 * Failures are logged only -- never break primary mutation flows.
 */
export function broadcastBadgesUpdate(): Promise<void> {
  if (inFlightBroadcast) {
    pendingFollowUp = true;
    return inFlightBroadcast;
  }

  inFlightBroadcast = (async () => {
    try {
      await executeBadgesBroadcast();
      while (pendingFollowUp) {
        pendingFollowUp = false;
        await executeBadgesBroadcast();
      }
    } finally {
      inFlightBroadcast = null;
    }
  })();

  return inFlightBroadcast;
}

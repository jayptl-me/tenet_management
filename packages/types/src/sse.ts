/** All admin SSE event types (11 domain events + badges-update) */
export const SSE_EVENT_TYPES = [
  'new_complaint',
  'complaint_updated',
  'payment_received',
  'payment_verified',
  'new_enquiry',
  'notification_created',
  'badges-update',
  'tenant_checkin',
  'tenant_checkout',
  'meal_feedback_submitted',
  'emergency_alert',
  'service_update',
] as const;

/** Events pushed over the admin SSE channel */
export type SSEEventType = (typeof SSE_EVENT_TYPES)[number];

/** Admin sidebar badge counts shared by GET /dashboard/badges and badges-update SSE */
export interface SidebarBadges {
  unreadNotifications: number;
  openComplaints: number;
  pendingEnquiries: number;
}

export interface SSEMessage {
  event: SSEEventType;
  data: unknown;
  timestamp: string;
}

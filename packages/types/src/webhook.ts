import type { SSEEventType } from './sse';

export const WEBHOOK_DELIVERY_STATUSES = [
  'pending',
  'processing',
  'delivered',
  'failed',
  'dead_letter',
] as const;

export type WebhookDeliveryStatus = (typeof WEBHOOK_DELIVERY_STATUSES)[number];

export interface IWebhookSubscription {
  id: string;
  name: string;
  description?: string;
  url: string;
  events: SSEEventType[];
  isActive: boolean;
  createdBy: string;
  archivedAt?: string | null;
  archivedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IWebhookSubscriptionCreate {
  name: string;
  description?: string;
  url: string;
  events: SSEEventType[];
  isActive?: boolean;
}

export interface IWebhookSubscriptionCreateResponse extends IWebhookSubscription {
  /** Per-subscription HMAC-SHA256 signing secret returned once on creation or rotation. */
  secret: string;
}

export interface IWebhookAttempt {
  attempt: number;
  attemptedAt: string;
  statusCode?: number;
  error?: string;
  durationMs: number;
}

export interface IWebhookDelivery {
  id: string;
  subscriptionId: string;
  event: SSEEventType;
  eventId: string;
  payload: unknown;
  status: WebhookDeliveryStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lastAttemptAt?: string | null;
  deliveredAt?: string | null;
  lastStatusCode?: number | null;
  lastError?: string | null;
  lastResponseBody?: string | null;
  attemptHistory: IWebhookAttempt[];
  isTest: boolean;
  createdAt: string;
  updatedAt: string;
}

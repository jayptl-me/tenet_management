import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import type { SSEEventType } from '@pg/types';
import {
  WebhookSubscription,
  type IWebhookSubscriptionDocument,
} from '../models/webhookSubscription.js';
import { WebhookDelivery, type IWebhookDeliveryDocument } from '../models/webhookDelivery.js';
import { validateWebhookUrl, type DnsLookupFn } from '../lib/ssrfGuard.js';
import { logger } from '../lib/logger.js';

export const WEBHOOK_SECRET_PREFIX = 'whsec_';
export const DEFAULT_MAX_ATTEMPTS = 5;
export const DEFAULT_BASE_BACKOFF_MS = 30_000;
export const MAX_BACKOFF_MS = 60 * 60 * 1000; // 1 hour
export const DEFAULT_DELIVERY_TIMEOUT_MS = 10_000;
export const STALE_PROCESSING_MS = 2 * 60 * 1000; // 2 minutes
const MAX_RESPONSE_BODY_CHARS = 1000;

export type WebhookFetchFn = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export interface WebhookDispatchOptions {
  /** Maximum deliveries to process in a single batch. Defaults to 50. */
  batchSize?: number;
  /** HTTP request timeout in ms. Defaults to 10,000. */
  timeoutMs?: number;
  /** Base exponential backoff delay in ms. Defaults to 30,000. */
  baseBackoffMs?: number;
  /** Override current timestamp (useful in tests). */
  now?: Date;
  /** Override fetch implementation (useful in tests). */
  fetchFn?: WebhookFetchFn;
  /** Override DNS lookup for SSRF check (useful in tests). */
  dnsLookup?: DnsLookupFn;
  /** Override production SSRF flag (useful in tests). */
  isProduction?: boolean;
}

export interface WebhookDispatchSummary {
  processed: number;
  delivered: number;
  retried: number;
  deadLettered: number;
}

/**
 * Generates a per-subscription HMAC-SHA256 signing secret stored in MongoDB.
 */
export function generateWebhookSecret(): string {
  return `${WEBHOOK_SECRET_PREFIX}${randomBytes(32).toString('hex')}`;
}

/**
 * Computes the `X-Tenet-Signature` header value (`sha256=<hex>`) over
 * `${timestamp}.${rawBody}` using HMAC-SHA256.
 */
export function signWebhookPayload(secret: string, timestamp: string, rawBody: string): string {
  const digest = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  return `sha256=${digest}`;
}

/**
 * Computes exponential backoff delay for retry attempt N (1-indexed).
 */
export function computeBackoffMs(attempt: number, baseBackoffMs = DEFAULT_BASE_BACKOFF_MS): number {
  const exponent = Math.max(0, attempt - 1);
  return Math.min(baseBackoffMs * Math.pow(2, exponent), MAX_BACKOFF_MS);
}

function isRetryableStatus(status: number): boolean {
  return status >= 500 || status === 408 || status === 429;
}

/**
 * Enqueues durable MongoDB webhook outbox records for all active, non-archived
 * subscriptions subscribed to `event`.
 */
export async function enqueueWebhookDeliveries(
  event: SSEEventType,
  data: unknown,
  timestamp?: string,
): Promise<number> {
  if (mongoose.connection.readyState !== 1) return 0;

  const subscriptions = await WebhookSubscription.find({
    isActive: true,
    archivedAt: null,
    events: event,
  })
    .select('_id')
    .lean();

  if (subscriptions.length === 0) return 0;

  const eventId = randomUUID();
  const now = new Date();
  const eventTimestamp = timestamp ?? now.toISOString();

  const docs = subscriptions.map((sub) => ({
    subscriptionId: sub._id,
    event,
    eventId,
    payload: {
      event,
      timestamp: eventTimestamp,
      data,
    },
    status: 'pending' as const,
    attempts: 0,
    maxAttempts: DEFAULT_MAX_ATTEMPTS,
    nextAttemptAt: now,
    isTest: false,
  }));

  await WebhookDelivery.insertMany(docs, { ordered: false });
  return docs.length;
}

/**
 * Executes a single delivery attempt for a claimed `WebhookDelivery` document.
 */
export async function deliverWebhookItem(
  delivery: Pick<
    IWebhookDeliveryDocument,
    '_id' | 'subscriptionId' | 'event' | 'eventId' | 'payload' | 'attempts' | 'maxAttempts'
  >,
  options: WebhookDispatchOptions = {},
): Promise<'delivered' | 'retried' | 'dead_letter'> {
  const now = options.now ?? new Date();
  const timeoutMs = options.timeoutMs ?? DEFAULT_DELIVERY_TIMEOUT_MS;
  const baseBackoffMs = options.baseBackoffMs ?? DEFAULT_BASE_BACKOFF_MS;
  const fetchFn: WebhookFetchFn = options.fetchFn ?? fetch;

  const deliveryId = String(delivery._id);
  const nextAttemptNumber = (delivery.attempts ?? 0) + 1;
  const maxAttempts = delivery.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

  const subscription = (await WebhookSubscription.findById(delivery.subscriptionId)
    .select('+secret')
    .lean()) as (IWebhookSubscriptionDocument & { secret?: string }) | null;

  if (!subscription || subscription.archivedAt || !subscription.isActive || !subscription.secret) {
    await WebhookDelivery.updateOne(
      { _id: delivery._id },
      {
        $set: {
          status: 'dead_letter',
          attempts: nextAttemptNumber,
          lastAttemptAt: now,
          lastError: 'Webhook subscription is archived or inactive.',
        },
        $push: {
          attemptHistory: {
            attempt: nextAttemptNumber,
            attemptedAt: now,
            error: 'Webhook subscription is archived or inactive.',
            durationMs: 0,
          },
        },
      },
    );
    return 'dead_letter';
  }

  // Re-validate destination URL right before dispatch to defend against DNS rebinding.
  const urlCheck = await validateWebhookUrl(subscription.url, {
    isProduction: options.isProduction,
    dnsLookup: options.dnsLookup,
  });
  if (!urlCheck.ok) {
    await WebhookDelivery.updateOne(
      { _id: delivery._id },
      {
        $set: {
          status: 'dead_letter',
          attempts: nextAttemptNumber,
          lastAttemptAt: now,
          lastError: `SSRF guard blocked delivery: ${urlCheck.reason}`,
        },
        $push: {
          attemptHistory: {
            attempt: nextAttemptNumber,
            attemptedAt: now,
            error: `SSRF guard blocked delivery: ${urlCheck.reason}`,
            durationMs: 0,
          },
        },
      },
    );
    return 'dead_letter';
  }

  const timestampSec = String(Math.floor(now.getTime() / 1000));
  const envelope = {
    id: deliveryId,
    eventId: delivery.eventId,
    event: delivery.event,
    timestamp: now.toISOString(),
    data:
      delivery.payload && typeof delivery.payload === 'object' && 'data' in delivery.payload
        ? (delivery.payload as { data: unknown }).data
        : delivery.payload,
  };
  const rawBody = JSON.stringify(envelope);
  const signature = signWebhookPayload(subscription.secret, timestampSec, rawBody);

  const startedAt = Date.now();
  let statusCode: number | undefined;
  let responseBody: string | undefined;
  let errorMessage: string | undefined;

  try {
    const response = await fetchFn(subscription.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Tenet-Webhooks/1.0',
        'X-Tenet-Event': delivery.event,
        'X-Tenet-Delivery-Id': deliveryId,
        'X-Tenet-Timestamp': timestampSec,
        'X-Tenet-Signature': signature,
      },
      body: rawBody,
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });

    statusCode = response.status;
    try {
      const text = await response.text();
      responseBody = text.slice(0, MAX_RESPONSE_BODY_CHARS);
    } catch {
      responseBody = undefined;
    }

    if (response.ok) {
      const durationMs = Date.now() - startedAt;
      await WebhookDelivery.updateOne(
        { _id: delivery._id },
        {
          $set: {
            status: 'delivered',
            attempts: nextAttemptNumber,
            lastAttemptAt: now,
            deliveredAt: now,
            lastStatusCode: statusCode,
            lastError: null,
            lastResponseBody: responseBody ?? null,
          },
          $push: {
            attemptHistory: {
              attempt: nextAttemptNumber,
              attemptedAt: now,
              statusCode,
              durationMs,
            },
          },
        },
      );
      return 'delivered';
    }

    errorMessage = `HTTP ${statusCode}`;
  } catch (err: unknown) {
    errorMessage = err instanceof Error ? err.message : 'Network delivery error';
  }

  const durationMs = Date.now() - startedAt;
  const retryable = statusCode === undefined || isRetryableStatus(statusCode);
  const exhausted = nextAttemptNumber >= maxAttempts;

  if (!retryable || exhausted) {
    await WebhookDelivery.updateOne(
      { _id: delivery._id },
      {
        $set: {
          status: 'dead_letter',
          attempts: nextAttemptNumber,
          lastAttemptAt: now,
          lastStatusCode: statusCode ?? null,
          lastError: errorMessage ?? 'Delivery failed',
          lastResponseBody: responseBody ?? null,
        },
        $push: {
          attemptHistory: {
            attempt: nextAttemptNumber,
            attemptedAt: now,
            statusCode,
            error: errorMessage,
            durationMs,
          },
        },
      },
    );
    return 'dead_letter';
  }

  const backoffMs = computeBackoffMs(nextAttemptNumber, baseBackoffMs);
  const nextAttemptAt = new Date(now.getTime() + backoffMs);

  await WebhookDelivery.updateOne(
    { _id: delivery._id },
    {
      $set: {
        status: 'pending',
        attempts: nextAttemptNumber,
        lastAttemptAt: now,
        nextAttemptAt,
        lastStatusCode: statusCode ?? null,
        lastError: errorMessage ?? 'Delivery failed',
        lastResponseBody: responseBody ?? null,
      },
      $push: {
        attemptHistory: {
          attempt: nextAttemptNumber,
          attemptedAt: now,
          statusCode,
          error: errorMessage,
          durationMs,
        },
      },
    },
  );
  return 'retried';
}

/**
 * Claims and dispatches due webhook deliveries from the durable MongoDB outbox.
 * Also recovers stale `processing` items left behind by crashed workers.
 */
export async function dispatchPendingWebhooks(
  options: WebhookDispatchOptions = {},
): Promise<WebhookDispatchSummary> {
  const now = options.now ?? new Date();
  const batchSize = options.batchSize ?? 50;
  const staleCutoff = new Date(now.getTime() - STALE_PROCESSING_MS);

  const summary: WebhookDispatchSummary = {
    processed: 0,
    delivered: 0,
    retried: 0,
    deadLettered: 0,
  };

  for (let i = 0; i < batchSize; i++) {
    const claimed = await WebhookDelivery.findOneAndUpdate(
      {
        $or: [
          { status: 'pending', nextAttemptAt: { $lte: now } },
          { status: 'processing', lastAttemptAt: { $lte: staleCutoff } },
        ],
      },
      {
        $set: {
          status: 'processing',
          lastAttemptAt: now,
        },
      },
      {
        sort: { nextAttemptAt: 1, _id: 1 },
        returnDocument: 'after',
      },
    ).lean();

    if (!claimed) break;

    summary.processed++;
    try {
      const outcome = await deliverWebhookItem(claimed, options);
      if (outcome === 'delivered') summary.delivered++;
      else if (outcome === 'retried') summary.retried++;
      else summary.deadLettered++;
    } catch (err) {
      logger.error(
        { err, deliveryId: String(claimed._id) },
        'Unexpected error while delivering webhook item',
      );
      summary.retried++;
    }
  }

  return summary;
}

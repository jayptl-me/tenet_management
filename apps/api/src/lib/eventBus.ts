import { randomUUID } from 'node:crypto';
import mongoose, { type Types } from 'mongoose';
import type { SSEMessage, SSEEventType } from '@pg/types';
import { SseEvent, type ISseEventDocument } from '../models/sseEvent.js';
import { logger } from './logger.js';
import { enqueueWebhookDeliveries } from '../services/webhook.service.js';

// ── Types ───────────────────────────────────────────────
type EventHandler = (message: SSEMessage) => void;
export type FanoutMode = 'stopped' | 'change_stream' | 'polling';

export interface EventBusOptions {
  instanceId?: string;
  pollIntervalMs?: number;
  /** Force cursor polling even on replica sets (useful for tests). */
  forcePolling?: boolean;
  /** Also enqueue durable MongoDB webhook outbox items on broadcast. */
  enableWebhookOutbox?: boolean;
}

interface ChangeStreamLike {
  on(event: 'change', listener: (change: { fullDocument?: ISseEventDocument }) => void): void;
  on(event: 'error', listener: (err: unknown) => void): void;
  on(event: 'close', listener: () => void): void;
  close(): Promise<void>;
}

const DEFAULT_POLL_INTERVAL_MS = 500;
const FANOUT_PERSIST_CHUNK = 500;
const MAX_SEEN_IDS = 1000;

async function supportsChangeStreams(): Promise<boolean> {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }
  try {
    const hello = (await mongoose.connection.db.command({ hello: 1 })) as {
      setName?: string;
      msg?: string;
    };
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    // If hello command is restricted, attempt watch() and rely on its error fallback.
    return true;
  }
}

export class EventBus {
  readonly instanceId: string;
  private readonly pollIntervalMs: number;
  private readonly forcePolling: boolean;
  private readonly enableWebhookOutbox: boolean;
  private readonly clients = new Map<string, Set<EventHandler>>();
  private readonly seenEventIds = new Set<string>();
  private mode: FanoutMode = 'stopped';
  private changeStream: ChangeStreamLike | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private isPolling = false;
  private lastSeenId: Types.ObjectId | null = null;
  private pollStartTime: Date = new Date();

  constructor(options: EventBusOptions = {}) {
    this.instanceId = options.instanceId ?? `api-${process.pid}-${randomUUID().slice(0, 8)}`;
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.forcePolling = options.forcePolling ?? false;
    this.enableWebhookOutbox = options.enableWebhookOutbox ?? false;
  }

  /**
   * Subscribe to SSE events for a given client ID.
   * Returns an unsubscribe function.
   */
  subscribe(clientId: string, handler: EventHandler): () => void {
    if (!this.clients.has(clientId)) {
      this.clients.set(clientId, new Set());
    }
    this.clients.get(clientId)!.add(handler);

    return () => {
      const handlers = this.clients.get(clientId);
      if (handlers) {
        handlers.delete(handler);
        if (handlers.size === 0) {
          this.clients.delete(clientId);
        }
      }
    };
  }

  /**
   * Remove all subscriptions for a client (called on SSE disconnect).
   */
  unsubscribeAll(clientId: string): void {
    this.clients.delete(clientId);
  }

  private deliverLocal(message: SSEMessage): void {
    for (const [, handlers] of this.clients) {
      for (const handler of handlers) {
        try {
          handler(message);
        } catch {
          // Silently drop handlers that throw
        }
      }
    }
  }

  private persistForFanout(message: SSEMessage): void {
    if (mongoose.connection.readyState !== 1) return;

    void SseEvent.create({
      event: message.event,
      data: message.data,
      timestamp: message.timestamp,
      sourceInstanceId: this.instanceId,
      createdAt: new Date(),
    }).catch((err: unknown) => {
      logger.warn({ err, event: message.event }, 'Failed to persist SSE event for fanout');
    });
  }

  private persistToWebhookOutbox(message: SSEMessage): void {
    if (!this.enableWebhookOutbox) return;
    if (mongoose.connection.readyState !== 1) return;

    void enqueueWebhookDeliveries(message.event, message.data, message.timestamp).catch(
      (err: unknown) => {
        logger.warn({ err, event: message.event }, 'Failed to enqueue webhook outbox deliveries');
      },
    );
  }

  /**
   * Broadcast a message to all connected SSE clients across all API replicas
   * and enqueue durable webhook outbox deliveries when enabled.
   */
  broadcast(message: SSEMessage): void {
    this.deliverLocal(message);
    this.persistForFanout(message);
    this.persistToWebhookOutbox(message);
  }

  /**
   * Persist a burst of messages for fanout in chunked insertMany writes
   * (one round trip per chunk, not one per message). Local delivery is
   * unchanged: every message still reaches local clients in order.
   */
  private persistBatchForFanout(messages: readonly SSEMessage[]): void {
    if (messages.length === 0 || mongoose.connection.readyState !== 1) return;

    const now = new Date();
    for (let i = 0; i < messages.length; i += FANOUT_PERSIST_CHUNK) {
      const chunk = messages.slice(i, i + FANOUT_PERSIST_CHUNK).map((message) => ({
        event: message.event,
        data: message.data,
        timestamp: message.timestamp,
        sourceInstanceId: this.instanceId,
        createdAt: now,
      }));
      void SseEvent.insertMany(chunk, { ordered: false, throwOnValidationError: true }).catch(
        (err: unknown) => {
          logger.warn({ err, count: chunk.length }, 'Failed to persist SSE batch for fanout');
        },
      );
    }
  }

  /**
   * Broadcast a burst of messages: local delivery per message, fanout
   * persistence batched. For bulk paths that emit one event per row.
   */
  broadcastBatch(messages: readonly SSEMessage[]): void {
    for (const message of messages) {
      this.deliverLocal(message);
    }
    this.persistBatchForFanout(messages);
  }

  /**
   * Broadcast an event with payload to all connected SSE clients across all replicas.
   */
  publishEvent(event: SSEEventType, data: unknown): void {
    this.broadcast({
      event,
      data,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Get the number of currently connected local clients.
   */
  getClientCount(): number {
    return this.clients.size;
  }

  /**
   * Clear all connected clients and handlers (useful for tests).
   */
  clearAll(): void {
    this.clients.clear();
  }

  getFanoutMode(): FanoutMode {
    return this.mode;
  }

  private markSeen(idStr: string): boolean {
    if (this.seenEventIds.has(idStr)) return false;
    this.seenEventIds.add(idStr);
    if (this.seenEventIds.size > MAX_SEEN_IDS) {
      const oldest = this.seenEventIds.values().next().value;
      if (oldest !== undefined) {
        this.seenEventIds.delete(oldest);
      }
    }
    return true;
  }

  private handleRemoteDoc(doc: ISseEventDocument): void {
    const idStr = String(doc._id);
    if (!this.markSeen(idStr)) return;
    if (doc.sourceInstanceId === this.instanceId) return;

    this.deliverLocal({
      event: doc.event,
      data: doc.data,
      timestamp: doc.timestamp,
    });
  }

  private async initializePollCursor(): Promise<void> {
    this.pollStartTime = new Date();
    if (mongoose.connection.readyState !== 1) return;
    try {
      const latest = await SseEvent.findOne({}, { _id: 1 }).sort({ _id: -1 }).lean();
      if (latest?._id) {
        this.lastSeenId = latest._id;
      }
    } catch (err) {
      logger.warn({ err }, 'Failed to initialize SSE poll cursor');
    }
  }

  private async pollOnce(): Promise<void> {
    if (this.mode !== 'polling' || this.isPolling) return;
    if (mongoose.connection.readyState !== 1) return;

    this.isPolling = true;
    try {
      const filter = this.lastSeenId
        ? { _id: { $gt: this.lastSeenId } }
        : { createdAt: { $gte: this.pollStartTime } };

      const docs = await SseEvent.find(filter).sort({ _id: 1 }).limit(100).lean();
      for (const doc of docs) {
        this.lastSeenId = doc._id;
        this.handleRemoteDoc(doc);
      }
    } catch (err) {
      logger.warn({ err }, 'SSE fanout cursor poll failed');
    } finally {
      this.isPolling = false;
    }
  }

  private async startPolling(): Promise<void> {
    if (this.pollTimer) return;
    await this.initializePollCursor();
    this.mode = 'polling';
    this.pollTimer = setInterval(() => {
      void this.pollOnce();
    }, this.pollIntervalMs);
    this.pollTimer.unref();
    logger.info(
      { instanceId: this.instanceId, pollIntervalMs: this.pollIntervalMs },
      'SSE fanout started in cursor polling mode',
    );
  }

  /**
   * Starts watching the MongoDB SseEvent collection for cross-replica events.
   * Uses MongoDB change streams when available and automatically falls back to
   * cursor polling on standalone MongoDB instances (e.g., MongoMemoryServer).
   */
  async startFanout(): Promise<FanoutMode> {
    if (this.mode !== 'stopped') {
      return this.mode;
    }

    if (mongoose.connection.readyState !== 1) {
      logger.warn('SSE fanout start requested while MongoDB is disconnected — using polling');
      await this.startPolling();
      return this.mode;
    }

    const canWatch = !this.forcePolling && (await supportsChangeStreams());
    if (!canWatch) {
      await this.startPolling();
      return this.mode;
    }

    try {
      const stream = SseEvent.watch([{ $match: { operationType: 'insert' } }], {
        fullDocument: 'updateLookup',
      }) as unknown as ChangeStreamLike;

      this.changeStream = stream;
      this.mode = 'change_stream';

      stream.on('change', (change) => {
        if (this.mode !== 'change_stream') return;
        if (change.fullDocument) {
          this.lastSeenId = change.fullDocument._id;
          this.handleRemoteDoc(change.fullDocument);
        }
      });

      stream.on('error', (err) => {
        if (this.mode === 'stopped') return;
        logger.warn({ err }, 'SSE change stream error — falling back to cursor polling');
        const activeStream = this.changeStream;
        this.changeStream = null;
        void activeStream?.close().catch(() => {});
        void this.startPolling();
      });

      logger.info({ instanceId: this.instanceId }, 'SSE fanout started in change stream mode');
      return this.mode;
    } catch (err) {
      logger.warn({ err }, 'Failed to open SSE change stream — falling back to cursor polling');
      await this.startPolling();
      return this.mode;
    }
  }

  /**
   * Closes any active change stream or polling interval cleanly.
   */
  async stopFanout(): Promise<void> {
    this.mode = 'stopped';

    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    const activeStream = this.changeStream;
    this.changeStream = null;
    if (activeStream) {
      await activeStream.close().catch(() => {});
    }

    this.seenEventIds.clear();
    this.lastSeenId = null;
  }
}

export function createEventBus(options?: EventBusOptions): EventBus {
  return new EventBus(options);
}

// ── Default process-wide EventBus singleton ─────────────
const defaultEventBus = createEventBus({ enableWebhookOutbox: true });

export function subscribe(clientId: string, handler: EventHandler): () => void {
  return defaultEventBus.subscribe(clientId, handler);
}

export function unsubscribeAll(clientId: string): void {
  defaultEventBus.unsubscribeAll(clientId);
}

export function broadcast(message: SSEMessage): void {
  defaultEventBus.broadcast(message);
}

/**
 * Broadcast a burst of messages with batched fanout persistence.
 */
export function broadcastBatch(messages: readonly SSEMessage[]): void {
  defaultEventBus.broadcastBatch(messages);
}

/**
 * Broadcast an event with payload to all connected SSE clients.
 */
export function publishEvent(event: SSEEventType, data: unknown): void {
  defaultEventBus.publishEvent(event, data);
}

export function getClientCount(): number {
  return defaultEventBus.getClientCount();
}

export function clearAll(): void {
  defaultEventBus.clearAll();
}

export function startEventBusFanout(): Promise<FanoutMode> {
  return defaultEventBus.startFanout();
}

export function stopEventBusFanout(): Promise<void> {
  return defaultEventBus.stopFanout();
}

export function getEventBusFanoutMode(): FanoutMode {
  return defaultEventBus.getFanoutMode();
}

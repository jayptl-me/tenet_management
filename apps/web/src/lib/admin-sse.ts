const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1';

export type SSEEventHandler = (event: string, data: unknown) => void;

export interface SidebarBadges {
  unreadNotifications: number;
  openComplaints: number;
  pendingEnquiries: number;
}

export const EMPTY_SIDEBAR_BADGES: SidebarBadges = {
  unreadNotifications: 0,
  openComplaints: 0,
  pendingEnquiries: 0,
};

export const ADMIN_SSE_NAMED_EVENTS = [
  'connected',
  'badges-update',
  'new_complaint',
  'complaint_updated',
  'payment_received',
  'payment_verified',
  'new_enquiry',
  'notification_created',
  'tenant_checkin',
  'tenant_checkout',
  'meal_feedback_submitted',
  'emergency_alert',
  'service_update',
  'ping',
] as const;

export interface AdminSSEManagerOptions {
  apiBaseUrl?: string;
  createEventSource?: (url: string) => EventSource;
  maxRetryDelayMs?: number;
  random?: () => number;
}

/**
 * Owns a single EventSource connection to /api/v1/sse/admin and fans out
 * parsed events to all subscribers. Reconnects with exponential backoff
 * and jitter on error, and rotates the connection when the access token changes.
 */
export class AdminSSEManager {
  private readonly listeners = new Set<SSEEventHandler>();
  private readonly apiBaseUrl: string;
  private readonly createEventSource: (url: string) => EventSource;
  private readonly maxRetryDelayMs: number;
  private readonly random: () => number;

  private eventSource: EventSource | null = null;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private currentToken: string | null = null;
  private retryCount = 0;
  private destroyed = false;

  constructor(options: AdminSSEManagerOptions = {}) {
    this.apiBaseUrl = options.apiBaseUrl ?? API_BASE_URL;
    this.createEventSource = options.createEventSource ?? ((url) => new EventSource(url));
    this.maxRetryDelayMs = options.maxRetryDelayMs ?? 30_000;
    this.random = options.random ?? Math.random;
  }

  subscribe(handler: SSEEventHandler): () => void {
    this.listeners.add(handler);
    return () => {
      this.listeners.delete(handler);
    };
  }

  setToken(token: string | null): void {
    if (this.destroyed) return;
    if (token === this.currentToken) return;

    this.currentToken = token;
    this.closeCurrentConnection();
    this.retryCount = 0;

    if (token) {
      this.connect(token);
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.currentToken = null;
    this.closeCurrentConnection();
    this.listeners.clear();
  }

  private closeCurrentConnection(): void {
    if (this.reconnectTimeout !== null) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  private dispatch(eventName: string, rawData: unknown): void {
    let parsed: unknown = rawData;
    if (typeof rawData === 'string') {
      try {
        parsed = JSON.parse(rawData);
      } catch {
        parsed = rawData;
      }
    }
    for (const listener of this.listeners) {
      listener(eventName, parsed);
    }
  }

  private connect(token: string): void {
    if (this.destroyed || this.currentToken !== token) return;

    const base = this.apiBaseUrl.replace(/\/api\/v1\/?$/, '');
    const url = `${base}/api/v1/sse/admin?token=${encodeURIComponent(token)}`;
    const es = this.createEventSource(url);
    this.eventSource = es;

    es.onopen = () => {
      this.retryCount = 0;
    };

    es.onmessage = (event: MessageEvent) => {
      this.dispatch(event.type === 'message' ? 'message' : event.type, event.data);
    };

    for (const eventName of ADMIN_SSE_NAMED_EVENTS) {
      es.addEventListener(eventName, (event: Event) => {
        const messageEvent = event as MessageEvent;
        this.dispatch(eventName, messageEvent.data);
      });
    }

    es.onerror = () => {
      if (this.eventSource === es) {
        es.close();
        this.eventSource = null;
      }
      if (!this.destroyed && this.currentToken === token) {
        const baseDelay = Math.min(1000 * Math.pow(2, this.retryCount), this.maxRetryDelayMs);
        const jitter = baseDelay * (0.5 + this.random() * 0.5);
        this.retryCount++;
        this.reconnectTimeout = setTimeout(() => {
          this.reconnectTimeout = null;
          this.connect(token);
        }, jitter);
      }
    };
  }
}

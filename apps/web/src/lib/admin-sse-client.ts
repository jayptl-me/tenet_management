import type { SSEEventType } from '@pg/types';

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

export type SSEEventHandler = (event: string, data: unknown) => void;

export const BASE_SSE_RETRY_DELAY_MS = 1_000;
export const MAX_SSE_RETRY_DELAY_MS = 30_000;

const SSE_EVENT_TYPE_MAP: Record<SSEEventType, true> = {
  new_complaint: true,
  complaint_updated: true,
  payment_received: true,
  payment_verified: true,
  new_enquiry: true,
  notification_created: true,
  'badges-update': true,
  tenant_checkin: true,
  tenant_checkout: true,
  meal_feedback_submitted: true,
  emergency_alert: true,
  service_update: true,
};

export const ADMIN_SSE_NAMED_EVENTS: readonly string[] = [
  'connected',
  'ping',
  ...(Object.keys(SSE_EVENT_TYPE_MAP) as SSEEventType[]),
];

export interface EventSourceLike {
  onopen: ((event: Event) => unknown) | null;
  onmessage: ((event: MessageEvent) => unknown) | null;
  onerror: ((event: Event) => unknown) | null;
  addEventListener(type: string, listener: (event: MessageEvent) => void): void;
  close(): void;
}

export interface AdminSSEConnectionOptions {
  apiBaseUrl: string;
  accessToken: string;
  fetchBadges: () => Promise<SidebarBadges>;
  onBadgesUpdate: (badges: SidebarBadges) => void;
  getListeners: () => Iterable<SSEEventHandler>;
  createEventSource?: (url: string) => EventSourceLike;
  randomFn?: () => number;
  setTimeoutFn?: (fn: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  clearTimeoutFn?: (timerId: ReturnType<typeof setTimeout>) => void;
}

export interface AdminSSEConnection {
  start: () => void;
  stop: () => void;
}

export function buildAdminSSEUrl(apiBaseUrl: string, accessToken: string): string {
  const normalizedBase = apiBaseUrl.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
  return `${normalizedBase}/api/v1/sse/admin?token=${encodeURIComponent(accessToken)}`;
}

export function calculateReconnectDelay(
  retryCount: number,
  randomFn: () => number = Math.random,
): number {
  const baseDelay = Math.min(
    BASE_SSE_RETRY_DELAY_MS * Math.pow(2, retryCount),
    MAX_SSE_RETRY_DELAY_MS,
  );
  return baseDelay * (0.5 + randomFn() * 0.5);
}

export function isSidebarBadges(value: unknown): value is SidebarBadges {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.unreadNotifications === 'number' &&
    typeof record.openComplaints === 'number' &&
    typeof record.pendingEnquiries === 'number'
  );
}

export function createAdminSSEConnection(options: AdminSSEConnectionOptions): AdminSSEConnection {
  const {
    apiBaseUrl,
    accessToken,
    fetchBadges,
    onBadgesUpdate,
    getListeners,
    createEventSource = (url) => new EventSource(url),
    randomFn = Math.random,
    setTimeoutFn = setTimeout,
    clearTimeoutFn = clearTimeout,
  } = options;

  let eventSource: EventSourceLike | null = null;
  let reconnectTimeout: ReturnType<typeof setTimeout> | undefined;
  let isStarted = false;
  let isStopped = false;
  let retryCount = 0;
  let needsBadgeRefreshOnOpen = false;

  function notifyListeners(eventName: string, payload: unknown): void {
    const snapshot = Array.from(getListeners());
    for (const listener of snapshot) {
      listener(eventName, payload);
    }
  }

  function refreshBadges(): void {
    fetchBadges()
      .then((data) => {
        if (!isStopped && isSidebarBadges(data)) {
          onBadgesUpdate(data);
        }
      })
      .catch(() => {
        // Ignore transient fetch errors; live SSE updates will still arrive
      });
  }

  function connect(): void {
    if (isStopped) return;

    const url = buildAdminSSEUrl(apiBaseUrl, accessToken);
    const source = createEventSource(url);
    eventSource = source;

    source.onopen = () => {
      if (isStopped || eventSource !== source) return;
      retryCount = 0;
      if (needsBadgeRefreshOnOpen) {
        needsBadgeRefreshOnOpen = false;
        refreshBadges();
      }
    };

    source.onmessage = (event: MessageEvent) => {
      if (isStopped || eventSource !== source) return;
      const eventType = event.type === 'message' || !event.type ? 'message' : event.type;
      try {
        const parsed: unknown = JSON.parse(String(event.data));
        notifyListeners(eventType, parsed);
      } catch {
        notifyListeners(eventType, event.data);
      }
    };

    for (const eventName of ADMIN_SSE_NAMED_EVENTS) {
      source.addEventListener(eventName, (event: MessageEvent) => {
        if (isStopped || eventSource !== source) return;
        let parsed: unknown;
        let isValidJson = false;
        try {
          parsed = JSON.parse(String(event.data));
          isValidJson = true;
        } catch {
          parsed = event.data;
        }

        if (eventName === 'badges-update' && isValidJson && isSidebarBadges(parsed)) {
          onBadgesUpdate(parsed);
        }

        notifyListeners(eventName, parsed);
      });
    }

    source.onerror = () => {
      if (isStopped || eventSource !== source) return;
      source.close();
      eventSource = null;
      needsBadgeRefreshOnOpen = true;

      if (reconnectTimeout !== undefined) {
        clearTimeoutFn(reconnectTimeout);
      }

      const delay = calculateReconnectDelay(retryCount, randomFn);
      retryCount++;
      reconnectTimeout = setTimeoutFn(() => {
        reconnectTimeout = undefined;
        connect();
      }, delay);
    };
  }

  return {
    start() {
      if (isStarted || isStopped) return;
      isStarted = true;
      refreshBadges();
      connect();
    },
    stop() {
      if (isStopped) return;
      isStopped = true;
      if (reconnectTimeout !== undefined) {
        clearTimeoutFn(reconnectTimeout);
        reconnectTimeout = undefined;
      }
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    },
  };
}

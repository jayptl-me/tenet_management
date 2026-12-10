import type { MiddlewareHandler } from 'hono';
import { AppConfig } from '../models/appConfig.js';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Lightweight in-process TTL cache with single-flight deduplication and
 * invalidation-version tracking (so a mid-flight invalidation never lets
 * stale computation results populate the cache).
 */
export class TtlCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private readonly versions = new Map<string, number>();
  private clearEpoch = 0;

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  delete(key: string): void {
    this.store.delete(key);
    this.inflight.delete(key);
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1);
  }

  clear(): void {
    this.store.clear();
    this.inflight.clear();
    this.versions.clear();
    this.clearEpoch += 1;
  }

  async getOrCompute<T>(key: string, ttlMs: number, compute: () => Promise<T>): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== undefined) {
      return cached;
    }

    const existing = this.inflight.get(key);
    if (existing) {
      return existing as Promise<T>;
    }

    const startEpoch = this.clearEpoch;
    const startVersion = this.versions.get(key) ?? 0;

    const promise: Promise<T> = (async () => {
      const value = await compute();
      if (this.clearEpoch === startEpoch && (this.versions.get(key) ?? 0) === startVersion) {
        this.set(key, value, ttlMs);
      }
      return value;
    })();

    const cleanup = () => {
      if (this.inflight.get(key) === promise) {
        this.inflight.delete(key);
      }
    };
    promise.then(cleanup, cleanup);

    this.inflight.set(key, promise);
    return promise;
  }
}

export const appCache = new TtlCache();

export const CACHE_KEYS = {
  APP_CONFIG: 'app_config',
  DASHBOARD_STATS: 'dashboard_stats',
} as const;

export const APP_CONFIG_TTL_MS = 60_000;
export const DASHBOARD_STATS_TTL_MS = 30_000;

export type CachedAppConfig = Record<string, unknown> | null;

/**
 * Fetches the singleton AppConfig document from the in-process TTL cache
 * (60s TTL with single-flight deduplication). Callers must not mutate the
 * returned object in place; shallow-copy before modifying.
 */
export async function getCachedAppConfig(): Promise<CachedAppConfig> {
  return appCache.getOrCompute<CachedAppConfig>(
    CACHE_KEYS.APP_CONFIG,
    APP_CONFIG_TTL_MS,
    async () => {
      const doc = await AppConfig.findOne().lean();
      return (doc as unknown as Record<string, unknown> | null) ?? null;
    },
  );
}

/** Invalidate the cached AppConfig singleton (call on PUT /app-config). */
export function invalidateAppConfigCache(): void {
  appCache.delete(CACHE_KEYS.APP_CONFIG);
}

/**
 * Fetches or computes the GET /dashboard/stats payload using a 30s TTL cache
 * and single-flight deduplication for concurrent misses.
 */
export async function getOrComputeDashboardStats<T>(compute: () => Promise<T>): Promise<T> {
  return appCache.getOrCompute<T>(CACHE_KEYS.DASHBOARD_STATS, DASHBOARD_STATS_TTL_MS, compute);
}

/** Invalidate the cached GET /dashboard/stats payload. */
export function invalidateDashboardStatsCache(): void {
  appCache.delete(CACHE_KEYS.DASHBOARD_STATS);
}

/** Clear all in-process caches (primarily for test isolation). */
export function clearAllCaches(): void {
  appCache.clear();
}

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Hono middleware that invalidates the dashboard stats cache after any
 * successful (status < 400) mutation on routes whose collections feed
 * GET /dashboard/stats.
 */
export const invalidateDashboardOnMutation: MiddlewareHandler = async (c, next) => {
  await next();
  if (MUTATION_METHODS.has(c.req.method) && c.res.status < 400) {
    invalidateDashboardStatsCache();
  }
};

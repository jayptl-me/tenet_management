'use client';

import { useQueries, type QueryKey, type UseQueryOptions } from '@tanstack/react-query';
import { errorMessage, queryJson, type ApiQueryError } from '@/lib/query';

export const STATUS_TAB_COUNT_STALE_TIME = 15_000;

export interface StatusTabCountResponse {
  meta?: {
    total?: number;
  };
}

export interface UseStatusTabCountsOptions<TKey extends string = string> {
  keys: readonly TKey[];
  endpoint: string;
  queryKeyPrefix: QueryKey;
  queryKeyDeps?: readonly unknown[];
  baseParams?: URLSearchParams | string;
  paramName?: 'status' | 'isActive';
  buildParams?: (key: TKey) => URLSearchParams;
  staleTime?: number;
}

export interface UseStatusTabCountsResult {
  counts: Record<string, number | null>;
  countErrorMessage: string;
}

/**
 * Builds the `URLSearchParams` for a single status-tab count request, always
 * forcing `page=1` and `limit=1` without mutating caller-owned params.
 */
export function buildStatusTabCountParams<TKey extends string>(
  key: TKey,
  options: Pick<UseStatusTabCountsOptions<TKey>, 'baseParams' | 'paramName' | 'buildParams'>,
): URLSearchParams {
  if (options.buildParams) {
    const params = new URLSearchParams(options.buildParams(key).toString());
    params.set('page', '1');
    params.set('limit', '1');
    return params;
  }

  const rawBase =
    typeof options.baseParams === 'string'
      ? options.baseParams
      : (options.baseParams?.toString() ?? '');
  const params = new URLSearchParams(rawBase);
  params.set('page', '1');
  params.set('limit', '1');
  if (key !== '' && key !== 'all') {
    params.set(options.paramName ?? 'status', key);
  }
  return params;
}

/**
 * Builds the React Query option array for `useQueries` status-tab counts.
 */
export function buildStatusTabCountQueries<TKey extends string>(
  options: UseStatusTabCountsOptions<TKey>,
  fetchJson: (path: string) => Promise<StatusTabCountResponse> = queryJson<StatusTabCountResponse>,
): UseQueryOptions<StatusTabCountResponse, ApiQueryError>[] {
  const deps = options.queryKeyDeps ?? [];
  const staleTime = options.staleTime ?? STATUS_TAB_COUNT_STALE_TIME;

  return options.keys.map((key): UseQueryOptions<StatusTabCountResponse, ApiQueryError> => {
    const params = buildStatusTabCountParams(key, options);
    return {
      queryKey: [...options.queryKeyPrefix, ...deps, key],
      queryFn: () => fetchJson(`${options.endpoint}?${params.toString()}`),
      staleTime,
    };
  });
}

/**
 * Reduces parallel `useQueries` results into a key->total map and the first
 * non-empty error message (or `''` when all queries succeeded).
 */
export function reduceStatusTabCounts<TKey extends string>(
  keys: readonly TKey[],
  results: ReadonlyArray<{ data?: StatusTabCountResponse; error?: unknown }>,
): UseStatusTabCountsResult {
  const counts: Record<string, number | null> = {};
  keys.forEach((key, index) => {
    counts[key] = results[index]?.data?.meta?.total ?? null;
  });

  const countErrorMessage =
    results.map((result) => errorMessage(result.error)).find((message) => message.length > 0) ?? '';

  return { counts, countErrorMessage };
}

/**
 * Fetches lightweight `page=1&limit=1` totals for each status tab in parallel
 * while preserving each page's React Query cache key structure.
 */
export function useStatusTabCounts<TKey extends string = string>(
  options: UseStatusTabCountsOptions<TKey>,
): UseStatusTabCountsResult {
  const countQueries = useQueries({
    queries: buildStatusTabCountQueries(options),
  });

  return reduceStatusTabCounts(options.keys, countQueries);
}

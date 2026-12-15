import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiQueryError } from '@/lib/query';
import {
  STATUS_TAB_COUNT_STALE_TIME,
  buildStatusTabCountParams,
  buildStatusTabCountQueries,
  reduceStatusTabCounts,
  useStatusTabCounts,
  type UseStatusTabCountsResult,
} from './useStatusTabCounts';

describe('useStatusTabCounts', () => {
  it('builds status query params with page=1, limit=1, and omits empty and all keys', () => {
    const base = new URLSearchParams({ search: 'chair', category: 'furniture' });

    const allEmpty = buildStatusTabCountParams('', { baseParams: base, paramName: 'status' });
    expect(allEmpty.get('page')).toBe('1');
    expect(allEmpty.get('limit')).toBe('1');
    expect(allEmpty.get('search')).toBe('chair');
    expect(allEmpty.get('category')).toBe('furniture');
    expect(allEmpty.get('status')).toBeNull();

    const allLiteral = buildStatusTabCountParams('all', { baseParams: base, paramName: 'status' });
    expect(allLiteral.get('status')).toBeNull();

    const specific = buildStatusTabCountParams('available', {
      baseParams: base,
      paramName: 'status',
    });
    expect(specific.get('status')).toBe('available');
    expect(specific.get('page')).toBe('1');
    expect(specific.get('limit')).toBe('1');

    // Original base URLSearchParams must never be mutated.
    expect(base.get('page')).toBeNull();
    expect(base.get('status')).toBeNull();
  });

  it('supports isActive paramName for rooms and tenants tabs', () => {
    const base = new URLSearchParams({ floorId: 'floor-1' });

    const active = buildStatusTabCountParams('true', { baseParams: base, paramName: 'isActive' });
    expect(active.get('isActive')).toBe('true');
    expect(active.get('status')).toBeNull();
    expect(active.get('floorId')).toBe('floor-1');
    expect(active.get('page')).toBe('1');
    expect(active.get('limit')).toBe('1');

    const all = buildStatusTabCountParams('', { baseParams: base, paramName: 'isActive' });
    expect(all.get('isActive')).toBeNull();
  });

  it('supports custom buildParams while enforcing page=1 and limit=1', () => {
    const params = buildStatusTabCountParams('overdue', {
      buildParams: (key) => new URLSearchParams({ month: '2026-12', status: key, page: '5' }),
    });

    expect(params.get('month')).toBe('2026-12');
    expect(params.get('status')).toBe('overdue');
    expect(params.get('page')).toBe('1');
    expect(params.get('limit')).toBe('1');
  });

  it('builds React Query options with exact query keys, staleTime 15_000, and endpoint URLs', async () => {
    const requestedPaths: string[] = [];
    const queries = buildStatusTabCountQueries(
      {
        keys: ['', 'active', 'maintenance'] as const,
        endpoint: 'assets',
        queryKeyPrefix: ['assets', 'count'],
        queryKeyDeps: ['furniture', 'desk'],
        baseParams: new URLSearchParams({ category: 'furniture', search: 'desk' }),
      },
      async (path) => {
        requestedPaths.push(path);
        return { meta: { total: 7 } };
      },
    );

    expect(queries).toHaveLength(3);
    expect(queries[0]!.queryKey).toEqual(['assets', 'count', 'furniture', 'desk', '']);
    expect(queries[1]!.queryKey).toEqual(['assets', 'count', 'furniture', 'desk', 'active']);
    expect(queries[2]!.queryKey).toEqual(['assets', 'count', 'furniture', 'desk', 'maintenance']);
    expect(queries[0]!.staleTime).toBe(STATUS_TAB_COUNT_STALE_TIME);
    expect(queries[0]!.staleTime).toBe(15_000);

    for (const q of queries) {
      const fn = q.queryFn as () => Promise<{ meta?: { total?: number } }>;
      await fn();
    }

    expect(requestedPaths).toEqual([
      'assets?category=furniture&search=desk&page=1&limit=1',
      'assets?category=furniture&search=desk&page=1&limit=1&status=active',
      'assets?category=furniture&search=desk&page=1&limit=1&status=maintenance',
    ]);
  });

  it('reduces meta.total values into counts and extracts the first non-empty countErrorMessage', () => {
    const keys = ['', 'pending', 'approved'] as const;
    const { counts, countErrorMessage } = reduceStatusTabCounts(keys, [
      { data: { meta: { total: 12 } } },
      { data: undefined, error: new ApiQueryError('Could not load pending count.', 'NETWORK') },
      { data: { meta: { total: 5 } }, error: new ApiQueryError('Secondary error.', 'NETWORK') },
    ]);

    expect(counts).toEqual({
      '': 12,
      pending: null,
      approved: 5,
    });
    expect(countErrorMessage).toBe('Could not load pending count.');

    const clean = reduceStatusTabCounts(keys, [
      { data: { meta: { total: 0 } } },
      { data: { meta: { total: 3 } } },
      { data: { meta: { total: 9 } } },
    ]);
    expect(clean.counts).toEqual({ '': 0, pending: 3, approved: 9 });
    expect(clean.countErrorMessage).toBe('');
  });

  it('reads cached counts from QueryClient inside useStatusTabCounts', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(['rooms', 'count', '', '', '', ''], { meta: { total: 18 } });
    queryClient.setQueryData(['rooms', 'count', '', '', '', 'true'], { meta: { total: 15 } });
    queryClient.setQueryData(['rooms', 'count', '', '', '', 'false'], { meta: { total: 3 } });

    let captured: UseStatusTabCountsResult | null = null;
    function Harness() {
      captured = useStatusTabCounts({
        keys: ['', 'true', 'false'] as const,
        endpoint: 'rooms',
        queryKeyPrefix: ['rooms', 'count'],
        queryKeyDeps: ['', '', ''],
        paramName: 'isActive',
      });
      return null;
    }

    renderToStaticMarkup(
      createElement(QueryClientProvider, { client: queryClient }, createElement(Harness)),
    );

    expect(captured).toEqual({
      counts: { '': 18, true: 15, false: 3 },
      countErrorMessage: '',
    });
  });
});

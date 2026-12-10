import { describe, expect, it } from 'bun:test';
import { QueryClient, QueryObserver, keepPreviousData } from '@tanstack/react-query';
import { CACHE_STALE_TIME, shouldRetry } from '@/lib/query';
import { buildApiBodyQueryOptions } from './useApiQuery';

interface PageBody {
  success: boolean;
  data: Array<{ _id: string; name: string }>;
  meta: { total: number; page: number };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('CACHE_STALE_TIME and useApiBodyQuery', () => {
  it('defines named cache tiers for operational, static config, and edit forms', () => {
    expect(CACHE_STALE_TIME.OPERATIONAL).toBe(30_000);
    expect(CACHE_STALE_TIME.STATIC_CONFIG).toBe(300_000);
    expect(CACHE_STALE_TIME.EDIT_FORM).toBe(0);
  });

  it('sets placeholderData to keepPreviousData by default and allows overrides', () => {
    const defaultOpts = buildApiBodyQueryOptions<PageBody>(
      ['tenants', 'list', 1],
      'tenants?page=1',
    );
    expect(defaultOpts.placeholderData).toBe(keepPreviousData);

    const overriddenOpts = buildApiBodyQueryOptions<PageBody>(
      ['tenants', 'list', 1],
      'tenants?page=1',
      { placeholderData: undefined },
    );
    expect(overriddenOpts.placeholderData).toBeUndefined();
  });

  it('retains previous rows while fetching a new page or search query', async () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: CACHE_STALE_TIME.OPERATIONAL,
          retry: shouldRetry,
          refetchOnWindowFocus: false,
        },
      },
    });

    const page1Data: PageBody = {
      success: true,
      data: [{ _id: '1', name: 'Aarav' }],
      meta: { total: 2, page: 1 },
    };
    const page2Data: PageBody = {
      success: true,
      data: [{ _id: '2', name: 'Bhavna' }],
      meta: { total: 2, page: 2 },
    };

    const page2Deferred = createDeferred<PageBody>();

    const opts1 = {
      ...buildApiBodyQueryOptions<PageBody>(['tenants', 'list', 1], 'tenants?page=1'),
      queryFn: async () => page1Data,
    };
    const observer = new QueryObserver<PageBody>(queryClient, opts1);
    const unsubscribe = observer.subscribe(() => {});

    // Wait for page 1 to settle
    await new Promise((r) => setTimeout(r, 10));
    expect(observer.getCurrentResult().data).toEqual(page1Data);
    expect(observer.getCurrentResult().isPending).toBe(false);

    // Switch to page 2 while page 2 is still in flight
    observer.setOptions({
      ...buildApiBodyQueryOptions<PageBody>(['tenants', 'list', 2], 'tenants?page=2'),
      queryFn: () => page2Deferred.promise,
    });

    const transitionResult = observer.getCurrentResult();
    expect(transitionResult.data).toEqual(page1Data);
    expect(transitionResult.isPlaceholderData).toBe(true);
    expect(transitionResult.isPending).toBe(false);
    expect(transitionResult.isFetching).toBe(true);

    // Resolve page 2 and confirm rows swap cleanly
    page2Deferred.resolve(page2Data);
    await new Promise((r) => setTimeout(r, 10));

    const settledResult = observer.getCurrentResult();
    expect(settledResult.data).toEqual(page2Data);
    expect(settledResult.isPlaceholderData).toBe(false);
    expect(settledResult.isFetching).toBe(false);

    unsubscribe();
    queryClient.clear();
  });

  it('serves cached operational list within 30s with zero refetches and refreshes on invalidation', async () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: CACHE_STALE_TIME.OPERATIONAL,
          retry: shouldRetry,
          refetchOnWindowFocus: false,
        },
      },
    });

    let fetchCount = 0;
    const makeOpts = () => ({
      ...buildApiBodyQueryOptions<PageBody>(['tenants', 'list', 1], 'tenants?page=1'),
      queryFn: async () => {
        fetchCount += 1;
        return {
          success: true,
          data: [{ _id: '1', name: `Fetch ${fetchCount}` }],
          meta: { total: 1, page: 1 },
        };
      },
    });

    // Initial visit to /tenants
    const observer1 = new QueryObserver<PageBody>(queryClient, makeOpts());
    const unsub1 = observer1.subscribe(() => {});
    await new Promise((r) => setTimeout(r, 10));
    expect(fetchCount).toBe(1);
    unsub1();

    // Return to /tenants within 30 seconds: zero network refetches
    const observer2 = new QueryObserver<PageBody>(queryClient, makeOpts());
    const unsub2 = observer2.subscribe(() => {});
    await new Promise((r) => setTimeout(r, 10));
    expect(fetchCount).toBe(1);
    expect(observer2.getCurrentResult().data?.data[0]?.name).toBe('Fetch 1');

    // Mutation invalidation refreshes immediately without waiting 30s
    await queryClient.invalidateQueries({ queryKey: ['tenants', 'list'] });
    expect(fetchCount).toBe(2);
    expect(observer2.getCurrentResult().data?.data[0]?.name).toBe('Fetch 2');

    unsub2();
    queryClient.clear();
  });
});

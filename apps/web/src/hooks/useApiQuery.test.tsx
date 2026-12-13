import { renderHook, resetDom, setupDom, stubFetch, teardownDom, waitFor } from '@/test-utils/dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiQueryError } from '@/lib/query';
import { useApiBodyQuery, useApiQuery } from './useApiQuery';

function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

describe('useApiQuery & useApiBodyQuery', () => {
  beforeAll(() => setupDom());
  afterAll(teardownDom);
  afterEach(resetDom);

  it('useApiQuery resolves unwrapped payload via fetch', async () => {
    const requestedUrls: string[] = [];
    stubFetch((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      requestedUrls.push(url);
      return new Response(
        JSON.stringify({ success: true, data: { id: 'room-1', number: '101' } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
    const { client, wrapper } = makeWrapper();

    try {
      const { result } = renderHook(
        () => useApiQuery<{ id: string; number: string }>(['room', 'room-1'], 'rooms/room-1'),
        { wrapper },
      );

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data).toEqual({ id: 'room-1', number: '101' });
      expect(requestedUrls[0]).toContain('rooms/room-1');
    } finally {
      client.clear();
    }
  });

  it('useApiBodyQuery resolves full envelope and surfaces ApiQueryError on failure', async () => {
    stubFetch((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('missing/1')) {
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: 'NOT_FOUND', message: 'Room not found' },
          }),
          { status: 404, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ success: true, data: [{ id: '1' }], total: 42 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    const { client, wrapper } = makeWrapper();

    try {
      const { result } = renderHook(
        () =>
          useApiBodyQuery<{ success: boolean; data: { id: string }[]; total: number }>(
            ['tenants', 1],
            'tenants?page=1',
          ),
        { wrapper },
      );

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data?.total).toBe(42);

      const { result: errResult } = renderHook(
        () => useApiQuery<unknown>(['missing'], 'missing/1'),
        { wrapper },
      );

      await waitFor(() => expect(errResult.current.isError).toBe(true));
      expect(errResult.current.error instanceof ApiQueryError).toBe(true);
      expect(errResult.current.error?.status).toBe(404);
    } finally {
      client.clear();
    }
  });
});

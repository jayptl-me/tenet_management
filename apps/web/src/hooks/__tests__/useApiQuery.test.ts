import { describe, it, expect, afterEach, mock } from 'bun:test';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { useApiQuery, useApiBodyQuery } from '../useApiQuery';

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client }, children);
  };
}

describe('useApiQuery & useApiBodyQuery', () => {
  const OriginalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = OriginalFetch;
  });

  it('useApiQuery unwraps { success, data } envelope', async () => {
    globalThis.fetch = mock(
      async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: { totalBeds: 40, occupiedBeds: 32 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    ) as unknown as typeof fetch;

    const { result } = renderHook(
      () => useApiQuery<{ totalBeds: number; occupiedBeds: number }>(['stats'], 'dashboard/stats'),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ totalBeds: 40, occupiedBeds: 32 });
  });

  it('useApiBodyQuery resolves the full response body including meta', async () => {
    globalThis.fetch = mock(
      async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: [{ id: 't-1' }],
            meta: { total: 1, page: 1, limit: 10 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    ) as unknown as typeof fetch;

    const { result } = renderHook(
      () =>
        useApiBodyQuery<{ success: boolean; data: Array<{ id: string }>; meta: { total: number } }>(
          ['tenants', 1],
          'tenants?page=1',
        ),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.meta.total).toBe(1);
    expect(result.current.data?.data).toHaveLength(1);
  });
});

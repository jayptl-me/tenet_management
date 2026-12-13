import { renderHook, resetDom, waitFor } from '@/test-utils/dom';
import { afterEach, describe, expect, it, mock } from 'bun:test';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

class MockApiQueryError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'ApiQueryError';
    this.status = status;
  }
}

let queryDataMock = mock(async (_path: string): Promise<unknown> => ({ id: '1' }));
let queryJsonMock = mock(async (_path: string): Promise<unknown> => ({
  success: true,
  data: [{ id: '1' }],
  total: 1,
}));

mock.module('@/lib/query', () => ({
  ApiQueryError: MockApiQueryError,
  queryData: (path: string) => queryDataMock(path),
  queryJson: (path: string) => queryJsonMock(path),
}));

const { useApiBodyQuery, useApiQuery } = await import('./useApiQuery');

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
  afterEach(() => {
    resetDom();
    queryDataMock.mockClear();
    queryJsonMock.mockClear();
  });

  it('useApiQuery resolves unwrapped payload via queryData', async () => {
    queryDataMock = mock(async () => ({ id: 'room-1', number: '101' }));
    const { client, wrapper } = makeWrapper();

    try {
      const { result } = renderHook(
        () => useApiQuery<{ id: string; number: string }>(['room', 'room-1'], 'rooms/room-1'),
        { wrapper },
      );

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data).toEqual({ id: 'room-1', number: '101' });
      expect(queryDataMock).toHaveBeenCalledWith('rooms/room-1');
    } finally {
      client.clear();
    }
  });

  it('useApiBodyQuery resolves full envelope via queryJson and surfaces ApiQueryError on failure', async () => {
    queryJsonMock = mock(async () => ({ success: true, data: [{ id: '1' }], total: 42 }));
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
      expect(queryJsonMock).toHaveBeenCalledWith('tenants?page=1');

      queryDataMock = mock(async () => {
        throw new MockApiQueryError('Not found', 404);
      });
      const { result: errResult } = renderHook(
        () => useApiQuery<unknown>(['missing'], 'missing/1'),
        { wrapper },
      );

      await waitFor(() => expect(errResult.current.isError).toBe(true));
      expect(errResult.current.error?.message).toBe('Not found');
    } finally {
      client.clear();
    }
  });
});

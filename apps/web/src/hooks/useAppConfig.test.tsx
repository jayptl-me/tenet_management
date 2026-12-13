import { renderHook, resetDom, waitFor } from '@/test-utils/dom';
import { afterEach, describe, expect, it, mock } from 'bun:test';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const hydrateMock = mock((_cfg: unknown) => {});
let apiResponse: Record<string, unknown> = {
  pgName: 'Sunrise Residency',
  tagline: 'Calm living',
};

mock.module('@/lib/api', () => ({
  api: {
    get: () => ({
      json: async () => ({ success: true, data: apiResponse }),
    }),
  },
}));

mock.module('@/lib/regional', () => ({
  hydrateRegionalFromAppConfig: (cfg: unknown) => hydrateMock(cfg),
}));

const { DEFAULT_CONFIG, useAppConfigPublic } = await import('./useAppConfig');

describe('useAppConfigPublic', () => {
  afterEach(() => {
    resetDom();
    hydrateMock.mockClear();
  });

  it('starts with DEFAULT_CONFIG placeholderData, then fetches app-config and hydrates regional settings', async () => {
    apiResponse = { pgName: 'Maple House', tagline: 'Quiet spaces' };
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    try {
      const { result } = renderHook(() => useAppConfigPublic(), { wrapper });

      expect(result.current.data?.pgName).toBe(DEFAULT_CONFIG.pgName);

      await waitFor(() => {
        expect(result.current.data?.pgName).toBe('Maple House');
      });

      expect(hydrateMock).toHaveBeenCalledWith(apiResponse);
    } finally {
      client.clear();
    }
  });
});

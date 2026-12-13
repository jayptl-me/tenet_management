import { renderHook, resetDom, setupDom, stubFetch, teardownDom, waitFor } from '@/test-utils/dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_CONFIG, useAppConfigPublic } from './useAppConfig';

describe('useAppConfigPublic', () => {
  beforeAll(() => setupDom());
  afterAll(teardownDom);
  afterEach(resetDom);

  it('starts with DEFAULT_CONFIG placeholderData and then resolves fetched app-config', async () => {
    const requestedUrls: string[] = [];
    stubFetch((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      requestedUrls.push(url);
      return new Response(
        JSON.stringify({
          success: true,
          data: { pgName: 'Maple House', tagline: 'Quiet spaces' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });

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

      expect(requestedUrls[0]).toContain('app-config');
    } finally {
      client.clear();
    }
  });
});

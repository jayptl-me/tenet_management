import { act, renderHook, resetDom, setupDom, teardownDom } from '@/test-utils/dom';
import {
  resetNavigationMocks,
  routerReplaceMock,
  setMockPathname,
  setMockSearchParams,
} from '@/test-utils/mocks';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';

const { readUrlDateRange, useUrlSearch, useUrlState, useUrlStateWriter } =
  await import('./useUrlState');

describe('useUrlState, useUrlStateWriter, useUrlSearch, readUrlDateRange', () => {
  beforeAll(() => setupDom());
  afterAll(teardownDom);

  beforeEach(() => {
    resetNavigationMocks();
    setMockPathname('/payments');
  });

  afterEach(() => {
    resetDom();
    resetNavigationMocks();
  });

  it('useUrlState falls back to default for missing/disallowed params and writes via router.replace', () => {
    setMockSearchParams('status=bogus&page=2');

    const { result } = renderHook(() =>
      useUrlState('status', { defaultValue: 'all', allowed: ['all', 'paid', 'pending'] as const }),
    );

    expect(result.current.value).toBe('all');

    act(() => {
      result.current.setValue('paid');
    });
    expect(routerReplaceMock).toHaveBeenCalledWith('/payments?status=paid&page=2', {
      scroll: false,
    });

    act(() => {
      result.current.reset();
    });
    expect(routerReplaceMock).toHaveBeenLastCalledWith('/payments?page=2', { scroll: false });
  });

  it('useUrlStateWriter batches multiple param updates into one navigation', () => {
    setMockSearchParams('status=paid&q=rahul&keep=1');

    const { result } = renderHook(() => useUrlStateWriter());
    act(() => {
      result.current.write({ status: null, q: '', page: '3' });
    });

    expect(routerReplaceMock).toHaveBeenCalledWith('/payments?keep=1&page=3', { scroll: false });
  });

  it('useUrlSearch debounces writes, cancels pending drafts, and clears immediately', async () => {
    const { result, rerender } = renderHook(() => useUrlSearch('q', { debounceMs: 30 }));

    act(() => {
      result.current.onChange('asha');
    });
    expect(result.current.text).toBe('asha');
    expect(routerReplaceMock).toHaveBeenCalledTimes(0);

    // Cancel drops pending write and restores committed text
    act(() => {
      result.current.cancel();
    });
    expect(result.current.text).toBe('');

    act(() => {
      result.current.onChange('ravi');
    });

    await new Promise((r) => setTimeout(r, 60));
    expect(routerReplaceMock).toHaveBeenCalledWith('/payments?q=ravi', { scroll: false });

    rerender();
    expect(result.current.value).toBe('ravi');

    act(() => {
      result.current.clear();
    });
    expect(routerReplaceMock).toHaveBeenLastCalledWith('/payments', { scroll: false });
    rerender();
    expect(result.current.text).toBe('');
    expect(result.current.value).toBe('');
  });

  it('readUrlDateRange handles single date pin and valid/invalid fromDate/toDate', () => {
    expect(readUrlDateRange(new URLSearchParams('date=2026-12-05'))).toEqual({
      fromDate: '2026-12-05',
      toDate: '2026-12-05',
    });
    expect(readUrlDateRange(new URLSearchParams('fromDate=2026-11-01&toDate=not-a-date'))).toEqual({
      fromDate: '2026-11-01',
      toDate: '',
    });
  });
});

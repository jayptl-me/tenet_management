import { act, renderHook, resetDom, setupDom, teardownDom } from '@/test-utils/dom';
import { resetNavigationMocks, routerPushMock } from '@/test-utils/mocks';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, mock } from 'bun:test';

const { useUnsavedGuard, useUnsavedGuardState } = await import('./useUnsavedGuard');

describe('useUnsavedGuard & useUnsavedGuardState', () => {
  beforeAll(() => setupDom());
  afterAll(teardownDom);

  beforeEach(() => {
    resetNavigationMocks();
  });

  afterEach(() => {
    resetDom();
    resetNavigationMocks();
  });

  it('prevents beforeunload only when isDirty is true', () => {
    const { rerender } = renderHook(({ dirty }) => useUnsavedGuard(dirty), {
      initialProps: { dirty: false },
    });

    const cleanEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);

    rerender({ dirty: true });

    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);
  });

  it('navigates immediately when clean and opens confirm guard when dirty', () => {
    const { result, rerender } = renderHook(({ dirty }) => useUnsavedGuardState(dirty), {
      initialProps: { dirty: false },
    });

    act(() => {
      result.current.requestLeave('/rooms');
    });
    expect(routerPushMock).toHaveBeenCalledWith('/rooms');
    expect(result.current.guardOpen).toBe(false);

    rerender({ dirty: true });
    routerPushMock.mockClear();

    act(() => {
      result.current.requestLeave('/tenants');
    });
    expect(routerPushMock).toHaveBeenCalledTimes(0);
    expect(result.current.guardOpen).toBe(true);

    act(() => {
      result.current.cancelLeave();
    });
    expect(result.current.guardOpen).toBe(false);

    const callback = mock(() => {});
    act(() => {
      result.current.requestLeave(callback);
    });
    expect(result.current.guardOpen).toBe(true);
    expect(callback).toHaveBeenCalledTimes(0);

    act(() => {
      result.current.confirmLeave();
    });
    expect(result.current.guardOpen).toBe(false);
    expect(callback).toHaveBeenCalledTimes(1);
  });
});

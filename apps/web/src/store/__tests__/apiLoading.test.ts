import { describe, it, expect, beforeEach } from 'bun:test';
import { useApiLoadingStore } from '../apiLoading';

describe('useApiLoadingStore', () => {
  beforeEach(() => {
    useApiLoadingStore.setState({
      activeRequests: 0,
      isSlowLoading: false,
      isServerWaking: false,
    });
  });

  it('tracks active requests and resets slow loading when count hits zero', () => {
    const store = useApiLoadingStore.getState();
    store.incrementRequests();
    expect(useApiLoadingStore.getState().activeRequests).toBe(1);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(true);

    store.incrementRequests();
    expect(useApiLoadingStore.getState().activeRequests).toBe(2);

    store.decrementRequests();
    expect(useApiLoadingStore.getState().activeRequests).toBe(1);

    store.decrementRequests();
    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
    expect(useApiLoadingStore.getState().isSlowLoading).toBe(false);

    // Never goes below 0
    store.decrementRequests();
    expect(useApiLoadingStore.getState().activeRequests).toBe(0);
  });

  it('can clear server waking state', () => {
    useApiLoadingStore.setState({ isServerWaking: true });
    useApiLoadingStore.getState().setServerWaking(false);
    expect(useApiLoadingStore.getState().isServerWaking).toBe(false);
  });
});

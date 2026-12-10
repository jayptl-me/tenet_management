import { describe, it, expect, beforeEach, mock } from 'bun:test';
import { render, fireEvent } from '@testing-library/react';
import { ErrorBoundary, PageErrorFallback } from '../shared/ErrorBoundary';
import ServerWakeupOverlay from '../shared/ServerWakeupOverlay';
import { useApiLoadingStore } from '@/store/apiLoading';

function BrokenChild(): never {
  throw new Error('Boom render failure');
}

describe('Shared Components', () => {
  beforeEach(() => {
    useApiLoadingStore.setState({
      activeRequests: 0,
      isSlowLoading: false,
      isServerWaking: false,
    });
  });

  describe('ErrorBoundary', () => {
    it('renders children when there is no error', () => {
      const { getByText } = render(
        <ErrorBoundary>
          <div>Healthy content</div>
        </ErrorBoundary>,
      );
      expect(getByText('Healthy content')).toBeTruthy();
    });

    it('catches render errors and displays default fallback and calls onError', () => {
      const onError = mock(() => {});
      const originalError = console.error;
      console.error = () => {};
      try {
        const { getByText } = render(
          <ErrorBoundary onError={onError}>
            <BrokenChild />
          </ErrorBoundary>,
        );
        expect(getByText('Something went wrong')).toBeTruthy();
        expect(getByText('Refresh Page')).toBeTruthy();
        expect(onError).toHaveBeenCalledTimes(1);
      } finally {
        console.error = originalError;
      }
    });

    it('renders custom fallback when provided', () => {
      const originalError = console.error;
      console.error = () => {};
      try {
        const { getByText } = render(
          <ErrorBoundary fallback={<div>Custom Fallback UI</div>}>
            <BrokenChild />
          </ErrorBoundary>,
        );
        expect(getByText('Custom Fallback UI')).toBeTruthy();
      } finally {
        console.error = originalError;
      }
    });
  });

  describe('PageErrorFallback', () => {
    it('renders page error UI and invokes reset on Try Again click', () => {
      const reset = mock(() => {});
      const { getByText } = render(
        <PageErrorFallback error={new Error('Page crash')} reset={reset} />,
      );
      expect(getByText('Page Error')).toBeTruthy();
      fireEvent.click(getByText('Try Again'));
      expect(reset).toHaveBeenCalledTimes(1);
    });
  });

  describe('ServerWakeupOverlay', () => {
    it('renders nothing when isServerWaking is false', () => {
      const { container } = render(<ServerWakeupOverlay />);
      expect(container.innerHTML).toBe('');
    });

    it('renders waking up overlay when isServerWaking is true', () => {
      useApiLoadingStore.setState({ isServerWaking: true });
      const { getByText } = render(<ServerWakeupOverlay />);
      expect(getByText('Waking Up Server...')).toBeTruthy();
      expect(getByText('Establishing connection...')).toBeTruthy();
    });
  });
});

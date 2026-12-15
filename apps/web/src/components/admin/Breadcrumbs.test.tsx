import { render, resetDom, screen, setupDom, teardownDom } from '@/test-utils/dom';
import { resetNavigationMocks, setMockPathname } from '@/test-utils/mocks';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';

const { Breadcrumbs } = await import('./Breadcrumbs');

describe('Breadcrumbs', () => {
  beforeAll(() => setupDom());
  afterAll(teardownDom);

  afterEach(() => {
    resetDom();
    resetNavigationMocks();
  });

  it('renders "Washing machines" and "Washing machine" on /washing-machines/[id]/edit', () => {
    setMockPathname('/washing-machines/507f1f77bcf86cd799439011/edit');
    render(<Breadcrumbs />);

    expect(Boolean(screen.queryByText('Washing machines'))).toBe(true);
    expect(Boolean(screen.queryByText('Washing machine'))).toBe(true);
    expect(Boolean(screen.queryByText('Edit'))).toBe(true);
    expect(Boolean(screen.queryByText('Details'))).toBe(false);
  });

  it('returns null on /dashboard and /', () => {
    setMockPathname('/dashboard');
    const { container, rerender } = render(<Breadcrumbs />);
    expect(container.innerHTML).toBe('');

    setMockPathname('/');
    rerender(<Breadcrumbs />);
    expect(container.innerHTML).toBe('');
  });
});

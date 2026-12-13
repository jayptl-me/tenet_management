import { render, resetDom, screen } from '@/test-utils/dom';
import { afterEach, describe, expect, it, mock } from 'bun:test';
import type { ReactNode } from 'react';

let mockPathname = '/washing-machines/507f1f77bcf86cd799439011/edit';

mock.module('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

mock.module('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children?: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { Breadcrumbs } = await import('./Breadcrumbs');

describe('Breadcrumbs', () => {
  afterEach(resetDom);

  it('renders "Washing machines" and "Washing machine" on /washing-machines/[id]/edit', () => {
    mockPathname = '/washing-machines/507f1f77bcf86cd799439011/edit';
    render(<Breadcrumbs />);

    expect(Boolean(screen.queryByText('Washing machines'))).toBe(true);
    expect(Boolean(screen.queryByText('Washing machine'))).toBe(true);
    expect(Boolean(screen.queryByText('Edit'))).toBe(true);
    expect(Boolean(screen.queryByText('Details'))).toBe(false);
  });

  it('returns null on /dashboard and /', () => {
    mockPathname = '/dashboard';
    const { container, rerender } = render(<Breadcrumbs />);
    expect(container.innerHTML).toBe('');

    mockPathname = '/';
    rerender(<Breadcrumbs />);
    expect(container.innerHTML).toBe('');
  });
});

import { fireEvent, render, resetDom, screen } from '@/test-utils/dom';
import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import type { ReactNode } from 'react';

const pushMock = mock(() => {});
let mockFeatures: Record<string, boolean> = {};

mock.module('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    replace: mock(() => {}),
    back: mock(() => {}),
    prefetch: mock(() => {}),
  }),
}));

mock.module('@/hooks/useAppConfig', () => ({
  useAppConfigPublic: () => ({
    data: {
      features: mockFeatures,
    },
  }),
}));

mock.module('motion/react', () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  motion: {
    div: ({
      children,
      variants: _v,
      initial: _i,
      animate: _a,
      exit: _e,
      transition: _t,
      ...rest
    }: Record<string, unknown> & { children?: ReactNode }) => <div {...rest}>{children}</div>,
  },
}));

const { CommandPalette } = await import('./CommandPalette');

describe('CommandPalette', () => {
  afterEach(resetDom);

  beforeEach(() => {
    pushMock.mockClear();
    mockFeatures = {};
  });

  it('scrolls the active command button into view across categories on ArrowDown', () => {
    const scrolledElements: Element[] = [];
    const scrollSpy = spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (
      this: HTMLElement,
    ) {
      scrolledElements.push(this);
    });

    try {
      render(
        <CommandPalette
          open={true}
          onClose={() => {}}
          isDark={false}
          onToggleTheme={() => {}}
          onLogout={() => {}}
        />,
      );

      // Pages has 4 items (0: Dashboard, 1: Tenants, 2: Rooms, 3: Floors).
      // Pressing ArrowDown 4 times moves to index 4 ("Payments" in the Financial category).
      scrolledElements.length = 0;
      for (let i = 0; i < 4; i++) {
        fireEvent.keyDown(window, { key: 'ArrowDown' });
      }

      const lastScrolled = scrolledElements[scrolledElements.length - 1];
      expect(lastScrolled).toBeDefined();
      expect(lastScrolled?.tagName).toBe('BUTTON');
      expect(lastScrolled?.textContent).toContain('Payments');
    } finally {
      scrollSpy.mockRestore();
    }
  });

  it('hides create-menu ("New Daily Menu") when messEnabled is false', () => {
    mockFeatures = { messEnabled: false };

    render(
      <CommandPalette
        open={true}
        onClose={() => {}}
        isDark={false}
        onToggleTheme={() => {}}
        onLogout={() => {}}
      />,
    );

    expect(Boolean(screen.queryByText('Menus'))).toBe(false);
    expect(Boolean(screen.queryByText('New Daily Menu'))).toBe(false);
  });

  it('navigates on Enter and closes on Escape', () => {
    const onClose = mock(() => {});

    render(
      <CommandPalette
        open={true}
        onClose={onClose}
        isDark={false}
        onToggleTheme={() => {}}
        onLogout={() => {}}
      />,
    );

    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'Enter' });

    expect(pushMock).toHaveBeenCalledWith('/tenants');
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

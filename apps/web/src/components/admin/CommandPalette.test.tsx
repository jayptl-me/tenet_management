import { fireEvent, render, resetDom, screen, setupDom, teardownDom } from '@/test-utils/dom';
import { resetNavigationMocks, routerPushMock } from '@/test-utils/mocks';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { IAppConfigPublic } from '@pg/types';

const { CommandPalette } = await import('./CommandPalette');

function renderPalette(features: Record<string, boolean> = {}, onClose = mock(() => {})) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } },
  });
  client.setQueryData(['appConfig', 'public'], { features } as unknown as IAppConfigPublic);

  const utils = render(
    <QueryClientProvider client={client}>
      <CommandPalette
        open={true}
        onClose={onClose}
        isDark={false}
        onToggleTheme={() => {}}
        onLogout={() => {}}
      />
    </QueryClientProvider>,
  );

  return { client, onClose, ...utils };
}

describe('CommandPalette', () => {
  beforeAll(() => setupDom());
  afterAll(teardownDom);

  afterEach(() => {
    resetDom();
    resetNavigationMocks();
  });

  beforeEach(() => {
    resetNavigationMocks();
  });

  it('scrolls the active command button into view across categories on ArrowDown', () => {
    const scrolledElements: Element[] = [];
    const scrollSpy = spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (
      this: HTMLElement,
    ) {
      scrolledElements.push(this);
    });

    const { client } = renderPalette({});
    try {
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
      client.clear();
    }
  });

  it('hides create-menu ("New Daily Menu") when messEnabled is false', () => {
    const { client } = renderPalette({ messEnabled: false });
    try {
      expect(Boolean(screen.queryByText('Menus'))).toBe(false);
      expect(Boolean(screen.queryByText('New Daily Menu'))).toBe(false);
    } finally {
      client.clear();
    }
  });

  it('navigates on Enter and closes on Escape', () => {
    const onClose = mock(() => {});
    const { client } = renderPalette({}, onClose);
    try {
      fireEvent.keyDown(window, { key: 'ArrowDown' });
      fireEvent.keyDown(window, { key: 'Enter' });

      expect(routerPushMock).toHaveBeenCalledWith('/tenants');
      expect(onClose).toHaveBeenCalledTimes(1);

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(2);
    } finally {
      client.clear();
    }
  });
});

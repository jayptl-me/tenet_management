import { act, renderHook, resetDom } from '@/test-utils/dom';
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';

const putMock = mock(() => Promise.resolve());

mock.module('@/lib/api', () => ({
  api: {
    put: (...args: unknown[]) => putMock(...args),
  },
}));

const { applyThemeToDOM, useTheme } = await import('./useTheme');

describe('useTheme & applyThemeToDOM', () => {
  beforeEach(() => {
    putMock.mockClear();
  });

  afterEach(resetDom);

  it('reads initial theme from DOM, toggles mode, changes preset, and persists to localStorage and API', () => {
    document.documentElement.setAttribute('data-theme', 'teal');
    document.documentElement.setAttribute('data-mode', 'light');

    const { result } = renderHook(() => useTheme());

    expect(result.current.loading).toBe(false);
    expect(result.current.theme).toEqual({ preset: 'teal', mode: 'light' });

    act(() => {
      result.current.toggleMode();
    });

    expect(result.current.theme.mode).toBe('dark');
    expect(document.documentElement.getAttribute('data-mode')).toBe('dark');
    expect(JSON.parse(localStorage.getItem('tenet-theme') ?? '{}').mode).toBe('dark');
    expect(putMock).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.setPreset('editorial');
    });

    expect(result.current.theme.preset).toBe('editorial');
    expect(document.documentElement.getAttribute('data-theme')).toBe('editorial');
    expect(putMock).toHaveBeenCalledTimes(2);
  });

  it('reacts to external theme-update events and applies custom fonts via applyThemeToDOM', () => {
    const { result } = renderHook(() => useTheme());

    act(() => {
      applyThemeToDOM({
        preset: 'sage',
        mode: 'dark',
        fonts: { display: 'Syne', body: 'Inter', mono: 'JetBrains Mono' },
      });
      window.dispatchEvent(new Event('theme-update'));
    });

    expect(result.current.theme).toEqual({ preset: 'sage', mode: 'dark' });
    expect(document.documentElement.style.getPropertyValue('--font-display')).toBe(
      'var(--font-syne), sans-serif',
    );
    expect(document.documentElement.style.getPropertyValue('--font-mono')).toBe(
      'var(--font-jetbrains-mono), monospace',
    );
  });
});

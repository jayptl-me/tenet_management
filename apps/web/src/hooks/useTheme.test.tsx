import {
  act,
  renderHook,
  resetDom,
  setupDom,
  stubFetch,
  teardownDom,
  waitFor,
} from '@/test-utils/dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';
import { applyThemeToDOM, useTheme } from './useTheme';

describe('useTheme & applyThemeToDOM', () => {
  const putRequests: string[] = [];

  beforeAll(() => setupDom());
  afterAll(teardownDom);

  beforeEach(() => {
    putRequests.length = 0;
    stubFetch((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      putRequests.push(url);
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
  });

  afterEach(resetDom);

  it('reads initial theme from DOM, toggles mode, changes preset, and persists to localStorage and API', async () => {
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
    await waitFor(() => {
      expect(putRequests.length).toBe(1);
    });

    act(() => {
      result.current.setPreset('editorial');
    });

    expect(result.current.theme.preset).toBe('editorial');
    expect(document.documentElement.getAttribute('data-theme')).toBe('editorial');
    await waitFor(() => {
      expect(putRequests.length).toBe(2);
    });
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

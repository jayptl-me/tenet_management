import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useTheme, applyThemeToDOM } from '../useTheme';

describe('useTheme & applyThemeToDOM', () => {
  const OriginalFetch = globalThis.fetch;
  let fetchMock: ReturnType<typeof mock>;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.setAttribute('data-theme', 'saas');
    document.documentElement.setAttribute('data-mode', 'light');
    fetchMock = mock(
      async () =>
        new Response(JSON.stringify({ success: true, data: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = OriginalFetch;
    localStorage.clear();
  });

  it('applyThemeToDOM sets data attributes and custom fonts', () => {
    applyThemeToDOM({
      preset: 'minimal',
      mode: 'dark',
      fonts: { display: 'Inter', body: 'Inter', mono: 'JetBrains Mono' },
    });

    const root = document.documentElement;
    expect(root.getAttribute('data-theme')).toBe('minimal');
    expect(root.getAttribute('data-mode')).toBe('dark');
    expect(root.style.getPropertyValue('--font-display')).toBe("'Inter', sans-serif");
    expect(root.style.getPropertyValue('--font-mono')).toBe("'JetBrains Mono', monospace");
  });

  it('toggleMode and setPreset update DOM, localStorage, and call app-config PUT', async () => {
    const { result } = renderHook(() => useTheme());

    expect(result.current.theme).toEqual({ preset: 'saas', mode: 'light' });

    act(() => {
      result.current.toggleMode();
    });

    expect(result.current.theme.mode).toBe('dark');
    expect(document.documentElement.getAttribute('data-mode')).toBe('dark');
    expect(JSON.parse(localStorage.getItem('tenet-theme') ?? '{}').mode).toBe('dark');
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    act(() => {
      result.current.setPreset('neobrutalism');
    });

    expect(result.current.theme.preset).toBe('neobrutalism');
    expect(document.documentElement.getAttribute('data-theme')).toBe('neobrutalism');
  });

  it('syncs state when a theme-update window event is dispatched', () => {
    const { result } = renderHook(() => useTheme());

    act(() => {
      document.documentElement.setAttribute('data-theme', 'glassmorphism');
      document.documentElement.setAttribute('data-mode', 'dark');
      window.dispatchEvent(new Event('theme-update'));
    });

    expect(result.current.theme).toEqual({ preset: 'glassmorphism', mode: 'dark' });
  });
});

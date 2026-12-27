'use client';

import { useEffect, useCallback, useRef } from 'react';
import { api } from '@/lib/api';
import { removeCustomStylesFromDOM, applyColorScaleToDOM } from '@/lib/colorScale';
import { hydrateRegionalFromAppConfig } from '@/lib/regional';
import type { IPaymentRailConfig, IRegionalProfile, ThemeSettings } from '@pg/types';

const DEFAULT_THEME: ThemeSettings = {
  preset: 'clay',
  mode: 'light',
};

const MONO_FONT_FAMILIES: readonly string[] = ['JetBrains Mono', 'Fira Code', 'IBM Plex Mono'];

const FONT_FAMILY_VARIABLES: Readonly<Record<string, string>> = {
  Syne: 'var(--font-syne)',
  'DM Sans': 'var(--font-dm-sans)',
  'JetBrains Mono': 'var(--font-jetbrains-mono)',
  Poppins: 'var(--font-poppins)',
  Inter: 'var(--font-inter)',
  'Fira Code': 'var(--font-fira-code)',
  'Plus Jakarta Sans': 'var(--font-plus-jakarta-sans)',
  'IBM Plex Mono': 'var(--font-ibm-plex-mono)',
};

function getFontFallback(family: string): 'monospace' | 'sans-serif' {
  return MONO_FONT_FAMILIES.includes(family) ? 'monospace' : 'sans-serif';
}

function getFontFamilyValue(family: string): string {
  return FONT_FAMILY_VARIABLES[family] ?? `'${family}'`;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const prevThemeRef = useRef<string | null>(null);

  // Bootstrap from localStorage immediately to prevent SSR flash
  useEffect(() => {
    try {
      const stored = localStorage.getItem('tenet-theme');
      if (stored) {
        const settings = JSON.parse(stored) as ThemeSettings;
        const root = document.documentElement;
        root.setAttribute('data-theme', settings.preset);
        root.setAttribute('data-mode', settings.mode);
        if (settings.brandColor) {
          root.style.setProperty('--color-brand-500', settings.brandColor);
        }
        prevThemeRef.current = `${settings.preset}-${settings.mode}-${settings.brandColor ?? ''}`;
      }
    } catch {
      // ignore
    }
    // bootstrap complete
  }, []);

  const applyTheme = useCallback((settings: ThemeSettings) => {
    const root = document.documentElement;
    const themeKey = `${settings.preset}-${settings.mode}-${settings.brandColor ?? ''}`;
    // Skip if same as current
    if (prevThemeRef.current === themeKey) return;
    prevThemeRef.current = themeKey;

    // Set theme preset and mode — CSS cascade uses [data-theme=X][data-mode=Y]
    root.setAttribute('data-theme', settings.preset);
    root.setAttribute('data-mode', settings.mode);

    // Remove old custom token inline styles via shared utility
    removeCustomStylesFromDOM(root);

    // Apply custom brand color as full 11-step scale (via shared utility)
    if (settings.brandColor) {
      applyColorScaleToDOM(settings.brandColor, root);
    }

    // Apply custom font overrides (mono families get monospace fallback, others sans-serif)
    if (settings.fonts?.display) {
      root.style.setProperty(
        '--font-display',
        `${getFontFamilyValue(settings.fonts.display)}, ${getFontFallback(settings.fonts.display)}`,
      );
    }
    if (settings.fonts?.body) {
      root.style.setProperty(
        '--font-body',
        `${getFontFamilyValue(settings.fonts.body)}, ${getFontFallback(settings.fonts.body)}`,
      );
    }
    if (settings.fonts?.mono) {
      root.style.setProperty(
        '--font-mono',
        `${getFontFamilyValue(settings.fonts.mono)}, ${getFontFallback(settings.fonts.mono)}`,
      );
    }
  }, []);

  const loadTheme = useCallback(() => {
    api
      .get('app-config')
      .json<{
        success: boolean;
        data: {
          theme?: ThemeSettings;
          regional?: Partial<IRegionalProfile>;
          paymentRail?: Partial<IPaymentRailConfig>;
        };
      }>()
      .then((res) => {
        const theme = res.data?.theme ?? DEFAULT_THEME;
        applyTheme(theme);
        hydrateRegionalFromAppConfig(res.data);
      })
      .catch(() => {
        applyTheme(DEFAULT_THEME);
      });
  }, [applyTheme]);

  useEffect(() => {
    loadTheme();

    // Listen for theme fetch trigger (set after settings save)
    const handleThemeUpdate = () => {
      loadTheme();
    };
    window.addEventListener('theme-update', handleThemeUpdate);
    return () => window.removeEventListener('theme-update', handleThemeUpdate);
  }, [loadTheme]);

  return <>{children}</>;
}

/**
 * Call this from the settings page after saving theme to force ThemeProvider to re-fetch.
 */
export function triggerThemeUpdate() {
  window.dispatchEvent(new CustomEvent('theme-update'));
}

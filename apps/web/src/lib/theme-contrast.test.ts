import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  applyColorScaleToDOM,
  computeAccessibleBrandTokens,
  removeCustomStylesFromDOM,
} from './colorScale';

// ── WCAG 2.2 Contrast Helpers ────────────────────────────────────────────────

function parseHex(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  const normalized =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;
  return [
    parseInt(normalized.slice(0, 2), 16) / 255,
    parseInt(normalized.slice(2, 4), 16) / 255,
    parseInt(normalized.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const linearize = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const rgbA = parseHex(hexA);
  const rgbB = parseHex(hexB);
  if (!rgbA || !rgbB) {
    throw new Error(`Invalid hex pair: ${hexA} / ${hexB}`);
  }
  const lA = relativeLuminance(rgbA);
  const lB = relativeLuminance(rgbB);
  return (Math.max(lA, lB) + 0.05) / (Math.min(lA, lB) + 0.05);
}

// ── CSS Token Parser ─────────────────────────────────────────────────────────

function parseCssBlocks(cssContent: string): Record<string, Record<string, string>> {
  const stripped = cssContent.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks: Record<string, Record<string, string>> = {};
  const blockRegex = /([^{};]+)\{([^{}]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(stripped)) !== null) {
    const selector = match[1]!.trim().replace(/\s+/g, ' ');
    const body = match[2]!;
    const vars: Record<string, string> = {};
    const varRegex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
    let varMatch: RegExpExecArray | null;
    while ((varMatch = varRegex.exec(body)) !== null) {
      vars[varMatch[1]!.trim()] = varMatch[2]!.trim();
    }
    if (Object.keys(vars).length > 0) {
      blocks[selector] = { ...blocks[selector], ...vars };
    }
  }
  return blocks;
}

function resolveToken(vars: Record<string, string>, token: string, depth = 0): string | null {
  if (depth > 12) return null;
  const raw = vars[token];
  if (!raw) return null;
  const ref = raw.match(/^var\((--[a-z0-9-]+)\)$/);
  if (ref) return resolveToken(vars, ref[1]!, depth + 1);
  return raw;
}

// ── Load All 11 Theme Contexts ───────────────────────────────────────────────

const SRC_ROOT = resolve(import.meta.dir, '..');
const globalsBlocks = parseCssBlocks(readFileSync(resolve(SRC_ROOT, 'app/globals.css'), 'utf8'));
const rootVars = globalsBlocks[':root'] ?? {};
const darkFallbackVars = globalsBlocks["[data-mode='dark']"] ?? {};

interface ThemeContext {
  name: string;
  vars: Record<string, string>;
}

const THEME_NAMES = ['saas', 'brutalist', 'neumorphic', 'soft-ui', 'custom'] as const;

const themeContexts: ThemeContext[] = [{ name: 'globals:root', vars: rootVars }];

for (const themeName of THEME_NAMES) {
  const blocks = parseCssBlocks(readFileSync(resolve(SRC_ROOT, `themes/${themeName}.css`), 'utf8'));
  for (const [selector, vars] of Object.entries(blocks)) {
    const isDark = selector.includes("[data-mode='dark']") && !selector.includes(':not(');
    const merged: Record<string, string> = {
      ...rootVars,
      ...(isDark ? darkFallbackVars : {}),
      ...vars,
    };
    themeContexts.push({
      name: `${themeName}:${isDark ? 'dark' : 'light'}`,
      vars: merged,
    });
  }
}

// ── Normal Text (Technique G18: >= 4.5:1) ────────────────────────────────────

const NORMAL_TEXT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['--color-text-primary', '--color-page-bg'],
  ['--color-text-primary', '--color-card-bg'],
  ['--color-text-secondary', '--color-page-bg'],
  ['--color-text-secondary', '--color-card-bg'],
  ['--color-text-muted', '--color-page-bg'],
  ['--color-text-muted', '--color-card-bg'],
  ['--color-text-muted', '--color-field-bg'],
  ['--color-text-muted', '--color-surface-100'],
  ['--color-on-brand-solid', '--color-brand-solid'],
  ['--color-on-brand-solid', '--color-brand-solid-hover'],
  ['--color-on-danger-solid', '--color-danger-solid'],
  ['--color-on-danger-solid', '--color-danger-solid-hover'],
  ['--color-brand-text', '--color-page-bg'],
  ['--color-brand-text', '--color-card-bg'],
  ['--color-brand-text', '--color-field-bg'],
  ['--color-danger-text', '--color-page-bg'],
  ['--color-danger-text', '--color-card-bg'],
  ['--color-danger-text', '--color-field-bg'],
  ['--color-danger-text', '--color-danger-50'],
  ['--badge-success-text', '--badge-success-bg'],
  ['--badge-warning-text', '--badge-warning-bg'],
  ['--badge-danger-text', '--badge-danger-bg'],
  ['--badge-info-text', '--badge-info-bg'],
  ['--badge-neutral-text', '--badge-neutral-bg'],
];

// ── Large Text / UI Accent (Technique G145: >= 3.0:1) ────────────────────────

const LARGE_TEXT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['--color-brand-text', '--color-page-bg'],
  ['--color-danger-text', '--color-danger-50'],
  ['--tooltip-text', '--tooltip-bg'],
];

describe('WCAG 2.2 theme token contrast (all 11 contexts)', () => {
  test('parses globals:root plus all 10 light/dark theme contexts', () => {
    expect(themeContexts.length).toBe(11);
  });

  for (const ctx of themeContexts) {
    test(`${ctx.name} meets >= 4.5:1 (Technique G18) for all normal-text semantic pairs`, () => {
      const failures: string[] = [];

      for (const [fgToken, bgToken] of NORMAL_TEXT_PAIRS) {
        const fg = resolveToken(ctx.vars, fgToken);
        const bg = resolveToken(ctx.vars, bgToken);
        if (!fg || !bg) {
          failures.push(`${fgToken}(${fg}) on ${bgToken}(${bg}) -> unresolved`);
          continue;
        }
        const ratio = contrastRatio(fg, bg);
        if (ratio < 4.5) {
          failures.push(`${fgToken}(${fg}) on ${bgToken}(${bg}) = ${ratio.toFixed(2)}:1 (< 4.5:1)`);
        }
      }

      expect(failures).toEqual([]);
    });

    test(`${ctx.name} meets >= 3.0:1 (Technique G145) for large-text semantic pairs`, () => {
      const failures: string[] = [];

      for (const [fgToken, bgToken] of LARGE_TEXT_PAIRS) {
        const fg = resolveToken(ctx.vars, fgToken);
        const bg = resolveToken(ctx.vars, bgToken);
        if (!fg || !bg) {
          failures.push(`${fgToken}(${fg}) on ${bgToken}(${bg}) -> unresolved`);
          continue;
        }
        const ratio = contrastRatio(fg, bg);
        if (ratio < 3.0) {
          failures.push(`${fgToken}(${fg}) on ${bgToken}(${bg}) = ${ratio.toFixed(2)}:1 (< 3.0:1)`);
        }
      }

      expect(failures).toEqual([]);
    });
  }
});

describe('colorScale accessible custom brand tokens', () => {
  const sampleHexColors = [
    '#ffffff',
    '#000000',
    '#ffff00',
    '#22d3ee',
    '#f59e0b',
    '#6366f1',
    '#14b8a6',
    '#ef4444',
    '#22c55e',
    '#ec4899',
    '#a855f7',
    '#0ea5e9',
  ];

  test('generates >= 4.5:1 solid and text tokens for any valid hex in light and dark modes', () => {
    for (const hex of sampleHexColors) {
      for (const mode of ['light', 'dark'] as const) {
        const tokens = computeAccessibleBrandTokens(hex, mode);

        expect(contrastRatio(tokens.onSolid, tokens.solid)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(tokens.onSolid, tokens.solidHover)).toBeGreaterThanOrEqual(4.5);

        if (mode === 'light') {
          expect(contrastRatio(tokens.text, '#ffffff')).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(tokens.text, '#f4f4f5')).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(tokens.text, '#e3e6eb')).toBeGreaterThanOrEqual(4.5);
        } else {
          expect(contrastRatio(tokens.text, '#09090b')).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(tokens.text, '#18181b')).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(tokens.text, '#1c1917')).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  test('applyColorScaleToDOM sets and removeCustomStylesFromDOM clears semantic brand tokens', () => {
    const props = new Map<string, string>();
    const fakeRoot = {
      getAttribute: (name: string) => (name === 'data-mode' ? 'light' : null),
      style: {
        setProperty: (k: string, v: string) => props.set(k, v),
        removeProperty: (k: string) => {
          props.delete(k);
          return '';
        },
      },
    } as unknown as HTMLElement;

    applyColorScaleToDOM('#ffff00', fakeRoot);

    expect(props.has('--color-brand-500')).toBe(true);
    expect(props.has('--color-brand-solid')).toBe(true);
    expect(props.has('--color-brand-solid-hover')).toBe(true);
    expect(props.get('--color-on-brand-solid')).toBe('#ffffff');
    expect(props.has('--color-brand-text')).toBe(true);

    expect(
      contrastRatio(props.get('--color-on-brand-solid')!, props.get('--color-brand-solid')!),
    ).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(props.get('--color-brand-text')!, '#ffffff')).toBeGreaterThanOrEqual(4.5);

    removeCustomStylesFromDOM(fakeRoot);

    expect(props.has('--color-brand-500')).toBe(false);
    expect(props.has('--color-brand-solid')).toBe(false);
    expect(props.has('--color-brand-solid-hover')).toBe(false);
    expect(props.has('--color-on-brand-solid')).toBe(false);
    expect(props.has('--color-brand-text')).toBe(false);
  });
});

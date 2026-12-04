import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function modeBlocks(css: string): Record<'light' | 'dark', string> {
  const rows: Partial<Record<'light' | 'dark', string>> = {};
  const seen = new Set<number>();
  for (const match of css.matchAll(/\[data-theme='clay'\]/g)) {
    const open = css.indexOf('{', match.index);
    if (open < 0 || seen.has(open)) continue;
    seen.add(open);
    const selector = css.slice(match.index, open);
    const close = css.indexOf('\n}', open);
    rows[selector.includes(':not([data-mode') ? 'light' : 'dark'] = css.slice(open + 1, close);
  }
  return rows as Record<'light' | 'dark', string>;
}

function tokenValue(block: string, name: string): string | null {
  const direct = new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim();
  if (!direct) return null;
  const nested = /^var\((--[a-zA-Z0-9-]+)\)$/.exec(direct);
  if (!nested) return direct;
  return tokenValue(block, nested[1]);
}

const contract = {
  light: {
    '--color-page-bg': '#f3ede6',
    '--color-card-bg': '#fffbf6',
    '--color-text-primary': '#2b2521',
    '--color-text-muted': '#6b6259',
    '--color-brand-500': '#b4553a',
    '--color-on-brand': '#ffffff',
    '--border-color': '#e7ddd3',
  },
  dark: {
    '--color-page-bg': '#221d19',
    '--color-card-bg': '#2c2621',
    '--color-text-primary': '#f1e9e1',
    '--color-text-muted': '#b3a79c',
    '--color-brand-500': '#d97757',
    '--color-on-brand': '#1a1512',
    '--border-color': '#3a332c',
  },
} as const;

describe('soft clay admin preset', () => {
  test('clay states the design-contract tokens in both modes', () => {
    const file = join(__dirname, 'clay.css');
    expect(existsSync(file), 'clay.css must exist as a real admin preset').toBe(true);
    const blocks = modeBlocks(readFileSync(file, 'utf8'));
    for (const mode of ['light', 'dark'] as const) {
      expect(blocks[mode], `clay ${mode} block`).toBeTruthy();
      for (const [name, expected] of Object.entries(contract[mode])) {
        expect(tokenValue(blocks[mode], name)?.toLowerCase(), `${mode} ${name}`).toBe(expected);
      }
      expect(tokenValue(blocks[mode], '--radius-md')).toBe('14px');
    }
  });

  test('clay is a registered preset and the admin default', () => {
    const webTypes = readFileSync(join(__dirname, 'types.ts'), 'utf8');
    const sharedTypes = readFileSync(
      join(__dirname, '../../../../packages/types/src/appConfig.ts'),
      'utf8',
    );
    const provider = readFileSync(join(__dirname, 'ThemeProvider.tsx'), 'utf8');
    const hook = readFileSync(join(__dirname, '../hooks/useTheme.ts'), 'utf8');
    const layout = readFileSync(join(__dirname, '../app/layout.tsx'), 'utf8');
    const appearance = readFileSync(
      join(__dirname, '../components/admin/AppearanceTab.tsx'),
      'utf8',
    );
    expect(webTypes).toContain("'clay'");
    expect(sharedTypes).toContain("'clay'");
    expect(provider).toContain("preset: 'clay'");
    expect(hook).toContain("preset: 'clay'");
    expect(layout).toContain('data-theme="clay"');
    expect(appearance).toContain("value: 'clay'");
  });
});

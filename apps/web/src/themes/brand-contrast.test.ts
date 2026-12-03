import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { accessibleBrandInk } from '@/lib/colorScale';

function luminance(hex: string): number {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function token(block: string, name: string): string | null {
  const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block);
  return match?.[1] ?? null;
}

function tokenValue(block: string, name: string): string | null {
  const direct = new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim();
  if (!direct) return null;
  if (/^#[0-9a-fA-F]{6}$/.test(direct)) return direct;
  const nested = /^var\((--[a-zA-Z0-9-]+)\)$/.exec(direct);
  if (!nested) return null;
  return tokenValue(block, nested[1]);
}

function themeBlocks(file: string): Array<{ file: string; selector: string; body: string }> {
  const css = readFileSync(join(__dirname, file), 'utf8');
  return Array.from(css.matchAll(/([^{}]+)\{([^{}]+)\}/g)).map((match) => ({
    file,
    selector: match[1],
    body: match[2],
  }));
}

describe('brand button contrast', () => {
  test('every static theme keeps on-brand ink at WCAG AA on the primary fill', () => {
    const rows: string[] = [];
    for (const file of readdirSync(__dirname).filter((name) => name.endsWith('.css'))) {
      const css = readFileSync(join(__dirname, file), 'utf8');
      for (const match of css.matchAll(/[^{}]+\{([^{}]+)\}/g)) {
        const brand = token(match[1], '--color-brand-500');
        const ink = token(match[1], '--color-on-brand');
        if (!brand || !ink) continue;
        const ratio = contrastRatio(brand, ink);
        if (ratio < 4.5) rows.push(`${file}: ${brand} on ${ink} = ${ratio.toFixed(2)}`);
      }
    }
    expect(rows).toEqual([]);
  });

  test('dynamic custom brand ink chooses the readable side', () => {
    expect(accessibleBrandInk('hsl(38, 92%, 48%)')).toBe('#000000');
    expect(accessibleBrandInk('hsl(239, 84%, 48%)')).toBe('#ffffff');
  });
});

describe('semantic theme token contrast', () => {
  test('brand-600 reads as text on its own page background in every theme mode', () => {
    const failures: string[] = [];
    for (const file of readdirSync(__dirname).filter((name) => name.endsWith('.css'))) {
      for (const block of themeBlocks(file)) {
        const brand = tokenValue(block.body, '--color-brand-600');
        const page = tokenValue(block.body, '--color-page-bg');
        if (!brand || !page) continue;
        const ratio = contrastRatio(brand, page);
        if (ratio < 4.5) {
          failures.push(
            `${file} ${block.selector.trim()}: ${brand} on ${page} = ${ratio.toFixed(2)}`,
          );
        }
      }
    }
    expect(failures).toEqual([]);
  });

  test('chart axis reads against its chart card in both modes', () => {
    const failures: string[] = [];
    for (const file of readdirSync(__dirname).filter((name) => name.endsWith('.css'))) {
      for (const block of themeBlocks(file)) {
        const axis = tokenValue(block.body, '--chart-axis');
        const card = tokenValue(block.body, '--color-card-bg');
        if (!axis || !card) continue;
        const ratio = contrastRatio(axis, card);
        if (ratio < 4.5) {
          failures.push(
            `${file} ${block.selector.trim()}: ${axis} on ${card} = ${ratio.toFixed(2)}`,
          );
        }
      }
    }
    expect(failures).toEqual([]);
  });
});

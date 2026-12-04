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

function themeModeBlocks(file: string): Array<{ mode: 'light' | 'dark'; body: string }> {
  const css = readFileSync(join(__dirname, file), 'utf8');
  const rows: Array<{ mode: 'light' | 'dark'; body: string }> = [];
  const seen = new Set<number>();
  for (const match of css.matchAll(/\[data-theme='([^']+)'\]/g)) {
    const open = css.indexOf('{', match.index);
    if (open < 0 || seen.has(open)) continue;
    seen.add(open);
    const selector = css.slice(match.index, open);
    const close = css.indexOf('\n}', open);
    rows.push({
      mode: selector.includes(':not([data-mode') ? 'light' : 'dark',
      body: css.slice(open + 1, close),
    });
  }
  return rows;
}

describe('brand button contrast', () => {
  test('every theme states one on-brand ink and keeps it legible on the primary fill and hover fill', () => {
    const failures: string[] = [];
    let rows = 0;
    for (const file of readdirSync(__dirname).filter((name) => name.endsWith('.css'))) {
      const blocks = themeModeBlocks(file);
      expect(blocks).toHaveLength(2);
      for (const block of blocks) {
        rows += 1;
        const ink = tokenValue(block.body, '--color-on-brand');
        const brand = tokenValue(block.body, '--color-brand-500');
        const hover = tokenValue(block.body, '--color-brand-hover');
        if (!ink || !brand || !hover) {
          failures.push(`${file} ${block.mode}: incomplete on-brand/brand-500/brand-hover triple`);
          continue;
        }
        for (const [label, fill] of [
          ['primary', brand],
          ['hover', hover],
        ] as const) {
          const ratio = contrastRatio(fill, ink);
          if (ratio < 4.5) {
            failures.push(
              `${file} ${block.mode} ${label}: ${ink} on ${fill} = ${ratio.toFixed(2)}`,
            );
          }
        }
      }
    }
    expect(rows).toBe(12);
    expect(failures).toEqual([]);
  });

  test('saas primary action uses white ink on its saturated indigo fill', () => {
    for (const block of themeModeBlocks('saas.css')) {
      expect(tokenValue(block.body, '--color-on-brand')).toBe('#ffffff');
    }
  });

  test('fill rungs are never used as text utilities in the web source', () => {
    const sourceRoot = join(__dirname, '..');
    const files = readdirSync(sourceRoot, { recursive: true })
      .map(String)
      .filter((name) => name.endsWith('.tsx'));
    expect(files.length).toBeGreaterThan(100);
    const offenders: string[] = [];
    for (const name of files) {
      const text = readFileSync(join(sourceRoot, name), 'utf8');
      if (/text-\(--color-brand-[45]00\)/.test(text)) offenders.push(name);
    }
    expect(offenders).toEqual([]);
  });

  test('dynamic custom brand ink chooses the readable side', () => {
    expect(accessibleBrandInk('hsl(38, 92%, 48%)')).toBe('#000000');
    expect(accessibleBrandInk('hsl(239, 84%, 48%)')).toBe('#ffffff');
  });
});

describe('semantic theme token contrast', () => {
  test('brand-600 reads as text on its own page background in every theme mode', () => {
    const failures: string[] = [];
    let rows = 0;
    for (const file of readdirSync(__dirname).filter((name) => name.endsWith('.css'))) {
      for (const block of themeModeBlocks(file)) {
        rows += 1;
        const brand = tokenValue(block.body, '--color-brand-600');
        const page = tokenValue(block.body, '--color-page-bg');
        if (!brand || !page) {
          failures.push(`${file} ${block.mode}: missing brand-600/page-bg pair`);
          continue;
        }
        const ratio = contrastRatio(brand, page);
        if (ratio < 4.5) {
          failures.push(`${file} ${block.mode}: ${brand} on ${page} = ${ratio.toFixed(2)}`);
        }
      }
    }
    expect(rows).toBe(12);
    expect(failures).toEqual([]);
  });

  test('muted text reads on page and card backgrounds in every theme mode', () => {
    const failures: string[] = [];
    let rows = 0;
    for (const file of readdirSync(__dirname).filter((name) => name.endsWith('.css'))) {
      for (const block of themeModeBlocks(file)) {
        rows += 1;
        const muted = tokenValue(block.body, '--color-text-muted');
        const page = tokenValue(block.body, '--color-page-bg');
        const card = tokenValue(block.body, '--color-card-bg');
        if (!muted || !page || !card) {
          failures.push(`${file} ${block.mode}: missing muted/page/card triple`);
          continue;
        }
        for (const [label, background] of [
          ['page', page],
          ['card', card],
        ] as const) {
          const ratio = contrastRatio(muted, background);
          if (ratio < 4.5) {
            failures.push(
              `${file} ${block.mode} ${label}: ${muted} on ${background} = ${ratio.toFixed(2)}`,
            );
          }
        }
      }
    }
    expect(rows).toBe(12);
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

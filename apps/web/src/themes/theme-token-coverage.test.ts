import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const webSrc = join(__dirname, '..');
const themeFiles = readdirSync(__dirname)
  .filter((name) => name.endsWith('.css'))
  .sort();

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(path));
    } else if (/\.(?:css|ts|tsx)$/.test(entry.name)) {
      files.push(path);
    }
  }
  return files;
}

function registeredFamilies(): string[] {
  const globals = readFileSync(join(webSrc, 'app/globals.css'), 'utf8');
  const themeBlock = /@theme\s*\{([\s\S]*?)\n\}/.exec(globals)?.[1];
  expect(themeBlock, '@theme block missing from apps/web/src/app/globals.css').toBeTruthy();
  return Array.from(
    new Set(Array.from(themeBlock!.matchAll(/--color-([a-z]+)-\d+\s*:/g), (match) => match[1])),
  ).sort();
}

function utilityPatternFor(families: string[]): RegExp {
  return new RegExp(
    `\\b(?:bg|text|border|ring|from|to|via|fill|stroke|outline|divide|accent|caret|decoration|shadow)-(${families.join('|')})-(\\d+)\\b`,
    'g',
  );
}

function referencedTokens(source: string, utilityPattern: RegExp): Set<string> {
  const references = new Set<string>();
  for (const match of source.matchAll(/--color-([a-z]+)-(\d+)\b/g)) {
    references.add(`--color-${match[1]}-${match[2]}`);
  }
  for (const match of source.matchAll(utilityPattern)) {
    references.add(`--color-${match[1]}-${match[2]}`);
  }
  return references;
}

function themeDefinitions(file: string): Set<string> {
  const css = readFileSync(join(__dirname, file), 'utf8');
  return new Set(
    Array.from(
      css.matchAll(/--color-([a-z]+)-(\d+)\s*:/g),
      (match) => `--color-${match[1]}-${match[2]}`,
    ),
  );
}

describe('theme token coverage', () => {
  test('every referenced colour scale token is defined in every theme', () => {
    const families = registeredFamilies();
    expect(families.length, '@theme registered no colour scale families').toBeGreaterThan(0);

    const utilityPattern = utilityPatternFor(families);
    const references = new Set<string>();

    for (const path of collectSourceFiles(webSrc)) {
      for (const token of referencedTokens(readFileSync(path, 'utf8'), utilityPattern)) {
        references.add(token);
      }
    }

    const missing: string[] = [];
    for (const file of themeFiles) {
      const definitions = themeDefinitions(file);
      for (const token of references) {
        if (!definitions.has(token)) missing.push(`${token} missing in ${file}`);
      }
    }

    expect(missing).toEqual([]);
  });

  test('a stepped colour utility resolves to the token Tailwind will emit', () => {
    const family = 'danger';
    const step = ['9', '5', '1'].join('');
    const source = `const className = "${'bg'}-${family}-${step}"`;
    const references = referencedTokens(source, utilityPatternFor([family]));

    expect(references.has(`--color-${family}-${step}`)).toBe(true);
  });
});

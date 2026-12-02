#!/usr/bin/env node
/* Fail when a static theme token used by admin code is absent from a theme's dark block. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const sourceRoot = join(root, 'apps/web/src');
const themeRoot = join(sourceRoot, 'themes');

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(path);
  }
  return out;
}

function cssBlocks(css) {
  const blocks = [];
  const open = /[^{}]+\{/g;
  let match;
  while ((match = open.exec(css))) {
    const selector = match[0].slice(0, -1);
    let depth = 1;
    let index = open.lastIndex;
    const start = index;
    while (index < css.length && depth > 0) {
      if (css[index] === '{') depth += 1;
      else if (css[index] === '}') depth -= 1;
      index += 1;
    }
    blocks.push({ selector, body: css.slice(start, index - 1) });
    open.lastIndex = index;
  }
  return blocks;
}

function usedTokens(files) {
  const tokens = new Set();
  for (const file of files) {
    for (const match of file.text.matchAll(/(?:var\(|\()(--[a-zA-Z][\w-]*)(?=\s*\))/g)) {
      tokens.add(match[1]);
    }
  }
  return tokens;
}

function darkTokens(css) {
  const tokens = new Set();
  for (const block of cssBlocks(css)) {
    if (
      !block.selector.includes('[data-theme=') ||
      !block.selector.includes("[data-mode='dark']")
    ) {
      continue;
    }
    for (const match of block.body.matchAll(/(--[\w-]+)\s*:/g)) tokens.add(match[1]);
  }
  return tokens;
}

function themeDependent(token) {
  return (
    token.startsWith('--color-') ||
    token.startsWith('--border-') ||
    token.startsWith('--badge-') ||
    token.startsWith('--shadow-') ||
    token.startsWith('--chart-')
  );
}

function audit(files, themes) {
  const used = new Set([...usedTokens(files)].filter(themeDependent));
  const findings = [];
  for (const theme of themes) {
    const dark = darkTokens(theme.text);
    for (const token of [...used].sort()) {
      if (!dark.has(token)) findings.push(`${theme.name}: ${token}`);
    }
  }
  return findings;
}

// Control: this fixture must bite. If it does not, the guard itself is broken.
const controlFindings = audit(
  [{ path: 'control.tsx', text: 'const x = "border-(--border-color)";' }],
  [{ name: 'control.css', text: "[data-theme='control'][data-mode='dark'] { --other-token: x; }" }],
);
if (!controlFindings.includes('control.css: --border-color')) {
  console.error('theme tokens: control fixture did not produce the expected missing-token finding');
  process.exit(1);
}

const files = walk(join(sourceRoot, 'app')).concat(
  walk(join(sourceRoot, 'components')),
  walk(join(sourceRoot, 'lib')),
);
const themes = readdirSync(themeRoot)
  .filter((name) => name.endsWith('.css'))
  .map((name) => ({ name, text: readFileSync(join(themeRoot, name), 'utf8') }));
const findings = audit(
  files.map((path) => ({ path, text: readFileSync(path, 'utf8') })),
  themes,
);
if (findings.length > 0) {
  console.error(`theme tokens: ${findings.length} missing dark token definition(s)`);
  for (const finding of findings.slice(0, 80)) console.error(`  ${finding}`);
  process.exit(1);
}
console.log(
  'theme tokens: OK - every static token used in admin code exists in every theme dark block',
);

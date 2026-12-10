import fs from 'node:fs';
import path from 'node:path';

const TYPES_SRC_DIR = path.resolve(import.meta.dir, '../packages/types/src');
const BARREL_FILE = path.join(TYPES_SRC_DIR, 'index.ts');

/** Strip // line comments and /* block comments *\/ while preserving newlines. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '');
}

/** Collect every exported symbol name from a domain file in packages/types/src/. */
function collectDomainExports(filePath: string): Set<string> {
  const source = stripComments(fs.readFileSync(filePath, 'utf8'));
  const exported = new Set<string>();

  // Matches: export [declare] (interface|type|enum|const|let|var|function|class) Name
  const declRe =
    /(?:^|\n)\s*export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:interface|type|enum|const|let|var|function|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g;
  for (const match of source.matchAll(declRe)) {
    if (match[1]) exported.add(match[1]);
  }

  // Matches local named exports: export [type] { A, B as C }; (without `from`)
  const namedRe = /(?:^|\n)\s*export\s+(?:type\s+)?\{([^}]+)\}\s*(?!from\b)/g;
  for (const match of source.matchAll(namedRe)) {
    const body = match[1] ?? '';
    for (const part of body.split(',')) {
      const cleaned = part.replace(/^type\s+/, '').trim();
      if (!cleaned) continue;
      const asParts = cleaned.split(/\s+as\s+/);
      const exportedName = (asParts[1] ?? asParts[0])?.trim();
      if (exportedName) exported.add(exportedName);
    }
  }

  return exported;
}

/** Map relative module specifier (e.g. 'audit') -> set of original symbol names re-exported by index.ts. */
function collectBarrelReExports(barrelPath: string): {
  byModule: Map<string, Set<string>>;
  starModules: Set<string>;
} {
  const source = stripComments(fs.readFileSync(barrelPath, 'utf8'));
  const byModule = new Map<string, Set<string>>();
  const starModules = new Set<string>();

  // Matches: export * from './foo';
  const starRe = /(?:^|\n)\s*export\s+\*\s+from\s+['"]([^'"]+)['"]/g;
  for (const match of source.matchAll(starRe)) {
    const rawSpec = match[1] ?? '';
    const modName = rawSpec.replace(/^\.\//, '').replace(/\.(ts|js)$/, '');
    if (modName) starModules.add(modName);
  }

  // Matches: export [type] { A, B as C } from './foo';
  const reExportRe =
    /(?:^|\n)\s*export\s+(?:type\s+)?\{([^}]+)\}\s*from\s+['"]([^'"]+)['"]/g;
  for (const match of source.matchAll(reExportRe)) {
    const body = match[1] ?? '';
    const rawSpec = match[2] ?? '';
    const modName = rawSpec.replace(/^\.\//, '').replace(/\.(ts|js)$/, '');
    if (!modName) continue;

    let names = byModule.get(modName);
    if (!names) {
      names = new Set<string>();
      byModule.set(modName, names);
    }

    for (const part of body.split(',')) {
      const cleaned = part.replace(/^type\s+/, '').trim();
      if (!cleaned) continue;
      // For `ILoginRequest as IAuthLoginRequest`, original symbol in ./auth is `ILoginRequest`.
      const originalName = cleaned.split(/\s+as\s+/)[0]?.trim();
      if (originalName) names.add(originalName);
    }
  }

  return { byModule, starModules };
}

function main() {
  const { byModule, starModules } = collectBarrelReExports(BARREL_FILE);
  const domainFiles = fs
    .readdirSync(TYPES_SRC_DIR)
    .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
    .sort();

  const missing: Array<{ file: string; symbol: string }> = [];
  let totalChecked = 0;

  for (const file of domainFiles) {
    const modName = file.replace(/\.ts$/, '');
    const domainExports = collectDomainExports(path.join(TYPES_SRC_DIR, file));
    totalChecked += domainExports.size;

    if (starModules.has(modName)) continue;

    const reExported = byModule.get(modName) ?? new Set<string>();
    for (const sym of domainExports) {
      if (!reExported.has(sym)) {
        missing.push({ file, symbol: sym });
      }
    }
  }

  if (missing.length > 0) {
    console.error(
      `Barrel check failed: ${missing.length} exported symbol(s) missing from packages/types/src/index.ts:`,
    );
    for (const item of missing) {
      console.error(`  - packages/types/src/${item.file}: ${item.symbol}`);
    }
    process.exit(1);
  }

  console.log(
    `Barrel check passed: all ${totalChecked} exported symbols across ${domainFiles.length} domain files are re-exported in packages/types/src/index.ts.`,
  );
}

main();

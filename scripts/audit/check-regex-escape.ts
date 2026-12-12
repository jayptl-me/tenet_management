/**
 * API route regex-escape guard.
 *
 * Route modules in `apps/api/src/routes/` must never pass raw `$regex` objects,
 * call `new RegExp(...)`, or duplicate inline regex-escaping `.replace(...)`
 * calls. Use `buildSearchRegex` from `../lib/routeUtils.js` instead so every
 * search filter trims whitespace, caps input length, and escapes metacharacters.
 *
 * Run from the repo root: bun scripts/audit/check-regex-escape.ts
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ROUTES_DIR = join(REPO_ROOT, 'apps/api/src/routes');

export interface RegexFinding {
  file: string;
  line: number;
  text: string;
  reason: string;
}

function blankComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, (comment) => comment.replace(/[^\n]/g, ' '));
}

function lineOf(source: string, index: number): number {
  return source.slice(0, index).split('\n').length;
}

function lineText(source: string, line: number): string {
  return (source.split('\n')[line - 1] ?? '').trim().slice(0, 140);
}

const RULES: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\$regex\b/g,
    reason: 'raw $regex is forbidden in API routes; use buildSearchRegex from ../lib/routeUtils.js',
  },
  {
    pattern: /\bnew\s+RegExp\b/g,
    reason: 'new RegExp is forbidden in API routes; use buildSearchRegex from ../lib/routeUtils.js',
  },
  {
    pattern: /\.replace\([\s\S]{0,120}\\\$&/g,
    reason:
      'inline regex escaping is forbidden in API routes; use buildSearchRegex from ../lib/routeUtils.js',
  },
];

export function scanSource(file: string, source: string): RegexFinding[] {
  const findings: RegexFinding[] = [];
  const clean = blankComments(source);

  for (const rule of RULES) {
    for (const match of clean.matchAll(rule.pattern)) {
      const line = lineOf(source, match.index ?? 0);
      findings.push({
        file,
        line,
        text: lineText(source, line),
        reason: rule.reason,
      });
    }
  }

  return findings;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.ts$/.test(entry) && !/\.(?:test|spec)\.ts$/.test(entry)) out.push(path);
  }
  return out;
}

if (import.meta.main) {
  const badControl = `
    filter.name = { $regex: search, $options: 'i' };
    const re = new RegExp(search, 'i');
    const escaped = search.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
  `;
  if (scanSource('control/bad.ts', badControl).length < 3) {
    console.error('regex escape audit: control case did not fail; the guard is broken');
    process.exit(1);
  }

  const goodControl = `
    // Comments mentioning $regex or new RegExp are ignored.
    const searchRegex = buildSearchRegex(c.req.query('search'));
    if (searchRegex) filter.name = searchRegex;
  `;
  if (scanSource('control/good.ts', goodControl).length !== 0) {
    console.error('regex escape audit: valid buildSearchRegex usage was falsely flagged');
    process.exit(1);
  }

  const findings: RegexFinding[] = [];
  for (const path of walk(ROUTES_DIR)) {
    const rel = relative(REPO_ROOT, path).split(sep).join('/');
    findings.push(...scanSource(rel, readFileSync(path, 'utf8')));
  }

  if (findings.length > 0) {
    console.error(`regex escape audit: ${findings.length} violation(s) found`);
    for (const finding of findings) {
      console.error(`  ${finding.file}:${finding.line} ${finding.reason}: ${finding.text}`);
    }
    process.exit(1);
  }

  console.log('regex escape audit: OK - all API routes use buildSearchRegex');
}

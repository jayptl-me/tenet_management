/**
 * Archive-action truth guard.
 *
 * These five routes always archive their records. Their admin screens must not offer or report a
 * delete. The scan reads string copy and TableActions blocks only; handler names such as
 * handleDelete are implementation details and are ignored.
 *
 * Run from the repo root: bun scripts/audit/check-archive-actions.ts
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ADMIN = join(REPO_ROOT, 'apps/web/src/app/(admin)');

const ARCHIVE_ONLY: Record<string, string> = {
  complaints: 'complaint',
  enquiries: 'enquiry',
  floors: 'floor',
  meals: 'rating',
  notices: 'notice',
};

interface Finding {
  file: string;
  line: number;
  text: string;
  reason: string;
}

function stripComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function blankComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, (comment) => comment.replace(/[^\n]/g, ' '));
}

function lineOf(source: string, index: number): number {
  return source.slice(0, index).split('\n').length;
}

export function scanSource(file: string, source: string): Finding[] {
  const findings: Finding[] = [];
  const record =
    Object.values(ARCHIVE_ONLY).find((name) => file.includes(`/${name}s/`)) ?? 'record';

  for (const match of source.matchAll(/<TableActions[\s\S]*?\/>/g)) {
    const block = match[0];
    if (/\bonDelete\s*=/.test(block) && !/\bdeleteLabel\s*=\s*['"]Archive['"]/.test(block)) {
      findings.push({
        file,
        line: lineOf(source, match.index ?? 0),
        text: 'TableActions delete control',
        reason: 'the row action must be named Archive',
      });
    }
  }

  // Read string literals with a small scanner rather than a parser dependency. Product copy in
  // these screens is a prop string or template; implementation identifiers are intentionally absent.
  const clean = blankComments(source);
  for (let index = 0; index < clean.length; index += 1) {
    const quote = clean[index];
    const before = index === 0 ? ' ' : clean[index - 1];
    if (!/[\s=({[:,!]/.test(before)) continue;
    if (quote !== "'" && quote !== '"' && quote !== '`') continue;
    const start = index;
    let end = index + 1;
    while (end < clean.length) {
      if (clean[end] === '\\') end += 2;
      else if (clean[end] === quote) break;
      else end += 1;
    }
    if (end >= clean.length) break;
    const value = clean.slice(start + 1, end);
    if (/\b[Dd]elete(?:d|s)?\b/.test(value) && value.trim() !== 'delete') {
      findings.push({
        file,
        line: lineOf(source, start),
        text: value.replace(/\s+/g, ' ').trim().slice(0, 140),
        reason: `copy for an archived ${record} must not say delete`,
      });
    }
    index = end;
  }
  return findings;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(?:tsx|ts)$/.test(entry) && !/\.(?:test|spec)\./.test(entry)) out.push(path);
  }
  return out;
}

const control = `
  <ConfirmModal title="Delete Complaint" confirmLabel="Delete complaint" />
  <TableActions onDelete={() => archive(row)} />
`;
if (scanSource('/x/complaints/page.tsx', control).length < 2) {
  console.error('archive actions: control case did not fail; the guard is broken');
  process.exit(1);
}

const findings: Finding[] = [];
for (const resource of Object.keys(ARCHIVE_ONLY)) {
  const dir = join(ADMIN, resource);
  for (const path of walk(dir)) {
    const rel = relative(REPO_ROOT, path).split(sep).join('/');
    findings.push(...scanSource(rel, readFileSync(path, 'utf8')));
  }
}

if (findings.length) {
  console.error(`archive actions: ${findings.length} untruthful delete finding(s)`);
  for (const finding of findings) {
    console.error(`  ${finding.file}:${finding.line} ${finding.reason}: ${finding.text}`);
  }
  process.exit(1);
}
console.log('archive actions: OK - archive-only records never offer or report a delete');

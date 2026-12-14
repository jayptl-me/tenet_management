/**
 * API route populate projection guard.
 *
 * Route modules in `apps/api/src/routes/` must never call `.populate()` (or
 * declare populate option objects/arrays) for `tenantId`, `tenant`, `invoiceId`,
 * `user`, or `room` without an explicit outer `select` projection. Use the
 * shared presets and builders from `../lib/projections.js` so queries never
 * over-fetch full documents or leak KYC/verification subdocuments.
 *
 * Run from the repo root: bun scripts/audit/check-populate-projections.ts
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ROUTES_DIR = join(REPO_ROOT, 'apps/api/src/routes');

const AUDITED_PATHS = new Set(['tenantId', 'tenant', 'invoiceId', 'user', 'room']);
const AUDITED_PATH_PATTERN = 'tenantId|tenant|invoiceId|user|room';

export interface ProjectionFinding {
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

/**
 * Find the matching closing delimiter (`}` or `]`) for an opening delimiter at
 * `openIndex`, skipping string literals.
 */
function findMatchingClose(
  source: string,
  openIndex: number,
  openChar: string,
  closeChar: string,
): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIndex; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Strip nested `{ ... }` and `[ ... ]` blocks inside an object literal body
 * (between its outer `{` and `}`) so we can inspect only top-level keys of
 * that object literal.
 */
function topLevelObjectBody(objectLiteral: string): string {
  let out = '';
  let depth = 0;
  let quote: string | null = null;
  for (let i = 1; i < objectLiteral.length - 1; i += 1) {
    const ch = objectLiteral[i];
    if (quote) {
      if (depth === 0) out += ch;
      if (ch === '\\') {
        i += 1;
        if (depth === 0 && i < objectLiteral.length - 1) out += objectLiteral[i];
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      if (depth === 0) out += ch;
      continue;
    }
    if (ch === '{' || ch === '[' || ch === '(') {
      depth += 1;
      continue;
    }
    if (ch === '}' || ch === ']' || ch === ')') {
      depth -= 1;
      continue;
    }
    if (depth === 0) out += ch;
  }
  return out;
}

export function scanSource(file: string, source: string): ProjectionFinding[] {
  const findings: ProjectionFinding[] = [];
  const clean = blankComments(source);

  // 1. Single-argument string .populate('tenantId' | 'tenant' | 'invoiceId' | 'user' | 'room')
  const stringPopulateRe = new RegExp(
    `\\.populate\\s*\\(\\s*(['"\`])(${AUDITED_PATH_PATTERN})\\1\\s*\\)`,
    'g',
  );
  for (const match of clean.matchAll(stringPopulateRe)) {
    const idx = match.index ?? 0;
    const targetPath = match[2] ?? '';
    const line = lineOf(source, idx);
    findings.push({
      file,
      line,
      text: lineText(source, line),
      reason: `unprojected .populate('${targetPath}') must specify an explicit select projection or use a preset from ../lib/projections.js`,
    });
  }

  // 2. Object literals with top-level `path: '<audited>'` omitting top-level `select`
  const objectPathRe = new RegExp(`\\bpath\\s*:\\s*(['"\`])(${AUDITED_PATH_PATTERN})\\1`, 'g');
  const seenObjectStarts = new Set<number>();
  for (const match of clean.matchAll(objectPathRe)) {
    const matchIdx = match.index ?? 0;
    const targetPath = match[2] ?? '';
    if (!AUDITED_PATHS.has(targetPath)) continue;

    // Walk backward to find the enclosing `{` for this `path:` property.
    let braceDepth = 0;
    let objStart = -1;
    for (let i = matchIdx - 1; i >= 0; i -= 1) {
      const ch = clean[i];
      if (ch === '}' || ch === ']') braceDepth += 1;
      else if (ch === '{' || ch === '[') {
        if (braceDepth === 0) {
          if (ch === '{') objStart = i;
          break;
        }
        braceDepth -= 1;
      }
    }
    if (objStart === -1 || seenObjectStarts.has(objStart)) continue;
    seenObjectStarts.add(objStart);

    // Skip option objects passed directly to our shared projection builder helpers.
    const prefixBeforeObj = clean.slice(Math.max(0, objStart - 80), objStart);
    if (
      /\b(?:tenantSummaryPopulate|roomSummaryPopulate|invoiceSummaryPopulate|userContactPopulate)\s*\(\s*$/.test(
        prefixBeforeObj,
      )
    ) {
      continue;
    }

    const objEnd = findMatchingClose(clean, objStart, '{', '}');
    if (objEnd === -1) continue;

    const literal = clean.slice(objStart, objEnd + 1);
    const topLevel = topLevelObjectBody(literal);
    const hasTopLevelPath = new RegExp(`\\bpath\\s*:\\s*(['"\`])${targetPath}\\1`).test(topLevel);
    if (!hasTopLevelPath) continue;

    const hasTopLevelSelect = /\bselect\s*:/.test(topLevel);
    if (!hasTopLevelSelect) {
      const line = lineOf(source, objStart);
      findings.push({
        file,
        line,
        text: lineText(source, line),
        reason: `populate object for path '${targetPath}' omits outer select projection; use a preset from ../lib/projections.js`,
      });
    }
  }

  // 3. Bare string items in `populate: [ ... ]` arrays (e.g. populate: ['user', 'invoiceId'])
  const populateArrayRe = /\bpopulate\s*:\s*\[/g;
  for (const match of clean.matchAll(populateArrayRe)) {
    const startIdx = (match.index ?? 0) + match[0].length - 1;
    const endIdx = findMatchingClose(clean, startIdx, '[', ']');
    if (endIdx === -1) continue;

    const inner = clean.slice(startIdx + 1, endIdx);
    const topLevel = topLevelObjectBody(`{${inner}}`);
    const bareStringRe = new RegExp(`(['"\`])(${AUDITED_PATH_PATTERN})\\1`, 'g');
    for (const strMatch of topLevel.matchAll(bareStringRe)) {
      const targetPath = strMatch[2] ?? '';
      const line = lineOf(source, startIdx);
      findings.push({
        file,
        line,
        text: lineText(source, line),
        reason: `bare '${targetPath}' in populate array omits select projection; use a preset from ../lib/projections.js`,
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
    await Payment.find().populate('tenantId');
    await Payment.find().populate('invoiceId');
    await Tenant.find().populate('user').populate('room');
    await Invoice.find().populate({
      path: 'tenantId',
      populate: { path: 'userId', select: 'name' },
    });
    const cfg = { populate: ['user', 'invoiceId'] };
  `;
  const badFindings = scanSource('control/bad.ts', badControl);
  if (badFindings.length < 7) {
    console.error(
      `populate projection audit: negative control expected >=7 findings, got ${badFindings.length}; the guard is broken`,
    );
    process.exit(1);
  }

  const goodControl = `
    // Comments mentioning .populate('tenantId') or .populate('invoiceId') are ignored.
    await Payment.find()
      .populate(tenantSummaryPopulate({ path: 'tenant', floorPath: 'floor' }))
      .populate(roomSummaryPopulate({ path: 'room', floorPath: 'floor' }))
      .populate(invoiceSummaryPopulate())
      .populate('tenantId', 'userId roomId')
      .populate({
        path: 'tenantId',
        select: TENANT_SUMMARY_SELECT,
        populate: { path: 'userId', select: 'name' },
      })
      .populate({
        path: 'room',
        select: ROOM_SUMMARY_SELECT,
        populate: { path: 'floor', select: 'label floorNumber' },
      });
    const okCfg = { populate: [userContactPopulate('user'), invoiceSummaryPopulate()] };
  `;
  const goodFindings = scanSource('control/good.ts', goodControl);
  if (goodFindings.length !== 0) {
    console.error(
      `populate projection audit: valid projected populate was falsely flagged (${goodFindings.length} finding(s))`,
    );
    process.exit(1);
  }

  const findings: ProjectionFinding[] = [];
  for (const path of walk(ROUTES_DIR)) {
    const rel = relative(REPO_ROOT, path).split(sep).join('/');
    findings.push(...scanSource(rel, readFileSync(path, 'utf8')));
  }

  if (findings.length > 0) {
    console.error(`populate projection audit: ${findings.length} violation(s) found`);
    for (const finding of findings) {
      console.error(`  ${finding.file}:${finding.line} ${finding.reason}: ${finding.text}`);
    }
    process.exit(1);
  }

  console.log('populate projection audit: OK - all audited API route populates specify select');
}

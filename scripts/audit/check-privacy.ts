#!/usr/bin/env bun
/**
 * Privacy gate: no private email address and no real-looking Indian mobile
 * number may sit in the repository.
 *
 * Demo data uses only:
 *   - UPI handles ending @example or @bank, never a real bank handle
 *   - email addresses at example.com or under the .example TLD
 *   - Indian numbers in the clearly invalid demo range +91 00XXXXXXXX
 *     (ten subscriber digits beginning with 00; no Indian mobile starts with 0)
 *
 * Findings print file:line and kind only, never the value itself.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

const EMAIL_RE = /[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})/g;
const IMAGE_TLDS = /\.(?:png|jpe?g|gif|webp|svg|ico|icns|bmp|pdf)$/i;
const PHONE_RE = /(?<![\dA-Za-z])(?:\+91[\s-]?|91[\s-]?|0)?([6-9]\d{4}[\s-]?\d{5})(?![\dA-Za-z])/g;
const UPI_RE = /[A-Za-z0-9._-]+@(?:ok[a-z]+|ybl|ibl|axl|paytm|icici|upi|apl)(?![A-Za-z0-9.-])/;
const PHONE_PREFIX_RE = /\+91[\s-]?[6-9]/g;
const SKIP_BINARY_EXT = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.icns',
  '.pdf',
  '.zip',
  '.webm',
  '.mp4',
  '.ttf',
  '.woff',
  '.woff2',
]);

interface Finding {
  file: string;
  line: number;
  kind: string;
}

function isAllowedEmail(domain: string): boolean {
  const d = domain.toLowerCase();
  return d === 'example.com' || d.endsWith('.example');
}

function isSkippedEnvFile(file: string): boolean {
  const base = basename(file);
  return base.startsWith('.env') && base !== '.env.example';
}

function collectFiles(): string[] {
  const tracked = execFileSync('git', ['ls-files', '-z'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\0')
    .filter(Boolean);
  let others: string[] = [];
  try {
    others = execFileSync('git', ['ls-files', '--others', '--exclude-standard', '-z'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    })
      .split('\0')
      .filter(Boolean);
  } catch {
    others = [];
  }
  return Array.from(new Set([...tracked, ...others]));
}

export function scanText(file: string, text: string): Finding[] {
  const findings: Finding[] = [];
  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const lineNo = index + 1;

    EMAIL_RE.lastIndex = 0;
    let emailMatch: RegExpExecArray | null;
    while ((emailMatch = EMAIL_RE.exec(line))) {
      const domain = emailMatch[1] ?? '';
      if (IMAGE_TLDS.test(domain)) continue;
      if (!isAllowedEmail(domain)) {
        findings.push({ file, line: lineNo, kind: 'private email address' });
      }
    }

    if (UPI_RE.test(line)) {
      findings.push({ file, line: lineNo, kind: 'UPI handle on a real bank' });
    }

    const phoneLines = new Set<number>();
    PHONE_RE.lastIndex = 0;
    let phoneMatch: RegExpExecArray | null;
    while ((phoneMatch = PHONE_RE.exec(line))) {
      const ten = (phoneMatch[1] ?? '').replace(/\D/g, '');
      if (/^[6-9]\d{9}$/.test(ten)) {
        findings.push({ file, line: lineNo, kind: 'real-looking phone number' });
        phoneLines.add(lineNo);
        break;
      }
    }
    if (!phoneLines.has(lineNo)) {
      PHONE_PREFIX_RE.lastIndex = 0;
      if (PHONE_PREFIX_RE.test(line)) {
        findings.push({ file, line: lineNo, kind: 'real-looking phone prefix' });
      }
    }
  }
  return findings;
}

function main(): void {
  const findings: Finding[] = [];
  for (const rel of collectFiles()) {
    if (isSkippedEnvFile(rel)) continue;
    if (SKIP_BINARY_EXT.has(extname(rel).toLowerCase())) continue;
    let buffer: Buffer;
    try {
      buffer = readFileSync(join(REPO_ROOT, rel));
    } catch {
      continue;
    }
    if (buffer.includes(0)) continue;
    findings.push(...scanText(rel, buffer.toString('utf8')));
  }

  if (findings.length > 0) {
    console.error(`privacy check failed: ${findings.length} private value(s) found`);
    for (const finding of findings) {
      console.error(`${finding.file}:${finding.line}: ${finding.kind}`);
    }
    process.exit(1);
  }
  console.log('privacy check: OK — no private email addresses or real-looking phone numbers');
}

if (import.meta.main) {
  main();
}

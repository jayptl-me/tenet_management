/**
 * Verification pipeline parity audit.
 *
 * Ensures every gate registered in scripts/verify.ts is enforced by both
 * .github/workflows/ci.yml and scripts/grade.sh (with explicit opt-in tracking
 * for Playwright E2E), and that neither CI nor scripts/grade.sh carries
 * unmanifested verification gates or violates scripts/grade.sh transparency rules.
 *
 * Run from the repo root: bun scripts/audit/check-verify-parity.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERIFY_GATES, type VerifyGate } from '../verify.ts';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const CI_PATH = join(REPO_ROOT, '.github/workflows/ci.yml');
const GRADE_PATH = join(REPO_ROOT, 'scripts/grade.sh');

/** CI run lines that are environment/setup steps rather than verification gates. */
const CI_NON_GATE_PREFIXES = [
  'bun install',
  'flutter --version',
  'bunx playwright install',
  'if [ ! -f apps/web/.next/BUILD_ID ]',
];

export interface ParityFinding {
  source: 'manifest' | 'ci' | 'grade';
  gateId?: string;
  message: string;
}

function extractCiRunCommands(ciContent: string): string[] {
  const commands: string[] = [];
  for (const rawLine of ciContent.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^(?:-\s*)?run:\s*(.+)$/);
    if (!match?.[1]) continue;
    const cmd = match[1].trim();
    if (cmd === '|' || cmd === '>') continue;
    commands.push(cmd);
  }
  return commands;
}

function extractGradeCommands(gradeContent: string): string[] {
  return gradeContent
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

function extractGradeKeys(gradeContent: string): string[] {
  const keys: string[] = [];
  for (const line of extractGradeCommands(gradeContent)) {
    const match = line.match(/^echo\s+"([A-Z0-9_]+):\$\{code\}"$/);
    if (match?.[1]) keys.push(match[1]);
  }
  return keys;
}

function matchesAnyPattern(lines: readonly string[], patterns: readonly string[]): boolean {
  return patterns.some((pattern) => lines.some((line) => line.includes(pattern)));
}

export function checkVerifyParity(input: {
  gates: readonly VerifyGate[];
  ciContent: string;
  gradeContent: string;
}): ParityFinding[] {
  const findings: ParityFinding[] = [];
  const ciCommands = extractCiRunCommands(input.ciContent);
  const gradeCommands = extractGradeCommands(input.gradeContent);
  const gradeKeys = extractGradeKeys(input.gradeContent);

  // 1. Check scripts/grade.sh audit transparency invariants.
  if (input.gradeContent.includes('$@')) {
    findings.push({
      source: 'grade',
      message: 'scripts/grade.sh must not use "$@"',
    });
  }
  if (/\beval\b/.test(gradeCommands.join('\n'))) {
    findings.push({
      source: 'grade',
      message: 'scripts/grade.sh must not use eval',
    });
  }
  if (input.gradeContent.includes('.env')) {
    findings.push({
      source: 'grade',
      message: 'scripts/grade.sh must not contain any ".env" references',
    });
  }
  const prettierRuns = gradeCommands.filter(
    (line) => line.includes('prettier --check') || line.includes('format:check'),
  );
  if (prettierRuns.length > 1) {
    findings.push({
      source: 'grade',
      message: `scripts/grade.sh runs Prettier ${prettierRuns.length} times; expected a single pass`,
    });
  }

  // 2. Forward check: every gate in VERIFY_GATES must appear in CI and grade.sh (unless opt-in).
  const manifestGradeKeys = new Set<string>();
  const allCiPatterns: string[] = [];

  for (const gate of input.gates) {
    allCiPatterns.push(...gate.ciPatterns);

    if (!matchesAnyPattern(ciCommands, gate.ciPatterns)) {
      findings.push({
        source: 'ci',
        gateId: gate.id,
        message: `gate "${gate.id}" is missing from .github/workflows/ci.yml (expected one of: ${gate.ciPatterns.join(', ')})`,
      });
    }

    if (gate.gradeOptIn) {
      continue;
    }

    if (!gate.gradeKey) {
      findings.push({
        source: 'manifest',
        gateId: gate.id,
        message: `non-opt-in gate "${gate.id}" must declare a gradeKey`,
      });
    } else {
      manifestGradeKeys.add(gate.gradeKey);
      if (!gradeKeys.includes(gate.gradeKey)) {
        findings.push({
          source: 'grade',
          gateId: gate.id,
          message: `gate "${gate.id}" exit key "${gate.gradeKey}" is missing from scripts/grade.sh`,
        });
      }
    }

    if (!matchesAnyPattern(gradeCommands, gate.gradePatterns)) {
      findings.push({
        source: 'grade',
        gateId: gate.id,
        message: `gate "${gate.id}" command is missing from scripts/grade.sh (expected one of: ${gate.gradePatterns.join(', ')})`,
      });
    }
  }

  // 3. Reverse check: every grade.sh receipt key (except INSTALL) must be registered in VERIFY_GATES.
  for (const key of gradeKeys) {
    if (key === 'INSTALL') continue;
    if (!manifestGradeKeys.has(key)) {
      findings.push({
        source: 'manifest',
        message: `scripts/grade.sh emits "${key}" which is not registered in scripts/verify.ts`,
      });
    }
  }

  // 4. Reverse check: every CI verification run command must be covered by VERIFY_GATES.
  for (const cmd of ciCommands) {
    if (CI_NON_GATE_PREFIXES.some((prefix) => cmd.startsWith(prefix))) continue;
    const covered = allCiPatterns.some((pattern) => cmd.includes(pattern));
    if (!covered) {
      findings.push({
        source: 'manifest',
        message: `.github/workflows/ci.yml runs "${cmd}" which is not registered in scripts/verify.ts`,
      });
    }
  }

  return findings;
}

if (import.meta.main) {
  const ciContent = readFileSync(CI_PATH, 'utf8');
  const gradeContent = readFileSync(GRADE_PATH, 'utf8');

  // Self-check negative controls: removing a gate from any of the three sources must fail.
  const controlMissingFromCi = checkVerifyParity({
    gates: VERIFY_GATES,
    ciContent: ciContent.replace('bun scripts/audit/check-font-licences.mjs', ''),
    gradeContent,
  });
  const controlMissingFromGrade = checkVerifyParity({
    gates: VERIFY_GATES,
    ciContent,
    gradeContent: gradeContent.replace('bun scripts/audit/check-font-licences.mjs', ''),
  });
  const controlMissingFromManifest = checkVerifyParity({
    gates: VERIFY_GATES.filter((g) => g.id !== 'font-licences'),
    ciContent,
    gradeContent,
  });
  if (
    controlMissingFromCi.length === 0 ||
    controlMissingFromGrade.length === 0 ||
    controlMissingFromManifest.length === 0
  ) {
    console.error('verify parity: negative control failed; the parity guard is broken');
    process.exit(1);
  }

  const findings = checkVerifyParity({ gates: VERIFY_GATES, ciContent, gradeContent });
  if (findings.length > 0) {
    console.error(`verify parity: ${findings.length} drift finding(s)`);
    for (const finding of findings) {
      console.error(`  [${finding.source}] ${finding.message}`);
    }
    process.exit(1);
  }

  const optInCount = VERIFY_GATES.filter((g) => g.gradeOptIn).length;
  console.log(
    `verify parity: OK - ${VERIFY_GATES.length} manifest gate(s) aligned with CI and scripts/grade.sh (${optInCount} opt-in)`,
  );
}

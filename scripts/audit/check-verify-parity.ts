/**
 * Verification pipeline parity audit.
 *
 * Ensures every gate registered in scripts/verify.ts is enforced by both
 * .github/workflows/ci.yml and scripts/grade.sh (with explicit opt-in tracking
 * for Playwright E2E and layout frame measurement), that neither CI nor
 * scripts/grade.sh carries unmanifested verification gates or violates
 * scripts/grade.sh transparency rules, and that local hooks, workspace lint
 * scripts, root check:* aliases, and scripts/audit/*.test.* suites stay aligned.
 *
 * Run from the repo root: bun scripts/audit/check-verify-parity.ts
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERIFY_GATES, type VerifyGate } from '../verify.ts';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const CI_PATH = join(REPO_ROOT, '.github/workflows/ci.yml');
const GRADE_PATH = join(REPO_ROOT, 'scripts/grade.sh');
const ROOT_PACKAGE_PATH = join(REPO_ROOT, 'package.json');
const AUDIT_DIR = join(REPO_ROOT, 'scripts/audit');

/** CI run lines that are environment/setup steps rather than verification gates. */
const CI_NON_GATE_PREFIXES = [
  'bun install',
  'flutter --version',
  'bunx playwright install',
  'if [ ! -f apps/web/.next/BUILD_ID ]',
];

export interface ParityFinding {
  source: 'manifest' | 'ci' | 'grade' | 'package' | 'workspace' | 'audit-tests';
  gateId?: string;
  message: string;
}

export interface RootPackageManifest {
  scripts?: Record<string, string>;
  'lint-staged'?: Record<string, string | string[]>;
  workspaces?: string[];
}

export interface WorkspacePackageManifest {
  /** Repo-relative POSIX path, e.g. 'packages/types/package.json'. */
  path: string;
  name?: string;
  scripts?: Record<string, string>;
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

function expandRootScriptCommands(
  command: string,
  scripts: Record<string, string>,
  visited: Set<string> = new Set(),
): string[] {
  const expanded = [command];
  const bunRunPattern = /\bbun\s+run\s+([a-zA-Z0-9:_-]+)/g;
  for (const match of command.matchAll(bunRunPattern)) {
    const scriptName = match[1];
    if (!scriptName || visited.has(scriptName)) continue;
    const target = scripts[scriptName];
    if (!target) continue;
    visited.add(scriptName);
    expanded.push(...expandRootScriptCommands(target, scripts, visited));
  }
  return expanded;
}

function commandCoversAuditTestFile(commands: readonly string[], testFile: string): boolean {
  const normalized = testFile.replace(/\\/g, '/');
  return commands.some(
    (cmd) =>
      cmd.includes(normalized) ||
      /(?:\bbun\s+test\b|\bnode\s+--test\b)[^\n&|;]*\bscripts\/audit\/?(?:\s|$|["'])/.test(cmd),
  );
}

function loadWorkspacePackages(rootPackage: RootPackageManifest): WorkspacePackageManifest[] {
  const patterns = rootPackage.workspaces ?? ['apps/*', 'packages/*'];
  const manifests: WorkspacePackageManifest[] = [];

  for (const pattern of patterns) {
    if (!pattern.endsWith('/*')) continue;
    const parentRel = pattern.slice(0, -2);
    const parentAbs = join(REPO_ROOT, parentRel);
    if (!existsSync(parentAbs)) continue;

    for (const entry of readdirSync(parentAbs, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pkgAbs = join(parentAbs, entry.name, 'package.json');
      if (!existsSync(pkgAbs)) continue;
      const parsed = JSON.parse(readFileSync(pkgAbs, 'utf8')) as {
        name?: string;
        scripts?: Record<string, string>;
      };
      manifests.push({
        path: posix.join(parentRel, entry.name, 'package.json'),
        name: parsed.name,
        scripts: parsed.scripts,
      });
    }
  }

  return manifests.sort((a, b) => a.path.localeCompare(b.path));
}

function discoverAuditTestFiles(dir: string, relPrefix = 'scripts/audit'): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const nextRel = posix.join(relPrefix, entry.name);
    if (entry.isDirectory()) {
      results.push(...discoverAuditTestFiles(join(dir, entry.name), nextRel));
    } else if (/\.test\.[^/]+$/.test(entry.name)) {
      results.push(nextRel);
    }
  }

  return results.sort();
}

export function checkVerifyParity(input: {
  gates: readonly VerifyGate[];
  ciContent: string;
  gradeContent: string;
  rootPackage: RootPackageManifest;
  workspacePackages: readonly WorkspacePackageManifest[];
  auditTestFiles: readonly string[];
}): ParityFinding[] {
  const findings: ParityFinding[] = [];
  const ciCommands = extractCiRunCommands(input.ciContent);
  const gradeCommands = extractGradeCommands(input.gradeContent);
  const gradeKeys = extractGradeKeys(input.gradeContent);
  const rootScripts = input.rootPackage.scripts ?? {};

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

    if (!gate.ciOptIn && !matchesAnyPattern(ciCommands, gate.ciPatterns)) {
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

  // 5. Root package.json lint-staged must pass --deny-warnings to oxlint.
  const lintStaged = input.rootPackage['lint-staged'];
  if (!lintStaged || Object.keys(lintStaged).length === 0) {
    findings.push({
      source: 'package',
      message: 'root package.json must configure "lint-staged" with "oxlint --deny-warnings"',
    });
  } else {
    let sawOxlint = false;
    for (const [glob, rawCommands] of Object.entries(lintStaged)) {
      const cmds = Array.isArray(rawCommands) ? rawCommands : [rawCommands];
      for (const cmd of cmds) {
        if (/\boxlint\b/.test(cmd)) {
          sawOxlint = true;
          if (!cmd.includes('--deny-warnings')) {
            findings.push({
              source: 'package',
              message: `root package.json lint-staged entry "${glob}" runs "${cmd}" without "--deny-warnings"`,
            });
          }
        }
      }
    }
    if (!sawOxlint) {
      findings.push({
        source: 'package',
        message: 'root package.json lint-staged must run "oxlint --deny-warnings"',
      });
    }
  }

  // 6. Every workspace package.json lint script must run oxlint --deny-warnings and not use echo stubs.
  for (const workspace of input.workspacePackages) {
    const lintScript = workspace.scripts?.lint;
    if (!lintScript) {
      findings.push({
        source: 'workspace',
        message: `${workspace.path} is missing a "lint" script`,
      });
      continue;
    }
    if (/\becho\b/.test(lintScript)) {
      findings.push({
        source: 'workspace',
        message: `${workspace.path} lint script "${lintScript}" must not use an echo stub`,
      });
    }
    if (!/\boxlint\b/.test(lintScript) || !lintScript.includes('--deny-warnings')) {
      findings.push({
        source: 'workspace',
        message: `${workspace.path} lint script "${lintScript}" must run "oxlint --deny-warnings"`,
      });
    }
  }

  // 7. Every check:* script in root package.json must map to a registered gate in VERIFY_GATES.
  const gateCommandStrings = input.gates.map((gate) => gate.command.join(' '));
  for (const [scriptName, scriptCmd] of Object.entries(rootScripts)) {
    if (!scriptName.startsWith('check:')) continue;
    const expectedAlias = `bun run ${scriptName}`;
    const trimmedCmd = scriptCmd.trim();
    const mapped = gateCommandStrings.some(
      (gateCmd) => gateCmd.includes(expectedAlias) || gateCmd === trimmedCmd,
    );
    if (!mapped) {
      findings.push({
        source: 'manifest',
        message: `root package.json script "${scriptName}" is not registered in scripts/verify.ts VERIFY_GATES`,
      });
    }
  }

  // 8. Every *.test.* file under scripts/audit/ must be covered by VERIFY_GATES and root test:unit.
  const testUnitExpanded = rootScripts['test:unit']
    ? expandRootScriptCommands(rootScripts['test:unit'], rootScripts)
    : [];
  const gateExpandedCommands = input.gates.flatMap((gate) =>
    expandRootScriptCommands(gate.command.join(' '), rootScripts),
  );

  for (const testFile of input.auditTestFiles) {
    if (!commandCoversAuditTestFile(gateExpandedCommands, testFile)) {
      findings.push({
        source: 'audit-tests',
        message: `${testFile} is not covered by any gate in scripts/verify.ts VERIFY_GATES`,
      });
    }
    if (!commandCoversAuditTestFile(testUnitExpanded, testFile)) {
      findings.push({
        source: 'audit-tests',
        message: `${testFile} is not covered by root package.json "test:unit"`,
      });
    }
  }

  return findings;
}

if (import.meta.main) {
  const ciContent = readFileSync(CI_PATH, 'utf8');
  const gradeContent = readFileSync(GRADE_PATH, 'utf8');
  const rootPackage = JSON.parse(readFileSync(ROOT_PACKAGE_PATH, 'utf8')) as RootPackageManifest;
  const workspacePackages = loadWorkspacePackages(rootPackage);
  const auditTestFiles = discoverAuditTestFiles(AUDIT_DIR);

  const baseInput = {
    gates: VERIFY_GATES,
    ciContent,
    gradeContent,
    rootPackage,
    workspacePackages,
    auditTestFiles,
  };

  // Self-check negative controls: drifting any source must fail.
  const negativeControls: Array<{ name: string; findings: ParityFinding[] }> = [
    {
      name: 'missing-from-ci',
      findings: checkVerifyParity({
        ...baseInput,
        ciContent: ciContent.replace('bun run check:font-licences', ''),
      }),
    },
    {
      name: 'missing-from-grade',
      findings: checkVerifyParity({
        ...baseInput,
        gradeContent: gradeContent.replace('bun run check:font-licences', ''),
      }),
    },
    {
      name: 'missing-from-manifest',
      findings: checkVerifyParity({
        ...baseInput,
        gates: VERIFY_GATES.filter((g) => g.id !== 'font-licences'),
      }),
    },
    {
      name: 'lint-staged-without-deny-warnings',
      findings: checkVerifyParity({
        ...baseInput,
        rootPackage: {
          ...rootPackage,
          'lint-staged': {
            ...rootPackage['lint-staged'],
            '*.{ts,tsx,js,jsx,mjs,cjs}': ['oxlint', 'prettier --check'],
          },
        },
      }),
    },
    {
      name: 'workspace-lint-echo-stub',
      findings: checkVerifyParity({
        ...baseInput,
        workspacePackages: workspacePackages.map((ws) =>
          ws.path === 'packages/types/package.json'
            ? { ...ws, scripts: { ...ws.scripts, lint: "echo 'types lint ok'" } }
            : ws,
        ),
      }),
    },
    {
      name: 'unmanifested-check-script',
      findings: checkVerifyParity({
        ...baseInput,
        rootPackage: {
          ...rootPackage,
          scripts: {
            ...rootPackage.scripts,
            'check:unmanifested-control': 'bun scripts/audit/nonexistent.ts',
          },
        },
      }),
    },
    {
      name: 'unwired-audit-test-file',
      findings: checkVerifyParity({
        ...baseInput,
        auditTestFiles: [...auditTestFiles, 'scripts/audit/unwired-control.test.mjs'],
      }),
    },
  ];

  const brokenControls = negativeControls.filter((c) => c.findings.length === 0);
  if (brokenControls.length > 0) {
    console.error(
      `verify parity: negative control(s) failed (${brokenControls.map((c) => c.name).join(', ')}); the parity guard is broken`,
    );
    process.exit(1);
  }

  const findings = checkVerifyParity(baseInput);
  if (findings.length > 0) {
    console.error(`verify parity: ${findings.length} drift finding(s)`);
    for (const finding of findings) {
      console.error(`  [${finding.source}] ${finding.message}`);
    }
    process.exit(1);
  }

  const optInCount = VERIFY_GATES.filter((g) => g.gradeOptIn).length;
  console.log(
    `verify parity: OK - ${VERIFY_GATES.length} manifest gate(s), ${workspacePackages.length} workspace(s), ${auditTestFiles.length} audit test file(s) aligned with CI, scripts/grade.sh, and package.json (${optInCount} opt-in)`,
  );
}

#!/usr/bin/env bun
/**
 * Shared workspace verification manifest and CLI runner.
 *
 * Every verification gate across local runs, scripts/grade.sh, and
 * .github/workflows/ci.yml is registered once in VERIFY_GATES.
 *
 * Usage:
 *   bun run verify --help
 *   bun run verify --list
 *   bun run verify --fast
 *   bun run verify --ci
 *   bun run verify --all
 *   bun run verify --only audits,api-typecheck
 *   bun run verify --ci --skip flutter
 *   bun run verify --ci --exclude flutter-test,e2e
 *   bun run verify --ci --continue-on-error
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export type VerifyMode = 'fast' | 'ci' | 'all';

export type GateGroup = 'typecheck' | 'lint' | 'audits' | 'build' | 'test' | 'flutter' | 'e2e';

export interface VerifyGate {
  readonly id: string;
  readonly label: string;
  readonly group: GateGroup;
  readonly modes: readonly VerifyMode[];
  readonly command: readonly string[];
  readonly cwd?: string;
  /** Exit receipt key emitted by scripts/grade.sh (omitted for opt-in gates). */
  readonly gradeKey?: string;
  /** Explicitly opt-in for local runs and omitted from scripts/grade.sh. */
  readonly gradeOptIn?: boolean;
  /** Command snippets that satisfy this gate in .github/workflows/ci.yml. */
  readonly ciPatterns: readonly string[];
  /** Command snippets that satisfy this gate in scripts/grade.sh. */
  readonly gradePatterns: readonly string[];
}

export const VERIFY_GATES: readonly VerifyGate[] = [
  {
    id: 'types-typecheck',
    label: 'Shared types typecheck',
    group: 'typecheck',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', '--cwd', 'packages/types', 'typecheck'],
    gradeKey: 'TYPES_TYPECHECK',
    ciPatterns: ['bun run typecheck', 'bun run --cwd packages/types typecheck'],
    gradePatterns: ['bun run --cwd packages/types typecheck'],
  },
  {
    id: 'api-typecheck',
    label: 'API typecheck',
    group: 'typecheck',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', '--cwd', 'apps/api', 'typecheck'],
    gradeKey: 'API_TYPECHECK',
    ciPatterns: ['bun run typecheck', 'bun run --cwd apps/api typecheck'],
    gradePatterns: ['bun run --cwd apps/api typecheck'],
  },
  {
    id: 'web-typecheck',
    label: 'Web typecheck',
    group: 'typecheck',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', '--cwd', 'apps/web', 'typecheck'],
    gradeKey: 'WEB_TYPECHECK',
    ciPatterns: ['bun run typecheck', 'bun run --cwd apps/web typecheck'],
    gradePatterns: ['bun run --cwd apps/web typecheck'],
  },
  {
    id: 'lint',
    label: 'Workspace lint (oxlint)',
    group: 'lint',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', 'lint'],
    gradeKey: 'LINT',
    ciPatterns: ['bun run lint'],
    gradePatterns: ['bun run lint'],
  },
  {
    id: 'format',
    label: 'Workspace formatting (prettier)',
    group: 'lint',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', 'format:check'],
    gradeKey: 'FORMAT',
    ciPatterns: ['bun run format:check'],
    gradePatterns: ['bun run format:check'],
  },
  {
    id: 'check-type-scale',
    label: 'Admin type scale audit',
    group: 'audits',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', 'check:type-scale'],
    gradeKey: 'TYPE_SCALE',
    ciPatterns: ['bun run check:type-scale'],
    gradePatterns: ['bun run check:type-scale'],
  },
  {
    id: 'check-copy',
    label: 'Product copy audit',
    group: 'audits',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', 'check:copy'],
    gradeKey: 'PRODUCT_COPY',
    ciPatterns: ['bun run check:copy'],
    gradePatterns: ['bun run check:copy'],
  },
  {
    id: 'check-archive-actions',
    label: 'Archive actions audit',
    group: 'audits',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', 'check:archive-actions'],
    gradeKey: 'ARCHIVE_ACTIONS',
    ciPatterns: ['bun run check:archive-actions'],
    gradePatterns: ['bun run check:archive-actions'],
  },
  {
    id: 'check-theme-tokens',
    label: 'Theme tokens audit',
    group: 'audits',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', 'check:theme-tokens'],
    gradeKey: 'THEME_TOKENS',
    ciPatterns: ['bun run check:theme-tokens'],
    gradePatterns: ['bun run check:theme-tokens'],
  },
  {
    id: 'check-regex-escape',
    label: 'API search regex escape audit',
    group: 'audits',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', 'check:regex-escape'],
    gradeKey: 'REGEX_ESCAPE',
    ciPatterns: ['bun run check:regex-escape'],
    gradePatterns: ['bun run check:regex-escape'],
  },
  {
    id: 'check-contracts',
    label: 'Module contracts audit',
    group: 'audits',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', 'check:contracts'],
    gradeKey: 'CONTRACTS',
    ciPatterns: ['bun run check:contracts'],
    gradePatterns: ['bun run check:contracts'],
  },
  {
    id: 'check-lifecycle',
    label: 'Lifecycle parity audit',
    group: 'audits',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', 'check:lifecycle'],
    gradeKey: 'LIFECYCLE',
    ciPatterns: ['bun run check:lifecycle'],
    gradePatterns: ['bun run check:lifecycle'],
  },
  {
    id: 'font-licences',
    label: 'Font licence pins audit',
    group: 'audits',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'scripts/audit/check-font-licences.mjs'],
    gradeKey: 'FONT_LICENCES',
    ciPatterns: ['bun scripts/audit/check-font-licences.mjs'],
    gradePatterns: ['bun scripts/audit/check-font-licences.mjs'],
  },
  {
    id: 'verify-parity',
    label: 'Verification pipeline parity audit',
    group: 'audits',
    modes: ['fast', 'ci', 'all'],
    command: ['bun', 'run', 'check:verify-parity'],
    gradeKey: 'VERIFY_PARITY',
    ciPatterns: ['bun run check:verify-parity', 'bun scripts/audit/check-verify-parity.ts'],
    gradePatterns: ['bun run check:verify-parity', 'bun scripts/audit/check-verify-parity.ts'],
  },
  {
    id: 'api-build',
    label: 'API build (@pg/api)',
    group: 'build',
    modes: ['ci', 'all'],
    command: ['bun', 'run', '--cwd', 'apps/api', 'build'],
    gradeKey: 'API_BUILD',
    ciPatterns: ["bun run --filter '@pg/api' build", 'bun run --cwd apps/api build'],
    gradePatterns: ['bun run --cwd apps/api build', "bun run --filter '@pg/api' build"],
  },
  {
    id: 'web-build',
    label: 'Web build (@pg/web)',
    group: 'build',
    modes: ['ci', 'all'],
    command: ['bun', 'run', '--cwd', 'apps/web', 'build'],
    gradeKey: 'WEB_BUILD',
    ciPatterns: ["bun run --filter '@pg/web' build", 'bun run --cwd apps/web build'],
    gradePatterns: ['bun run --cwd apps/web build', "bun run --filter '@pg/web' build"],
  },
  {
    id: 'api-test',
    label: 'API unit tests (@pg/api)',
    group: 'test',
    modes: ['ci', 'all'],
    command: ['bun', 'run', '--cwd', 'apps/api', 'test'],
    gradeKey: 'API_TEST',
    ciPatterns: ["bun --filter '@pg/api' test", 'bun run --cwd apps/api test'],
    gradePatterns: ['bun run --cwd apps/api test', "bun --filter '@pg/api' test"],
  },
  {
    id: 'web-test',
    label: 'Web unit tests (@pg/web)',
    group: 'test',
    modes: ['ci', 'all'],
    command: ['bun', 'run', '--cwd', 'apps/web', 'test:unit'],
    gradeKey: 'WEB_TEST',
    ciPatterns: ["bun --filter '@pg/web' test:unit", 'bun run --cwd apps/web test:unit'],
    gradePatterns: ['bun run --cwd apps/web test:unit', "bun --filter '@pg/web' test:unit"],
  },
  {
    id: 'flutter-pub',
    label: 'Flutter pub get',
    group: 'flutter',
    modes: ['ci', 'all'],
    command: ['flutter', 'pub', 'get'],
    cwd: 'mobile',
    gradeKey: 'FLUTTER_PUB',
    ciPatterns: ['bun run mobile:setup', 'flutter pub get'],
    gradePatterns: ['flutter pub get'],
  },
  {
    id: 'flutter-analyze',
    label: 'Flutter analyze',
    group: 'flutter',
    modes: ['ci', 'all'],
    command: ['flutter', 'analyze'],
    cwd: 'mobile',
    gradeKey: 'FLUTTER_ANALYZE',
    ciPatterns: ['flutter analyze'],
    gradePatterns: ['flutter analyze'],
  },
  {
    id: 'flutter-test',
    label: 'Flutter test',
    group: 'flutter',
    modes: ['ci', 'all'],
    command: ['flutter', 'test'],
    cwd: 'mobile',
    gradeKey: 'FLUTTER_TEST',
    ciPatterns: ['flutter test'],
    gradePatterns: ['flutter test'],
  },
  {
    id: 'e2e',
    label: 'Web Playwright E2E (opt-in)',
    group: 'e2e',
    modes: ['all'],
    command: ['bun', 'run', 'test:e2e'],
    gradeOptIn: true,
    ciPatterns: ['bun run test:e2e'],
    gradePatterns: [],
  },
];

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const ALL_GROUPS: readonly GateGroup[] = [
  'typecheck',
  'lint',
  'audits',
  'build',
  'test',
  'flutter',
  'e2e',
];

export interface ParsedArgs {
  help: boolean;
  list: boolean;
  mode: VerifyMode;
  only: string[];
  skip: string[];
  continueOnError: boolean;
}

export interface GateResult {
  gate: VerifyGate;
  status: 'PASS' | 'FAIL' | 'SKIP';
  exitCode: number | null;
  durationMs: number;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatCommand(gate: VerifyGate): string {
  const cmd = gate.command.join(' ');
  return gate.cwd ? `(cd ${gate.cwd} && ${cmd})` : cmd;
}

function printHelp(): void {
  const lines = [
    'Usage: bun run verify [options]',
    '',
    'Modes:',
    '  --fast                Run fast static gates (typecheck, lint, format, audits)',
    '  --ci                  Run every non-E2E CI gate (default)',
    '  --all                 Run all gates including opt-in Playwright E2E',
    '  --only <gates>        Comma-separated gate IDs or group names to run',
    '',
    'Options:',
    '  --skip <gates>        Comma-separated gate IDs or group names to skip',
    '  --exclude <gates>     Alias for --skip',
    '  --continue-on-error   Run all selected gates even if one fails',
    '  --list                List all registered gates and exit',
    '  -h, --help            Show this help message and exit',
    '',
    `Groups: ${ALL_GROUPS.join(', ')}`,
    '',
    'Gates:',
  ];

  const maxId = Math.max(...VERIFY_GATES.map((g) => g.id.length));
  for (const gate of VERIFY_GATES) {
    const modes = gate.modes.join(',');
    lines.push(`  ${gate.id.padEnd(maxId + 2)} [${gate.group}] (${modes})  ${gate.label}`);
  }

  console.log(lines.join('\n'));
}

function printList(): void {
  const idW = Math.max('Gate'.length, ...VERIFY_GATES.map((g) => g.id.length));
  const groupW = Math.max('Group'.length, ...VERIFY_GATES.map((g) => g.group.length));
  const modesW = Math.max('Modes'.length, ...VERIFY_GATES.map((g) => g.modes.join(',').length));

  const header = `${'Gate'.padEnd(idW)}  ${'Group'.padEnd(groupW)}  ${'Modes'.padEnd(modesW)}  Command`;
  console.log(header);
  console.log('-'.repeat(header.length + 12));
  for (const gate of VERIFY_GATES) {
    console.log(
      `${gate.id.padEnd(idW)}  ${gate.group.padEnd(groupW)}  ${gate.modes.join(',').padEnd(modesW)}  ${formatCommand(gate)}`,
    );
  }
}

function parseCommaList(flag: string, value: string | undefined, isEqualsForm: boolean): string[] {
  if (!isEqualsForm && (!value || value.startsWith('--'))) {
    throw new Error(`${flag} requires a comma-separated list of gate IDs or group names`);
  }
  const items = (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (items.length === 0) {
    throw new Error(
      `${isEqualsForm ? `${flag}=` : flag} requires at least one gate ID or group name`,
    );
  }
  return items;
}

export function parseArgs(argv: readonly string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    help: false,
    list: false,
    mode: 'ci',
    only: [],
    skip: [],
    continueOnError: false,
  };
  let explicitMode: VerifyMode | null = null;

  const setMode = (nextMode: VerifyMode): void => {
    if (explicitMode !== null && explicitMode !== nextMode) {
      throw new Error(
        `Conflicting mode flags: --${explicitMode} cannot be combined with --${nextMode}`,
      );
    }
    explicitMode = nextMode;
    parsed.mode = nextMode;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      parsed.help = true;
    } else if (arg === '--list') {
      parsed.list = true;
    } else if (arg === '--fast') {
      setMode('fast');
    } else if (arg === '--ci') {
      setMode('ci');
    } else if (arg === '--all') {
      setMode('all');
    } else if (arg === '--continue-on-error') {
      parsed.continueOnError = true;
    } else if (arg === '--only') {
      parsed.only.push(...parseCommaList('--only', argv[i + 1], false));
      i += 1;
    } else if (arg?.startsWith('--only=')) {
      parsed.only.push(...parseCommaList('--only', arg.slice('--only='.length), true));
    } else if (arg === '--skip' || arg === '--exclude') {
      parsed.skip.push(...parseCommaList(arg, argv[i + 1], false));
      i += 1;
    } else if (arg?.startsWith('--skip=')) {
      parsed.skip.push(...parseCommaList('--skip', arg.slice('--skip='.length), true));
    } else if (arg?.startsWith('--exclude=')) {
      parsed.skip.push(...parseCommaList('--exclude', arg.slice('--exclude='.length), true));
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  if (explicitMode !== null && parsed.only.length > 0) {
    throw new Error(`--only cannot be combined with --${explicitMode}`);
  }

  return parsed;
}

function resolveGateTokens(
  tokens: readonly string[],
  gateIds: ReadonlySet<string>,
  groupSet: ReadonlySet<string>,
): Set<string> {
  const matchedIds = new Set<string>();
  for (const token of tokens) {
    if (gateIds.has(token)) {
      matchedIds.add(token);
    } else if (groupSet.has(token)) {
      for (const gate of VERIFY_GATES) {
        if (gate.group === token) matchedIds.add(gate.id);
      }
    } else {
      throw new Error(
        `Unknown gate or group "${token}". Run "bun run verify --list" to see valid names.`,
      );
    }
  }
  return matchedIds;
}

export function selectGates(parsed: ParsedArgs): VerifyGate[] {
  const gateIds = new Set(VERIFY_GATES.map((gate) => gate.id));
  const groupSet = new Set<string>(ALL_GROUPS);

  let selected: VerifyGate[];
  if (parsed.only.length === 0) {
    selected = VERIFY_GATES.filter((gate) => gate.modes.includes(parsed.mode));
  } else {
    const selectedIds = resolveGateTokens(parsed.only, gateIds, groupSet);
    selected = VERIFY_GATES.filter((gate) => selectedIds.has(gate.id));
  }

  if (parsed.skip.length > 0) {
    const skippedIds = resolveGateTokens(parsed.skip, gateIds, groupSet);
    selected = selected.filter((gate) => !skippedIds.has(gate.id));
  }

  if (selected.length === 0) {
    throw new Error('No gates remain after applying --skip/--exclude filters.');
  }

  return selected;
}

function printSummary(results: readonly GateResult[], totalMs: number): void {
  const idW = Math.max('Gate'.length, ...results.map((r) => r.gate.id.length));
  const groupW = Math.max('Group'.length, ...results.map((r) => r.gate.group.length));
  const statusW = 6;
  const exitW = 4;
  const durW = 8;

  const line = `${'-'.repeat(idW + 2)}+${'-'.repeat(groupW + 2)}+${'-'.repeat(statusW + 2)}+${'-'.repeat(exitW + 2)}+${'-'.repeat(durW + 2)}`;

  console.log('\nVerification summary');
  console.log(line);
  console.log(
    ` ${'Gate'.padEnd(idW)} | ${'Group'.padEnd(groupW)} | ${'Status'.padEnd(statusW)} | ${'Exit'.padStart(exitW)} | ${'Duration'.padStart(durW)} `,
  );
  console.log(line);

  for (const result of results) {
    const exitText = result.exitCode === null ? '-' : String(result.exitCode);
    const durText = result.status === 'SKIP' ? '-' : formatDuration(result.durationMs);
    console.log(
      ` ${result.gate.id.padEnd(idW)} | ${result.gate.group.padEnd(groupW)} | ${result.status.padEnd(statusW)} | ${exitText.padStart(exitW)} | ${durText.padStart(durW)} `,
    );
  }
  console.log(line);

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  const skipped = results.filter((r) => r.status === 'SKIP').length;
  console.log(
    `Total: ${results.length} gate(s) — ${passed} passed, ${failed} failed, ${skipped} skipped (${formatDuration(totalMs)})`,
  );
}

function isEnoentError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    if ((error as { code?: unknown }).code === 'ENOENT') {
      return true;
    }
  }
  if (error instanceof Error) {
    return /\bENOENT\b|Executable not found/i.test(error.message);
  }
  return false;
}

export async function runGate(gate: VerifyGate): Promise<GateResult> {
  const cwd = gate.cwd ? resolve(REPO_ROOT, gate.cwd) : REPO_ROOT;
  const startedAt = Date.now();
  try {
    const proc = Bun.spawn([...gate.command], {
      cwd,
      stdout: 'inherit',
      stderr: 'inherit',
      stdin: 'inherit',
    });
    const exitCode = await proc.exited;
    const durationMs = Date.now() - startedAt;
    return {
      gate,
      status: exitCode === 0 ? 'PASS' : 'FAIL',
      exitCode,
      durationMs,
    };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    if (isEnoentError(error)) {
      const executable = gate.command[0] ?? '<unknown>';
      console.error(
        `verify: executable "${executable}" not found while running "${gate.id}". Install it or skip with --skip ${gate.id} (or --skip ${gate.group}).`,
      );
      return {
        gate,
        status: 'FAIL',
        exitCode: 127,
        durationMs,
      };
    }

    const message = error instanceof Error ? error.message : String(error);
    console.error(`verify: failed to run "${gate.id}": ${message}`);
    return {
      gate,
      status: 'FAIL',
      exitCode: 1,
      durationMs,
    };
  }
}

async function main(): Promise<void> {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`verify: ${error instanceof Error ? error.message : String(error)}`);
    console.error('Run "bun run verify --help" for usage.');
    process.exit(2);
  }

  if (parsed.help) {
    printHelp();
    process.exit(0);
  }

  if (parsed.list) {
    printList();
    process.exit(0);
  }

  let selected: VerifyGate[];
  try {
    selected = selectGates(parsed);
  } catch (error) {
    console.error(`verify: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(2);
  }

  const runStart = Date.now();
  const results: GateResult[] = [];
  let firstFailureCode = 0;

  for (let i = 0; i < selected.length; i += 1) {
    const gate = selected[i];
    if (!gate) continue;

    if (firstFailureCode !== 0 && !parsed.continueOnError) {
      results.push({ gate, status: 'SKIP', exitCode: null, durationMs: 0 });
      continue;
    }

    console.log(`\n==> [${i + 1}/${selected.length}] ${gate.id}: ${formatCommand(gate)}`);
    const result = await runGate(gate);
    results.push(result);

    if (result.exitCode !== 0 && firstFailureCode === 0) {
      firstFailureCode = result.exitCode ?? 1;
    }
  }

  printSummary(results, Date.now() - runStart);
  process.exit(firstFailureCode);
}

if (import.meta.main) {
  await main();
}

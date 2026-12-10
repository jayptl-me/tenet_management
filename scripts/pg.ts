#!/usr/bin/env bun
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

export type RuntimeTool = 'flutter' | 'dart' | 'python3';

export interface CommandStep {
  cmd: string[];
  cwd?: string;
  requires?: RuntimeTool;
}

export interface ExecutionPlan {
  mode: 'sequential' | 'parallel';
  steps: CommandStep[];
}

export interface FlagSpec {
  name: string;
  short?: string;
  type: 'boolean' | 'string';
  description: string;
  defaultValue?: string;
  valueLabel?: string;
}

export interface SubcommandSpec {
  name: string;
  description: string;
}

export interface CommandGroupSpec {
  name: string;
  summary: string;
  usage: string;
  subcommands?: readonly SubcommandSpec[];
  flags?: readonly FlagSpec[];
  examples?: readonly string[];
  resolve: (
    positionals: readonly string[],
    flags: Record<string, string | boolean | undefined>,
  ) => ExecutionPlan;
}

export class CliUsageError extends Error {
  readonly groupName?: string;

  constructor(message: string, groupName?: string) {
    super(message);
    this.name = 'CliUsageError';
    this.groupName = groupName;
  }
}

export const REPO_ROOT = resolve(import.meta.dir, '..');

export const MOBILE_DEFAULT_API_URLS = {
  web: 'http://localhost:8000/api/v1',
  ios: 'http://localhost:8000/api/v1',
  android: 'http://10.0.2.2:8000/api/v1',
  apk: 'http://10.0.2.2:8000/api/v1',
  appbundle: 'http://10.0.2.2:8000/api/v1',
} as const;

const MOBILE_RUN_DEVICES: Record<'web' | 'ios' | 'android', string> = {
  web: 'chrome',
  ios: 'ios',
  android: 'android',
};

const AUDIT_SYNC_SCRIPTS = [
  'scripts/audit/normalize-gap-sections.py',
  'scripts/audit/build-live-gap-tables.py',
  'scripts/audit/lint-gap-sections.py',
  'scripts/audit/reconcile-open-gaps.py',
] as const;

const AUDIT_SINGLE_SCRIPTS: Record<string, string> = {
  normalize: 'scripts/audit/normalize-gap-sections.py',
  build: 'scripts/audit/build-live-gap-tables.py',
  lint: 'scripts/audit/lint-gap-sections.py',
  reconcile: 'scripts/audit/reconcile-open-gaps.py',
  spotcheck: 'scripts/audit/spotcheck-field-matrix.py',
};

const RUNTIME_INSTALL_HINTS: Record<RuntimeTool, string> = {
  flutter:
    'Install the Flutter SDK (https://docs.flutter.dev/get-started/install) and ensure "flutter" is on your PATH.',
  dart: 'Install the Flutter/Dart SDK (https://docs.flutter.dev/get-started/install) and ensure "dart" is on your PATH.',
  python3:
    'Install Python 3 (https://www.python.org/downloads/) and ensure "python3" is on your PATH.',
};

const GLOBAL_FLAGS: readonly FlagSpec[] = [
  {
    name: 'help',
    short: 'h',
    type: 'boolean',
    description: 'Show help for the CLI or a specific command group',
  },
  {
    name: 'dry-run',
    type: 'boolean',
    description: 'Print resolved commands and working directories without executing them',
  },
];

function ensureNoExtraPositionals(
  positionals: readonly string[],
  max: number,
  groupName: string,
): void {
  if (positionals.length > max) {
    const unexpected = positionals.slice(max).join(' ');
    throw new CliUsageError(`Unexpected argument(s) for "${groupName}": ${unexpected}`, groupName);
  }
}

export const COMMAND_REGISTRY: readonly CommandGroupSpec[] = [
  {
    name: 'dev',
    summary: 'Start development servers (API + admin web by default)',
    usage: 'bun run pg dev [all|api|web]',
    subcommands: [
      { name: 'all', description: 'Start API and admin web dev servers concurrently (default)' },
      { name: 'api', description: 'Start API dev server only (apps/api)' },
      { name: 'web', description: 'Start admin web dev server only (apps/web)' },
    ],
    examples: ['bun run pg dev', 'bun run pg dev api', 'bun run pg dev web'],
    resolve(positionals) {
      ensureNoExtraPositionals(positionals, 1, 'dev');
      const target = positionals[0] ?? 'all';
      if (target === 'all') {
        return {
          mode: 'parallel',
          steps: [
            { cmd: ['bun', 'run', '--cwd', 'apps/api', 'dev'] },
            { cmd: ['bun', 'run', '--cwd', 'apps/web', 'dev'] },
          ],
        };
      }
      if (target === 'api') {
        return {
          mode: 'sequential',
          steps: [{ cmd: ['bun', 'run', '--cwd', 'apps/api', 'dev'] }],
        };
      }
      if (target === 'web') {
        return {
          mode: 'sequential',
          steps: [{ cmd: ['bun', 'run', '--cwd', 'apps/web', 'dev'] }],
        };
      }
      throw new CliUsageError(`Unknown dev target "${target}". Expected: all, api, web.`, 'dev');
    },
  },
  {
    name: 'build',
    summary: 'Build workspace packages and applications',
    usage: 'bun run pg build [all|api|web]',
    subcommands: [
      { name: 'all', description: 'Build all workspaces (default)' },
      { name: 'api', description: 'Build API workspace (@pg/api)' },
      { name: 'web', description: 'Build admin web workspace (@pg/web)' },
    ],
    examples: ['bun run pg build', 'bun run pg build api', 'bun run pg build web'],
    resolve(positionals) {
      ensureNoExtraPositionals(positionals, 1, 'build');
      const target = positionals[0] ?? 'all';
      if (target === 'all') {
        return {
          mode: 'sequential',
          steps: [{ cmd: ['bun', '--filter', '*', 'build'] }],
        };
      }
      if (target === 'api') {
        return {
          mode: 'sequential',
          steps: [{ cmd: ['bun', '--filter', '@pg/api', 'build'] }],
        };
      }
      if (target === 'web') {
        return {
          mode: 'sequential',
          steps: [{ cmd: ['bun', '--filter', '@pg/web', 'build'] }],
        };
      }
      throw new CliUsageError(
        `Unknown build target "${target}". Expected: all, api, web.`,
        'build',
      );
    },
  },
  {
    name: 'start',
    summary: 'Start built production server for API or admin web',
    usage: 'bun run pg start <api|web>',
    subcommands: [
      { name: 'api', description: 'Run built API server (@pg/api start)' },
      { name: 'web', description: 'Run built admin web server (@pg/web start)' },
    ],
    examples: ['bun run pg start api', 'bun run pg start web'],
    resolve(positionals) {
      ensureNoExtraPositionals(positionals, 1, 'start');
      const target = positionals[0];
      if (!target) {
        throw new CliUsageError('Missing start target. Expected: api or web.', 'start');
      }
      if (target === 'api') {
        return {
          mode: 'sequential',
          steps: [{ cmd: ['bun', '--filter', '@pg/api', 'start'] }],
        };
      }
      if (target === 'web') {
        return {
          mode: 'sequential',
          steps: [{ cmd: ['bun', '--filter', '@pg/web', 'start'] }],
        };
      }
      throw new CliUsageError(`Unknown start target "${target}". Expected: api, web.`, 'start');
    },
  },
  {
    name: 'lint',
    summary: 'Run oxlint across the repository',
    usage: 'bun run pg lint',
    examples: ['bun run pg lint'],
    resolve(positionals) {
      ensureNoExtraPositionals(positionals, 0, 'lint');
      return {
        mode: 'sequential',
        steps: [{ cmd: ['bun', 'run', 'oxlint'] }],
      };
    },
  },
  {
    name: 'typecheck',
    summary: 'Run TypeScript typecheck across all workspaces',
    usage: 'bun run pg typecheck',
    examples: ['bun run pg typecheck'],
    resolve(positionals) {
      ensureNoExtraPositionals(positionals, 0, 'typecheck');
      return {
        mode: 'sequential',
        steps: [{ cmd: ['bun', '--filter', '*', 'typecheck'] }],
      };
    },
  },
  {
    name: 'format',
    summary: 'Format repository files with Prettier (or verify with --check)',
    usage: 'bun run pg format [--check]',
    subcommands: [{ name: 'check', description: 'Alias for --check (verify formatting only)' }],
    flags: [
      {
        name: 'check',
        type: 'boolean',
        description: 'Check formatting without modifying files',
      },
    ],
    examples: ['bun run pg format', 'bun run pg format --check'],
    resolve(positionals, flags) {
      ensureNoExtraPositionals(positionals, 1, 'format');
      const sub = positionals[0];
      if (sub !== undefined && sub !== 'check') {
        throw new CliUsageError(
          `Unknown format argument "${sub}". Use "format" or "format --check".`,
          'format',
        );
      }
      const checkOnly = Boolean(flags['check']) || sub === 'check';
      return {
        mode: 'sequential',
        steps: [{ cmd: ['bun', 'run', 'prettier', checkOnly ? '--check' : '--write', '.'] }],
      };
    },
  },
  {
    name: 'test',
    summary: 'Run API, web unit, E2E, watch, or full test suites',
    usage: 'bun run pg test [unit|api|web|e2e|watch|all]',
    subcommands: [
      { name: 'unit', description: 'Run API and admin web unit tests (default)' },
      { name: 'api', description: 'Run API Vitest suite (@pg/api test)' },
      { name: 'web', description: 'Run admin web unit tests (@pg/web test:unit)' },
      { name: 'e2e', description: 'Run Playwright E2E suite (@pg/web test:e2e)' },
      { name: 'watch', description: 'Run API Vitest in watch mode (@pg/api test:watch)' },
      { name: 'all', description: 'Run API tests, web unit tests, and E2E tests in sequence' },
    ],
    examples: [
      'bun run pg test',
      'bun run pg test api',
      'bun run pg test watch',
      'bun run pg test all',
    ],
    resolve(positionals) {
      ensureNoExtraPositionals(positionals, 1, 'test');
      const target = positionals[0] ?? 'unit';
      switch (target) {
        case 'api':
          return {
            mode: 'sequential',
            steps: [{ cmd: ['bun', '--filter', '@pg/api', 'test'] }],
          };
        case 'web':
          return {
            mode: 'sequential',
            steps: [{ cmd: ['bun', '--filter', '@pg/web', 'test:unit'] }],
          };
        case 'unit':
          return {
            mode: 'sequential',
            steps: [
              { cmd: ['bun', '--filter', '@pg/api', 'test'] },
              { cmd: ['bun', '--filter', '@pg/web', 'test:unit'] },
            ],
          };
        case 'e2e':
          return {
            mode: 'sequential',
            steps: [{ cmd: ['bun', '--filter', '@pg/web', 'test:e2e'] }],
          };
        case 'watch':
          return {
            mode: 'sequential',
            steps: [{ cmd: ['bun', '--filter', '@pg/api', 'test:watch'] }],
          };
        case 'all':
          return {
            mode: 'sequential',
            steps: [
              { cmd: ['bun', '--filter', '@pg/api', 'test'] },
              { cmd: ['bun', '--filter', '@pg/web', 'test:unit'] },
              { cmd: ['bun', '--filter', '@pg/web', 'test:e2e'] },
            ],
          };
        default:
          throw new CliUsageError(
            `Unknown test target "${target}". Expected: unit, api, web, e2e, watch, all.`,
            'test',
          );
      }
    },
  },
  {
    name: 'seed',
    summary: 'Seed database fixtures, sample data, or dashboard telemetry',
    usage: 'bun run pg seed [--sample] | bun run pg seed dashboard',
    subcommands: [
      { name: 'dashboard', description: 'Seed live-anchored dashboard telemetry fixtures' },
    ],
    flags: [
      {
        name: 'sample',
        type: 'boolean',
        description: 'Pass --with-sample-data to apps/api/src/scripts/seed.ts',
      },
    ],
    examples: ['bun run pg seed', 'bun run pg seed --sample', 'bun run pg seed dashboard'],
    resolve(positionals, flags) {
      ensureNoExtraPositionals(positionals, 1, 'seed');
      const sub = positionals[0];
      const withSample = Boolean(flags['sample']);

      if (sub === 'dashboard') {
        if (withSample) {
          throw new CliUsageError('Cannot combine "seed dashboard" with --sample.', 'seed');
        }
        return {
          mode: 'sequential',
          steps: [{ cmd: ['bun', '--filter', '@pg/api', 'seed:dashboard'] }],
        };
      }

      if (sub !== undefined) {
        throw new CliUsageError(
          `Unknown seed subcommand "${sub}". Expected: dashboard (or omit for base seed).`,
          'seed',
        );
      }

      const cmd = ['bun', 'run', 'src/scripts/seed.ts'];
      if (withSample) {
        cmd.push('--with-sample-data');
      }
      return {
        mode: 'sequential',
        steps: [{ cmd, cwd: 'apps/api' }],
      };
    },
  },
  {
    name: 'seo',
    summary: 'Generate sitemap.xml and robots.txt for admin web',
    usage: 'bun run pg seo',
    examples: ['bun run pg seo'],
    resolve(positionals) {
      ensureNoExtraPositionals(positionals, 0, 'seo');
      return {
        mode: 'sequential',
        steps: [{ cmd: ['bun', 'scripts/generate-seo-files.ts'] }],
      };
    },
  },
  {
    name: 'clean',
    summary: 'Remove build artifacts across all workspaces',
    usage: 'bun run pg clean',
    examples: ['bun run pg clean'],
    resolve(positionals) {
      ensureNoExtraPositionals(positionals, 0, 'clean');
      return {
        mode: 'sequential',
        steps: [{ cmd: ['bun', '--filter', '*', 'clean'] }],
      };
    },
  },
  {
    name: 'mobile',
    summary: 'Run Flutter resident portal setup, codegen, analyze, run, and build workflows',
    usage: 'bun run pg mobile <setup|gen|analyze|run|build> [target] [--api-url <url>]',
    subcommands: [
      { name: 'setup', description: 'Install Flutter packages (flutter pub get)' },
      { name: 'gen', description: 'Run Dart build_runner codegen' },
      { name: 'analyze', description: 'Run Flutter static analysis (flutter analyze)' },
      {
        name: 'run <web|ios|android>',
        description: 'Run Flutter app on target device with API_BASE_URL dart-define',
      },
      {
        name: 'build <web|ios|apk|appbundle>',
        description: 'Build Flutter target with API_BASE_URL dart-define',
      },
    ],
    flags: [
      {
        name: 'api-url',
        type: 'string',
        valueLabel: '<url>',
        description:
          'Override API_BASE_URL dart-define (defaults: http://localhost:8000/api/v1 for web/ios, http://10.0.2.2:8000/api/v1 for android/apk/appbundle)',
      },
    ],
    examples: [
      'bun run pg mobile setup',
      'bun run pg mobile analyze',
      'bun run pg mobile run android',
      'bun run pg mobile run web --api-url https://api.example.com/api/v1',
      'bun run pg mobile build apk',
    ],
    resolve(positionals, flags) {
      const action = positionals[0];
      const apiUrlFlag = typeof flags['api-url'] === 'string' ? flags['api-url'] : undefined;

      if (!action) {
        throw new CliUsageError(
          'Missing mobile subcommand. Expected: setup, gen, analyze, run, build.',
          'mobile',
        );
      }

      if (action === 'setup') {
        ensureNoExtraPositionals(positionals, 1, 'mobile');
        if (apiUrlFlag) {
          throw new CliUsageError(
            '--api-url is only valid for "mobile run" and "mobile build".',
            'mobile',
          );
        }
        return {
          mode: 'sequential',
          steps: [{ cmd: ['flutter', 'pub', 'get'], cwd: 'mobile', requires: 'flutter' }],
        };
      }

      if (action === 'gen') {
        ensureNoExtraPositionals(positionals, 1, 'mobile');
        if (apiUrlFlag) {
          throw new CliUsageError(
            '--api-url is only valid for "mobile run" and "mobile build".',
            'mobile',
          );
        }
        return {
          mode: 'sequential',
          steps: [
            {
              cmd: ['dart', 'run', 'build_runner', 'build', '--delete-conflicting-outputs'],
              cwd: 'mobile',
              requires: 'dart',
            },
          ],
        };
      }

      if (action === 'analyze') {
        ensureNoExtraPositionals(positionals, 1, 'mobile');
        if (apiUrlFlag) {
          throw new CliUsageError(
            '--api-url is only valid for "mobile run" and "mobile build".',
            'mobile',
          );
        }
        return {
          mode: 'sequential',
          steps: [{ cmd: ['flutter', 'analyze'], cwd: 'mobile', requires: 'flutter' }],
        };
      }

      if (action === 'run') {
        ensureNoExtraPositionals(positionals, 2, 'mobile');
        const target = positionals[1];
        if (!target || !(target in MOBILE_RUN_DEVICES)) {
          throw new CliUsageError(
            `Invalid or missing "mobile run" target${target ? ` "${target}"` : ''}. Expected: web, ios, android.`,
            'mobile',
          );
        }
        const typedTarget = target as 'web' | 'ios' | 'android';
        const device = MOBILE_RUN_DEVICES[typedTarget];
        const apiUrl = apiUrlFlag ?? MOBILE_DEFAULT_API_URLS[typedTarget];
        return {
          mode: 'sequential',
          steps: [
            {
              cmd: ['flutter', 'run', '-d', device, `--dart-define=API_BASE_URL=${apiUrl}`],
              cwd: 'mobile',
              requires: 'flutter',
            },
          ],
        };
      }

      if (action === 'build') {
        ensureNoExtraPositionals(positionals, 2, 'mobile');
        const target = positionals[1];
        if (target !== 'web' && target !== 'ios' && target !== 'apk' && target !== 'appbundle') {
          throw new CliUsageError(
            `Invalid or missing "mobile build" target${target ? ` "${target}"` : ''}. Expected: web, ios, apk, appbundle.`,
            'mobile',
          );
        }
        const apiUrl = apiUrlFlag ?? MOBILE_DEFAULT_API_URLS[target];
        return {
          mode: 'sequential',
          steps: [
            {
              cmd: ['flutter', 'build', target, `--dart-define=API_BASE_URL=${apiUrl}`],
              cwd: 'mobile',
              requires: 'flutter',
            },
          ],
        };
      }

      throw new CliUsageError(
        `Unknown mobile subcommand "${action}". Expected: setup, gen, analyze, run, build.`,
        'mobile',
      );
    },
  },
  {
    name: 'audit',
    summary: 'Run Python audit gap scripts or the full 4-step sync pipeline',
    usage: 'bun run pg audit <sync|normalize|build|lint|reconcile|spotcheck> [--out-dir <path>]',
    subcommands: [
      {
        name: 'sync',
        description: 'Run normalize, build, lint, and reconcile in strict sequence',
      },
      { name: 'normalize', description: 'Normalize feature audit gap sections' },
      { name: 'build', description: 'Rebuild LIVE_GAP_INVENTORY.md tables' },
      { name: 'lint', description: 'Lint feature audit gap sections (must be 0 failures)' },
      { name: 'reconcile', description: 'Reconcile open gaps across audit docs' },
      { name: 'spotcheck', description: 'Run 3-module field-matrix spotcheck report' },
    ],
    flags: [
      {
        name: 'out-dir',
        type: 'string',
        valueLabel: '<path>',
        description:
          'Output directory for audit spotcheck report (default: OS temp dir / pg-audit-spotcheck)',
      },
    ],
    examples: [
      'bun run pg audit sync',
      'bun run pg audit lint',
      'bun run pg audit spotcheck --out-dir /tmp/audit-spotcheck',
    ],
    resolve(positionals, flags) {
      ensureNoExtraPositionals(positionals, 1, 'audit');
      const action = positionals[0];
      const outDir = typeof flags['out-dir'] === 'string' ? flags['out-dir'] : undefined;

      if (!action) {
        throw new CliUsageError(
          'Missing audit subcommand. Expected: sync, normalize, build, lint, reconcile, spotcheck.',
          'audit',
        );
      }

      if (outDir && action !== 'spotcheck') {
        throw new CliUsageError('--out-dir is only valid for "audit spotcheck".', 'audit');
      }

      if (action === 'sync') {
        return {
          mode: 'sequential',
          steps: AUDIT_SYNC_SCRIPTS.map((script) => ({
            cmd: ['python3', script],
            requires: 'python3',
          })),
        };
      }

      const scriptPath = AUDIT_SINGLE_SCRIPTS[action];
      if (!scriptPath) {
        throw new CliUsageError(
          `Unknown audit subcommand "${action}". Expected: sync, normalize, build, lint, reconcile, spotcheck.`,
          'audit',
        );
      }

      const cmd = ['python3', scriptPath];
      if (action === 'spotcheck' && outDir) {
        cmd.push('--out-dir', outDir);
      }
      return {
        mode: 'sequential',
        steps: [{ cmd, requires: 'python3' }],
      };
    },
  },
];

const COMMAND_MAP = new Map<string, CommandGroupSpec>(
  COMMAND_REGISTRY.map((spec) => [spec.name, spec]),
);

export function getCommandGroup(name: string): CommandGroupSpec | undefined {
  return COMMAND_MAP.get(name);
}

export function formatRootHelp(): string {
  const lines: string[] = [
    'Tenet PG Management CLI',
    '',
    'Usage:',
    '  bun run pg <command> [subcommand] [options]',
    '',
    'Commands:',
  ];

  const maxNameLen = Math.max(...COMMAND_REGISTRY.map((c) => c.name.length));
  for (const cmd of COMMAND_REGISTRY) {
    lines.push(`  ${cmd.name.padEnd(maxNameLen + 2)}${cmd.summary}`);
  }

  lines.push('', 'Global options:');
  for (const flag of GLOBAL_FLAGS) {
    const label = flag.short ? `-${flag.short}, --${flag.name}` : `    --${flag.name}`;
    lines.push(`  ${label.padEnd(16)}${flag.description}`);
  }

  lines.push(
    '',
    'Run "bun run pg <command> --help" for detailed subcommands, flags, and defaults.',
  );

  return lines.join('\n');
}

export function formatCommandHelp(spec: CommandGroupSpec): string {
  const lines: string[] = [`${spec.name} -- ${spec.summary}`, '', 'Usage:', `  ${spec.usage}`];

  if (spec.subcommands && spec.subcommands.length > 0) {
    lines.push('', 'Subcommands:');
    const maxLen = Math.max(...spec.subcommands.map((s) => s.name.length));
    for (const sub of spec.subcommands) {
      lines.push(`  ${sub.name.padEnd(maxLen + 2)}${sub.description}`);
    }
  }

  const allFlags: readonly FlagSpec[] = [...(spec.flags ?? []), ...GLOBAL_FLAGS];
  lines.push('', 'Options:');
  const formattedFlags = allFlags.map((flag) => {
    const base = flag.short ? `-${flag.short}, --${flag.name}` : `--${flag.name}`;
    const label = flag.valueLabel ? `${base} ${flag.valueLabel}` : base;
    return { label, description: flag.description };
  });
  const maxFlagLen = Math.max(...formattedFlags.map((f) => f.label.length));
  for (const f of formattedFlags) {
    lines.push(`  ${f.label.padEnd(maxFlagLen + 2)}${f.description}`);
  }

  if (spec.examples && spec.examples.length > 0) {
    lines.push('', 'Examples:');
    for (const example of spec.examples) {
      lines.push(`  ${example}`);
    }
  }

  return lines.join('\n');
}

export type ParsedCliAction =
  | { kind: 'help'; text: string }
  | { kind: 'execute'; group: string; dryRun: boolean; plan: ExecutionPlan };

export function parseCliArgs(argv: readonly string[]): ParsedCliAction {
  const args = [...argv];
  let leadingDryRun = false;

  while (args.length > 0 && args[0] === '--dry-run') {
    leadingDryRun = true;
    args.shift();
  }

  const first = args[0];
  if (!first || first === '--help' || first === '-h' || first === 'help') {
    if (first === 'help' && args[1]) {
      const targetSpec = getCommandGroup(args[1]);
      if (!targetSpec) {
        throw new CliUsageError(
          `Unknown command "${args[1]}". Run "bun run pg --help" to list available commands.`,
        );
      }
      return { kind: 'help', text: formatCommandHelp(targetSpec) };
    }
    return { kind: 'help', text: formatRootHelp() };
  }

  if (first.startsWith('-')) {
    throw new CliUsageError(`Unknown option "${first}". Run "bun run pg --help" for usage.`);
  }

  const spec = getCommandGroup(first);
  if (!spec) {
    throw new CliUsageError(
      `Unknown command "${first}". Run "bun run pg --help" to list available commands.`,
    );
  }

  const options: Record<string, { type: 'boolean' | 'string'; short?: string }> = {
    help: { type: 'boolean', short: 'h' },
    'dry-run': { type: 'boolean' },
  };
  for (const flag of spec.flags ?? []) {
    options[flag.name] = flag.short ? { type: flag.type, short: flag.short } : { type: flag.type };
  }

  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: args.slice(1),
      options,
      allowPositionals: true,
      strict: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new CliUsageError(message, spec.name);
  }

  const values = parsed.values as Record<string, string | boolean | undefined>;
  if (values['help']) {
    return { kind: 'help', text: formatCommandHelp(spec) };
  }

  const dryRun = leadingDryRun || Boolean(values['dry-run']);
  const plan = spec.resolve(parsed.positionals, values);

  return { kind: 'execute', group: spec.name, dryRun, plan };
}

export function formatCommandLine(cmd: readonly string[]): string {
  return cmd.map((token) => (/[\s"'\\]/.test(token) ? JSON.stringify(token) : token)).join(' ');
}

export function formatDryRunStep(step: CommandStep): string {
  const cwdLabel = step.cwd ? `${step.cwd.replace(/\/+$/, '')}/` : '.';
  return `[dry-run] (cwd: ${cwdLabel}) ${formatCommandLine(step.cmd)}`;
}

export interface CliRuntimeDeps {
  which: (tool: string) => string | null;
  spawnStep: (step: CommandStep) => Promise<number>;
  spawnParallel: (steps: readonly CommandStep[]) => Promise<number>;
  stdout: (line: string) => void;
  stderr: (line: string) => void;
}

export function createDefaultRuntimeDeps(repoRoot: string = REPO_ROOT): CliRuntimeDeps {
  return {
    which: (tool) => Bun.which(tool),
    async spawnStep(step) {
      const cwd = step.cwd ? resolve(repoRoot, step.cwd) : repoRoot;
      const proc = Bun.spawn(step.cmd, {
        cwd,
        stdin: 'inherit',
        stdout: 'inherit',
        stderr: 'inherit',
      });
      return await proc.exited;
    },
    async spawnParallel(steps) {
      const procs = steps.map((step) => {
        const cwd = step.cwd ? resolve(repoRoot, step.cwd) : repoRoot;
        return Bun.spawn(step.cmd, {
          cwd,
          stdin: 'inherit',
          stdout: 'inherit',
          stderr: 'inherit',
        });
      });

      const forwardSignal = (signal: NodeJS.Signals) => {
        for (const proc of procs) {
          try {
            proc.kill(signal);
          } catch {
            // Process already exited.
          }
        }
      };

      const onSigInt = () => forwardSignal('SIGINT');
      const onSigTerm = () => forwardSignal('SIGTERM');
      process.on('SIGINT', onSigInt);
      process.on('SIGTERM', onSigTerm);

      try {
        const exitCodes = await Promise.all(procs.map((p) => p.exited));
        return exitCodes.find((code) => code !== 0) ?? 0;
      } finally {
        process.off('SIGINT', onSigInt);
        process.off('SIGTERM', onSigTerm);
      }
    },
    stdout: (line) => console.log(line),
    stderr: (line) => console.error(line),
  };
}

export function checkRequiredRuntimes(
  steps: readonly CommandStep[],
  which: (tool: string) => string | null,
): string | null {
  const checked = new Set<RuntimeTool>();
  for (const step of steps) {
    if (!step.requires || checked.has(step.requires)) {
      continue;
    }
    checked.add(step.requires);
    if (!which(step.requires)) {
      return `Error: Required tool "${step.requires}" was not found in PATH. ${RUNTIME_INSTALL_HINTS[step.requires]}`;
    }
  }
  return null;
}

export async function runCli(
  argv: readonly string[],
  deps: CliRuntimeDeps = createDefaultRuntimeDeps(),
): Promise<number> {
  let action: ParsedCliAction;
  try {
    action = parseCliArgs(argv);
  } catch (err) {
    if (err instanceof CliUsageError) {
      deps.stderr(`Error: ${err.message}`);
      if (err.groupName) {
        deps.stderr(`Run "bun run pg ${err.groupName} --help" for usage.`);
      }
      return 1;
    }
    throw err;
  }

  if (action.kind === 'help') {
    deps.stdout(action.text);
    return 0;
  }

  const { plan, dryRun } = action;
  if (dryRun) {
    for (const step of plan.steps) {
      deps.stdout(formatDryRunStep(step));
    }
    return 0;
  }

  const missingRuntimeError = checkRequiredRuntimes(plan.steps, deps.which);
  if (missingRuntimeError) {
    deps.stderr(missingRuntimeError);
    return 1;
  }

  if (plan.mode === 'parallel') {
    return await deps.spawnParallel(plan.steps);
  }

  for (const step of plan.steps) {
    const exitCode = await deps.spawnStep(step);
    if (exitCode !== 0) {
      return exitCode;
    }
  }

  return 0;
}

if (import.meta.main) {
  const code = await runCli(Bun.argv.slice(2));
  process.exit(code);
}

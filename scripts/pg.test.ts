import { describe, expect, test } from 'bun:test';
import {
  COMMAND_REGISTRY,
  CliUsageError,
  MOBILE_DEFAULT_API_URLS,
  checkRequiredRuntimes,
  formatCommandHelp,
  formatDryRunStep,
  formatRootHelp,
  getCommandGroup,
  parseCliArgs,
  runCli,
  type CliRuntimeDeps,
  type CommandStep,
} from './pg';

function isAsciiOnly(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) > 127) {
      return false;
    }
  }
  return true;
}

function createMockDeps(overrides: Partial<CliRuntimeDeps> = {}): {
  deps: CliRuntimeDeps;
  out: string[];
  err: string[];
  executed: CommandStep[];
  parallelExecuted: CommandStep[][];
} {
  const out: string[] = [];
  const err: string[] = [];
  const executed: CommandStep[] = [];
  const parallelExecuted: CommandStep[][] = [];

  const deps: CliRuntimeDeps = {
    which: () => '/usr/bin/mock',
    spawnStep: async (step) => {
      executed.push(step);
      return 0;
    },
    spawnParallel: async (steps) => {
      parallelExecuted.push([...steps]);
      return 0;
    },
    stdout: (line) => out.push(line),
    stderr: (line) => err.push(line),
    ...overrides,
  };

  return { deps, out, err, executed, parallelExecuted };
}

describe('COMMAND_REGISTRY and help output', () => {
  test('registers all 12 domain command groups', () => {
    const names = COMMAND_REGISTRY.map((c) => c.name);
    expect(names).toEqual([
      'dev',
      'build',
      'start',
      'lint',
      'typecheck',
      'format',
      'test',
      'seed',
      'seo',
      'clean',
      'mobile',
      'audit',
    ]);
  });

  test('root help lists every registered group and is strictly ASCII', () => {
    const help = formatRootHelp();
    for (const group of COMMAND_REGISTRY) {
      expect(help).toContain(group.name);
      expect(help).toContain(group.summary);
    }
    expect(help).toContain('--help');
    expect(help).toContain('--dry-run');
    expect(isAsciiOnly(help)).toBe(true);
  });

  test('per-command help lists subcommands, flags, and is strictly ASCII', () => {
    for (const group of COMMAND_REGISTRY) {
      const help = formatCommandHelp(group);
      expect(help).toContain(group.usage);
      for (const sub of group.subcommands ?? []) {
        expect(help).toContain(sub.name);
      }
      for (const flag of group.flags ?? []) {
        expect(help).toContain(`--${flag.name}`);
      }
      expect(isAsciiOnly(help)).toBe(true);
    }
  });

  test('bun run pg --help and <command> --help return exit code 0', async () => {
    const rootMock = createMockDeps();
    expect(await runCli(['--help'], rootMock.deps)).toBe(0);
    expect(rootMock.out.join('\n')).toContain('Tenet PG Management CLI');

    const mobileMock = createMockDeps();
    expect(await runCli(['mobile', '--help'], mobileMock.deps)).toBe(0);
    expect(mobileMock.out.join('\n')).toContain('bun run pg mobile');
    expect(mobileMock.out.join('\n')).toContain('--api-url');
  });
});

describe('command resolution and --dry-run', () => {
  test('resolves dev commands (all, api, web)', () => {
    const devAll = parseCliArgs(['dev']);
    expect(devAll.kind).toBe('execute');
    if (devAll.kind === 'execute') {
      expect(devAll.plan.mode).toBe('parallel');
      expect(devAll.plan.steps).toEqual([
        { cmd: ['bun', 'run', '--cwd', 'apps/api', 'dev'] },
        { cmd: ['bun', 'run', '--cwd', 'apps/web', 'dev'] },
      ]);
    }

    const devApi = parseCliArgs(['dev', 'api']);
    if (devApi.kind === 'execute') {
      expect(devApi.plan.mode).toBe('sequential');
      expect(devApi.plan.steps).toEqual([{ cmd: ['bun', 'run', '--cwd', 'apps/api', 'dev'] }]);
    }

    const devWeb = parseCliArgs(['dev', 'web']);
    if (devWeb.kind === 'execute') {
      expect(devWeb.plan.steps).toEqual([{ cmd: ['bun', 'run', '--cwd', 'apps/web', 'dev'] }]);
    }
  });

  test('resolves build, start, lint, typecheck, format, seo, clean', () => {
    const cases: Array<[string[], CommandStep[]]> = [
      [['build'], [{ cmd: ['bun', '--filter', '*', 'build'] }]],
      [['build', 'api'], [{ cmd: ['bun', '--filter', '@pg/api', 'build'] }]],
      [['build', 'web'], [{ cmd: ['bun', '--filter', '@pg/web', 'build'] }]],
      [['start', 'api'], [{ cmd: ['bun', '--filter', '@pg/api', 'start'] }]],
      [['start', 'web'], [{ cmd: ['bun', '--filter', '@pg/web', 'start'] }]],
      [['lint'], [{ cmd: ['bun', 'run', 'oxlint'] }]],
      [['typecheck'], [{ cmd: ['bun', '--filter', '*', 'typecheck'] }]],
      [['format'], [{ cmd: ['bun', 'run', 'prettier', '--write', '.'] }]],
      [['format', '--check'], [{ cmd: ['bun', 'run', 'prettier', '--check', '.'] }]],
      [['format', 'check'], [{ cmd: ['bun', 'run', 'prettier', '--check', '.'] }]],
      [['seo'], [{ cmd: ['bun', 'scripts/generate-seo-files.ts'] }]],
      [['clean'], [{ cmd: ['bun', '--filter', '*', 'clean'] }]],
    ];

    for (const [argv, expectedSteps] of cases) {
      const parsed = parseCliArgs(argv);
      expect(parsed.kind).toBe('execute');
      if (parsed.kind === 'execute') {
        expect(parsed.plan.steps).toEqual(expectedSteps);
      }
    }
  });

  test('resolves all unified test commands', () => {
    const cases: Array<[string[], CommandStep[]]> = [
      [['test', 'api'], [{ cmd: ['bun', '--filter', '@pg/api', 'test'] }]],
      [['test', 'web'], [{ cmd: ['bun', '--filter', '@pg/web', 'test:unit'] }]],
      [
        ['test', 'unit'],
        [
          { cmd: ['bun', '--filter', '@pg/api', 'test'] },
          { cmd: ['bun', '--filter', '@pg/web', 'test:unit'] },
        ],
      ],
      [['test', 'e2e'], [{ cmd: ['bun', '--filter', '@pg/web', 'test:e2e'] }]],
      [['test', 'watch'], [{ cmd: ['bun', '--filter', '@pg/api', 'test:watch'] }]],
      [
        ['test', 'all'],
        [
          { cmd: ['bun', '--filter', '@pg/api', 'test'] },
          { cmd: ['bun', '--filter', '@pg/web', 'test:unit'] },
          { cmd: ['bun', '--filter', '@pg/web', 'test:e2e'] },
        ],
      ],
    ];

    for (const [argv, expectedSteps] of cases) {
      const parsed = parseCliArgs(argv);
      expect(parsed.kind).toBe('execute');
      if (parsed.kind === 'execute') {
        expect(parsed.plan.steps).toEqual(expectedSteps);
      }
    }
  });

  test('resolves seed commands without double-dash passthrough', () => {
    const base = parseCliArgs(['seed']);
    if (base.kind === 'execute') {
      expect(base.plan.steps).toEqual([
        { cmd: ['bun', 'run', 'src/scripts/seed.ts'], cwd: 'apps/api' },
      ]);
    }

    const sample = parseCliArgs(['seed', '--sample']);
    if (sample.kind === 'execute') {
      expect(sample.plan.steps).toEqual([
        { cmd: ['bun', 'run', 'src/scripts/seed.ts', '--with-sample-data'], cwd: 'apps/api' },
      ]);
      expect(sample.plan.steps[0]?.cmd).not.toContain('--');
    }

    const dashboard = parseCliArgs(['seed', 'dashboard']);
    if (dashboard.kind === 'execute') {
      expect(dashboard.plan.steps).toEqual([
        { cmd: ['bun', '--filter', '@pg/api', 'seed:dashboard'] },
      ]);
    }
  });

  test('resolves all mobile Flutter/Dart commands with default and custom API_BASE_URL', () => {
    const cases: Array<[string[], CommandStep]> = [
      [['mobile', 'setup'], { cmd: ['flutter', 'pub', 'get'], cwd: 'mobile', requires: 'flutter' }],
      [
        ['mobile', 'gen'],
        {
          cmd: ['dart', 'run', 'build_runner', 'build', '--delete-conflicting-outputs'],
          cwd: 'mobile',
          requires: 'dart',
        },
      ],
      [['mobile', 'analyze'], { cmd: ['flutter', 'analyze'], cwd: 'mobile', requires: 'flutter' }],
      [
        ['mobile', 'run', 'web'],
        {
          cmd: [
            'flutter',
            'run',
            '-d',
            'chrome',
            `--dart-define=API_BASE_URL=${MOBILE_DEFAULT_API_URLS.web}`,
          ],
          cwd: 'mobile',
          requires: 'flutter',
        },
      ],
      [
        ['mobile', 'run', 'ios'],
        {
          cmd: [
            'flutter',
            'run',
            '-d',
            'ios',
            `--dart-define=API_BASE_URL=${MOBILE_DEFAULT_API_URLS.ios}`,
          ],
          cwd: 'mobile',
          requires: 'flutter',
        },
      ],
      [
        ['mobile', 'run', 'android'],
        {
          cmd: [
            'flutter',
            'run',
            '-d',
            'android',
            `--dart-define=API_BASE_URL=${MOBILE_DEFAULT_API_URLS.android}`,
          ],
          cwd: 'mobile',
          requires: 'flutter',
        },
      ],
      [
        ['mobile', 'build', 'web'],
        {
          cmd: [
            'flutter',
            'build',
            'web',
            `--dart-define=API_BASE_URL=${MOBILE_DEFAULT_API_URLS.web}`,
          ],
          cwd: 'mobile',
          requires: 'flutter',
        },
      ],
      [
        ['mobile', 'build', 'ios'],
        {
          cmd: [
            'flutter',
            'build',
            'ios',
            `--dart-define=API_BASE_URL=${MOBILE_DEFAULT_API_URLS.ios}`,
          ],
          cwd: 'mobile',
          requires: 'flutter',
        },
      ],
      [
        ['mobile', 'build', 'apk'],
        {
          cmd: [
            'flutter',
            'build',
            'apk',
            `--dart-define=API_BASE_URL=${MOBILE_DEFAULT_API_URLS.apk}`,
          ],
          cwd: 'mobile',
          requires: 'flutter',
        },
      ],
      [
        ['mobile', 'build', 'appbundle'],
        {
          cmd: [
            'flutter',
            'build',
            'appbundle',
            `--dart-define=API_BASE_URL=${MOBILE_DEFAULT_API_URLS.appbundle}`,
          ],
          cwd: 'mobile',
          requires: 'flutter',
        },
      ],
      [
        ['mobile', 'run', 'android', '--api-url', 'https://api.example.com/api/v1'],
        {
          cmd: [
            'flutter',
            'run',
            '-d',
            'android',
            '--dart-define=API_BASE_URL=https://api.example.com/api/v1',
          ],
          cwd: 'mobile',
          requires: 'flutter',
        },
      ],
    ];

    for (const [argv, expectedStep] of cases) {
      const parsed = parseCliArgs(argv);
      expect(parsed.kind).toBe('execute');
      if (parsed.kind === 'execute') {
        expect(parsed.plan.steps).toEqual([expectedStep]);
      }
    }
  });

  test('mobile run android --dry-run prints exact flutter command inside mobile/ even without flutter installed', async () => {
    const mock = createMockDeps({ which: () => null });
    const code = await runCli(['mobile', 'run', 'android', '--dry-run'], mock.deps);
    expect(code).toBe(0);
    expect(mock.executed).toHaveLength(0);
    expect(mock.out).toEqual([
      '[dry-run] (cwd: mobile/) flutter run -d android --dart-define=API_BASE_URL=http://10.0.2.2:8000/api/v1',
    ]);
  });

  test('resolves all 5 audit scripts and 4-step atomic audit sync pipeline', () => {
    const sync = parseCliArgs(['audit', 'sync']);
    expect(sync.kind).toBe('execute');
    if (sync.kind === 'execute') {
      expect(sync.plan.steps).toEqual([
        { cmd: ['python3', 'scripts/audit/normalize-gap-sections.py'], requires: 'python3' },
        { cmd: ['python3', 'scripts/audit/build-live-gap-tables.py'], requires: 'python3' },
        { cmd: ['python3', 'scripts/audit/lint-gap-sections.py'], requires: 'python3' },
        { cmd: ['python3', 'scripts/audit/reconcile-open-gaps.py'], requires: 'python3' },
      ]);
    }

    const spotcheck = parseCliArgs(['audit', 'spotcheck', '--out-dir', '/tmp/custom-out']);
    if (spotcheck.kind === 'execute') {
      expect(spotcheck.plan.steps).toEqual([
        {
          cmd: [
            'python3',
            'scripts/audit/spotcheck-field-matrix.py',
            '--out-dir',
            '/tmp/custom-out',
          ],
          requires: 'python3',
        },
      ]);
    }
  });
});

describe('error handling, runtime checks, and fail-fast execution', () => {
  test('rejects unknown commands, invalid targets, and unknown flags', () => {
    expect(() => parseCliArgs(['does-not-exist'])).toThrow(CliUsageError);
    expect(() => parseCliArgs(['start'])).toThrow(CliUsageError);
    expect(() => parseCliArgs(['mobile', 'run', 'windows'])).toThrow(CliUsageError);
    expect(() => parseCliArgs(['lint', '--sample'])).toThrow(CliUsageError);
    expect(() => parseCliArgs(['seed', 'dashboard', '--sample'])).toThrow(CliUsageError);
    expect(() => parseCliArgs(['audit', 'lint', '--out-dir', '/tmp/x'])).toThrow(CliUsageError);
  });

  test('fails with actionable error when required runtime is missing', async () => {
    const mock = createMockDeps({ which: () => null });
    const code = await runCli(['mobile', 'analyze'], mock.deps);
    expect(code).toBe(1);
    expect(mock.executed).toHaveLength(0);
    expect(mock.err.join('\n')).toContain('Required tool "flutter" was not found in PATH');

    expect(
      checkRequiredRuntimes([{ cmd: ['python3', 'a.py'], requires: 'python3' }], () => null),
    ).toContain('python3');
  });

  test('audit sync stops immediately on first failing step and forwards exit code', async () => {
    let callCount = 0;
    const mock = createMockDeps({
      spawnStep: async (step) => {
        callCount += 1;
        mock.executed.push(step);
        return callCount === 2 ? 2 : 0;
      },
    });

    const code = await runCli(['audit', 'sync'], mock.deps);
    expect(code).toBe(2);
    expect(mock.executed).toHaveLength(2);
    expect(mock.executed[0]?.cmd[1]).toBe('scripts/audit/normalize-gap-sections.py');
    expect(mock.executed[1]?.cmd[1]).toBe('scripts/audit/build-live-gap-tables.py');
  });

  test('formatDryRunStep and getCommandGroup helpers behave as expected', () => {
    expect(getCommandGroup('mobile')?.name).toBe('mobile');
    expect(getCommandGroup('unknown')).toBeUndefined();
    expect(
      formatDryRunStep({
        cmd: ['bun', 'run', 'src/scripts/seed.ts', '--with-sample-data'],
        cwd: 'apps/api',
      }),
    ).toBe('[dry-run] (cwd: apps/api/) bun run src/scripts/seed.ts --with-sample-data');
  });
});

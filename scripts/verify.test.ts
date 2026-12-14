import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERIFY_GATES, parseArgs, runGate, selectGates, type VerifyGate } from './verify.ts';

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const VERIFY_SCRIPT = resolve(REPO_ROOT, 'scripts/verify.ts');

async function runVerifyCli(
  args: readonly string[],
  envOverrides?: Record<string, string>,
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn([process.execPath, VERIFY_SCRIPT, ...args], {
    cwd: REPO_ROOT,
    stdout: 'pipe',
    stderr: 'pipe',
    env: envOverrides ? { ...process.env, ...envOverrides } : process.env,
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { exitCode, stdout, stderr };
}

function makeGate(overrides: Partial<VerifyGate> = {}): VerifyGate {
  return {
    id: 'test-gate',
    label: 'Test gate',
    group: 'test',
    modes: ['ci', 'all'],
    command: [process.execPath, '-e', 'process.exit(0)'],
    ciPatterns: [],
    gradePatterns: [],
    ...overrides,
  };
}

describe('parseArgs', () => {
  test('returns default ci mode with empty filters when no args are passed', () => {
    expect(parseArgs([])).toEqual({
      help: false,
      list: false,
      mode: 'ci',
      only: [],
      skip: [],
      continueOnError: false,
    });
  });

  test('parses --skip and --exclude in space-separated and equals forms', () => {
    const parsed = parseArgs([
      '--ci',
      '--skip',
      'flutter, e2e',
      '--skip=web-build',
      '--exclude',
      'api-build',
      '--exclude=lint,format',
    ]);
    expect(parsed.mode).toBe('ci');
    expect(parsed.skip).toEqual(['flutter', 'e2e', 'web-build', 'api-build', 'lint', 'format']);
  });

  test('rejects missing or empty values for --skip, --exclude, and --only', () => {
    expect(() => parseArgs(['--skip'])).toThrow(/--skip requires/);
    expect(() => parseArgs(['--skip', '--ci'])).toThrow(/--skip requires/);
    expect(() => parseArgs(['--skip='])).toThrow(/--skip= requires/);
    expect(() => parseArgs(['--skip= , '])).toThrow(/--skip= requires/);
    expect(() => parseArgs(['--exclude'])).toThrow(/--exclude requires/);
    expect(() => parseArgs(['--exclude='])).toThrow(/--exclude= requires/);
    expect(() => parseArgs(['--only'])).toThrow(/--only requires/);
    expect(() => parseArgs(['--only='])).toThrow(/--only= requires/);
  });

  test('rejects conflicting mode flags', () => {
    expect(() => parseArgs(['--fast', '--all'])).toThrow(/Conflicting mode flags: --fast.*--all/);
    expect(() => parseArgs(['--ci', '--fast'])).toThrow(/Conflicting mode flags: --ci.*--fast/);
    expect(() => parseArgs(['--all', '--ci'])).toThrow(/Conflicting mode flags: --all.*--ci/);
  });

  test('allows repeating the same mode flag', () => {
    expect(parseArgs(['--fast', '--fast']).mode).toBe('fast');
  });

  test('rejects combining an explicit mode flag with --only in either order', () => {
    expect(() => parseArgs(['--fast', '--only', 'lint'])).toThrow(
      /--only cannot be combined with --fast/,
    );
    expect(() => parseArgs(['--only', 'lint', '--ci'])).toThrow(
      /--only cannot be combined with --ci/,
    );
    expect(() => parseArgs(['--all', '--only=audits'])).toThrow(
      /--only cannot be combined with --all/,
    );
  });

  test('allows combining --only with --skip and --exclude', () => {
    const parsed = parseArgs([
      '--only',
      'audits',
      '--skip',
      'font-licences',
      '--exclude=verify-parity',
    ]);
    expect(parsed.only).toEqual(['audits']);
    expect(parsed.skip).toEqual(['font-licences', 'verify-parity']);
  });
});

describe('selectGates', () => {
  test('filters out a group with --skip in --ci mode', () => {
    const selected = selectGates(parseArgs(['--ci', '--skip', 'flutter']));
    expect(selected.length).toBeGreaterThan(0);
    expect(selected.some((gate) => gate.group === 'flutter')).toBe(false);
    expect(selected.some((gate) => gate.id === 'lint')).toBe(true);
  });

  test('filters out individual gate IDs with --exclude', () => {
    const selected = selectGates(parseArgs(['--fast', '--exclude=lint,format']));
    expect(selected.some((gate) => gate.id === 'lint')).toBe(false);
    expect(selected.some((gate) => gate.id === 'format')).toBe(false);
    expect(selected.some((gate) => gate.id === 'types-typecheck')).toBe(true);
  });

  test('filters --only selections with --skip', () => {
    const selected = selectGates(parseArgs(['--only', 'flutter', '--skip', 'flutter-test']));
    expect(selected.map((gate) => gate.id)).toEqual(['flutter-pub', 'flutter-analyze']);
  });

  test('rejects unknown gate or group names in --skip and --exclude', () => {
    expect(() => selectGates(parseArgs(['--ci', '--skip', 'nonexistent-gate']))).toThrow(
      /Unknown gate or group "nonexistent-gate"/,
    );
    expect(() => selectGates(parseArgs(['--ci', '--exclude=unknown-group']))).toThrow(
      /Unknown gate or group "unknown-group"/,
    );
  });

  test('rejects empty selections when --skip removes every gate', () => {
    expect(() => selectGates(parseArgs(['--only', 'lint', '--skip', 'lint']))).toThrow(
      /No gates remain/,
    );
    expect(() =>
      selectGates(parseArgs(['--fast', '--skip', 'typecheck,lint,format,audits'])),
    ).toThrow(/No gates remain/);
  });

  test('preserves VERIFY_GATES ordering', () => {
    const selected = selectGates(parseArgs(['--only', 'format,types-typecheck']));
    expect(selected.map((gate) => gate.id)).toEqual(['types-typecheck', 'format']);
  });
});

describe('runGate', () => {
  const spies: Array<{ mockRestore(): void }> = [];

  afterEach(() => {
    while (spies.length > 0) {
      spies.pop()?.mockRestore();
    }
  });

  test('returns PASS with exit code 0 when subprocess succeeds', async () => {
    const gate = makeGate({ command: [process.execPath, '-e', 'process.exit(0)'] });
    const result = await runGate(gate);
    expect(result.status).toBe('PASS');
    expect(result.exitCode).toBe(0);
    expect(result.gate).toBe(gate);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  test('returns FAIL with subprocess exit code when command exits non-zero', async () => {
    const gate = makeGate({ command: [process.execPath, '-e', 'process.exit(3)'] });
    const result = await runGate(gate);
    expect(result.status).toBe('FAIL');
    expect(result.exitCode).toBe(3);
  });

  test('catches ENOENT, logs missing executable and --skip hint, and returns exit code 127', async () => {
    const errorLines: string[] = [];
    spies.push(
      spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
        errorLines.push(args.map(String).join(' '));
      }),
    );

    const missingBinary = '__verify_cli_missing_binary_for_test__';
    const gate = makeGate({
      id: 'flutter-analyze',
      group: 'flutter',
      command: [missingBinary, 'analyze'],
    });
    const result = await runGate(gate);

    expect(result.status).toBe('FAIL');
    expect(result.exitCode).toBe(127);
    expect(errorLines.join('\n')).toContain(missingBinary);
    expect(errorLines.join('\n')).toContain('--skip');
  });

  test('catches non-ENOENT spawn errors, logs message to stderr, and returns exit code 1', async () => {
    const errorLines: string[] = [];
    spies.push(
      spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
        errorLines.push(args.map(String).join(' '));
      }),
    );
    spies.push(
      spyOn(Bun, 'spawn').mockImplementation(() => {
        const err = new Error('permission denied') as NodeJS.ErrnoException;
        err.code = 'EACCES';
        throw err;
      }),
    );

    const gate = makeGate({ id: 'permission-gate', command: ['restricted-bin'] });
    const result = await runGate(gate);

    expect(result.status).toBe('FAIL');
    expect(result.exitCode).toBe(1);
    expect(errorLines.join('\n')).toContain('permission denied');
  });
});

describe('verify CLI end-to-end', () => {
  test('--help exits 0 without spawning gates and documents --skip and --exclude', async () => {
    const { exitCode, stdout } = await runVerifyCli(['--help']);
    expect(exitCode).toBe(0);
    expect(stdout).toContain('--skip <gates>');
    expect(stdout).toContain('--exclude <gates>');
  });

  test('--list exits 0 and lists all registered gates', async () => {
    const { exitCode, stdout } = await runVerifyCli(['--list']);
    expect(exitCode).toBe(0);
    for (const gate of VERIFY_GATES) {
      expect(stdout).toContain(gate.id);
    }
  });

  test('exits with code 2 on conflicting mode flags or mode with --only', async () => {
    const conflictModes = await runVerifyCli(['--fast', '--all']);
    expect(conflictModes.exitCode).toBe(2);
    expect(conflictModes.stderr).toContain('Conflicting mode flags');

    const modeWithOnly = await runVerifyCli(['--fast', '--only', 'lint']);
    expect(modeWithOnly.exitCode).toBe(2);
    expect(modeWithOnly.stderr).toContain('--only cannot be combined with --fast');
  });

  test('exits with code 2 when --skip filters out all gates', async () => {
    const { exitCode, stderr } = await runVerifyCli(['--only', 'lint', '--skip', 'lint']);
    expect(exitCode).toBe(2);
    expect(stderr).toContain('No gates remain');
  });

  test('fails fast with SKIP rows and prints summary table on ENOENT when --continue-on-error is off', async () => {
    const { exitCode, stdout, stderr } = await runVerifyCli(
      ['--only', 'flutter-pub,flutter-analyze'],
      { PATH: dirname(process.execPath) },
    );

    expect(exitCode).toBe(127);
    expect(stderr).toContain('flutter');
    expect(stderr).toContain('--skip');
    expect(stdout).toContain('Verification summary');
    expect(stdout).toMatch(/flutter-pub\s+\|\s+flutter\s+\|\s+FAIL\s+\|\s+127\s+\|/);
    expect(stdout).toMatch(/flutter-analyze\s+\|\s+flutter\s+\|\s+SKIP\s+\|\s+-\s+\|/);
    expect(stdout).toContain('Total: 2 gate(s) — 0 passed, 1 failed, 1 skipped');
  });

  test('runs remaining gates and prints summary table on ENOENT when --continue-on-error is set', async () => {
    const { exitCode, stdout, stderr } = await runVerifyCli(
      ['--only', 'flutter-pub,flutter-analyze', '--continue-on-error'],
      { PATH: dirname(process.execPath) },
    );

    expect(exitCode).toBe(127);
    expect(stderr).toContain('flutter');
    expect(stderr).toContain('--skip');
    expect(stdout).toContain('Verification summary');
    expect(stdout).toMatch(/flutter-pub\s+\|\s+flutter\s+\|\s+FAIL\s+\|\s+127\s+\|/);
    expect(stdout).toMatch(/flutter-analyze\s+\|\s+flutter\s+\|\s+FAIL\s+\|\s+127\s+\|/);
    expect(stdout).toContain('Total: 2 gate(s) — 0 passed, 2 failed, 0 skipped');
  });
});

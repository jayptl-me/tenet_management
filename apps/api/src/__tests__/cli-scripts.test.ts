import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(__dirname, '../../../..');

interface ScriptSpec {
  name: string;
  command: string;
  scriptPath: string;
  expectedHelpSnippets: string[];
  emptyEnv?: boolean;
  protectedFiles?: string[];
}

const SCRIPTS: ScriptSpec[] = [
  {
    name: 'apps/api/src/scripts/seed.ts',
    command: 'bun',
    scriptPath: 'apps/api/src/scripts/seed.ts',
    expectedHelpSnippets: ['--with-sample-data', '--help', 'MongoDB collections'],
    emptyEnv: true,
  },
  {
    name: 'apps/api/src/scripts/seed-dashboard-telemetry.ts',
    command: 'bun',
    scriptPath: 'apps/api/src/scripts/seed-dashboard-telemetry.ts',
    expectedHelpSnippets: ['--help', '7 telemetry collections', 'deleteMany'],
    emptyEnv: true,
  },
  {
    name: 'scripts/generate-seo-files.ts',
    command: 'bun',
    scriptPath: 'scripts/generate-seo-files.ts',
    expectedHelpSnippets: ['--help', 'sitemap.xml', 'robots.txt'],
    protectedFiles: ['apps/web/public/sitemap.xml', 'apps/web/public/robots.txt'],
  },
  {
    name: 'scripts/audit/build-live-gap-tables.py',
    command: 'python3',
    scriptPath: 'scripts/audit/build-live-gap-tables.py',
    expectedHelpSnippets: ['usage:', 'LIVE_GAP_INVENTORY.md'],
    protectedFiles: ['docs/audit/LIVE_GAP_INVENTORY.md'],
  },
  {
    name: 'scripts/audit/lint-gap-sections.py',
    command: 'python3',
    scriptPath: 'scripts/audit/lint-gap-sections.py',
    expectedHelpSnippets: ['usage:', 'LIVE_GAP_INVENTORY.md'],
  },
  {
    name: 'scripts/audit/normalize-gap-sections.py',
    command: 'python3',
    scriptPath: 'scripts/audit/normalize-gap-sections.py',
    expectedHelpSnippets: ['usage:', 'docs/audit/features/*.md'],
  },
  {
    name: 'scripts/audit/reconcile-open-gaps.py',
    command: 'python3',
    scriptPath: 'scripts/audit/reconcile-open-gaps.py',
    expectedHelpSnippets: ['usage:', 'lint-gap-sections.py', 'reconcile-log.txt'],
  },
  {
    name: 'scripts/audit/spotcheck-field-matrix.py',
    command: 'python3',
    scriptPath: 'scripts/audit/spotcheck-field-matrix.py',
    expectedHelpSnippets: ['usage:', 'reconcile-open-gaps.py', 'spotcheck-diff.md'],
  },
];

function runScript(spec: ScriptSpec, args: string[]) {
  const env = spec.emptyEnv
    ? {
        PATH: process.env.PATH ?? '',
        HOME: process.env.HOME ?? '',
      }
    : process.env;

  const cmdArgs =
    spec.command === 'bun' ? ['run', spec.scriptPath, ...args] : [spec.scriptPath, ...args];

  return spawnSync(spec.command, cmdArgs, {
    cwd: REPO_ROOT,
    env,
    encoding: 'utf8',
    timeout: 15_000,
  });
}

function snapshotFiles(relPaths: string[] = []) {
  return relPaths.map((relPath) => {
    const absPath = path.join(REPO_ROOT, relPath);
    const stat = statSync(absPath);
    return {
      relPath,
      mtimeMs: stat.mtimeMs,
      content: readFileSync(absPath, 'utf8'),
    };
  });
}

describe('standalone CLI scripts argument parsing and deferred imports', () => {
  for (const spec of SCRIPTS) {
    describe(spec.name, () => {
      it('prints usage to stdout and exits 0 on --help without mutating files', () => {
        const before = snapshotFiles(spec.protectedFiles);
        const result = runScript(spec, ['--help']);

        expect(result.error).toBeUndefined();
        expect(result.status).toBe(0);
        expect(result.stderr).toBe('');
        for (const snippet of spec.expectedHelpSnippets) {
          expect(result.stdout).toContain(snippet);
        }

        const after = snapshotFiles(spec.protectedFiles);
        expect(after).toEqual(before);
      });

      it('prints usage to stdout and exits 0 on -h without mutating files', () => {
        const before = snapshotFiles(spec.protectedFiles);
        const result = runScript(spec, ['-h']);

        expect(result.error).toBeUndefined();
        expect(result.status).toBe(0);
        expect(result.stderr).toBe('');
        for (const snippet of spec.expectedHelpSnippets) {
          expect(result.stdout).toContain(snippet);
        }

        const after = snapshotFiles(spec.protectedFiles);
        expect(after).toEqual(before);
      });

      it('prints an error to stderr and exits 2 on --unknown-flag without mutating files', () => {
        const before = snapshotFiles(spec.protectedFiles);
        const result = runScript(spec, ['--unknown-flag']);

        expect(result.error).toBeUndefined();
        expect(result.status).toBe(2);
        expect(result.stderr.length).toBeGreaterThan(0);
        expect(result.stderr).toContain('--unknown-flag');

        const after = snapshotFiles(spec.protectedFiles);
        expect(after).toEqual(before);
      });

      it('prints an error to stderr and exits 2 on unexpected positional arguments', () => {
        const before = snapshotFiles(spec.protectedFiles);
        const result = runScript(spec, ['unexpected-positional']);

        expect(result.error).toBeUndefined();
        expect(result.status).toBe(2);
        expect(result.stderr.length).toBeGreaterThan(0);

        const after = snapshotFiles(spec.protectedFiles);
        expect(after).toEqual(before);
      });
    });
  }
});

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const CI_WORKFLOW_PATH = fileURLToPath(
  new URL('../../../../.github/workflows/ci.yml', import.meta.url),
);

/**
 * Extracts branch names configured under `on.<event>.branches` in a GitHub Actions
 * workflow file, supporting both flow (`[main, dj/features]`) and block (`- main`)
 * YAML list syntax.
 */
function extractTriggerBranches(workflow: string, event: 'push' | 'pull_request'): string[] {
  const lines = workflow.split('\n');
  let inOn = false;
  let inEvent = false;
  let inBranches = false;
  const branches: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*$/, '');
    if (!line.trim()) continue;

    const indent = line.length - line.trimStart().length;

    if (indent === 0) {
      inOn = /^on:\s*$/.test(line.trim());
      inEvent = false;
      inBranches = false;
      continue;
    }

    if (!inOn) continue;

    if (indent === 2) {
      inEvent = new RegExp(`^${event}:\\s*$`).test(line.trim());
      inBranches = false;
      continue;
    }

    if (!inEvent) continue;

    if (indent === 4) {
      const trimmed = line.trim();
      const inlineMatch = trimmed.match(/^branches:\s*\[([^\]]*)\]\s*$/);
      if (inlineMatch?.[1] !== undefined) {
        return inlineMatch[1]
          .split(',')
          .map((item) => item.trim().replace(/^['"]|['"]$/g, ''))
          .filter(Boolean);
      }
      inBranches = /^branches:\s*$/.test(trimmed);
      continue;
    }

    if (inBranches && indent >= 6) {
      const itemMatch = line.trim().match(/^-\s+(.+)$/);
      if (itemMatch?.[1]) {
        branches.push(itemMatch[1].trim().replace(/^['"]|['"]$/g, ''));
      }
    }
  }

  return branches;
}

/**
 * Extracts the raw YAML block for a single job under `jobs:`.
 */
function extractJobBlock(workflow: string, jobName: string): string {
  const lines = workflow.split('\n');
  let inJobs = false;
  let inTargetJob = false;
  const collected: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const indent = rawLine.length - rawLine.trimStart().length;

    if (trimmed && indent === 0) {
      inJobs = trimmed === 'jobs:';
      if (inTargetJob) break;
      continue;
    }

    if (!inJobs) continue;

    if (trimmed && !trimmed.startsWith('#') && indent === 2) {
      if (inTargetJob) break;
      if (trimmed === `${jobName}:`) {
        inTargetJob = true;
        collected.push(rawLine);
      }
      continue;
    }

    if (inTargetJob) {
      collected.push(rawLine);
    }
  }

  return collected.join('\n');
}

/**
 * Parses `KEY: value` entries from `env:` blocks inside a job definition.
 */
function extractJobEnvVars(jobBlock: string): Record<string, string> {
  const env: Record<string, string> = {};
  const lines = jobBlock.split('\n');
  let envIndent: number | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const indent = rawLine.length - rawLine.trimStart().length;

    if (envIndent !== null && indent <= envIndent) {
      envIndent = null;
    }

    if (trimmed === 'env:') {
      envIndent = indent;
      continue;
    }

    if (envIndent !== null && indent > envIndent) {
      const match = trimmed.match(/^([A-Z0-9_]+):\s*(.*)$/);
      if (match?.[1]) {
        env[match[1]] = (match[2] ?? '').trim().replace(/^['"]|['"]$/g, '');
      }
    }
  }

  return env;
}

describe('CI workflow alignment', () => {
  const ciWorkflow = readFileSync(CI_WORKFLOW_PATH, 'utf8');

  it('triggers on both push and pull_request for dj/features and main', () => {
    const pushBranches = extractTriggerBranches(ciWorkflow, 'push');
    const prBranches = extractTriggerBranches(ciWorkflow, 'pull_request');

    expect(pushBranches).toContain('main');
    expect(pushBranches).toContain('dj/features');
    expect(prBranches).toContain('main');
    expect(prBranches).toContain('dj/features');
  });

  it('does not configure an unused MongoDB service container in test-api', () => {
    const testApiJob = extractJobBlock(ciWorkflow, 'test-api');
    expect(testApiJob).not.toBe('');
    expect(testApiJob).not.toMatch(/^\s+services:\s*$/m);
    expect(testApiJob).not.toMatch(/\bimage:\s*mongo\b/);
  });

  it('does not override CLOUDINARY_*, RESEND_API_KEY, or MONGODB_URI in test-api', () => {
    const testApiJob = extractJobBlock(ciWorkflow, 'test-api');
    const env = extractJobEnvVars(testApiJob);

    expect(env.MONGODB_URI).toBeUndefined();
    expect(env.CLOUDINARY_CLOUD_NAME).toBeUndefined();
    expect(env.CLOUDINARY_API_KEY).toBeUndefined();
    expect(env.CLOUDINARY_API_SECRET).toBeUndefined();
    expect(env.RESEND_API_KEY).toBeUndefined();
    expect(testApiJob).toContain("bun --filter '@pg/api' test");
  });
});

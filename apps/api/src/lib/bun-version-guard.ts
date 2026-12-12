import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_REQUIRED_BUN_RANGE = '>=1.3.0';
export const DEFAULT_PINNED_BUN_VERSION = '1.4.4';

export interface BunVersionRequirements {
  requiredRange: string;
  pinnedVersion: string;
}

export interface BunVersionCheckResult {
  ok: boolean;
  message?: string;
}

function findRepoRoot(): string | null {
  const startDirs = [dirname(fileURLToPath(import.meta.url)), process.cwd()];

  for (const startDir of startDirs) {
    let current = resolve(startDir);
    for (let depth = 0; depth < 6; depth++) {
      if (existsSync(resolve(current, '.bun-version'))) {
        return current;
      }
      const parent = dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }

  return null;
}

export function readBunRequirements(repoRoot?: string | null): BunVersionRequirements {
  let requiredRange = DEFAULT_REQUIRED_BUN_RANGE;
  let pinnedVersion = DEFAULT_PINNED_BUN_VERSION;

  const root = repoRoot === undefined ? findRepoRoot() : repoRoot;
  if (!root) {
    return { requiredRange, pinnedVersion };
  }

  try {
    const pkgRaw = readFileSync(resolve(root, 'package.json'), 'utf8');
    const pkg = JSON.parse(pkgRaw) as { engines?: { bun?: string } };
    if (typeof pkg.engines?.bun === 'string' && pkg.engines.bun.trim().length > 0) {
      requiredRange = pkg.engines.bun.trim();
    }
  } catch {
    // Fall back to default range when package.json is absent in standalone deployments.
  }

  try {
    const versionRaw = readFileSync(resolve(root, '.bun-version'), 'utf8').trim();
    if (versionRaw.length > 0) {
      pinnedVersion = versionRaw;
    }
  } catch {
    // Fall back to default pinned version when .bun-version is absent.
  }

  return { requiredRange, pinnedVersion };
}

function parseSemverTuple(raw: string): [number, number, number] | null {
  const match = raw.trim().match(/^v?(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareSemverTuples(
  left: [number, number, number],
  right: [number, number, number],
): number {
  if (left[0] !== right[0]) return left[0] - right[0];
  if (left[1] !== right[1]) return left[1] - right[1];
  return left[2] - right[2];
}

export function satisfiesBunRange(currentVersion: string, requiredRange: string): boolean {
  if (typeof Bun !== 'undefined' && typeof Bun.semver?.satisfies === 'function') {
    return Bun.semver.satisfies(currentVersion, requiredRange);
  }

  const currentTuple = parseSemverTuple(currentVersion);
  const rangeMatch = requiredRange.trim().match(/^(>=|>|=)?\s*(\d+\.\d+\.\d+)$/);
  if (!currentTuple || !rangeMatch || !rangeMatch[2]) {
    return false;
  }

  const operator = rangeMatch[1] ?? '=';
  const targetTuple = parseSemverTuple(rangeMatch[2]);
  if (!targetTuple) {
    return false;
  }

  const cmp = compareSemverTuples(currentTuple, targetTuple);
  if (operator === '>=') return cmp >= 0;
  if (operator === '>') return cmp > 0;
  return cmp === 0;
}

export function checkBunVersion(
  currentVersion: string,
  requiredRange = DEFAULT_REQUIRED_BUN_RANGE,
  pinnedVersion = DEFAULT_PINNED_BUN_VERSION,
): BunVersionCheckResult {
  if (satisfiesBunRange(currentVersion, requiredRange)) {
    return { ok: true };
  }

  const message = [
    `Unsupported Bun runtime v${currentVersion}.`,
    `Required: ${requiredRange} (see package.json engines.bun).`,
    `Pinned version: ${pinnedVersion} (see .bun-version).`,
    `Upgrade Bun to ${requiredRange} (for example, install v${pinnedVersion} from .bun-version or run \`bun upgrade\`) and retry.`,
  ].join('\n');

  return { ok: false, message };
}

export function assertSupportedBunVersion(): void {
  if (typeof Bun === 'undefined') {
    return;
  }

  const { requiredRange, pinnedVersion } = readBunRequirements();
  const result = checkBunVersion(Bun.version, requiredRange, pinnedVersion);
  if (!result.ok) {
    process.stderr.write(`${result.message}\n`);
    process.exit(1);
  }
}

import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REPO_ROOT = resolve(import.meta.dir, '..');
const API_ENV_EXAMPLE = resolve(REPO_ROOT, 'apps/api/.env.example');
const API_ENV_PATH = resolve(REPO_ROOT, 'apps/api/.env');
const WEB_ENV_EXAMPLE = resolve(REPO_ROOT, 'apps/web/.env.example');
const WEB_ENV_PATH = resolve(REPO_ROOT, 'apps/web/.env.local');

function printUsage(): void {
  console.log(`Usage: bun run setup [-- --sample] [-- --force] [-- --help]

Bootstrap the local development environment for tenet_management:
  1. Verifies Docker and Docker Compose are installed and running.
  2. Creates apps/api/.env from apps/api/.env.example with random 64-char hex JWT secrets.
  3. Creates apps/web/.env.local from apps/web/.env.example.
  4. Starts MongoDB 7 via Docker Compose and waits until healthy.
  5. Seeds the database (default admin + AppConfig, or sample data with --sample).

Options:
  --sample   Run bun run seed:sample instead of bun run seed
  --force    Overwrite existing apps/api/.env and apps/web/.env.local files
  --help     Show this help message`);
}

function runCommand(
  cmd: string[],
  options: { cwd?: string; quiet?: boolean } = {},
): { exitCode: number; stdout: string; stderr: string } {
  const proc = Bun.spawnSync(cmd, {
    cwd: options.cwd ?? REPO_ROOT,
    stdout: options.quiet ? 'pipe' : 'inherit',
    stderr: options.quiet ? 'pipe' : 'inherit',
  });

  return {
    exitCode: proc.exitCode,
    stdout: options.quiet && proc.stdout ? proc.stdout.toString().trim() : '',
    stderr: options.quiet && proc.stderr ? proc.stderr.toString().trim() : '',
  };
}

function checkDocker(): void {
  console.log('[1/4] Checking prerequisites...');
  console.log(`  Bun: ${Bun.version}`);

  const dockerVersion = runCommand(['docker', '--version'], { quiet: true });
  if (dockerVersion.exitCode !== 0) {
    console.error(`
Error: Docker CLI is not installed or not in PATH.
Install Docker Desktop (https://www.docker.com/products/docker-desktop/) or Docker Engine,
then re-run: bun run setup`);
    process.exit(1);
  }
  console.log(`  Docker: ${dockerVersion.stdout}`);

  const composeVersion = runCommand(['docker', 'compose', 'version'], { quiet: true });
  if (composeVersion.exitCode !== 0) {
    console.error(`
Error: Docker Compose v2 plugin ("docker compose") is not available.
Install or update Docker Desktop / docker-compose-plugin, then re-run: bun run setup`);
    process.exit(1);
  }
  console.log(`  Compose: ${composeVersion.stdout}`);

  const dockerInfo = runCommand(['docker', 'info'], { quiet: true });
  if (dockerInfo.exitCode !== 0) {
    console.error(`
Error: Docker daemon is not running or not reachable.
Remediation:
  - macOS / Windows: Start Docker Desktop and wait until it is ready.
  - Linux: Run "sudo systemctl start docker" and ensure your user is in the docker group.
Then re-run: bun run setup`);
    process.exit(1);
  }
}

function generateHexSecret(): string {
  return randomBytes(32).toString('hex');
}

function setupEnvFiles(force: boolean): void {
  console.log('[2/4] Configuring environment files...');

  if (!existsSync(API_ENV_EXAMPLE)) {
    console.error(`Error: Missing template file at ${API_ENV_EXAMPLE}`);
    process.exit(1);
  }

  if (!existsSync(WEB_ENV_EXAMPLE)) {
    console.error(`Error: Missing template file at ${WEB_ENV_EXAMPLE}`);
    process.exit(1);
  }

  if (existsSync(API_ENV_PATH) && !force) {
    console.log(
      '  apps/api/.env already exists (keeping existing file; pass --force to overwrite)',
    );
  } else {
    const accessSecret = generateHexSecret();
    const refreshSecret = generateHexSecret();
    let apiEnvContent = readFileSync(API_ENV_EXAMPLE, 'utf8');

    apiEnvContent = apiEnvContent.replace(
      /^JWT_ACCESS_SECRET=.*$/m,
      `JWT_ACCESS_SECRET=${accessSecret}`,
    );
    apiEnvContent = apiEnvContent.replace(
      /^JWT_REFRESH_SECRET=.*$/m,
      `JWT_REFRESH_SECRET=${refreshSecret}`,
    );

    writeFileSync(API_ENV_PATH, apiEnvContent, 'utf8');
    console.log('  Created apps/api/.env with generated 64-character JWT secrets');
  }

  if (existsSync(WEB_ENV_PATH) && !force) {
    console.log(
      '  apps/web/.env.local already exists (keeping existing file; pass --force to overwrite)',
    );
  } else {
    const webEnvContent = readFileSync(WEB_ENV_EXAMPLE, 'utf8');
    writeFileSync(WEB_ENV_PATH, webEnvContent, 'utf8');
    console.log('  Created apps/web/.env.local from apps/web/.env.example');
  }
}

function startMongoDB(): void {
  console.log('[3/4] Starting MongoDB via Docker Compose...');
  const result = runCommand(['docker', 'compose', 'up', '-d', '--wait']);
  if (result.exitCode !== 0) {
    console.error('\nError: Failed to start MongoDB container via "docker compose up -d --wait".');
    console.error('Check "docker compose logs mongodb" for details.');
    process.exit(1);
  }
  console.log('  MongoDB is running and healthy on localhost:27017');
}

function seedDatabase(withSample: boolean): void {
  const seedScript = withSample ? 'seed:sample' : 'seed';
  console.log(`[4/4] Running database seed (bun run ${seedScript})...`);
  const result = runCommand(['bun', 'run', seedScript]);
  if (result.exitCode !== 0) {
    console.error(`\nError: "bun run ${seedScript}" failed.`);
    process.exit(1);
  }
}

function main(): void {
  const args = new Set(Bun.argv.slice(2));

  if (args.has('--help') || args.has('-h')) {
    printUsage();
    process.exit(0);
  }

  const withSample = args.has('--sample');
  const force = args.has('--force');

  checkDocker();
  setupEnvFiles(force);
  startMongoDB();
  seedDatabase(withSample);

  console.log(`
Setup complete.

Next steps:
  1. Start API and admin web panel: bun run dev
  2. API health check:              http://localhost:8000/api/v1/health
  3. Admin login:                   http://localhost:3000/login
     (Default credentials are configured in apps/api/.env under ADMIN_EMAIL / ADMIN_PASSWORD)
`);
}

main();

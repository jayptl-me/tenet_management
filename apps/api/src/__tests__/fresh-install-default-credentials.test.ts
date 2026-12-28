import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

// Fresh-install proof for the default-password repair (K787/K868): boot the
// real API against a brand-new database, run the sample-data seed, then try
// the repository-public default passwords against every seeded account. The
// admin must sign in only with the configured private password.

const PORT = '18231';
const BASE = `http://127.0.0.1:${PORT}/api/v1`;
const ADMIN_EMAIL = 'admin@pgmanagement.local';
const ADMIN_PASSWORD = 'fresh-install-proof-admin-password';
const INSTALL_DB = 'tenet-pw-proof';
const PUBLIC_DEFAULTS = ['password123', 'Admin@123456', 'Admin1234!'];

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const childEnv = (dbName: string) => ({
  ...process.env,
  NODE_ENV: 'test',
  MONGODB_URI: replSet!.getUri(dbName),
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  JWT_ACCESS_SECRET: 'test-access-secret-min-32-characters-long',
  JWT_REFRESH_SECRET: 'test-refresh-secret-min-32-characters-long',
  CRON_SECRET: 'test-cron-secret-min-16-chars',
  PUBLIC_API_URL: 'http://localhost:8000',
  PORT,
});

let replSet: MongoMemoryReplSet | null = null;
let server: ReturnType<typeof spawn> | null = null;
let serverOutput = '';

function runScript(
  script: string,
  args: string[],
  dbName: string,
  timeoutMs = 240_000,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('bun', [script, ...args], {
      cwd: apiDir,
      env: childEnv(dbName),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.stderr.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`${path.basename(script)} timed out\n${output.slice(-2000)}`));
    }, timeoutMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${path.basename(script)} exited ${code}\n${output.slice(-2000)}`));
      }
    });
  });
}

async function startServer(): Promise<void> {
  server = spawn('bun', ['src/index.ts'], {
    cwd: apiDir,
    env: childEnv(INSTALL_DB),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (chunk: Buffer) => {
    serverOutput += chunk.toString();
  });
  server.stderr.on('data', (chunk: Buffer) => {
    serverOutput += chunk.toString();
  });
  const started = Date.now();
  while (Date.now() - started < 60_000) {
    if (server.exitCode !== null) {
      throw new Error(`api server died during boot\n${serverOutput.slice(-2000)}`);
    }
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`api server did not become healthy in 60s\n${serverOutput.slice(-2000)}`);
}

async function login(
  email: string,
  password: string,
): Promise<{ status: number; success: boolean }> {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json()) as { success: boolean };
  return { status: res.status, success: body.success === true };
}

async function seededNonAdminUsers(
  dbName: string,
): Promise<{ email: unknown; passwordHash: unknown; isActive: unknown }[]> {
  const conn = await mongoose.createConnection(replSet!.getUri(dbName));
  try {
    const native = conn.getClient().db(dbName);
    return await native
      .collection('users')
      .find({ role: { $ne: 'admin' } }, { projection: { email: 1, passwordHash: 1, isActive: 1 } })
      .toArray();
  } finally {
    await conn.close();
  }
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ launchTimeout: 90_000 }],
  });
  await runScript(path.join(apiDir, 'src/scripts/seed.ts'), ['--with-sample-data'], INSTALL_DB);
  await startServer();
}, 420_000);

afterAll(async () => {
  if (server) {
    server.kill('SIGTERM');
    server = null;
  }
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}, 120_000);

describe('fresh install with sample data (K787 default-password repair)', () => {
  it('admin signs in only with the configured private password', async () => {
    const own = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    expect(own.status).toBe(200);
    expect(own.success).toBe(true);

    for (const candidate of PUBLIC_DEFAULTS) {
      const res = await login(ADMIN_EMAIL, candidate);
      expect(res.status, `admin accepted ${JSON.stringify(candidate)}`).not.toBe(200);
      expect(res.success, `admin accepted ${JSON.stringify(candidate)}`).toBe(false);
    }

    const empty = await fetch(`${BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: '' }),
    });
    expect(empty.status).toBe(400);
  }, 60_000);

  it('creates no sign-in-able account on a repository-public default password', async () => {
    const sampleInstall = await seededNonAdminUsers(INSTALL_DB);
    expect(sampleInstall.length, 'sample data should seed non-admin accounts').toBeGreaterThan(0);
    const active = sampleInstall.filter((u) => u.isActive !== false);
    expect(active.length, 'sample data should seed active non-admin accounts').toBeGreaterThan(0);

    // Hash level: no public default may verify against any seeded hash,
    // active or not, whichever seed script created it.
    for (const user of sampleInstall) {
      const email = String(user.email);
      for (const candidate of PUBLIC_DEFAULTS) {
        const matches = await bcrypt.compare(candidate, String(user.passwordHash));
        expect(matches, `${email} hash accepts ${JSON.stringify(candidate)}`).toBe(false);
      }
    }

    // Route level: every active seeded account must refuse the public
    // default through the real login endpoint of the running API.
    for (const user of active) {
      const email = String(user.email);
      const res = await login(email, 'password123');
      expect(res.status, `${email} signed in with the public default`).toBe(401);
      expect(res.success, `${email} signed in with the public default`).toBe(false);
    }
  }, 180_000);
});

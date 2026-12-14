import { execSync, spawn } from 'node:child_process';
import {
  closeSync,
  cpSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getGitSha, getSourceSha, REPO_ROOT, resolveAuditConfig } from './config.mjs';

export function envWithoutNodeEnv(extra = {}, baseEnv = process.env) {
  const env = { ...baseEnv, ...extra };
  delete env.NODE_ENV;
  return env;
}

export function moveDirSafe(sourceDir, destinationDir, fsOps = { renameSync, cpSync, rmSync }) {
  try {
    fsOps.renameSync(sourceDir, destinationDir);
    return { method: 'rename', destination: destinationDir };
  } catch (error) {
    if (error?.code !== 'EXDEV') throw error;
    try {
      fsOps.cpSync(sourceDir, destinationDir, { recursive: true });
    } catch (copyError) {
      fsOps.rmSync(destinationDir, { recursive: true, force: true });
      throw copyError;
    }
    fsOps.rmSync(sourceDir, { recursive: true, force: true });
    return { method: 'copy-remove', destination: destinationDir };
  }
}

function probeHostPort(port, host, timeoutMs = 400) {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host });
    let settled = false;
    const finish = (open) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

export async function isPortOpen(port) {
  const [ipv4, ipv6] = await Promise.all([
    probeHostPort(port, '127.0.0.1'),
    probeHostPort(port, '::1'),
  ]);
  return ipv4 || ipv6;
}

export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitForPortFree(port, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await isPortOpen(port))) return true;
    await sleep(150);
  }
  return !(await isPortOpen(port));
}

async function waitForHttpReady(url, port, timeoutMs, childState) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (childState?.exited) {
      throw new Error(
        `process exited prematurely with code ${childState.exitCode ?? 'unknown'} before ${url} became ready`,
      );
    }
    if (await isPortOpen(port)) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
        if (res.status < 500) return true;
      } catch {
        // Server still warming up.
      }
    }
    await sleep(250);
  }
  throw new Error(`timed out waiting for ${url} on port ${port}`);
}

function getStatePaths(pidDir = process.env.AUDIT_PID_DIR || tmpdir()) {
  mkdirSync(pidDir, { recursive: true });
  return {
    pidDir,
    stateFile: join(pidDir, 'tenet-capture-surfaces.json'),
    adminPidFile: join(pidDir, 'tenet-capture-admin.pid'),
    portalPidFile: join(pidDir, 'tenet-capture-portal.pid'),
    adminLogFile: join(pidDir, 'tenet-capture-admin.log'),
    portalLogFile: join(pidDir, 'tenet-capture-portal.log'),
  };
}

function readState(paths) {
  const state = { admin: null, portal: null };
  if (existsSync(paths.stateFile)) {
    try {
      const parsed = JSON.parse(readFileSync(paths.stateFile, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        state.admin = parsed.admin ?? null;
        state.portal = parsed.portal ?? null;
      }
    } catch {
      // Ignore corrupt state file and fall back to PID files.
    }
  }
  for (const [key, pidFile] of [
    ['admin', paths.adminPidFile],
    ['portal', paths.portalPidFile],
  ]) {
    if (!state[key]?.pid && existsSync(pidFile)) {
      const raw = Number(readFileSync(pidFile, 'utf8').trim());
      if (Number.isInteger(raw) && raw > 0) {
        state[key] = { pid: raw };
      }
    }
  }
  return state;
}

function writeState(paths, state) {
  writeFileSync(paths.stateFile, `${JSON.stringify(state, null, 2)}\n`);
  if (state.admin?.pid) writeFileSync(paths.adminPidFile, `${state.admin.pid}\n`);
  else rmSync(paths.adminPidFile, { force: true });
  if (state.portal?.pid) writeFileSync(paths.portalPidFile, `${state.portal.pid}\n`);
  else rmSync(paths.portalPidFile, { force: true });
}

function signalProcessTree(pid, signal) {
  if (!Number.isInteger(pid) || pid <= 0) return;
  try {
    process.kill(-pid, signal);
    return;
  } catch (error) {
    if (error?.code === 'ESRCH') return;
  }
  try {
    process.kill(pid, signal);
  } catch {
    // Process already exited.
  }
}

async function stopTrackedProcess(pid, port) {
  if (pid && isPidAlive(pid)) {
    signalProcessTree(pid, 'SIGTERM');
    const graceDeadline = Date.now() + 4000;
    while (Date.now() < graceDeadline && isPidAlive(pid)) {
      await sleep(150);
    }
    if (isPidAlive(pid)) {
      signalProcessTree(pid, 'SIGKILL');
      await sleep(250);
    }
  }
  if (port) {
    return waitForPortFree(port, 4000);
  }
  return !pid || !isPidAlive(pid);
}

function runCommandSync(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: options.cwd ?? REPO_ROOT,
      env: options.env ?? process.env,
      stdio: options.stdio ?? 'inherit',
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} failed (${signal ?? `exit ${code}`})`));
    });
  });
}

function spawnDetachedService(cmd, args, options) {
  const logFd = openSync(options.logFile, 'w');
  const child = spawn(cmd, args, {
    cwd: options.cwd ?? REPO_ROOT,
    env: options.env ?? process.env,
    detached: true,
    stdio: ['ignore', logFd, logFd],
  });
  closeSync(logFd);

  const state = { exited: false, exitCode: null };
  child.once('exit', (code) => {
    state.exited = true;
    state.exitCode = code;
  });

  if (!options.ephemeral) {
    child.unref();
  }

  return { child, state };
}

function checkCleanTree() {
  try {
    const dirty = execSync('git status --porcelain -- apps/web/src mobile/lib apps/api/src', {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    }).trim();
    if (dirty) {
      throw new Error(`capture build refused: product source is not the exact HEAD tree\n${dirty}`);
    }
  } catch (error) {
    if (error?.message?.startsWith('capture build refused:')) throw error;
  }
}

export async function stopSurfaces(options = {}) {
  const config = resolveAuditConfig(options);
  const paths = getStatePaths(options.pidDir);
  const state = readState(paths);
  const targetSurfaces = config.surfaces;
  const results = {};

  for (const surface of targetSurfaces) {
    const entry = state[surface];
    const port = entry?.port ?? (surface === 'admin' ? config.webPort : config.portalPort);
    const pid = entry?.pid ?? null;
    const portFree = await stopTrackedProcess(pid, port);
    state[surface] = null;
    results[surface] = {
      stoppedPid: pid,
      port,
      portFree,
    };
  }

  if (!state.admin && !state.portal) {
    rmSync(paths.stateFile, { force: true });
    rmSync(paths.adminPidFile, { force: true });
    rmSync(paths.portalPidFile, { force: true });
  } else {
    writeState(paths, state);
  }

  const allPortsFree = Object.values(results).every((item) => item.portFree);
  return {
    ok: allPortsFree,
    results,
  };
}

export async function getSurfacesStatus(options = {}) {
  const config = resolveAuditConfig(options);
  const paths = getStatePaths(options.pidDir);
  const state = readState(paths);
  const results = {};

  for (const surface of config.surfaces) {
    const entry = state[surface];
    const port = entry?.port ?? (surface === 'admin' ? config.webPort : config.portalPort);
    const url = entry?.url ?? (surface === 'admin' ? config.webBaseUrl : config.portalBaseUrl);
    const pid = entry?.pid ?? null;
    const pidAlive = pid ? isPidAlive(pid) : false;
    const portOpen = await isPortOpen(port);
    results[surface] = {
      pid,
      pidAlive,
      port,
      portOpen,
      url,
      logFile: entry?.logFile ?? (surface === 'admin' ? paths.adminLogFile : paths.portalLogFile),
      running: portOpen,
    };
  }

  return {
    stateFile: paths.stateFile,
    surfaces: results,
  };
}

export async function startSurfaces(options = {}) {
  const config = resolveAuditConfig(options);
  const paths = getStatePaths(options.pidDir);
  const surfaces = config.surfaces;
  const allowDirty = Boolean(options.allowDirty);
  const skipBuild = Boolean(options.skipBuild);
  const ephemeral = Boolean(options.ephemeral);
  const readyTimeoutMs = Number(options.readyTimeoutMs ?? 90000);

  if (!allowDirty && !skipBuild) {
    checkCleanTree();
  }

  mkdirSync(config.captureDir, { recursive: true });

  // Stop any previously managed capture servers for the requested surfaces.
  await stopSurfaces({ ...options, pidDir: paths.pidDir });

  // Verify target ports are free before building or starting.
  for (const surface of surfaces) {
    const port = surface === 'admin' ? config.webPort : config.portalPort;
    if (await isPortOpen(port)) {
      throw new Error(`capture build refused: port ${port} (${surface}) is still occupied`);
    }
  }

  const sha = getGitSha();
  const sourceSha = getSourceSha();
  const state = readState(paths);
  const spawnedChildren = [];

  try {
    if (surfaces.includes('admin')) {
      const adminDir = join(REPO_ROOT, 'apps/web');
      if (!skipBuild) {
        const nextDir = join(adminDir, '.next');
        if (existsSync(nextDir)) {
          moveDirSafe(nextDir, join(tmpdir(), `tenet-next-backup-${sha}-${Date.now()}`));
        }
        await runCommandSync('bun', ['run', 'build'], {
          cwd: adminDir,
          env: envWithoutNodeEnv(),
        });
      }

      const [adminCmd, adminArgs] = options.adminCommand
        ? [options.adminCommand[0], options.adminCommand.slice(1)]
        : ['bun', ['run', 'start']];
      const { child, state: childState } = spawnDetachedService(adminCmd, adminArgs, {
        cwd: options.adminCwd ?? adminDir,
        env: envWithoutNodeEnv({ PORT: String(config.webPort) }),
        logFile: paths.adminLogFile,
        ephemeral,
      });
      spawnedChildren.push({ surface: 'admin', pid: child.pid, port: config.webPort });

      const healthUrl = options.adminHealthUrl ?? `${config.webBaseUrl}/login`;
      await waitForHttpReady(healthUrl, config.webPort, readyTimeoutMs, childState);

      state.admin = {
        pid: child.pid,
        port: config.webPort,
        url: config.webBaseUrl,
        logFile: paths.adminLogFile,
        startedAt: new Date().toISOString(),
      };
    }

    if (surfaces.includes('portal')) {
      const mobileDir = join(REPO_ROOT, 'mobile');
      if (!skipBuild) {
        await runCommandSync(
          'flutter',
          ['build', 'web', '--release', `--dart-define=API_BASE_URL=${config.apiBaseUrl}`],
          { cwd: mobileDir },
        );
      }

      const [portalCmd, portalArgs] = options.portalCommand
        ? [options.portalCommand[0], options.portalCommand.slice(1)]
        : [
            'python3',
            [
              '-m',
              'http.server',
              String(config.portalPort),
              '--bind',
              '127.0.0.1',
              '--directory',
              join(mobileDir, 'build/web'),
            ],
          ];
      const { child, state: childState } = spawnDetachedService(portalCmd, portalArgs, {
        cwd: options.portalCwd ?? REPO_ROOT,
        env: process.env,
        logFile: paths.portalLogFile,
        ephemeral,
      });
      spawnedChildren.push({ surface: 'portal', pid: child.pid, port: config.portalPort });

      const healthUrl = options.portalHealthUrl ?? `${config.portalBaseUrl}/`;
      await waitForHttpReady(
        healthUrl,
        config.portalPort,
        Math.min(readyTimeoutMs, 30000),
        childState,
      );

      state.portal = {
        pid: child.pid,
        port: config.portalPort,
        url: config.portalBaseUrl,
        logFile: paths.portalLogFile,
        startedAt: new Date().toISOString(),
      };
    }
  } catch (error) {
    for (const item of spawnedChildren) {
      await stopTrackedProcess(item.pid, item.port);
    }
    throw error;
  }

  writeState(paths, state);

  const buildLines = [
    `sha: ${sha}`,
    `source_sha: ${sourceSha}`,
    `built_at: ${new Date().toISOString()}`,
    `admin_command: (cd apps/web && env -u NODE_ENV bun run build) && (cd apps/web && env -u NODE_ENV PORT=${config.webPort} bun run start)`,
    `portal_command: (cd mobile && flutter build web --release --dart-define=API_BASE_URL=${config.apiBaseUrl}) && python3 -m http.server ${config.portalPort} --bind 127.0.0.1 --directory mobile/build/web`,
    `admin_pid: ${state.admin?.pid ?? 'not-started'}`,
    `portal_pid: ${state.portal?.pid ?? 'not-started'}`,
  ];
  const buildPath = join(config.captureDir, 'BUILD.txt');
  writeFileSync(buildPath, `${buildLines.join('\n')}\n`);

  const result = {
    ok: true,
    buildReceipt: buildPath,
    stateFile: paths.stateFile,
    surfaces: {
      ...(surfaces.includes('admin') ? { admin: state.admin } : {}),
      ...(surfaces.includes('portal') ? { portal: state.portal } : {}),
    },
  };

  if (ephemeral) {
    let shuttingDown = false;
    const shutdown = async () => {
      if (shuttingDown) return;
      shuttingDown = true;
      await stopSurfaces({ ...options, pidDir: paths.pidDir });
      process.exit(0);
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  }

  return result;
}

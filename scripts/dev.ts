import { spawn, type ChildProcess } from 'node:child_process';
import type { Readable } from 'node:stream';

interface ServiceConfig {
  name: string;
  command: string;
  args: string[];
}

interface ManagedChild {
  name: string;
  process: ChildProcess;
  exited: boolean;
  exitPromise: Promise<void>;
}

const FORCE_KILL_TIMEOUT_MS = 5_000;

const services: ServiceConfig[] = [
  {
    name: 'api',
    command: 'bun',
    args: ['run', '--cwd', 'apps/api', 'dev'],
  },
  {
    name: 'web',
    command: 'bun',
    args: ['run', '--cwd', 'apps/web', 'dev'],
  },
];

function pipePrefixed(stream: Readable | null, prefix: string, target: NodeJS.WriteStream): void {
  if (!stream) {
    return;
  }

  let buffer = '';
  stream.setEncoding('utf8');

  stream.on('data', (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      target.write(`${prefix} ${line}\n`);
    }
  });

  stream.on('end', () => {
    if (buffer.length > 0) {
      target.write(`${prefix} ${buffer}\n`);
      buffer = '';
    }
  });
}

function signalProcessGroup(child: ChildProcess, signal: NodeJS.Signals): void {
  const pid = child.pid;
  if (!pid) {
    return;
  }

  try {
    process.kill(-pid, signal);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ESRCH') {
      return;
    }
    try {
      child.kill(signal);
    } catch {
      // Child already exited
    }
  }
}

const managed: ManagedChild[] = [];
let shuttingDown = false;
let forceKilled = false;

async function shutdown(signal: NodeJS.Signals, exitCode: number): Promise<void> {
  if (shuttingDown) {
    if (!forceKilled) {
      forceKilled = true;
      for (const entry of managed) {
        signalProcessGroup(entry.process, 'SIGKILL');
      }
    }
    return;
  }

  shuttingDown = true;

  for (const entry of managed) {
    signalProcessGroup(entry.process, signal);
  }

  const killTimer = setTimeout(() => {
    forceKilled = true;
    for (const entry of managed) {
      signalProcessGroup(entry.process, 'SIGKILL');
    }
  }, FORCE_KILL_TIMEOUT_MS);
  killTimer.unref();

  await Promise.allSettled(managed.map((entry) => entry.exitPromise));
  clearTimeout(killTimer);
  process.exit(exitCode);
}

for (const service of services) {
  const child = spawn(service.command, service.args, {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });

  const prefix = `[${service.name}]`;
  pipePrefixed(child.stdout, prefix, process.stdout);
  pipePrefixed(child.stderr, prefix, process.stderr);

  let resolveExit!: () => void;
  const exitPromise = new Promise<void>((resolve) => {
    resolveExit = resolve;
  });

  const entry: ManagedChild = {
    name: service.name,
    process: child,
    exited: false,
    exitPromise,
  };
  managed.push(entry);

  child.on('error', (err) => {
    entry.exited = true;
    resolveExit();
    if (!shuttingDown) {
      process.stderr.write(`[dev] Failed to start ${service.name}: ${err.message}\n`);
      void shutdown('SIGTERM', 1);
    }
  });

  child.on('exit', (code, signal) => {
    entry.exited = true;
    resolveExit();
    if (!shuttingDown) {
      const reason = signal ? `signal ${signal}` : `code ${code ?? 0}`;
      process.stderr.write(
        `[dev] ${service.name} exited unexpectedly (${reason}); stopping all services.\n`,
      );
      const exitCode = code && code !== 0 ? code : 1;
      void shutdown('SIGTERM', exitCode);
    }
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT', 0);
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM', 0);
});

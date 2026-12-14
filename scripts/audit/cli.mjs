#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import {
  AUDIT_DIR,
  buildAuditEnv,
  DEFAULT_API_URL,
  DEFAULT_PORTAL_URL,
  DEFAULT_WEB_URL,
  getDefaultCaptureDir,
  REPO_ROOT,
  resolveAuditConfig,
} from './config.mjs';
import { getSurfacesStatus, startSurfaces, stopSurfaces } from './surfaces.mjs';

const ROOT_HELP = `Usage: bun run audit:visual -- <subcommand> [options]

Unified visual audit CLI and surface manager for Tenet Management.

Subcommands:
  list                  Index all walk-*.mjs and capture-*.mjs audit scripts
  walk <name>           Run a walk-*.mjs script with unified environment config
  capture <name>        Run a capture-*.mjs script with unified environment config
  validate              Validate a screen sweep capture batch (writes VALIDATION.json)
  manifest              Write CAPTURES.txt sha256/byte manifests for capture batches
  surfaces <action>     Manage local admin and portal capture servers (up, down, status)

Shared flags:
  --web-url <url>       Admin web base URL (default: ${DEFAULT_WEB_URL})
  --portal-url <url>    Portal web base URL (default: ${DEFAULT_PORTAL_URL})
  --api-url <url>       API base URL (default: ${DEFAULT_API_URL})
  --capture-dir <dir>   Capture output directory (default: ${getDefaultCaptureDir()})
  --surface <list>      Target surfaces: admin, portal, or admin,portal (default: admin,portal)
  --filter <substr>     Filter scripts by name substring (for list)
  -h, --help            Show help for the root command or a subcommand

Examples:
  bun run audit:visual -- list --filter assets
  bun run audit:visual -- surfaces up
  bun run audit:visual -- capture screen-sweep
  bun run audit:visual -- walk assets-spine --capture-dir /tmp/audit-run
  bun run audit:visual -- validate --capture-dir /tmp/audit-run
  bun run audit:visual -- surfaces down
`;

const SUBCOMMAND_HELP = {
  list: `Usage: bun run audit:visual -- list [options]

List all indexed walk-*.mjs and capture-*.mjs scripts in scripts/audit/.

Options:
  --filter <substr>     Filter scripts whose name contains <substr> (case-insensitive)
  --type <kind>         Filter by script type: walk, capture, or all (default: all)
  --json                Output machine-readable JSON
  -h, --help            Show this help message

Examples:
  bun run audit:visual -- list
  bun run audit:visual -- list --filter assets
  bun run audit:visual -- list --type capture
`,
  walk: `Usage: bun run audit:visual -- walk <name> [options] [-- script-args...]

Dispatch any walk-*.mjs script with consistent WEB_BASE_URL, PORTAL_BASE_URL,
API_BASE_URL, CAPTURE_DIR, and CAPTURE_SHA environment variables.

Arguments:
  <name>                Short name (e.g. assets-spine) or filename (walk-assets-spine.mjs)

Options:
  --web-url <url>       Admin web base URL (default: ${DEFAULT_WEB_URL})
  --portal-url <url>    Portal web base URL (default: ${DEFAULT_PORTAL_URL})
  --api-url <url>       API base URL (default: ${DEFAULT_API_URL})
  --capture-dir <dir>   Capture output directory (default: ${getDefaultCaptureDir()})
  --surface <list>      Target surfaces (default: admin,portal)
  -h, --help            Show this help message

Examples:
  bun run audit:visual -- walk assets-spine
  bun run audit:visual -- walk walk-assets-spine.mjs --capture-dir /tmp/audit-run
`,
  capture: `Usage: bun run audit:visual -- capture <name> [options] [-- script-args...]

Dispatch any capture-*.mjs script with consistent WEB_BASE_URL, PORTAL_BASE_URL,
API_BASE_URL, CAPTURE_DIR, RECEIPT_DIR, CAPTURE_SHA, and SURFACES variables.

Arguments:
  <name>                Short name (e.g. screen-sweep) or filename (capture-screen-sweep.mjs)

Options:
  --web-url <url>       Admin web base URL (default: ${DEFAULT_WEB_URL})
  --portal-url <url>    Portal web base URL (default: ${DEFAULT_PORTAL_URL})
  --api-url <url>       API base URL (default: ${DEFAULT_API_URL})
  --capture-dir <dir>   Capture output directory (default: ${getDefaultCaptureDir()})
  --receipt-dir <dir>   Receipt output directory (default: same as --capture-dir)
  --surface <list>      Target surfaces: admin, portal, or admin,portal
  -h, --help            Show this help message

Examples:
  bun run audit:visual -- capture screen-sweep
  bun run audit:visual -- capture state-screens --capture-dir /tmp/audit-run
`,
  validate: `Usage: bun run audit:visual -- validate [options]

Validate a screen sweep artifact batch, write VALIDATION.json, and exit non-zero
whenever error or defect findings exist.

Options:
  --capture-dir <dir>   Artifact root directory (default: ${getDefaultCaptureDir()})
  --receipt-dir <dir>   Receipt root directory (default: same as --capture-dir)
  --json                Print full JSON validation report including findings
  -h, --help            Show this help message

Examples:
  bun run audit:visual -- validate
  bun run audit:visual -- validate --capture-dir /tmp/audit-run --json
`,
  manifest: `Usage: bun run audit:visual -- manifest [options]

Write CAPTURES.txt sha256/byte manifests for capture batch receipts and fail when
claimed light/dark pairs are missing or byte-identical.

Options:
  --capture-dir <dir>   Capture root directory (default: ${getDefaultCaptureDir()})
  --batches <list>      Comma-separated batch names (default: admin,visitor,tenant,guardian)
  -h, --help            Show this help message

Examples:
  bun run audit:visual -- manifest
  bun run audit:visual -- manifest --capture-dir /tmp/audit-run --batches admin,tenant
`,
  surfaces: `Usage: bun run audit:visual -- surfaces <up|down|status> [options]

Start, stop, or inspect local admin and portal capture servers without Linux-only
fuser or leaked background processes. Clears NODE_ENV before building/starting web.

Actions:
  up                    Build (unless --skip-build) and start capture servers
  down                  Stop managed capture servers and verify ports are free
  status                Check tracked PIDs and port reachability

Options:
  --web-url <url>       Admin web base URL (default: ${DEFAULT_WEB_URL})
  --portal-url <url>    Portal web base URL (default: ${DEFAULT_PORTAL_URL})
  --api-url <url>       API base URL (default: ${DEFAULT_API_URL})
  --capture-dir <dir>   Directory where BUILD.txt is written (default: ${getDefaultCaptureDir()})
  --surface <list>      Target surfaces: admin, portal, or admin,portal (default: admin,portal)
  --ephemeral           Keep surfaces running in foreground and stop on SIGINT/SIGTERM
  --skip-build          Start servers without rebuilding apps/web or mobile
  --allow-dirty         Allow starting surfaces with uncommitted source changes
  --json                Output machine-readable JSON
  -h, --help            Show this help message

Examples:
  bun run audit:visual -- surfaces up
  bun run audit:visual -- surfaces status
  bun run audit:visual -- surfaces down
  bun run audit:visual -- surfaces up --ephemeral --surface admin
`,
};

export function indexAuditScripts() {
  const files = readdirSync(AUDIT_DIR).sort();
  const walk = files.filter((file) => file.startsWith('walk-') && file.endsWith('.mjs'));
  const capture = files.filter((file) => file.startsWith('capture-') && file.endsWith('.mjs'));
  return { walk, capture };
}

function resolveScriptFile(kind, inputName) {
  const { walk, capture } = indexAuditScripts();
  const candidates = kind === 'walk' ? walk : capture;
  const prefix = `${kind}-`;
  const normalized = inputName.replace(/^\.\/?/, '').replace(/^scripts\/audit\//, '');
  const withExt = normalized.endsWith('.mjs') ? normalized : `${normalized}.mjs`;
  const withPrefix = withExt.startsWith(prefix) ? withExt : `${prefix}${withExt}`;

  if (candidates.includes(withPrefix)) return withPrefix;
  if (candidates.includes(withExt)) return withExt;
  return null;
}

function runNodeScript(scriptPath, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      cwd: REPO_ROOT,
      env,
      stdio: 'inherit',
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (signal) resolve(1);
      else resolve(code ?? 0);
    });
  });
}

function normalizeArgv(rawArgv) {
  const argv = [...rawArgv];
  if (argv[0] === '--') argv.shift();
  return argv;
}

function splitPassthroughArgs(argv) {
  const sepIndex = argv.indexOf('--');
  if (sepIndex === -1) return { cliArgs: argv, passthroughArgs: [] };
  return {
    cliArgs: argv.slice(0, sepIndex),
    passthroughArgs: argv.slice(sepIndex + 1),
  };
}

const HELP_OPTION = { type: 'boolean', short: 'h', default: false };

const VALID_LIST_TYPES = ['walk', 'capture', 'all'];

export const SUBCOMMAND_OPTIONS = {
  list: {
    filter: { type: 'string' },
    type: { type: 'string' },
    json: { type: 'boolean', default: false },
    help: HELP_OPTION,
  },
  walk: {
    'web-url': { type: 'string' },
    'portal-url': { type: 'string' },
    'api-url': { type: 'string' },
    'capture-dir': { type: 'string' },
    surface: { type: 'string' },
    help: HELP_OPTION,
  },
  capture: {
    'web-url': { type: 'string' },
    'portal-url': { type: 'string' },
    'api-url': { type: 'string' },
    'capture-dir': { type: 'string' },
    'receipt-dir': { type: 'string' },
    surface: { type: 'string' },
    help: HELP_OPTION,
  },
  validate: {
    'capture-dir': { type: 'string' },
    'receipt-dir': { type: 'string' },
    json: { type: 'boolean', default: false },
    help: HELP_OPTION,
  },
  manifest: {
    'capture-dir': { type: 'string' },
    batches: { type: 'string' },
    help: HELP_OPTION,
  },
  surfaces: {
    'web-url': { type: 'string' },
    'portal-url': { type: 'string' },
    'api-url': { type: 'string' },
    'capture-dir': { type: 'string' },
    surface: { type: 'string' },
    ephemeral: { type: 'boolean', default: false },
    'skip-build': { type: 'boolean', default: false },
    'allow-dirty': { type: 'boolean', default: false },
    json: { type: 'boolean', default: false },
    help: HELP_OPTION,
  },
};

async function main() {
  const argv = normalizeArgv(process.argv.slice(2));
  if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h' || argv[0] === 'help') {
    const target = argv[0] === 'help' ? argv[1] : null;
    if (target && SUBCOMMAND_HELP[target]) {
      console.log(SUBCOMMAND_HELP[target]);
    } else {
      console.log(ROOT_HELP);
    }
    return;
  }

  const subcommand = argv[0];
  if (!SUBCOMMAND_HELP[subcommand]) {
    console.error(`Unknown subcommand: ${subcommand}\n`);
    console.error(ROOT_HELP);
    process.exitCode = 1;
    return;
  }

  const { cliArgs, passthroughArgs } = splitPassthroughArgs(argv.slice(1));
  const parsed = parseArgs({
    args: cliArgs,
    options: SUBCOMMAND_OPTIONS[subcommand],
    allowPositionals: true,
    strict: true,
  });

  if (parsed.values.help) {
    console.log(SUBCOMMAND_HELP[subcommand]);
    return;
  }

  if (subcommand === 'list') {
    const index = indexAuditScripts();
    const filter = (parsed.values.filter ?? '').toLowerCase();
    const kind = (parsed.values.type ?? 'all').toLowerCase();
    if (!VALID_LIST_TYPES.includes(kind)) {
      console.error(
        `Invalid --type value "${parsed.values.type}". Allowed values: ${VALID_LIST_TYPES.join(', ')}.`,
      );
      process.exitCode = 1;
      return;
    }
    const match = (name) => !filter || name.toLowerCase().includes(filter);
    const walk = kind === 'capture' ? [] : index.walk.filter(match);
    const capture = kind === 'walk' ? [] : index.capture.filter(match);

    if (parsed.values.json) {
      console.log(
        JSON.stringify(
          {
            counts: {
              walk: walk.length,
              capture: capture.length,
              total: walk.length + capture.length,
            },
            walk,
            capture,
          },
          null,
          2,
        ),
      );
      return;
    }

    console.log(`Indexed ${walk.length} walk scripts and ${capture.length} capture scripts:\n`);
    if (capture.length > 0) {
      console.log('Capture scripts:');
      for (const file of capture) {
        const shortName = file.replace(/^capture-/, '').replace(/\.mjs$/, '');
        console.log(`  capture ${shortName} (${file})`);
      }
      console.log('');
    }
    if (walk.length > 0) {
      console.log('Walk scripts:');
      for (const file of walk) {
        const shortName = file.replace(/^walk-/, '').replace(/\.mjs$/, '');
        console.log(`  walk ${shortName} (${file})`);
      }
    }
    return;
  }

  const config = resolveAuditConfig({
    webUrl: parsed.values['web-url'],
    portalUrl: parsed.values['portal-url'],
    apiUrl: parsed.values['api-url'],
    captureDir: parsed.values['capture-dir'],
    receiptDir: parsed.values['receipt-dir'],
    surface: parsed.values.surface,
  });

  if (subcommand === 'walk' || subcommand === 'capture') {
    const scriptName = parsed.positionals[0];
    if (!scriptName) {
      console.error(`Missing script name for "${subcommand}".\n`);
      console.error(SUBCOMMAND_HELP[subcommand]);
      process.exitCode = 1;
      return;
    }
    const resolved = resolveScriptFile(subcommand, scriptName);
    if (!resolved) {
      console.error(
        `Could not find ${subcommand} script matching "${scriptName}". Run "bun run audit:visual -- list --type ${subcommand}" to see available scripts.`,
      );
      process.exitCode = 1;
      return;
    }
    const env = buildAuditEnv(config);
    const extraArgs = [...parsed.positionals.slice(1), ...passthroughArgs];
    const code = await runNodeScript(join(AUDIT_DIR, resolved), extraArgs, env);
    process.exitCode = code;
    return;
  }

  if (subcommand === 'validate') {
    const args = ['--capture-dir', config.captureDir, '--receipt-dir', config.receiptDir];
    if (parsed.values.json) args.push('--json');
    const code = await runNodeScript(
      join(AUDIT_DIR, 'validate-screen-sweep.mjs'),
      args,
      buildAuditEnv(config),
    );
    process.exitCode = code;
    return;
  }

  if (subcommand === 'manifest') {
    const env = buildAuditEnv(config);
    env.CAPTURE_ROOT = config.captureDir;
    if (parsed.values.batches) env.CAPTURE_BATCHES = parsed.values.batches;
    const code = await runNodeScript(
      join(AUDIT_DIR, 'write-capture-manifests.mjs'),
      [config.captureDir],
      env,
    );
    process.exitCode = code;
    return;
  }

  if (subcommand === 'surfaces') {
    const action = parsed.positionals[0];
    if (!action || !['up', 'down', 'status'].includes(action)) {
      console.error(`Expected surfaces action: up, down, or status.\n`);
      console.error(SUBCOMMAND_HELP.surfaces);
      process.exitCode = 1;
      return;
    }

    const surfaceOpts = {
      webUrl: config.webBaseUrl,
      portalUrl: config.portalBaseUrl,
      apiUrl: config.apiBaseUrl,
      captureDir: config.captureDir,
      surface: config.surfaces.join(','),
      ephemeral: parsed.values.ephemeral,
      skipBuild: parsed.values['skip-build'],
      allowDirty: parsed.values['allow-dirty'],
    };

    if (action === 'up') {
      const result = await startSurfaces(surfaceOpts);
      if (parsed.values.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.log(`Capture surfaces started (receipt: ${result.buildReceipt})`);
        for (const [name, info] of Object.entries(result.surfaces)) {
          console.log(`  ${name}: ${info.url} (pid ${info.pid}, log ${info.logFile})`);
        }
        if (parsed.values.ephemeral) {
          console.log('Running in ephemeral mode; press Ctrl+C or send SIGTERM to stop.');
        }
      }
      return;
    }

    if (action === 'down') {
      const result = await stopSurfaces(surfaceOpts);
      if (parsed.values.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        for (const [name, info] of Object.entries(result.results)) {
          const pidNote = info.stoppedPid ? `stopped pid ${info.stoppedPid}` : 'no tracked pid';
          const portNote = info.portFree
            ? `port ${info.port} free`
            : `port ${info.port} STILL OCCUPIED`;
          console.log(`  ${name}: ${pidNote}; ${portNote}`);
        }
      }
      if (!result.ok) process.exitCode = 1;
      return;
    }

    if (action === 'status') {
      const result = await getSurfacesStatus(surfaceOpts);
      if (parsed.values.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        for (const [name, info] of Object.entries(result.surfaces)) {
          const stateText = info.portOpen ? 'UP' : 'DOWN';
          const pidText = info.pid
            ? `pid ${info.pid} (${info.pidAlive ? 'alive' : 'stale'})`
            : 'untracked';
          console.log(`  ${name}: ${stateText} on ${info.url} [${pidText}]`);
        }
      }
    }
  }
}

const isEntrypoint =
  process.argv[1] &&
  (process.argv[1].endsWith('/cli.mjs') || process.argv[1].endsWith('\\cli.mjs'));

if (isEntrypoint) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

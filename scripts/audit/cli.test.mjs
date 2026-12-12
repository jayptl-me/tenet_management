import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  AUDIT_DIR,
  DEFAULT_API_PORT,
  DEFAULT_API_URL,
  DEFAULT_PORTAL_PORT,
  DEFAULT_PORTAL_URL,
  DEFAULT_WEB_PORT,
  DEFAULT_WEB_URL,
  REPO_ROOT,
  getDefaultCaptureDir,
  resolveAuditConfig,
} from './config.mjs';
import { indexAuditScripts } from './cli.mjs';
import {
  assertImageMagickAvailable,
  captureClippedScreenshot,
  isBinaryAvailable,
  readPngDimensions,
} from './image-crop.mjs';
import {
  envWithoutNodeEnv,
  getSurfacesStatus,
  isPortOpen,
  startSurfaces,
  stopSurfaces,
  waitForPortFree,
} from './surfaces.mjs';

function runCli(args, env = process.env) {
  return spawnSync(process.execPath, [join(AUDIT_DIR, 'cli.mjs'), ...args], {
    cwd: REPO_ROOT,
    env,
    encoding: 'utf8',
  });
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      server.close(() => resolve(addr.port));
    });
  });
}

function makeFakePng(width, height) {
  const buf = Buffer.alloc(32);
  // PNG signature
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  // IHDR length + type
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

describe('Unified visual audit CLI', () => {
  it('prints usage, flags, and examples on root --help and every subcommand --help', () => {
    const root = runCli(['--help']);
    assert.equal(root.status, 0);
    assert.match(root.stdout, /Usage:/);
    assert.match(root.stdout, /Examples:/);
    for (const sub of ['list', 'walk', 'capture', 'validate', 'manifest', 'surfaces']) {
      assert.match(root.stdout, new RegExp(`\\b${sub}\\b`));
      const subHelp = runCli([sub, '--help']);
      assert.equal(subHelp.status, 0, `${sub} --help should exit 0`);
      assert.match(subHelp.stdout, /Usage:/);
      assert.match(subHelp.stdout, /Examples:/);
    }
  });

  it('handles leading -- separator from package runners', () => {
    const res = runCli(['--', '--help']);
    assert.equal(res.status, 0);
    assert.match(res.stdout, /Unified visual audit CLI/);
  });

  it('indexes all 217 walk-*.mjs and 13 capture-*.mjs scripts and supports --filter', () => {
    const all = runCli(['list', '--json']);
    assert.equal(all.status, 0);
    const data = JSON.parse(all.stdout);
    assert.equal(data.counts.walk, 217);
    assert.equal(data.counts.capture, 13);

    const filtered = runCli(['list', '--filter', 'assets', '--json']);
    assert.equal(filtered.status, 0);
    const filteredData = JSON.parse(filtered.stdout);
    assert.ok(filteredData.walk.includes('walk-assets-spine.mjs'));
    assert.ok(
      filteredData.walk.every((name) => name.toLowerCase().includes('assets')),
      'all filtered walk scripts should match filter',
    );
  });

  it('resolves unified default ports (3000, 8080, 8000) and dynamic capture path', () => {
    const config = resolveAuditConfig({}, {});
    assert.equal(config.webPort, DEFAULT_WEB_PORT);
    assert.equal(config.portalPort, DEFAULT_PORTAL_PORT);
    assert.equal(config.apiPort, DEFAULT_API_PORT);
    assert.equal(config.webBaseUrl, DEFAULT_WEB_URL);
    assert.equal(config.portalBaseUrl, DEFAULT_PORTAL_URL);
    assert.equal(config.apiBaseUrl, DEFAULT_API_URL);
    assert.equal(config.captureDir, getDefaultCaptureDir());
    assert.match(config.captureDir, /^docs\/audit\/captures\/\d{4}-\d{2}-\d{2}-[a-f0-9]+$/);
  });

  it('has no conflicting ports, stale capture dates, fuser, or ImageMagick calls in audit scripts', () => {
    const { capture } = indexAuditScripts();
    const filesToCheck = [
      ...capture,
      'spine-lib.mjs',
      'portal-edge-lib.mjs',
      'write-capture-manifests.mjs',
      'validate-screen-sweep.mjs',
      'surfaces.mjs',
      'rebuild-capture-surfaces.sh',
    ];
    for (const file of filesToCheck) {
      const text = readFileSync(join(AUDIT_DIR, file), 'utf8');
      assert.doesNotMatch(text, /localhost:3001/, `${file} should not hardcode port 3001`);
      assert.doesNotMatch(text, /localhost:8081/, `${file} should not hardcode port 8081`);
      assert.doesNotMatch(
        text,
        /docs\/audit\/captures\/2026-12-0[1-4]/,
        `${file} should not hardcode stale 2026-12-01..04 capture paths`,
      );
      assert.doesNotMatch(text, /\bfuser\b/, `${file} should not call Linux-only fuser`);
      assert.doesNotMatch(
        text,
        /execSync\([^)]*(?:identify|convert)/,
        `${file} should not shell out to ImageMagick`,
      );
    }
  });
});

describe('validate-screen-sweep.mjs and validate subcommand', () => {
  it('writes VALIDATION.json and exits with code 1 on an empty capture directory', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tenet-audit-validate-empty-'));
    try {
      const cliRes = runCli(['validate', '--capture-dir', dir, '--json']);
      assert.equal(cliRes.status, 1);
      const validationPath = join(dir, 'VALIDATION.json');
      assert.ok(existsSync(validationPath), 'VALIDATION.json should be written');
      const report = JSON.parse(readFileSync(validationPath, 'utf8'));
      assert.ok(report.findings.length > 0, 'empty directory should produce findings');

      const directRes = spawnSync(
        process.execPath,
        [join(AUDIT_DIR, 'validate-screen-sweep.mjs'), dir, dir],
        { cwd: REPO_ROOT, encoding: 'utf8' },
      );
      assert.equal(directRes.status, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('exits 0 when all manifested light/dark captures exist and are distinct', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tenet-audit-validate-ok-'));
    try {
      for (const surface of ['web', 'portal']) {
        const sub = join(dir, surface);
        mkdirSync(sub, { recursive: true });
        const lightFile = join(sub, `${surface}-home-light.png`);
        const darkFile = join(sub, `${surface}-home-dark.png`);
        const lightBuf = Buffer.from(`light-${surface}`);
        const darkBuf = Buffer.from(`dark-${surface}`);
        writeFileSync(lightFile, lightBuf);
        writeFileSync(darkFile, darkBuf);

        const report = [
          {
            file: lightFile,
            mode: 'light',
            text: 'Clean resident copy',
            hash: createHash('sha256').update(lightBuf).digest('hex'),
          },
          {
            file: darkFile,
            mode: 'dark',
            text: 'Clean resident copy',
            hash: createHash('sha256').update(darkBuf).digest('hex'),
          },
        ];
        writeFileSync(join(sub, 'capture-report.json'), JSON.stringify(report, null, 2));
        writeFileSync(
          join(sub, 'MANIFEST.txt'),
          `${surface}-home 1440px light ${lightFile}\n${surface}-home 1440px dark ${darkFile}\n`,
        );
      }

      const res = runCli(['validate', '--capture-dir', dir]);
      assert.equal(res.status, 0);
      const validation = JSON.parse(readFileSync(join(dir, 'VALIDATION.json'), 'utf8'));
      assert.equal(validation.findings.length, 0);
      assert.equal(validation.actualImages, 4);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('supports --help on validate-screen-sweep.mjs directly', () => {
    const res = spawnSync(
      process.execPath,
      [join(AUDIT_DIR, 'validate-screen-sweep.mjs'), '--help'],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    );
    assert.equal(res.status, 0);
    assert.match(res.stdout, /Usage:/);
  });
});

describe('Cross-platform surface manager', () => {
  it('clears NODE_ENV via envWithoutNodeEnv', () => {
    const cleaned = envWithoutNodeEnv({ PORT: '3000' }, { NODE_ENV: 'production', PATH: '/bin' });
    assert.equal('NODE_ENV' in cleaned, false);
    assert.equal(cleaned.PORT, '3000');
    assert.equal(cleaned.PATH, '/bin');
  });

  it('starts, tracks status, clears NODE_ENV, and stops servers cleanly with port verification', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'tenet-audit-surfaces-'));
    const pidDir = join(tempDir, 'pids');
    const captureDir = join(tempDir, 'captures');
    const adminPort = await getFreePort();
    const portalPort = await getFreePort();

    const mockServerCode = `
      const http = require('node:http');
      const port = Number(process.argv[1]);
      const server = http.createServer((req, res) => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ nodeEnv: process.env.NODE_ENV ?? null }));
      });
      server.listen(port, '127.0.0.1');
      process.on('SIGTERM', () => server.close(() => process.exit(0)));
    `;

    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      const started = await startSurfaces({
        webUrl: `http://127.0.0.1:${adminPort}`,
        portalUrl: `http://127.0.0.1:${portalPort}`,
        captureDir,
        pidDir,
        skipBuild: true,
        allowDirty: true,
        readyTimeoutMs: 10000,
        adminCommand: [process.execPath, '-e', mockServerCode, String(adminPort)],
        portalCommand: [process.execPath, '-e', mockServerCode, String(portalPort)],
      });

      assert.equal(started.ok, true);
      assert.ok(existsSync(join(captureDir, 'BUILD.txt')));
      assert.equal(await isPortOpen(adminPort), true);
      assert.equal(await isPortOpen(portalPort), true);

      // Verify NODE_ENV was cleared in the admin process.
      const adminRes = await fetch(`http://127.0.0.1:${adminPort}/login`).then((r) => r.json());
      assert.equal(adminRes.nodeEnv, null);

      const status = await getSurfacesStatus({
        webUrl: `http://127.0.0.1:${adminPort}`,
        portalUrl: `http://127.0.0.1:${portalPort}`,
        pidDir,
      });
      assert.equal(status.surfaces.admin.portOpen, true);
      assert.equal(status.surfaces.portal.portOpen, true);

      const stopped = await stopSurfaces({
        webUrl: `http://127.0.0.1:${adminPort}`,
        portalUrl: `http://127.0.0.1:${portalPort}`,
        pidDir,
      });
      assert.equal(stopped.ok, true);
      assert.equal(stopped.results.admin.portFree, true);
      assert.equal(stopped.results.portal.portFree, true);
      assert.equal(await isPortOpen(adminPort), false);
      assert.equal(await isPortOpen(portalPort), false);
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('cleans up child processes on SIGTERM in ephemeral mode', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'tenet-audit-ephemeral-'));
    const pidDir = join(tempDir, 'pids');
    const captureDir = join(tempDir, 'captures');
    const adminPort = await getFreePort();

    const driverScript = `
      import { startSurfaces } from ${JSON.stringify(join(AUDIT_DIR, 'surfaces.mjs'))};
      const mockServer = \`
        const http = require('node:http');
        const server = http.createServer((req, res) => { res.writeHead(200); res.end('ok'); });
        server.listen(${adminPort}, '127.0.0.1');
        process.on('SIGTERM', () => server.close(() => process.exit(0)));
      \`;
      await startSurfaces({
        webUrl: 'http://127.0.0.1:${adminPort}',
        surface: 'admin',
        captureDir: ${JSON.stringify(captureDir)},
        pidDir: ${JSON.stringify(pidDir)},
        skipBuild: true,
        allowDirty: true,
        ephemeral: true,
        readyTimeoutMs: 10000,
        adminCommand: [process.execPath, '-e', mockServer],
      });
      console.log('READY');
    `;

    try {
      const child = spawn(process.execPath, ['--input-type=module', '-e', driverScript], {
        cwd: REPO_ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      await new Promise((resolve, reject) => {
        let output = '';
        child.stdout.on('data', (chunk) => {
          output += chunk.toString();
          if (output.includes('READY')) resolve();
        });
        child.once('exit', (code) => {
          if (!output.includes('READY')) reject(new Error(`driver exited early with ${code}`));
        });
      });

      assert.equal(await isPortOpen(adminPort), true);
      child.kill('SIGTERM');

      const exitCode = await new Promise((resolve) => child.once('exit', resolve));
      assert.equal(exitCode, 0);
      assert.equal(await waitForPortFree(adminPort, 5000), true);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

describe('Image crop helper without ImageMagick', () => {
  it('captures clipped screenshots using Playwright clip bounds without shelling out', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'tenet-audit-crop-'));
    try {
      const outPath = join(tempDir, 'portal-light.png');
      let capturedOpts = null;
      const fakePage = {
        viewportSize: () => ({ width: 390, height: 900 }),
        evaluate: async () => ({ width: 1200, height: 1450 }),
        screenshot: async (opts) => {
          capturedOpts = opts;
          writeFileSync(opts.path, makeFakePng(opts.clip.width, opts.clip.height));
        },
      };

      const size = await captureClippedScreenshot(fakePage, outPath, 390);
      assert.ok(size > 0);
      assert.deepEqual(capturedOpts.clip, { x: 0, y: 0, width: 390, height: 1450 });
      assert.deepEqual(readPngDimensions(outPath), { width: 390, height: 1450 });
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('reports an actionable preflight error if ImageMagick is checked when absent', () => {
    if (!isBinaryAvailable('identify') || !isBinaryAvailable('convert')) {
      assert.throws(() => assertImageMagickAvailable(), /ImageMagick binary not found/);
    }
  });
});

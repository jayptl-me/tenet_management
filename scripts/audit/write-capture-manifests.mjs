#!/usr/bin/env node
/* Write sha256/byte manifests for the screens each batch receipt claims, and
 * fail when a claimed light/dark pair is missing or byte-identical. Unlisted
 * legacy files may remain in the directory, but they are not evidence. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { resolveAuditConfig } from './config.mjs';

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`Usage: write-capture-manifests.mjs [CAPTURE_ROOT]

Write CAPTURES.txt sha256/byte manifests for the screens each batch receipt claims.
Exits with code 1 when any claimed light/dark pair is missing or byte-identical.

Environment:
  CAPTURE_ROOT / CAPTURE_DIR   Root directory containing batch subdirectories
  CAPTURE_BATCHES              Comma-separated batch names (default: admin,visitor,tenant,guardian)
`);
  process.exit(0);
}

const auditConfig = resolveAuditConfig();
const root = process.argv[2] ?? process.env.CAPTURE_ROOT ?? auditConfig.captureDir;
const batches = process.env.CAPTURE_BATCHES?.split(',').filter(Boolean) ?? [
  'admin',
  'visitor',
  'tenant',
  'guardian',
];
const sha = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
const capturedAt = new Date().toISOString();
const failures = [];
const summary = {};

for (const batch of batches) {
  const dir = `${root}/${batch}`;
  const buildPath = `${dir}/BUILD.txt`;
  if (!existsSync(buildPath)) {
    failures.push(`${batch}: missing BUILD.txt`);
    continue;
  }
  const build = readFileSync(buildPath, 'utf8');
  const line = build.split('\n').find((row) => row.startsWith('screens:'));
  const screens = line ? line.slice('screens:'.length).trim().split(',').filter(Boolean) : [];
  if (!screens.length) {
    failures.push(`${batch}: BUILD.txt has no screens list`);
    continue;
  }

  const rows = [];
  let images = 0;
  let identicalPairs = 0;
  for (const screen of screens) {
    const light = `${screen}-light.png`;
    const dark = `${screen}-dark.png`;
    for (const file of [light, dark]) {
      const path = `${dir}/${file}`;
      if (!existsSync(path)) {
        failures.push(`${batch}: missing ${file}`);
        continue;
      }
      const bytes = readFileSync(path);
      rows.push(
        `${file} sha256:${createHash('sha256').update(bytes).digest('hex')} bytes:${bytes.length}`,
      );
      images += 1;
    }
    if (existsSync(`${dir}/${light}`) && existsSync(`${dir}/${dark}`)) {
      const a = readFileSync(`${dir}/${light}`);
      const b = readFileSync(`${dir}/${dark}`);
      if (a.equals(b)) {
        identicalPairs += 1;
        failures.push(`${batch}: byte-identical light/dark pair ${screen}`);
      }
    }
  }

  const stale = readdirSync(dir).filter((file) => file.endsWith('.png')).length - images;
  writeFileSync(
    `${dir}/CAPTURES.txt`,
    [
      `capture_manifest_sha: ${sha}`,
      `captured_at: ${capturedAt}`,
      `capture_command: exact-sha ${batches.join('+')} certification batch`,
      `screens: ${screens.length}`,
      `images: ${images}`,
      `unclaimed_legacy_images_present_not_evidence: ${Math.max(0, stale)}`,
      '',
      ...rows.sort(),
      '',
    ].join('\n'),
  );
  summary[batch] = {
    screens: screens.length,
    images,
    identicalPairs,
    unclaimedLegacyImages: Math.max(0, stale),
  };
}

console.log(JSON.stringify(summary, null, 2));
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}

#!/usr/bin/env node
/* Validates a screen sweep artifact batch and writes machine-readable findings. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { resolveAuditConfig } from './config.mjs';

const HELP = `Usage: validate-screen-sweep.mjs [ARTIFACT_ROOT] [RECEIPT_ROOT] [options]

Validates a screen sweep artifact batch, writes VALIDATION.json to RECEIPT_ROOT,
and exits with code 1 whenever error or defect findings exist.

Options:
  --capture-dir <dir>   Artifact root directory (overrides default capture dir)
  --receipt-dir <dir>   Receipt root directory (defaults to artifact root)
  --json                Print the full JSON validation summary including findings
  -h, --help            Show this help message
`;

const parsed = parseArgs({
  args: process.argv.slice(2),
  options: {
    'capture-dir': { type: 'string' },
    'receipt-dir': { type: 'string' },
    json: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
  allowPositionals: true,
  strict: true,
});

if (parsed.values.help) {
  console.log(HELP);
  process.exit(0);
}

const auditConfig = resolveAuditConfig({
  captureDir: parsed.values['capture-dir'] ?? parsed.positionals[0],
  receiptDir: parsed.values['receipt-dir'] ?? parsed.positionals[1],
});
const root = auditConfig.captureDir;
const receiptRoot = auditConfig.receiptDir;
mkdirSync(receiptRoot, { recursive: true });
const findings = [];
let expectedImages = 0;
let actualImages = 0;
for (const surface of ['web', 'portal']) {
  const reportFile = `${root}/${surface}/capture-report.json`;
  if (!existsSync(reportFile)) {
    findings.push({
      severity: 'error',
      surface,
      file: reportFile,
      issue: 'missing capture report',
    });
    continue;
  }
  const report = JSON.parse(readFileSync(reportFile, 'utf8'));
  const shots = report.filter((x) => x.file);
  actualImages += shots.length;
  const grouped = new Map();
  for (const shot of shots) {
    if (!existsSync(shot.file))
      findings.push({
        severity: 'error',
        surface,
        file: shot.file,
        issue: 'manifested image is missing',
      });
    const base = shot.file.replace(/-(light|dark)\.png$/, '');
    if (!grouped.has(base)) grouped.set(base, []);
    grouped.get(base).push(shot);
    const text = shot.text ?? '';
    for (const [label, re] of [
      ['machine month', /\b20\d{2}-\d{2}\b/],
      ['raw null', /\bnull\b/i],
      ['raw object id', /\b[a-f0-9]{24}\b/],
    ]) {
      const hit = text.match(re);
      if (hit)
        findings.push({
          severity: 'defect',
          surface,
          file: shot.file,
          issue: `${label}: ${hit[0]}`,
        });
    }
  }
  expectedImages += grouped.size * 2;
  for (const [base, pair] of grouped) {
    const light = pair.find((x) => x.mode === 'light');
    const dark = pair.find((x) => x.mode === 'dark');
    if (!light || !dark)
      findings.push({ severity: 'error', surface, file: base, issue: 'screen has only one mode' });
    else if (light.hash === dark.hash)
      findings.push({
        severity: 'defect',
        surface,
        file: light.file,
        issue: 'light and dark captures are byte-identical',
      });
  }
  for (const err of report.filter((x) => x.error))
    findings.push({ severity: 'error', surface, file: err.route ?? surface, issue: err.error });
  const manifest = `${receiptRoot}/${surface}/MANIFEST.txt`;
  if (!existsSync(manifest))
    findings.push({ severity: 'error', surface, file: manifest, issue: 'missing manifest' });
  else
    for (const line of readFileSync(manifest, 'utf8').split('\n').filter(Boolean)) {
      const file = line.split(' ').at(-1);
      if (!existsSync(file))
        findings.push({
          severity: 'error',
          surface,
          file,
          issue: 'manifest names a missing artifact',
        });
    }
}
const summary = { expectedImages, actualImages, findings };
writeFileSync(`${receiptRoot}/VALIDATION.json`, `${JSON.stringify(summary, null, 2)}\n`);
if (parsed.values.json) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log(JSON.stringify({ expectedImages, actualImages, findings: findings.length }));
}
if (findings.length > 0) {
  process.exitCode = 1;
}

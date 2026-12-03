#!/usr/bin/env node
/* Validates a screen sweep artifact batch and writes machine-readable findings. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { meanColourDistance } from './image-pair-guard.mjs';

const root = process.argv[2];
const receiptRoot = process.argv[3];
if (!root || !receiptRoot)
  throw new Error('usage: validate-screen-sweep.mjs ARTIFACT_ROOT RECEIPT_ROOT');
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
    else {
      const distance = meanColourDistance(light.file, dark.file);
      if (distance < 12)
        findings.push({
          severity: 'error',
          surface,
          file: light.file,
          issue: `light/dark mean colour distance ${distance.toFixed(2)} below 12`,
        });
    }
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
console.log(JSON.stringify({ expectedImages, actualImages, findings: findings.length }));

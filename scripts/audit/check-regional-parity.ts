/**
 * The regional parity checker.
 *
 * Run from the repo root: bun run check:regional
 *
 * Two jobs:
 *
 *   1. Regenerate mobile/lib/core/config/regional_data.dart in memory and compare it with the
 *      file on disk. Dart cannot import TypeScript, so the portal and the API/admin panel read
 *      the same JSON by two routes. If the generated file drifts, the portal diverges on identity
 *      document keys, labels, presets, or phone hints.
 *   2. Validate packages/types/src/regional.json structure so presets only reference declared
 *      identity document types and valid phone validation modes.
 *
 * The rules it enforces:
 *   DART_REGIONAL_STALE    the generated Dart file does not match the JSON
 *   REGIONAL_MALFORMED     regional.json is missing required fields or presets
 *   UNKNOWN_IDENTITY_DOC   a preset references an identity doc key not in identityDocLabels
 *
 * It reads files and starts nothing: no server, no database, no network.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRegionalJson, renderDart, type RegionalJson } from './gen-regional-dart.ts';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const JSON_PATH = join(REPO_ROOT, 'packages/types/src/regional.json');
const DART_PATH = join(REPO_ROOT, 'mobile/lib/core/config/regional_data.dart');

const REQUIRED_PRESETS = ['IN', 'US', 'GB', 'INTL'] as const;
const PHONE_VALIDATION_MODES = ['country', 'e164'] as const;

interface Finding {
  rule: string;
  message: string;
}

function readText(path: string): string | null {
  if (!existsSync(path)) return null;
  return readFileSync(path, 'utf8');
}

function checkRegionalJson(json: RegionalJson): Finding[] {
  const findings: Finding[] = [];

  const docLabels = Object.entries(json.identityDocLabels);
  if (docLabels.length === 0) {
    findings.push({
      rule: 'REGIONAL_MALFORMED',
      message: 'identityDocLabels must declare at least one identity document type',
    });
  }

  const validDocs = new Set<string>();
  for (const [key, label] of docLabels) {
    if (key.trim() === '' || label.trim() === '') {
      findings.push({
        rule: 'REGIONAL_MALFORMED',
        message: `identityDocLabels entry "${key}" must have a non-empty key and label`,
      });
    } else {
      validDocs.add(key);
    }
  }

  if (json.defaultPhoneHintSuffix.trim() === '') {
    findings.push({
      rule: 'REGIONAL_MALFORMED',
      message: 'defaultPhoneHintSuffix must be non-empty',
    });
  }

  for (const requiredPreset of REQUIRED_PRESETS) {
    if (!(requiredPreset in json.presets)) {
      findings.push({
        rule: 'REGIONAL_MALFORMED',
        message: `required preset "${requiredPreset}" is missing from presets`,
      });
    }
  }

  for (const [presetKey, preset] of Object.entries(json.presets)) {
    if (preset.preset !== presetKey) {
      findings.push({
        rule: 'REGIONAL_MALFORMED',
        message: `preset "${presetKey}" declares mismatched preset field "${preset.preset}"`,
      });
    }
    if (
      !PHONE_VALIDATION_MODES.includes(
        preset.phoneValidationMode as (typeof PHONE_VALIDATION_MODES)[number],
      )
    ) {
      findings.push({
        rule: 'REGIONAL_MALFORMED',
        message: `preset "${presetKey}" declares invalid phoneValidationMode "${preset.phoneValidationMode}"`,
      });
    }
    if (preset.allowedIdentityDocTypes.length === 0) {
      findings.push({
        rule: 'REGIONAL_MALFORMED',
        message: `preset "${presetKey}" must declare at least one allowedIdentityDocTypes entry`,
      });
    }
    for (const doc of preset.allowedIdentityDocTypes) {
      if (!validDocs.has(doc)) {
        findings.push({
          rule: 'UNKNOWN_IDENTITY_DOC',
          message: `preset "${presetKey}" references unknown identity doc "${doc}"`,
        });
      }
    }
    if (!validDocs.has(preset.defaultIdentityDocType)) {
      findings.push({
        rule: 'UNKNOWN_IDENTITY_DOC',
        message: `preset "${presetKey}" defaultIdentityDocType "${preset.defaultIdentityDocType}" is not in identityDocLabels`,
      });
    } else if (!preset.allowedIdentityDocTypes.includes(preset.defaultIdentityDocType)) {
      findings.push({
        rule: 'REGIONAL_MALFORMED',
        message: `preset "${presetKey}" defaultIdentityDocType "${preset.defaultIdentityDocType}" is not in allowedIdentityDocTypes`,
      });
    }
  }

  return findings;
}

function printReport(findings: Finding[], dartStale: boolean): number {
  console.log('Regional check (packages/types/src/regional.json)');
  console.log('');

  let failureCount = 0;

  if (dartStale) {
    failureCount++;
    console.log('    [FAIL] DART_REGIONAL_STALE  mobile/lib/core/config/regional_data.dart');
    console.log('               the Dart regional data is stale, run bun run gen:regional');
  } else {
    console.log('    [ok]   DART_REGIONAL_STALE  the Dart regional data matches the JSON');
  }

  if (findings.length === 0) {
    console.log(
      '    [ok]   SCHEMA               all presets and identity document types are valid',
    );
  } else {
    for (const finding of findings) {
      console.log(`    [FAIL] ${finding.rule}  ${finding.message}`);
    }
    failureCount += findings.length;
  }

  console.log('');
  console.log(`Summary: ${failureCount} failure(s)`);
  return failureCount;
}

function main(): void {
  const json = readRegionalJson(JSON_PATH);
  const expected = renderDart(json);
  const onDisk = readText(DART_PATH);
  const dartStale = onDisk === null || onDisk !== expected;

  const findings = checkRegionalJson(json);
  const failures = printReport(findings, dartStale);
  process.exitCode = failures > 0 ? 1 : 0;
}

main();

/**
 * Regional configuration parity checker.
 *
 * Run from the repo root: bun run check:regional
 *
 * Purely static: reads files and runs in-memory checks with no running API
 * server, database, or network calls.
 *
 * Rules enforced:
 *   DART_REGIONAL_STALE      mobile/lib/core/config/regional_profile_data.g.dart is missing or stale
 *   REGIONAL_JSON_MALFORMED  packages/types/src/regional.json fails structural invariants
 *   API_SCHEMA_MISMATCH      apps/api/src/routes/appConfig.ts does not validate identity doc types against ALL_IDENTITY_DOC_TYPES
 *   PHONE_VECTOR_MISMATCH    a shared phone test vector in regional.json disagrees with TypeScript phone logic
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isValidPhoneNumber,
  normalizePhoneNumber,
  REGIONAL_PRESETS,
  type RegionalPresetKey,
} from '../../packages/types/src/regional.ts';
import {
  REGIONAL_DART_PATH,
  REGIONAL_JSON_PATH,
  readRegionalJson,
  renderRegionalDart,
  type RegionalJson,
} from './gen-regional-dart.ts';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const APP_CONFIG_ROUTE_PATH = join(REPO_ROOT, 'apps/api/src/routes/appConfig.ts');
const TS_REGIONAL_PATH = join(REPO_ROOT, 'packages/types/src/regional.ts');
const REQUIRED_PRESETS: readonly string[] = ['IN', 'US', 'GB', 'INTL'];

interface Finding {
  rule: string;
  message: string;
}

function readText(path: string): string | null {
  if (!existsSync(path)) return null;
  return readFileSync(path, 'utf8');
}

function checkRegionalSchema(json: RegionalJson): Finding[] {
  const findings: Finding[] = [];

  if (!Array.isArray(json.allIdentityDocTypes) || json.allIdentityDocTypes.length === 0) {
    findings.push({
      rule: 'REGIONAL_JSON_MALFORMED',
      message: 'allIdentityDocTypes must be a non-empty array',
    });
    return findings;
  }

  const docTypeSet = new Set<string>();
  for (const docType of json.allIdentityDocTypes) {
    if (typeof docType !== 'string' || docType.trim() === '') {
      findings.push({
        rule: 'REGIONAL_JSON_MALFORMED',
        message: 'allIdentityDocTypes contains an empty or non-string entry',
      });
      continue;
    }
    if (docTypeSet.has(docType)) {
      findings.push({
        rule: 'REGIONAL_JSON_MALFORMED',
        message: `allIdentityDocTypes declares "${docType}" more than once`,
      });
    }
    docTypeSet.add(docType);

    const label = json.identityDocLabels[docType];
    if (typeof label !== 'string' || label.trim() === '') {
      findings.push({
        rule: 'REGIONAL_JSON_MALFORMED',
        message: `identityDocLabels is missing a non-empty label for "${docType}"`,
      });
    }
  }

  for (const labelKey of Object.keys(json.identityDocLabels)) {
    if (!docTypeSet.has(labelKey)) {
      findings.push({
        rule: 'REGIONAL_JSON_MALFORMED',
        message: `identityDocLabels contains "${labelKey}" which is not in allIdentityDocTypes`,
      });
    }
  }

  for (const requiredPreset of REQUIRED_PRESETS) {
    const preset = json.presets[requiredPreset];
    if (!preset) {
      findings.push({
        rule: 'REGIONAL_JSON_MALFORMED',
        message: `presets is missing required preset "${requiredPreset}"`,
      });
      continue;
    }
    if (preset.allowedIdentityDocTypes.length === 0) {
      findings.push({
        rule: 'REGIONAL_JSON_MALFORMED',
        message: `preset "${requiredPreset}" has no allowedIdentityDocTypes`,
      });
    }
    for (const docType of preset.allowedIdentityDocTypes) {
      if (!docTypeSet.has(docType)) {
        findings.push({
          rule: 'REGIONAL_JSON_MALFORMED',
          message: `preset "${requiredPreset}" allows unknown doc type "${docType}"`,
        });
      }
    }
    if (!preset.allowedIdentityDocTypes.includes(preset.defaultIdentityDocType)) {
      findings.push({
        rule: 'REGIONAL_JSON_MALFORMED',
        message: `preset "${requiredPreset}" defaultIdentityDocType "${preset.defaultIdentityDocType}" is not in allowedIdentityDocTypes`,
      });
    }
    if (!preset.taxIdLabels.primary.trim() || !preset.taxIdLabels.secondary.trim()) {
      findings.push({
        rule: 'REGIONAL_JSON_MALFORMED',
        message: `preset "${requiredPreset}" must define non-empty taxIdLabels.primary and secondary`,
      });
    }
    if (!preset.localAuthority.label.trim() || !preset.localAuthority.statutoryNote.trim()) {
      findings.push({
        rule: 'REGIONAL_JSON_MALFORMED',
        message: `preset "${requiredPreset}" must define non-empty localAuthority.label and statutoryNote`,
      });
    }
  }

  if (!Array.isArray(json.phoneTestVectors) || json.phoneTestVectors.length === 0) {
    findings.push({
      rule: 'REGIONAL_JSON_MALFORMED',
      message: 'phoneTestVectors must be a non-empty array',
    });
  } else {
    for (const vector of json.phoneTestVectors) {
      if (!json.presets[vector.preset]) {
        findings.push({
          rule: 'REGIONAL_JSON_MALFORMED',
          message: `phoneTestVector "${vector.description}" references unknown preset "${vector.preset}"`,
        });
      }
    }
  }

  return findings;
}

function checkApiSchemaParity(json: RegionalJson): Finding[] {
  const findings: Finding[] = [];

  const tsRegional = readText(TS_REGIONAL_PATH);
  if (tsRegional === null || !tsRegional.includes("from './regional.json'")) {
    findings.push({
      rule: 'API_SCHEMA_MISMATCH',
      message: 'packages/types/src/regional.ts does not import ./regional.json',
    });
  }

  const appConfigSource = readText(APP_CONFIG_ROUTE_PATH);
  if (appConfigSource === null) {
    findings.push({
      rule: 'API_SCHEMA_MISMATCH',
      message: 'apps/api/src/routes/appConfig.ts cannot be read',
    });
    return findings;
  }

  const importsAllDocTypes =
    /import\s*\{[^}]*\bALL_IDENTITY_DOC_TYPES\b[^}]*\}\s*from\s*'@pg\/types'/s.test(
      appConfigSource,
    );
  if (!importsAllDocTypes) {
    findings.push({
      rule: 'API_SCHEMA_MISMATCH',
      message:
        "apps/api/src/routes/appConfig.ts does not import ALL_IDENTITY_DOC_TYPES from '@pg/types'",
    });
  }

  const allowedUsesCanonical =
    /allowedIdentityDocTypes\s*:\s*z\s*\.array\(\s*z\.enum\(\s*ALL_IDENTITY_DOC_TYPES\b/s.test(
      appConfigSource,
    );
  if (!allowedUsesCanonical) {
    findings.push({
      rule: 'API_SCHEMA_MISMATCH',
      message:
        'apps/api/src/routes/appConfig.ts allowedIdentityDocTypes schema does not use z.enum(ALL_IDENTITY_DOC_TYPES)',
    });
  }

  const defaultUsesCanonical =
    /defaultIdentityDocType\s*:\s*z\.enum\(\s*ALL_IDENTITY_DOC_TYPES\b/s.test(appConfigSource);
  if (!defaultUsesCanonical) {
    findings.push({
      rule: 'API_SCHEMA_MISMATCH',
      message:
        'apps/api/src/routes/appConfig.ts defaultIdentityDocType schema does not use z.enum(ALL_IDENTITY_DOC_TYPES)',
    });
  }

  if (json.allIdentityDocTypes.includes('state_id')) {
    findings.push({
      rule: 'API_SCHEMA_MISMATCH',
      message: 'regional.json must not include API-rejected doc type "state_id"',
    });
  }

  return findings;
}

function checkPhoneVectors(json: RegionalJson): Finding[] {
  const findings: Finding[] = [];
  for (const vector of json.phoneTestVectors) {
    const profile = REGIONAL_PRESETS[vector.preset as RegionalPresetKey];
    if (!profile) continue;
    const normalized = normalizePhoneNumber(vector.input, profile);
    if (normalized !== vector.expectedNormalized) {
      findings.push({
        rule: 'PHONE_VECTOR_MISMATCH',
        message: `[${vector.preset}] "${vector.description}": normalizePhoneNumber("${vector.input}") returned "${normalized}", expected "${vector.expectedNormalized}"`,
      });
    }
    const valid = isValidPhoneNumber(vector.input, profile);
    if (valid !== vector.expectedValid) {
      findings.push({
        rule: 'PHONE_VECTOR_MISMATCH',
        message: `[${vector.preset}] "${vector.description}": isValidPhoneNumber("${vector.input}") returned ${String(valid)}, expected ${String(vector.expectedValid)}`,
      });
    }
  }
  return findings;
}

function printReport(findings: Finding[], dartStale: boolean): number {
  console.log('Regional config check (packages/types/src/regional.json)');
  console.log('');

  let failureCount = 0;

  if (dartStale) {
    failureCount++;
    console.log(
      '    [FAIL] DART_REGIONAL_STALE  mobile/lib/core/config/regional_profile_data.g.dart',
    );
    console.log('               the Dart regional config is stale, run bun run gen:regional');
  } else {
    console.log('    [ok]   DART_REGIONAL_STALE  the Dart regional config matches the JSON');
  }

  if (findings.length === 0) {
    console.log(
      '    [ok]   CONTRACT             regional.json, API Zod schema, and phone vectors match',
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
  const json = readRegionalJson(REGIONAL_JSON_PATH);
  const expected = renderRegionalDart(json);
  const onDisk = readText(REGIONAL_DART_PATH);
  const dartStale = onDisk === null || onDisk !== expected;

  const findings = [
    ...checkRegionalSchema(json),
    ...checkApiSchemaParity(json),
    ...checkPhoneVectors(json),
  ];

  const failures = printReport(findings, dartStale);
  process.exitCode = failures > 0 ? 1 : 0;
}

main();

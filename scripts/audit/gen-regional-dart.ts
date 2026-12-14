/**
 * Generates the Dart side of the regional configuration data.
 *
 * Run from the repo root: bun run gen:regional
 *
 * Dart cannot import TypeScript, so the canonical regional presets, identity document labels,
 * and phone hints live in packages/types/src/regional.json and are emitted here for the Flutter
 * portal. The API and admin panel read the same JSON through packages/types/src/regional.ts.
 *
 * The script reads one file and writes one file. It starts no server, needs no database and
 * writes nothing else.
 *
 * scripts/audit/check-regional-parity.ts regenerates the same output in memory and fails when
 * the file on disk has drifted, so the clients cannot drift apart.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const JSON_PATH = join(REPO_ROOT, 'packages/types/src/regional.json');
const DART_PATH = join(REPO_ROOT, 'mobile/lib/core/config/regional_data.dart');

export interface RegionalPresetJson {
  preset: string;
  countryCode: string;
  locale: string;
  currency: string;
  callingCode: string;
  phoneValidationMode: string;
  postalCodeLabel: string;
  postalCodePattern: string;
  postalCodePlaceholder: string;
  allowedIdentityDocTypes: string[];
  defaultIdentityDocType: string;
}

export interface RegionalJson {
  identityDocLabels: Record<string, string>;
  phoneHints: Record<string, string>;
  defaultPhoneHintSuffix: string;
  presets: Record<string, RegionalPresetJson>;
}

const DART_PREAMBLE = `// GENERATED FILE - DO NOT EDIT BY HAND.
//
// Source: packages/types/src/regional.json
// Regenerate: bun run gen:regional
//
// The API and admin panel read the same JSON through packages/types/src/regional.ts, so all
// clients share one regional configuration. scripts/audit/check-regional-parity.ts fails the
// build when this file drifts from the source.
//
// ignore_for_file: lines_longer_than_80_chars

/// Immutable regional preset metadata generated from packages/types/src/regional.json.
class RegionalPresetData {
  const RegionalPresetData({
    required this.preset,
    required this.countryCode,
    required this.locale,
    required this.currency,
    required this.callingCode,
    required this.phoneValidationMode,
    required this.postalCodeLabel,
    required this.postalCodePattern,
    required this.postalCodePlaceholder,
    required this.allowedIdentityDocTypes,
    required this.defaultIdentityDocType,
  });

  final String preset;
  final String countryCode;
  final String locale;
  final String currency;
  final String callingCode;
  final String phoneValidationMode;
  final String postalCodeLabel;
  final String postalCodePattern;
  final String postalCodePlaceholder;
  final List<String> allowedIdentityDocTypes;
  final String defaultIdentityDocType;
}`;

/** Reads the regional configuration JSON from disk. */
export function readRegionalJson(path: string = JSON_PATH): RegionalJson {
  return JSON.parse(readFileSync(path, 'utf8')) as RegionalJson;
}

/** Quotes a value as a Dart single-quoted string literal. */
function dartString(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\$/g, '\\$')}'`;
}

/** Converts a preset key (e.g. IN, US, GB, INTL) to a Dart const identifier. */
function presetConstName(key: string): string {
  return `regionalPreset${key}`;
}

/** Renders one preset constant declaration. */
function renderPresetConst(key: string, preset: RegionalPresetJson): string[] {
  const allowed = preset.allowedIdentityDocTypes.map((doc) => dartString(doc)).join(', ');
  return [
    `const RegionalPresetData ${presetConstName(key)} = RegionalPresetData(`,
    `  preset: ${dartString(preset.preset)},`,
    `  countryCode: ${dartString(preset.countryCode)},`,
    `  locale: ${dartString(preset.locale)},`,
    `  currency: ${dartString(preset.currency)},`,
    `  callingCode: ${dartString(preset.callingCode)},`,
    `  phoneValidationMode: ${dartString(preset.phoneValidationMode)},`,
    `  postalCodeLabel: ${dartString(preset.postalCodeLabel)},`,
    `  postalCodePattern: ${dartString(preset.postalCodePattern)},`,
    `  postalCodePlaceholder: ${dartString(preset.postalCodePlaceholder)},`,
    `  allowedIdentityDocTypes: <String>[${allowed}],`,
    `  defaultIdentityDocType: ${dartString(preset.defaultIdentityDocType)},`,
    ');',
  ];
}

/** Renders the whole Dart regional data file. */
export function renderDart(json: RegionalJson): string {
  const lines: string[] = [DART_PREAMBLE, ''];

  const docKeys = Object.keys(json.identityDocLabels);
  lines.push('/// Canonical identity document type keys.');
  lines.push(
    `const List<String> allIdentityDocTypes = <String>[${docKeys.map((k) => dartString(k)).join(', ')}];`,
  );
  lines.push('');

  lines.push('/// Canonical identity document display labels keyed by API doc type.');
  lines.push('const Map<String, String> identityDocLabels = <String, String>{');
  for (const [key, label] of Object.entries(json.identityDocLabels)) {
    lines.push(`  ${dartString(key)}: ${dartString(label)},`);
  }
  lines.push('};', '');

  lines.push('/// Example phone number placeholders keyed by ISO country code.');
  lines.push('const Map<String, String> regionalPhoneHints = <String, String>{');
  for (const [country, hint] of Object.entries(json.phoneHints)) {
    lines.push(`  ${dartString(country)}: ${dartString(hint)},`);
  }
  lines.push('};', '');

  lines.push('/// Fallback subscriber placeholder appended to callingCode for other countries.');
  lines.push(`const String defaultPhoneHintSuffix = ${dartString(json.defaultPhoneHintSuffix)};`);
  lines.push('');

  for (const [key, preset] of Object.entries(json.presets)) {
    lines.push(...renderPresetConst(key, preset), '');
  }

  const defaultKey = 'IN' in json.presets ? 'IN' : (Object.keys(json.presets)[0] ?? 'IN');
  const defaultPreset = json.presets[defaultKey];
  if (defaultPreset !== undefined) {
    const defaultAllowed = defaultPreset.allowedIdentityDocTypes
      .map((doc) => dartString(doc))
      .join(', ');
    lines.push('/// Default regional preset fields for const constructor defaults.');
    lines.push(`const String defaultRegionalPresetKey = ${dartString(defaultPreset.preset)};`);
    lines.push(
      `const String defaultRegionalCountryCode = ${dartString(defaultPreset.countryCode)};`,
    );
    lines.push(`const String defaultRegionalLocale = ${dartString(defaultPreset.locale)};`);
    lines.push(`const String defaultRegionalCurrency = ${dartString(defaultPreset.currency)};`);
    lines.push(
      `const String defaultRegionalCallingCode = ${dartString(defaultPreset.callingCode)};`,
    );
    lines.push(
      `const String defaultRegionalPhoneValidationMode = ${dartString(defaultPreset.phoneValidationMode)};`,
    );
    lines.push(
      `const String defaultRegionalPostalCodeLabel = ${dartString(defaultPreset.postalCodeLabel)};`,
    );
    lines.push(
      `const String defaultRegionalPostalCodePlaceholder = ${dartString(defaultPreset.postalCodePlaceholder)};`,
    );
    lines.push(
      `const List<String> defaultRegionalAllowedIdentityDocTypes = <String>[${defaultAllowed}];`,
    );
    lines.push(
      `const String defaultRegionalIdentityDocType = ${dartString(defaultPreset.defaultIdentityDocType)};`,
    );
    lines.push('');
  }
  lines.push('/// Default regional preset (India).');
  lines.push(`const RegionalPresetData defaultRegionalPreset = ${presetConstName(defaultKey)};`);
  lines.push('');

  lines.push('/// Regional presets keyed by preset code.');
  lines.push(
    'const Map<String, RegionalPresetData> regionalPresets = <String, RegionalPresetData>{',
  );
  for (const key of Object.keys(json.presets)) {
    lines.push(`  ${dartString(key)}: ${presetConstName(key)},`);
  }
  lines.push('};', '');

  return lines.join('\n');
}

/** Writes the generated Dart file to disk. */
export function writeDart(content: string, path: string = DART_PATH): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
}

function main(): void {
  const content = renderDart(readRegionalJson());
  writeDart(content);
  console.log(`Wrote ${relative(REPO_ROOT, DART_PATH)}`);
}

const invokedDirectly =
  process.argv[1] !== undefined && process.argv[1].endsWith('gen-regional-dart.ts');
if (invokedDirectly) {
  main();
}

/**
 * Generates the Dart side of the regional configuration contract.
 *
 * Run from the repo root: bun run gen:regional
 *
 * Dart cannot import TypeScript, so the canonical regional presets, identity
 * document types/labels, phone placeholders, and shared phone test vectors
 * live in packages/types/src/regional.json and are emitted here for the
 * Flutter portal. The API and admin panel read the same JSON through
 * packages/types/src/regional.ts.
 *
 * scripts/audit/check-regional-parity.ts regenerates the same output in memory
 * and fails when the file on disk has drifted.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const REGIONAL_JSON_PATH = join(REPO_ROOT, 'packages/types/src/regional.json');
export const REGIONAL_DART_PATH = join(
  REPO_ROOT,
  'mobile/lib/core/config/regional_profile_data.g.dart',
);

export interface RegionalTaxIdLabelsJson {
  primary: string;
  secondary: string;
}

export interface RegionalLocalAuthorityJson {
  label: string;
  authorityName: string;
  statutoryNote: string;
}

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
  taxIdLabels: RegionalTaxIdLabelsJson;
  allowedIdentityDocTypes: string[];
  defaultIdentityDocType: string;
  localAuthority: RegionalLocalAuthorityJson;
}

export interface RegionalPhoneTestVectorJson {
  preset: string;
  input: string;
  expectedNormalized: string;
  expectedValid: boolean;
  description: string;
}

export interface RegionalJson {
  allIdentityDocTypes: string[];
  identityDocLabels: Record<string, string>;
  phonePlaceholders: Record<string, string>;
  phonePlaceholderSuffix: string;
  presets: Record<string, RegionalPresetJson>;
  phoneTestVectors: RegionalPhoneTestVectorJson[];
}

const DART_PREAMBLE = `// GENERATED FILE - DO NOT EDIT BY HAND.
//
// Source: packages/types/src/regional.json
// Regenerate: bun run gen:regional
//
// The API and admin panel read the same JSON through packages/types/src/regional.ts,
// so the resident portal and server share one regional contract.
// scripts/audit/check-regional-parity.ts fails the build when this file drifts.
//
// ignore_for_file: lines_longer_than_80_chars

/// Tax identifier labels configured for a regional profile.
class RegionalTaxIdLabels {
  const RegionalTaxIdLabels({
    required this.primary,
    required this.secondary,
  });

  final String primary;
  final String secondary;
}

/// Local authority metadata and statutory notice for a regional profile.
class RegionalLocalAuthority {
  const RegionalLocalAuthority({
    required this.label,
    required this.authorityName,
    required this.statutoryNote,
  });

  final String label;
  final String authorityName;
  final String statutoryNote;
}

/// Canonical preset defaults emitted from packages/types/src/regional.json.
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
    required this.taxIdLabels,
    required this.allowedIdentityDocTypes,
    required this.defaultIdentityDocType,
    required this.localAuthority,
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
  final RegionalTaxIdLabels taxIdLabels;
  final List<String> allowedIdentityDocTypes;
  final String defaultIdentityDocType;
  final RegionalLocalAuthority localAuthority;
}

/// Shared phone normalization and validation test vector.
class RegionalPhoneTestVector {
  const RegionalPhoneTestVector({
    required this.preset,
    required this.input,
    required this.expectedNormalized,
    required this.expectedValid,
    required this.description,
  });

  final String preset;
  final String input;
  final String expectedNormalized;
  final bool expectedValid;
  final String description;
}
`;

/** Reads the canonical regional JSON from disk. */
export function readRegionalJson(path: string = REGIONAL_JSON_PATH): RegionalJson {
  return JSON.parse(readFileSync(path, 'utf8')) as RegionalJson;
}

/** Quotes a value as a Dart single-quoted string literal, escaping \, ', and $. */
function dartString(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\$/g, '\\$')}'`;
}

function renderPreset(key: string, preset: RegionalPresetJson): string[] {
  const allowed = preset.allowedIdentityDocTypes.map((doc) => dartString(doc)).join(', ');
  return [
    `  ${dartString(key)}: RegionalPresetData(`,
    `    preset: ${dartString(preset.preset)},`,
    `    countryCode: ${dartString(preset.countryCode)},`,
    `    locale: ${dartString(preset.locale)},`,
    `    currency: ${dartString(preset.currency)},`,
    `    callingCode: ${dartString(preset.callingCode)},`,
    `    phoneValidationMode: ${dartString(preset.phoneValidationMode)},`,
    `    postalCodeLabel: ${dartString(preset.postalCodeLabel)},`,
    `    postalCodePattern: ${dartString(preset.postalCodePattern)},`,
    `    postalCodePlaceholder: ${dartString(preset.postalCodePlaceholder)},`,
    '    taxIdLabels: RegionalTaxIdLabels(',
    `      primary: ${dartString(preset.taxIdLabels.primary)},`,
    `      secondary: ${dartString(preset.taxIdLabels.secondary)},`,
    '    ),',
    `    allowedIdentityDocTypes: <String>[${allowed}],`,
    `    defaultIdentityDocType: ${dartString(preset.defaultIdentityDocType)},`,
    '    localAuthority: RegionalLocalAuthority(',
    `      label: ${dartString(preset.localAuthority.label)},`,
    `      authorityName: ${dartString(preset.localAuthority.authorityName)},`,
    `      statutoryNote: ${dartString(preset.localAuthority.statutoryNote)},`,
    '    ),',
    '  ),',
  ];
}

function renderPhoneVector(vector: RegionalPhoneTestVectorJson): string[] {
  return [
    '  RegionalPhoneTestVector(',
    `    preset: ${dartString(vector.preset)},`,
    `    input: ${dartString(vector.input)},`,
    `    expectedNormalized: ${dartString(vector.expectedNormalized)},`,
    `    expectedValid: ${vector.expectedValid ? 'true' : 'false'},`,
    `    description: ${dartString(vector.description)},`,
    '  ),',
  ];
}

/** Renders the complete Dart file deterministically. */
export function renderRegionalDart(json: RegionalJson): string {
  const lines: string[] = [DART_PREAMBLE];

  lines.push('/// Canonical identity document type keys.');
  lines.push('const List<String> allIdentityDocTypes = <String>[');
  for (const docType of json.allIdentityDocTypes) {
    lines.push(`  ${dartString(docType)},`);
  }
  lines.push('];', '');

  lines.push('/// Canonical display labels for each identity document type.');
  lines.push('const Map<String, String> identityDocLabels = <String, String>{');
  for (const [key, label] of Object.entries(json.identityDocLabels)) {
    lines.push(`  ${dartString(key)}: ${dartString(label)},`);
  }
  lines.push('};', '');

  lines.push('/// Canonical phone placeholders by country code.');
  lines.push('const Map<String, String> regionalPhonePlaceholders = <String, String>{');
  for (const [country, placeholder] of Object.entries(json.phonePlaceholders)) {
    lines.push(`  ${dartString(country)}: ${dartString(placeholder)},`);
  }
  lines.push('};', '');

  lines.push('/// Fallback subscriber placeholder suffix for unlisted countries.');
  lines.push(
    `const String regionalPhonePlaceholderSuffix = ${dartString(json.phonePlaceholderSuffix)};`,
  );
  lines.push('');

  const inPreset = json.presets['IN'];
  if (inPreset) {
    const allowedIn = inPreset.allowedIdentityDocTypes.map((doc) => dartString(doc)).join(', ');
    lines.push('/// Default (IN) preset constants for const constructors.');
    lines.push(`const String defaultRegionalPresetKey = ${dartString(inPreset.preset)};`);
    lines.push(`const String defaultRegionalCountryCode = ${dartString(inPreset.countryCode)};`);
    lines.push(`const String defaultRegionalLocale = ${dartString(inPreset.locale)};`);
    lines.push(`const String defaultRegionalCurrency = ${dartString(inPreset.currency)};`);
    lines.push(`const String defaultRegionalCallingCode = ${dartString(inPreset.callingCode)};`);
    lines.push(
      `const String defaultRegionalPhoneValidationMode = ${dartString(inPreset.phoneValidationMode)};`,
    );
    lines.push(
      `const String defaultRegionalPostalCodeLabel = ${dartString(inPreset.postalCodeLabel)};`,
    );
    lines.push(
      `const String defaultRegionalPostalCodePattern = ${dartString(inPreset.postalCodePattern)};`,
    );
    lines.push(
      `const String defaultRegionalPostalCodePlaceholder = ${dartString(inPreset.postalCodePlaceholder)};`,
    );
    lines.push('const RegionalTaxIdLabels defaultRegionalTaxIdLabels = RegionalTaxIdLabels(');
    lines.push(`  primary: ${dartString(inPreset.taxIdLabels.primary)},`);
    lines.push(`  secondary: ${dartString(inPreset.taxIdLabels.secondary)},`);
    lines.push(');');
    lines.push(
      `const List<String> defaultRegionalAllowedIdentityDocTypes = <String>[${allowedIn}];`,
    );
    lines.push(
      `const String defaultRegionalDefaultIdentityDocType = ${dartString(inPreset.defaultIdentityDocType)};`,
    );
    lines.push(
      'const RegionalLocalAuthority defaultRegionalLocalAuthority = RegionalLocalAuthority(',
    );
    lines.push(`  label: ${dartString(inPreset.localAuthority.label)},`);
    lines.push(`  authorityName: ${dartString(inPreset.localAuthority.authorityName)},`);
    lines.push(`  statutoryNote: ${dartString(inPreset.localAuthority.statutoryNote)},`);
    lines.push(');', '');
  }

  lines.push('/// Canonical regional presets keyed by preset code.');
  lines.push(
    'const Map<String, RegionalPresetData> regionalPresets = <String, RegionalPresetData>{',
  );
  for (const [key, preset] of Object.entries(json.presets)) {
    lines.push(...renderPreset(key, preset));
  }
  lines.push('};', '');

  lines.push('/// Shared phone normalization and validation parity vectors.');
  lines.push(
    'const List<RegionalPhoneTestVector> regionalPhoneTestVectors = <RegionalPhoneTestVector>[',
  );
  for (const vector of json.phoneTestVectors) {
    lines.push(...renderPhoneVector(vector));
  }
  lines.push('];', '');

  return lines.join('\n');
}

/** Writes the generated Dart file to disk. */
export function writeRegionalDart(content: string, path: string = REGIONAL_DART_PATH): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
}

function main(): void {
  const content = renderRegionalDart(readRegionalJson());
  writeRegionalDart(content);
  console.log(`Wrote ${relative(REPO_ROOT, REGIONAL_DART_PATH)}`);
}

const invokedDirectly =
  process.argv[1] !== undefined && process.argv[1].endsWith('gen-regional-dart.ts');
if (invokedDirectly) {
  main();
}

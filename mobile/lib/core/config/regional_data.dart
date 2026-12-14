// GENERATED FILE - DO NOT EDIT BY HAND.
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
}

/// Canonical identity document type keys.
const List<String> allIdentityDocTypes = <String>['aadhaar', 'passport', 'voter_id', 'driving_license', 'national_id', 'residence_permit', 'ssn_last4'];

/// Canonical identity document display labels keyed by API doc type.
const Map<String, String> identityDocLabels = <String, String>{
  'aadhaar': 'Masked Aadhaar Card',
  'passport': 'Passport',
  'voter_id': 'Voter ID',
  'driving_license': 'Driving License',
  'national_id': 'National ID',
  'residence_permit': 'Residence Permit',
  'ssn_last4': 'SSN (Last 4)',
};

/// Example phone number placeholders keyed by ISO country code.
const Map<String, String> regionalPhoneHints = <String, String>{
  'IN': '+91 98765 43210',
  'US': '+1 415 555 0199',
  'GB': '+44 7700 900123',
};

/// Fallback subscriber placeholder appended to callingCode for other countries.
const String defaultPhoneHintSuffix = '7000 000000';

const RegionalPresetData regionalPresetIN = RegionalPresetData(
  preset: 'IN',
  countryCode: 'IN',
  locale: 'en-IN',
  currency: 'INR',
  callingCode: '+91',
  phoneValidationMode: 'country',
  postalCodeLabel: 'PIN Code',
  postalCodePattern: '^\\d{6}\$',
  postalCodePlaceholder: '560001',
  allowedIdentityDocTypes: <String>['aadhaar', 'passport', 'voter_id', 'driving_license'],
  defaultIdentityDocType: 'aadhaar',
);

const RegionalPresetData regionalPresetUS = RegionalPresetData(
  preset: 'US',
  countryCode: 'US',
  locale: 'en-US',
  currency: 'USD',
  callingCode: '+1',
  phoneValidationMode: 'e164',
  postalCodeLabel: 'ZIP Code',
  postalCodePattern: '^\\d{5}(-\\d{4})?\$',
  postalCodePlaceholder: '94107',
  allowedIdentityDocTypes: <String>['driving_license', 'passport', 'national_id', 'residence_permit'],
  defaultIdentityDocType: 'driving_license',
);

const RegionalPresetData regionalPresetGB = RegionalPresetData(
  preset: 'GB',
  countryCode: 'GB',
  locale: 'en-GB',
  currency: 'GBP',
  callingCode: '+44',
  phoneValidationMode: 'e164',
  postalCodeLabel: 'Postcode',
  postalCodePattern: '^[A-Za-z]{1,2}\\d[A-Za-z\\d]?\\s?\\d[A-Za-z]{2}\$',
  postalCodePlaceholder: 'SW1A 1AA',
  allowedIdentityDocTypes: <String>['passport', 'driving_license', 'residence_permit', 'national_id'],
  defaultIdentityDocType: 'passport',
);

const RegionalPresetData regionalPresetINTL = RegionalPresetData(
  preset: 'INTL',
  countryCode: 'ZZ',
  locale: 'en-GB',
  currency: 'EUR',
  callingCode: '+44',
  phoneValidationMode: 'e164',
  postalCodeLabel: 'Postal Code',
  postalCodePattern: '^[A-Za-z0-9\\s-]{3,12}\$',
  postalCodePlaceholder: '10115',
  allowedIdentityDocTypes: <String>['passport', 'national_id', 'driving_license', 'residence_permit'],
  defaultIdentityDocType: 'passport',
);

/// Default regional preset fields for const constructor defaults.
const String defaultRegionalPresetKey = 'IN';
const String defaultRegionalCountryCode = 'IN';
const String defaultRegionalLocale = 'en-IN';
const String defaultRegionalCurrency = 'INR';
const String defaultRegionalCallingCode = '+91';
const String defaultRegionalPhoneValidationMode = 'country';
const String defaultRegionalPostalCodeLabel = 'PIN Code';
const String defaultRegionalPostalCodePlaceholder = '560001';
const List<String> defaultRegionalAllowedIdentityDocTypes = <String>['aadhaar', 'passport', 'voter_id', 'driving_license'];
const String defaultRegionalIdentityDocType = 'aadhaar';

/// Default regional preset (India).
const RegionalPresetData defaultRegionalPreset = regionalPresetIN;

/// Regional presets keyed by preset code.
const Map<String, RegionalPresetData> regionalPresets = <String, RegionalPresetData>{
  'IN': regionalPresetIN,
  'US': regionalPresetUS,
  'GB': regionalPresetGB,
  'INTL': regionalPresetINTL,
};

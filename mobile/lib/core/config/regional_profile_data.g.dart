// GENERATED FILE - DO NOT EDIT BY HAND.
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

/// Canonical identity document type keys.
const List<String> allIdentityDocTypes = <String>[
  'aadhaar',
  'passport',
  'voter_id',
  'driving_license',
  'national_id',
  'residence_permit',
  'ssn_last4',
];

/// Canonical display labels for each identity document type.
const Map<String, String> identityDocLabels = <String, String>{
  'aadhaar': 'Masked Aadhaar Card',
  'passport': 'Passport',
  'voter_id': 'Voter ID',
  'driving_license': 'Driving License',
  'national_id': 'National ID',
  'residence_permit': 'Residence Permit',
  'ssn_last4': 'SSN (Last 4)',
};

/// Canonical phone placeholders by country code.
const Map<String, String> regionalPhonePlaceholders = <String, String>{
  'IN': '+91 98765 43210',
  'US': '+1 415 555 0199',
  'GB': '+44 7700 900123',
};

/// Fallback subscriber placeholder suffix for unlisted countries.
const String regionalPhonePlaceholderSuffix = '7000 000000';

/// Default (IN) preset constants for const constructors.
const String defaultRegionalPresetKey = 'IN';
const String defaultRegionalCountryCode = 'IN';
const String defaultRegionalLocale = 'en-IN';
const String defaultRegionalCurrency = 'INR';
const String defaultRegionalCallingCode = '+91';
const String defaultRegionalPhoneValidationMode = 'country';
const String defaultRegionalPostalCodeLabel = 'PIN Code';
const String defaultRegionalPostalCodePattern = '^\\d{6}\$';
const String defaultRegionalPostalCodePlaceholder = '560001';
const RegionalTaxIdLabels defaultRegionalTaxIdLabels = RegionalTaxIdLabels(
  primary: 'GST Number',
  secondary: 'PAN Number',
);
const List<String> defaultRegionalAllowedIdentityDocTypes = <String>['aadhaar', 'passport', 'voter_id', 'driving_license'];
const String defaultRegionalDefaultIdentityDocType = 'aadhaar';
const RegionalLocalAuthority defaultRegionalLocalAuthority = RegionalLocalAuthority(
  label: 'Local Police Jurisdiction',
  authorityName: '',
  statutoryNote: 'For Mandatory Police Submission (Under Sec 223 BNS & State Police Tenant Directives)',
);

/// Canonical regional presets keyed by preset code.
const Map<String, RegionalPresetData> regionalPresets = <String, RegionalPresetData>{
  'IN': RegionalPresetData(
    preset: 'IN',
    countryCode: 'IN',
    locale: 'en-IN',
    currency: 'INR',
    callingCode: '+91',
    phoneValidationMode: 'country',
    postalCodeLabel: 'PIN Code',
    postalCodePattern: '^\\d{6}\$',
    postalCodePlaceholder: '560001',
    taxIdLabels: RegionalTaxIdLabels(
      primary: 'GST Number',
      secondary: 'PAN Number',
    ),
    allowedIdentityDocTypes: <String>['aadhaar', 'passport', 'voter_id', 'driving_license'],
    defaultIdentityDocType: 'aadhaar',
    localAuthority: RegionalLocalAuthority(
      label: 'Local Police Jurisdiction',
      authorityName: '',
      statutoryNote: 'For Mandatory Police Submission (Under Sec 223 BNS & State Police Tenant Directives)',
    ),
  ),
  'US': RegionalPresetData(
    preset: 'US',
    countryCode: 'US',
    locale: 'en-US',
    currency: 'USD',
    callingCode: '+1',
    phoneValidationMode: 'e164',
    postalCodeLabel: 'ZIP Code',
    postalCodePattern: '^\\d{5}(-\\d{4})?\$',
    postalCodePlaceholder: '94107',
    taxIdLabels: RegionalTaxIdLabels(
      primary: 'EIN / Tax ID',
      secondary: 'State Tax ID',
    ),
    allowedIdentityDocTypes: <String>['driving_license', 'passport', 'national_id', 'residence_permit'],
    defaultIdentityDocType: 'driving_license',
    localAuthority: RegionalLocalAuthority(
      label: 'Local Authority',
      authorityName: '',
      statutoryNote: 'Resident Registration & Verification Record',
    ),
  ),
  'GB': RegionalPresetData(
    preset: 'GB',
    countryCode: 'GB',
    locale: 'en-GB',
    currency: 'GBP',
    callingCode: '+44',
    phoneValidationMode: 'e164',
    postalCodeLabel: 'Postcode',
    postalCodePattern: '^[A-Za-z]{1,2}\\d[A-Za-z\\d]?\\s?\\d[A-Za-z]{2}\$',
    postalCodePlaceholder: 'SW1A 1AA',
    taxIdLabels: RegionalTaxIdLabels(
      primary: 'VAT Number',
      secondary: 'Company Registration / UTR',
    ),
    allowedIdentityDocTypes: <String>['passport', 'driving_license', 'residence_permit', 'national_id'],
    defaultIdentityDocType: 'passport',
    localAuthority: RegionalLocalAuthority(
      label: 'Local Council / Authority',
      authorityName: '',
      statutoryNote: 'Right to Rent & Resident Verification Record',
    ),
  ),
  'INTL': RegionalPresetData(
    preset: 'INTL',
    countryCode: 'ZZ',
    locale: 'en-GB',
    currency: 'EUR',
    callingCode: '+44',
    phoneValidationMode: 'e164',
    postalCodeLabel: 'Postal Code',
    postalCodePattern: '^[A-Za-z0-9\\s-]{3,12}\$',
    postalCodePlaceholder: '10115',
    taxIdLabels: RegionalTaxIdLabels(
      primary: 'Tax ID',
      secondary: 'Registration ID',
    ),
    allowedIdentityDocTypes: <String>['passport', 'national_id', 'driving_license', 'residence_permit'],
    defaultIdentityDocType: 'passport',
    localAuthority: RegionalLocalAuthority(
      label: 'Local Authority',
      authorityName: '',
      statutoryNote: 'Resident Registration & Verification Record',
    ),
  ),
};

/// Shared phone normalization and validation parity vectors.
const List<RegionalPhoneTestVector> regionalPhoneTestVectors = <RegionalPhoneTestVector>[
  RegionalPhoneTestVector(
    preset: 'IN',
    input: '9876543210',
    expectedNormalized: '+919876543210',
    expectedValid: true,
    description: 'IN 10-digit mobile',
  ),
  RegionalPhoneTestVector(
    preset: 'IN',
    input: '09876543210',
    expectedNormalized: '+919876543210',
    expectedValid: true,
    description: 'IN 0-prefixed 11-digit mobile',
  ),
  RegionalPhoneTestVector(
    preset: 'IN',
    input: '919876543210',
    expectedNormalized: '+919876543210',
    expectedValid: true,
    description: 'IN 91-prefixed 12-digit mobile',
  ),
  RegionalPhoneTestVector(
    preset: 'IN',
    input: '9198765432109',
    expectedNormalized: '+919876543210',
    expectedValid: true,
    description: 'IN 91-prefixed 13-digit slices to 12',
  ),
  RegionalPhoneTestVector(
    preset: 'IN',
    input: '+91 98765-43210',
    expectedNormalized: '+919876543210',
    expectedValid: true,
    description: 'IN formatted +91 mobile',
  ),
  RegionalPhoneTestVector(
    preset: 'IN',
    input: '+9109876543210',
    expectedNormalized: '+919876543210',
    expectedValid: true,
    description: 'IN +91 over-length slices to last 10 digits',
  ),
  RegionalPhoneTestVector(
    preset: 'IN',
    input: '5876543210',
    expectedNormalized: '5876543210',
    expectedValid: false,
    description: 'IN invalid leading subscriber digit',
  ),
  RegionalPhoneTestVector(
    preset: 'IN',
    input: '12345',
    expectedNormalized: '12345',
    expectedValid: false,
    description: 'IN too short',
  ),
  RegionalPhoneTestVector(
    preset: 'IN',
    input: '   ',
    expectedNormalized: '',
    expectedValid: false,
    description: 'IN whitespace only',
  ),
  RegionalPhoneTestVector(
    preset: 'US',
    input: '(415) 555-0199',
    expectedNormalized: '+14155550199',
    expectedValid: true,
    description: 'US formatted 10-digit local',
  ),
  RegionalPhoneTestVector(
    preset: 'US',
    input: '14155550199',
    expectedNormalized: '+14155550199',
    expectedValid: true,
    description: 'US 11-digit with calling code',
  ),
  RegionalPhoneTestVector(
    preset: 'US',
    input: '+1 415 555 0199',
    expectedNormalized: '+14155550199',
    expectedValid: true,
    description: 'US E.164 input',
  ),
  RegionalPhoneTestVector(
    preset: 'US',
    input: '04155550199',
    expectedNormalized: '+14155550199',
    expectedValid: true,
    description: 'US generic trunk-zero removal',
  ),
  RegionalPhoneTestVector(
    preset: 'US',
    input: '2345678901234',
    expectedNormalized: '2345678901234',
    expectedValid: false,
    description: 'US rejects local subscriber over 12 digits',
  ),
  RegionalPhoneTestVector(
    preset: 'GB',
    input: '07700 900123',
    expectedNormalized: '+447700900123',
    expectedValid: true,
    description: 'GB trunk-zero local mobile',
  ),
  RegionalPhoneTestVector(
    preset: 'GB',
    input: '7700900123',
    expectedNormalized: '+447700900123',
    expectedValid: true,
    description: 'GB 10-digit local mobile',
  ),
  RegionalPhoneTestVector(
    preset: 'GB',
    input: '447700900123',
    expectedNormalized: '+447700900123',
    expectedValid: true,
    description: 'GB calling-code prefixed',
  ),
  RegionalPhoneTestVector(
    preset: 'GB',
    input: '+44 7700 900123',
    expectedNormalized: '+447700900123',
    expectedValid: true,
    description: 'GB E.164 input',
  ),
  RegionalPhoneTestVector(
    preset: 'GB',
    input: '+14155550199',
    expectedNormalized: '+14155550199',
    expectedValid: true,
    description: 'GB accepts international E.164',
  ),
  RegionalPhoneTestVector(
    preset: 'GB',
    input: '7700900123456',
    expectedNormalized: '7700900123456',
    expectedValid: false,
    description: 'GB rejects local subscriber over 12 digits',
  ),
  RegionalPhoneTestVector(
    preset: 'INTL',
    input: '01512345678',
    expectedNormalized: '+441512345678',
    expectedValid: true,
    description: 'INTL generic trunk-zero removal',
  ),
  RegionalPhoneTestVector(
    preset: 'INTL',
    input: '7000123456',
    expectedNormalized: '+447000123456',
    expectedValid: true,
    description: 'INTL 10-digit local',
  ),
  RegionalPhoneTestVector(
    preset: 'INTL',
    input: '+49 30 12345678',
    expectedNormalized: '+493012345678',
    expectedValid: true,
    description: 'INTL foreign E.164',
  ),
  RegionalPhoneTestVector(
    preset: 'INTL',
    input: '123456',
    expectedNormalized: '123456',
    expectedValid: false,
    description: 'INTL too short',
  ),
  RegionalPhoneTestVector(
    preset: 'INTL',
    input: '9876543210123',
    expectedNormalized: '9876543210123',
    expectedValid: false,
    description: 'INTL rejects local subscriber over 12 digits',
  ),
];

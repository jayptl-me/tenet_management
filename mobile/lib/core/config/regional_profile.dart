import 'package:intl/intl.dart';

import 'regional_profile_data.g.dart';

export 'regional_profile_data.g.dart'
    show
        RegionalLocalAuthority,
        RegionalPresetData,
        RegionalTaxIdLabels,
        allIdentityDocTypes,
        identityDocLabels,
        regionalPresets;

/// Regional configuration hydrated from public `GET /app-config`.
/// Defaults to the India (`IN`) profile for backward compatibility.
class RegionalProfile {
  const RegionalProfile({
    this.preset = defaultRegionalPresetKey,
    this.countryCode = defaultRegionalCountryCode,
    this.locale = defaultRegionalLocale,
    this.currency = defaultRegionalCurrency,
    this.callingCode = defaultRegionalCallingCode,
    this.phoneValidationMode = defaultRegionalPhoneValidationMode,
    this.postalCodeLabel = defaultRegionalPostalCodeLabel,
    this.postalCodePattern = defaultRegionalPostalCodePattern,
    this.postalCodePlaceholder = defaultRegionalPostalCodePlaceholder,
    this.taxIdLabels = defaultRegionalTaxIdLabels,
    this.allowedIdentityDocTypes = defaultRegionalAllowedIdentityDocTypes,
    this.defaultIdentityDocType = defaultRegionalDefaultIdentityDocType,
    this.localAuthority = defaultRegionalLocalAuthority,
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

  static const RegionalProfile defaultProfile = RegionalProfile();

  /// Active property regional profile, kept synced on `GET /app-config` bootstrap
  /// for non-widget helpers such as `formatMoney`.
  static RegionalProfile active = defaultProfile;

  static const Map<String, String> _currencySymbols = {
    'INR': '₹',
    'USD': r'$',
    'GBP': '£',
    'EUR': '€',
    'AUD': r'A$',
    'CAD': r'CA$',
    'SGD': r'S$',
    'AED': 'AED ',
  };

  /// Returns a [RegionalProfile] hydrated from a generated preset key.
  /// Falls back to the `IN` preset when [presetKey] is unknown.
  factory RegionalProfile.fromPreset(String presetKey) {
    final data = regionalPresets[presetKey] ?? regionalPresets['IN']!;
    return RegionalProfile(
      preset: data.preset,
      countryCode: data.countryCode,
      locale: data.locale,
      currency: data.currency,
      callingCode: data.callingCode,
      phoneValidationMode: data.phoneValidationMode,
      postalCodeLabel: data.postalCodeLabel,
      postalCodePattern: data.postalCodePattern,
      postalCodePlaceholder: data.postalCodePlaceholder,
      taxIdLabels: data.taxIdLabels,
      allowedIdentityDocTypes: data.allowedIdentityDocTypes,
      defaultIdentityDocType: data.defaultIdentityDocType,
      localAuthority: data.localAuthority,
    );
  }

  static String identityDocLabel(String docType) {
    return identityDocLabels[docType] ?? docType.replaceAll('_', ' ');
  }

  String get intlLocale => locale.replaceAll('-', '_');

  String get currencySymbol =>
      _currencySymbols[currency.toUpperCase()] ?? '$currency ';

  String get phoneHint {
    final direct = regionalPhonePlaceholders[countryCode.toUpperCase()];
    if (direct != null) return direct;
    return '$callingCode $regionalPhonePlaceholderSuffix';
  }

  String get phoneErrorMessage {
    if (phoneValidationMode == 'country' && countryCode.toUpperCase() == 'IN') {
      return 'Must be a valid Indian mobile number (+91 followed by 10 digits)';
    }
    return 'Must be a valid E.164 phone number (e.g. $callingCode followed by subscriber digits)';
  }

  factory RegionalProfile.fromJson(Map<String, dynamic>? json) {
    if (json == null || json.isEmpty) return defaultProfile;

    final rawPreset = json['preset']?.toString().trim();
    final basePreset = (rawPreset != null && regionalPresets.containsKey(rawPreset))
        ? regionalPresets[rawPreset]!
        : regionalPresets['IN']!;

    final rawAllowed = json['allowedIdentityDocTypes'];
    final allowed = rawAllowed is List
        ? rawAllowed
            .map((e) => e.toString().trim())
            .where((e) => e.isNotEmpty)
            .toList()
        : basePreset.allowedIdentityDocTypes;
    final safeAllowed =
        allowed.isNotEmpty ? allowed : basePreset.allowedIdentityDocTypes;
    final rawDefaultDoc = json['defaultIdentityDocType']?.toString().trim();
    final safeDefaultDoc =
        rawDefaultDoc != null && safeAllowed.contains(rawDefaultDoc)
            ? rawDefaultDoc
            : safeAllowed.first;

    final rawMode = json['phoneValidationMode']?.toString().trim();
    final safeMode = rawMode == 'e164' || rawMode == 'country'
        ? rawMode!
        : basePreset.phoneValidationMode;

    final rawTax = json['taxIdLabels'];
    final taxMap = rawTax is Map ? Map<String, dynamic>.from(rawTax) : null;
    final primaryTax = taxMap?['primary']?.toString().trim();
    final secondaryTax = taxMap?['secondary']?.toString().trim();
    final taxIdLabels = RegionalTaxIdLabels(
      primary: primaryTax != null && primaryTax.isNotEmpty
          ? primaryTax
          : basePreset.taxIdLabels.primary,
      secondary: secondaryTax != null && secondaryTax.isNotEmpty
          ? secondaryTax
          : basePreset.taxIdLabels.secondary,
    );

    final rawAuthority = json['localAuthority'];
    final authorityMap =
        rawAuthority is Map ? Map<String, dynamic>.from(rawAuthority) : null;
    final authorityLabel = authorityMap?['label']?.toString().trim();
    final hasAuthorityName =
        authorityMap != null && authorityMap.containsKey('authorityName');
    final hasStatutoryNote =
        authorityMap != null && authorityMap.containsKey('statutoryNote');
    final localAuthority = RegionalLocalAuthority(
      label: authorityLabel != null && authorityLabel.isNotEmpty
          ? authorityLabel
          : basePreset.localAuthority.label,
      authorityName: hasAuthorityName
          ? (authorityMap['authorityName']?.toString().trim() ?? '')
          : basePreset.localAuthority.authorityName,
      statutoryNote: hasStatutoryNote
          ? (authorityMap['statutoryNote']?.toString().trim() ?? '')
          : basePreset.localAuthority.statutoryNote,
    );

    return RegionalProfile(
      preset: rawPreset != null && rawPreset.isNotEmpty
          ? rawPreset
          : basePreset.preset,
      countryCode: json['countryCode']?.toString().trim().isNotEmpty == true
          ? json['countryCode'].toString().trim().toUpperCase()
          : basePreset.countryCode,
      locale: json['locale']?.toString().trim().isNotEmpty == true
          ? json['locale'].toString().trim()
          : basePreset.locale,
      currency: json['currency']?.toString().trim().isNotEmpty == true
          ? json['currency'].toString().trim().toUpperCase()
          : basePreset.currency,
      callingCode: json['callingCode']?.toString().trim().isNotEmpty == true
          ? json['callingCode'].toString().trim()
          : basePreset.callingCode,
      phoneValidationMode: safeMode,
      postalCodeLabel:
          json['postalCodeLabel']?.toString().trim().isNotEmpty == true
              ? json['postalCodeLabel'].toString().trim()
              : basePreset.postalCodeLabel,
      postalCodePattern:
          json['postalCodePattern']?.toString().trim().isNotEmpty == true
              ? json['postalCodePattern'].toString().trim()
              : basePreset.postalCodePattern,
      postalCodePlaceholder:
          json['postalCodePlaceholder']?.toString().trim().isNotEmpty == true
              ? json['postalCodePlaceholder'].toString().trim()
              : basePreset.postalCodePlaceholder,
      taxIdLabels: taxIdLabels,
      allowedIdentityDocTypes: safeAllowed,
      defaultIdentityDocType: safeDefaultDoc,
      localAuthority: localAuthority,
    );
  }

  String formatMoney(num? amount) {
    final value = amount ?? 0;
    final hasDecimals = (value.toDouble() % 1).abs() > 0.001;
    final decimalDigits = hasDecimals ? 2 : 0;
    try {
      return NumberFormat.currency(
        locale: intlLocale,
        symbol: currencySymbol,
        decimalDigits: decimalDigits,
      ).format(value);
    } catch (_) {
      return NumberFormat.currency(
        locale: 'en_US',
        symbol: currencySymbol,
        decimalDigits: decimalDigits,
      ).format(value);
    }
  }

  /// Normalizes a phone number string using the exact rules in
  /// `packages/types/src/regional.ts` (`normalizePhoneNumber`).
  String normalizePhone(String input) {
    final trimmed = input.trim();
    if (trimmed.isEmpty) return '';

    final ccDigits = callingCode.replaceAll(RegExp(r'\D'), '');
    final digits = trimmed.replaceAll(RegExp(r'\D'), '');
    final upperCountry = countryCode.toUpperCase();

    if (trimmed.startsWith('+')) {
      if (upperCountry == 'IN' &&
          ccDigits == '91' &&
          trimmed.startsWith('+91')) {
        if (digits.length == 12) return '+$digits';
        if (digits.length > 12) {
          return '+91${digits.substring(digits.length - 10)}';
        }
      }
      return digits.isNotEmpty ? '+$digits' : trimmed;
    }

    // India-specific local formats
    if (upperCountry == 'IN' && ccDigits == '91') {
      if (digits.length == 10 && RegExp(r'^[6-9]').hasMatch(digits)) {
        return '+91$digits';
      }
      if (digits.length == 11 &&
          digits.startsWith('0') &&
          RegExp(r'^[6-9]').hasMatch(digits.substring(1))) {
        return '+91${digits.substring(1)}';
      }
      if (digits.length == 12 &&
          digits.startsWith('91') &&
          RegExp(r'^[6-9]').hasMatch(digits.substring(2))) {
        return '+$digits';
      }
      if (digits.length == 13 && digits.startsWith('91')) {
        return '+${digits.substring(0, 12)}';
      }
      return trimmed;
    }

    // Generic international local-number normalization
    if (ccDigits.isNotEmpty &&
        digits.startsWith(ccDigits) &&
        digits.length >= ccDigits.length + 7) {
      return '+$digits';
    }
    final withoutTrunkZero = digits.startsWith('0') && digits.length >= 9
        ? digits.substring(1)
        : digits;
    if (ccDigits.isNotEmpty &&
        withoutTrunkZero.length >= 7 &&
        withoutTrunkZero.length <= 12) {
      return '+$ccDigits$withoutTrunkZero';
    }

    return trimmed;
  }

  bool isValidPhone(String input) {
    final normalized = normalizePhone(input);
    if (phoneValidationMode == 'country' && countryCode.toUpperCase() == 'IN') {
      return RegExp(r'^\+91[6-9]\d{9}$').hasMatch(normalized);
    }
    return RegExp(r'^\+[1-9]\d{6,14}$').hasMatch(normalized);
  }
}

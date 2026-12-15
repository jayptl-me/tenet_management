import 'package:intl/intl.dart';

import 'regional_data.dart';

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
    this.postalCodePlaceholder = defaultRegionalPostalCodePlaceholder,
    this.allowedIdentityDocTypes = defaultRegionalAllowedIdentityDocTypes,
    this.defaultIdentityDocType = defaultRegionalIdentityDocType,
  });

  RegionalProfile.fromPreset(RegionalPresetData data)
      : preset = data.preset,
        countryCode = data.countryCode,
        locale = data.locale,
        currency = data.currency,
        callingCode = data.callingCode,
        phoneValidationMode = data.phoneValidationMode,
        postalCodeLabel = data.postalCodeLabel,
        postalCodePlaceholder = data.postalCodePlaceholder,
        allowedIdentityDocTypes = data.allowedIdentityDocTypes,
        defaultIdentityDocType = data.defaultIdentityDocType;

  final String preset;
  final String countryCode;
  final String locale;
  final String currency;
  final String callingCode;
  final String phoneValidationMode;
  final String postalCodeLabel;
  final String postalCodePlaceholder;
  final List<String> allowedIdentityDocTypes;
  final String defaultIdentityDocType;

  static const RegionalProfile defaultProfile = RegionalProfile();

  /// Active property regional profile, updated on `GET /app-config` bootstrap.
  static RegionalProfile active = defaultProfile;

  static String identityDocLabel(String docType) {
    return identityDocLabels[docType] ?? docType.replaceAll('_', ' ');
  }

  String get intlLocale => locale.replaceAll('-', '_');

  String get currencySymbol {
    final code = currency.toUpperCase();
    try {
      return NumberFormat.simpleCurrency(
        locale: intlLocale,
        name: code,
      ).currencySymbol;
    } catch (_) {
      try {
        return NumberFormat.simpleCurrency(
          locale: 'en_US',
          name: code,
        ).currencySymbol;
      } catch (_) {
        return code;
      }
    }
  }

  String get phoneHint {
    return regionalPhoneHints[countryCode.toUpperCase()] ??
        '$callingCode $defaultPhoneHintSuffix';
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
        : defaultRegionalPreset;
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
    final rawPhoneMode = json['phoneValidationMode']?.toString().trim();
    final phoneMode = (rawPhoneMode == 'e164' || rawPhoneMode == 'country')
        ? rawPhoneMode!
        : basePreset.phoneValidationMode;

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
      phoneValidationMode: phoneMode,
      postalCodeLabel:
          json['postalCodeLabel']?.toString().trim().isNotEmpty == true
              ? json['postalCodeLabel'].toString().trim()
              : basePreset.postalCodeLabel,
      postalCodePlaceholder:
          json['postalCodePlaceholder']?.toString().trim().isNotEmpty == true
              ? json['postalCodePlaceholder'].toString().trim()
              : basePreset.postalCodePlaceholder,
      allowedIdentityDocTypes: safeAllowed,
      defaultIdentityDocType: safeDefaultDoc,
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

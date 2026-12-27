import 'package:intl/intl.dart';

/// Regional configuration hydrated from public `GET /app-config`.
/// Defaults to the India (`IN`) profile for backward compatibility.
class RegionalProfile {
  const RegionalProfile({
    this.preset = 'IN',
    this.countryCode = 'IN',
    this.locale = 'en-IN',
    this.currency = 'INR',
    this.callingCode = '+91',
    this.phoneValidationMode = 'country',
    this.demoMode = false,
    this.postalCodeLabel = 'PIN Code',
    this.postalCodePlaceholder = '560001',
    this.allowedIdentityDocTypes = const [
      'aadhaar',
      'passport',
      'voter_id',
      'driving_license',
    ],
    this.defaultIdentityDocType = 'aadhaar',
  });

  final String preset;
  final String countryCode;
  final String locale;
  final String currency;
  final String callingCode;
  final String phoneValidationMode;
  final bool demoMode;
  final String postalCodeLabel;
  final String postalCodePlaceholder;
  final List<String> allowedIdentityDocTypes;
  final String defaultIdentityDocType;

  static const RegionalProfile defaultProfile = RegionalProfile();

  /// Active property regional profile, updated on `GET /app-config` bootstrap.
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

  static const Map<String, String> _identityDocLabels = {
    'aadhaar': 'Masked Aadhaar Card',
    'passport': 'Passport',
    'voter_id': 'Voter ID (EPIC)',
    'driving_license': 'Driving License',
    'national_id': 'National ID Card',
    'residence_permit': 'Residence Permit',
    'state_id': 'State / Government ID',
  };

  static String identityDocLabel(String docType) {
    return _identityDocLabels[docType] ?? docType;
  }

  String get intlLocale => locale.replaceAll('-', '_');

  String get currencySymbol => _currencySymbols[currency.toUpperCase()] ?? '$currency ';

  String get phoneHint {
    switch (countryCode.toUpperCase()) {
      case 'IN':
        return '+91 00000 00001';
      case 'US':
        return '+1 415 555 0199';
      case 'GB':
        return '+44 7700 900123';
      default:
        return '$callingCode 555 0100';
    }
  }

  String get phoneErrorMessage {
    if (phoneValidationMode == 'country' && countryCode.toUpperCase() == 'IN') {
      return 'Enter a valid mobile number (e.g. +91 00000 00001)';
    }
    return 'Enter a valid phone number in international format (e.g. $phoneHint)';
  }

  factory RegionalProfile.fromJson(Map<String, dynamic>? json) {
    if (json == null || json.isEmpty) return defaultProfile;
    final rawAllowed = json['allowedIdentityDocTypes'];
    final allowed = rawAllowed is List
        ? rawAllowed
            .map((e) => e.toString().trim())
            .where((e) => e.isNotEmpty)
            .toList()
        : defaultProfile.allowedIdentityDocTypes;
    final safeAllowed =
        allowed.isNotEmpty ? allowed : defaultProfile.allowedIdentityDocTypes;
    final rawDefaultDoc = json['defaultIdentityDocType']?.toString().trim();
    final safeDefaultDoc =
        rawDefaultDoc != null && safeAllowed.contains(rawDefaultDoc)
            ? rawDefaultDoc
            : safeAllowed.first;

    return RegionalProfile(
      preset: json['preset']?.toString().trim().isNotEmpty == true
          ? json['preset'].toString().trim()
          : defaultProfile.preset,
      countryCode: json['countryCode']?.toString().trim().isNotEmpty == true
          ? json['countryCode'].toString().trim().toUpperCase()
          : defaultProfile.countryCode,
      locale: json['locale']?.toString().trim().isNotEmpty == true
          ? json['locale'].toString().trim()
          : defaultProfile.locale,
      currency: json['currency']?.toString().trim().isNotEmpty == true
          ? json['currency'].toString().trim().toUpperCase()
          : defaultProfile.currency,
      callingCode: json['callingCode']?.toString().trim().isNotEmpty == true
          ? json['callingCode'].toString().trim()
          : defaultProfile.callingCode,
      phoneValidationMode:
          json['phoneValidationMode']?.toString().trim() == 'e164'
              ? 'e164'
              : 'country',
      demoMode: json['demoMode'] == true,
      postalCodeLabel:
          json['postalCodeLabel']?.toString().trim().isNotEmpty == true
              ? json['postalCodeLabel'].toString().trim()
              : defaultProfile.postalCodeLabel,
      postalCodePlaceholder:
          json['postalCodePlaceholder']?.toString().trim().isNotEmpty == true
              ? json['postalCodePlaceholder'].toString().trim()
              : defaultProfile.postalCodePlaceholder,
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
    final digits = trimmed.replaceAll(RegExp(r'\D'), '');
    if (trimmed.startsWith('+')) {
      return digits.isNotEmpty ? '+$digits' : trimmed;
    }
    final codeDigits = callingCode.replaceAll(RegExp(r'\D'), '');
    if (countryCode.toUpperCase() == 'IN') {
      if (digits.length == 10 &&
          (RegExp(r'^[6-9]').hasMatch(digits) ||
              RegExp(r'^00\d{8}
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
    }
    return trimmed;
  }

  bool isValidPhone(String input) {
    final normalized = normalizePhone(input);
    if (demoMode && RegExp(r'^\+9100\d{8}
}
).hasMatch(digits))) {
        return '+91$digits';
      }
      if (digits.length == 11 &&
          digits.startsWith('0') &&
          (RegExp(r'^[6-9]').hasMatch(digits.substring(1)) ||
              RegExp(r'^00\d{8}
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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
).hasMatch(digits.substring(1)))) {
        return '+91${digits.substring(1)}';
      }
      if (digits.length == 12 &&
          digits.startsWith('91') &&
          (RegExp(r'^[6-9]').hasMatch(digits.substring(2)) ||
              RegExp(r'^00\d{8}
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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
).hasMatch(digits.substring(2)))) {
        return '+$digits';
      }
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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
).hasMatch(normalized)) return true;
    if (phoneValidationMode == 'country' && countryCode.toUpperCase() == 'IN') {
      return RegExp(r'^\+91[6-9]\d{9}
}
).hasMatch(digits))) {
        return '+91$digits';
      }
      if (digits.length == 11 &&
          digits.startsWith('0') &&
          (RegExp(r'^[6-9]').hasMatch(digits.substring(1)) ||
              RegExp(r'^00\d{8}
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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
).hasMatch(digits.substring(1)))) {
        return '+91${digits.substring(1)}';
      }
      if (digits.length == 12 &&
          digits.startsWith('91') &&
          (RegExp(r'^[6-9]').hasMatch(digits.substring(2)) ||
              RegExp(r'^00\d{8}
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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
).hasMatch(digits.substring(2)))) {
        return '+$digits';
      }
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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
).hasMatch(normalized);
    }
    return RegExp(r'^\+[1-9]\d{6,14}
}
).hasMatch(digits))) {
        return '+91$digits';
      }
      if (digits.length == 11 &&
          digits.startsWith('0') &&
          (RegExp(r'^[6-9]').hasMatch(digits.substring(1)) ||
              RegExp(r'^00\d{8}
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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
).hasMatch(digits.substring(1)))) {
        return '+91${digits.substring(1)}';
      }
      if (digits.length == 12 &&
          digits.startsWith('91') &&
          (RegExp(r'^[6-9]').hasMatch(digits.substring(2)) ||
              RegExp(r'^00\d{8}
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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
).hasMatch(digits.substring(2)))) {
        return '+$digits';
      }
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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
).hasMatch(normalized);
  }
}
).hasMatch(digits))) {
        return '+91$digits';
      }
      if (digits.length == 11 &&
          digits.startsWith('0') &&
          (RegExp(r'^[6-9]').hasMatch(digits.substring(1)) ||
              RegExp(r'^00\d{8}
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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
).hasMatch(digits.substring(1)))) {
        return '+91${digits.substring(1)}';
      }
      if (digits.length == 12 &&
          digits.startsWith('91') &&
          (RegExp(r'^[6-9]').hasMatch(digits.substring(2)) ||
              RegExp(r'^00\d{8}
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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
).hasMatch(digits.substring(2)))) {
        return '+$digits';
      }
    }
    if (countryCode.toUpperCase() == 'US') {
      if (digits.length == 10) return '+1$digits';
      if (digits.length == 11 && digits.startsWith('1')) return '+$digits';
    }
    if (countryCode.toUpperCase() == 'GB') {
      if (digits.length == 11 && digits.startsWith('0')) {
        return '+44${digits.substring(1)}';
      }
      if (digits.length == 10 && digits.startsWith('7')) {
        return '+44$digits';
      }
      if (digits.length == 12 && digits.startsWith('44')) return '+$digits';
    }
    if (codeDigits.isNotEmpty &&
        digits.length >= 7 &&
        digits.length <= 15 &&
        !digits.startsWith(codeDigits)) {
      return '+$codeDigits$digits';
    }
    if (digits.length >= 7 && digits.length <= 15) {
      return '+$digits';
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

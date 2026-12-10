class ApiException implements Exception {
  ApiException({
    required this.message,
    this.code,
    this.statusCode,
  });

  final String message;
  final String? code;
  final int? statusCode;

  /// True when API returned feature-flag gate (403 FEATURE_DISABLED only).
  /// Do not treat generic ownership/role 403 as feature-off.
  bool get isFeatureDisabled => code == 'FEATURE_DISABLED';

  @override
  String toString() => message;
}

/// Converts an [ApiException] or generic error into a clean user-facing message.
String formatApiError(Object error) {
  if (error is ApiException) {
    return error.message;
  }
  const prefix = 'Exception: ';
  var raw = error.toString().trim();
  if (raw.startsWith(prefix)) {
    raw = raw.substring(prefix.length).trim();
  }
  return raw.isEmpty ? 'Something went wrong.' : raw;
}

import '../network/api_exception.dart';

bool looksTechnicalErrorMessage(String message) {
  return RegExp(
    r'(mongoose|mongodb|objectid|cast to|validation failed|econn|enotfound|socketexception|typeerror|referenceerror|formatexception|rangeerror|platformexception|timeoutexception|stack trace|null check operator|bad state|unexpected null value)',
    caseSensitive: false,
  ).hasMatch(message);
}

String userErrorMessage(
  Object error, {
  String fallback = 'Something went wrong. Please try again.',
}) {
  if (error is ApiException) {
    final message = error.message.trim();
    if (message.isEmpty ||
        message.length > 180 ||
        looksTechnicalErrorMessage(message)) {
      return fallback;
    }
    return message;
  }
  final message =
      error.toString().replaceFirst(RegExp(r'^Exception:\s*'), '').trim();
  if (message.isEmpty ||
      message.length > 180 ||
      looksTechnicalErrorMessage(message)) {
    return fallback;
  }
  return message;
}

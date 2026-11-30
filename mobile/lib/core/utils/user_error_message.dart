import '../network/api_exception.dart';

bool looksTechnicalErrorMessage(String message) {
  return RegExp(
    r'(mongoose|mongodb|objectid|cast to|validation failed|econn|enotfound|socketexception|typeerror|referenceerror|stack trace|null check operator|bad state|unexpected null value)',
    caseSensitive: false,
  ).hasMatch(message);
}

String userErrorMessage(
  Object error, {
  String fallback = 'Something went wrong. Please try again.',
}) {
  if (error is ApiException) return error.message;
  final message = error.toString().replaceFirst('Exception: ', '').trim();
  if (message.isEmpty || message.length > 180 || looksTechnicalErrorMessage(message)) {
    return fallback;
  }
  return message;
}

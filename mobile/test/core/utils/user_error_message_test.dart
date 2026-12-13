import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/utils/user_error_message.dart';

void main() {
  group('looksTechnicalErrorMessage', () {
    test('detects newly covered Dart and platform exception types', () {
      expect(
        looksTechnicalErrorMessage('FormatException: Unexpected character'),
        isTrue,
      );
      expect(
        looksTechnicalErrorMessage('RangeError (index): Invalid value: 5'),
        isTrue,
      );
      expect(
        looksTechnicalErrorMessage('PlatformException(error, details, null)'),
        isTrue,
      );
      expect(
        looksTechnicalErrorMessage('TimeoutException after 0:00:30.000000'),
        isTrue,
      );
    });

    test('returns false for plain-language resident messages', () {
      expect(
        looksTechnicalErrorMessage('Your session has expired. Please sign in again.'),
        isFalse,
      );
      expect(
        looksTechnicalErrorMessage('Phone number must be 10 digits.'),
        isFalse,
      );
    });
  });

  group('userErrorMessage', () {
    const defaultFallback = 'Something went wrong. Please try again.';

    test('returns trimmed message for safe ApiException', () {
      final err = ApiException(message: '  Please check your room number.  ');
      expect(userErrorMessage(err), 'Please check your room number.');
    });

    test('falls back when ApiException message is empty or whitespace-only', () {
      expect(userErrorMessage(ApiException(message: '')), defaultFallback);
      expect(userErrorMessage(ApiException(message: '   \n\t  ')), defaultFallback);
      expect(
        userErrorMessage(
          ApiException(message: '   '),
          fallback: 'Could not load profile.',
        ),
        'Could not load profile.',
      );
    });

    test('falls back when ApiException message exceeds 180 characters', () {
      final longMessage = 'a' * 181;
      expect(
        userErrorMessage(ApiException(message: longMessage)),
        defaultFallback,
      );
    });

    test('falls back when ApiException message looks technical', () {
      expect(
        userErrorMessage(
          ApiException(message: 'MongooseError: Cast to ObjectId failed'),
        ),
        defaultFallback,
      );
      expect(
        userErrorMessage(
          ApiException(message: 'FormatException: Unexpected end of input'),
        ),
        defaultFallback,
      );
    });

    test('falls back for FormatException, RangeError, PlatformException, and TimeoutException',
        () {
      expect(
        userErrorMessage(const FormatException('Unexpected character')),
        defaultFallback,
      );
      expect(
        userErrorMessage(RangeError('Invalid value: 5')),
        defaultFallback,
      );
      expect(
        userErrorMessage(
          Exception('PlatformException(sign_in_failed, missing token, null)'),
        ),
        defaultFallback,
      );
      expect(
        userErrorMessage(TimeoutException('Future not completed')),
        defaultFallback,
      );
    });

    test('preserves intentional plain-language Exception messages', () {
      expect(
        userErrorMessage(
          Exception('Admin accounts use the web admin panel, not this portal.'),
        ),
        'Admin accounts use the web admin panel, not this portal.',
      );
    });
  });
}

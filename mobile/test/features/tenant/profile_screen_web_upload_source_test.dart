import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Profile screen web-safe KYC upload source guard', () {
    final profileSource = File(
      'lib/features/tenant/presentation/profile_screen.dart',
    ).readAsStringSync();

    test('does not import dart:io', () {
      expect(profileSource.contains("import 'dart:io'"), isFalse);
      expect(profileSource.contains('import "dart:io"'), isFalse);
      expect(profileSource.contains('dart:io'), isFalse);
    });

    test('enforces the 5 MB limit using in-memory bytes.length', () {
      expect(profileSource.contains('lengthSync()'), isFalse);
      expect(profileSource.contains('bytes.length > 5 * 1024 * 1024'), isTrue);
    });
  });
}

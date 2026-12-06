// The resident app used to tick its own consent box and send a `consentGiven`
// boolean the server ignored, so nobody actually consented under a notice.
//
// These are source checks, not widget checks: they bite the moment the old shape
// comes back. A full tap-through walk on a device is named as a limit in the lane
// report.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

String _read(String path) => File(path).readAsStringSync();

void main() {
  group('Resident identity-consent step', () {
    final profile =
        _read('lib/features/tenant/presentation/profile_screen.dart');
    final repository =
        _read('lib/features/tenant/data/tenant_repository.dart');

    test('the consent box never starts ticked', () {
      // Negative control: `bool consent = true;` was the bug - the server then
      // recorded consent nobody gave.
      expect(profile.contains('bool consent = true'), isFalse);
      expect(profile.contains('bool consent = !consentState.needsConsent'),
          isTrue);
    });

    test('the upload does not carry a consent flag', () {
      // The body is built from a field map; a `consentGiven` key there would be the
      // old flag coming back. (The doc comment may name the word; the code may not.)
      expect(repository.contains("'consentGiven'"), isFalse);
    });

    test('the resident records consent through the server', () {
      expect(repository.contains('tenants/me/documents/consent'), isTrue);
      expect(repository.contains('recordIdentityConsent'), isTrue);
      // The app shows the server's notice text instead of its own sentence.
      expect(profile.contains('consentState.text'), isTrue);
    });

    test('consent is recorded before the file is uploaded', () {
      final recordAt = profile.indexOf('recordIdentityConsent()');
      final uploadAt = profile.indexOf('uploadKycDocument(');
      expect(recordAt, isNonNegative);
      expect(uploadAt, isNonNegative);
      expect(recordAt, lessThan(uploadAt));
    });
  });
}

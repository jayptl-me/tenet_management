import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('committed theme capture pixels differ across themes', () {
    final softClay = File(
      '../docs/audit/captures/archive/2026-12-01/theme-softClay-home-light.png',
    ).readAsBytesSync();
    final calmTeal = File(
      '../docs/audit/captures/archive/2026-12-01/theme-calmTeal-home-light.png',
    ).readAsBytesSync();

    expect(softClay, isNot(equals(calmTeal)));
  });
}

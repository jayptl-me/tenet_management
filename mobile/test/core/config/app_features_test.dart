import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';

void main() {
  test('attendance and leaves default on for a fresh install', () {
    const fallback = AppFeatures();
    final missingFlags =
        AppFeatures.fromJson({'features': <String, dynamic>{}});

    expect(fallback.attendanceEnabled, isTrue);
    expect(fallback.leavesEnabled, isTrue);
    expect(missingFlags.attendanceEnabled, isTrue);
    expect(missingFlags.leavesEnabled, isTrue);
  });
}

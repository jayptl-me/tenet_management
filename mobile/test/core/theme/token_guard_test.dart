import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// L-94 hard-coded colour guard (L92-U2): feature code must use theme
/// tokens (AppTheme constants / ColorScheme), never literal material
/// colours. `app_theme.dart` is the definition site and is exempt; the
/// single justified survivor is the QR plate in payments_screen.dart
/// (black-on-white scannability in both modes). Any new literal outside
/// the allow-list fails here.
void main() {
  const allowed = <String, int>{
    'features/tenant/presentation/payments_screen.dart': 1,
  };
  final literal = RegExp(
    r'Colors\.(white|black54|grey|amber|orange|brown)\b|Color\(0x',
  );

  List<File> dartFiles(Directory dir) {
    final out = <File>[];
    for (final entity in dir.listSync(recursive: true)) {
      if (entity is File && entity.path.endsWith('.dart')) out.add(entity);
    }
    return out;
  }

  test('no hard-coded colours outside app_theme definitions + survivor', () {
    final offenders = <String>[];
    for (final file in dartFiles(Directory('lib'))) {
      final path = file.path.replaceAll('\\', '/');
      if (path.endsWith('core/theme/app_theme.dart')) continue;
      final rel = path.substring('lib/'.length);
      final count = literal.allMatches(file.readAsStringSync()).length;
      final allowedCount = allowed[rel] ?? 0;
      if (count > allowedCount) {
        offenders.add('$rel: $count (allowed $allowedCount)');
      }
    }
    expect(offenders, isEmpty);
  });
}

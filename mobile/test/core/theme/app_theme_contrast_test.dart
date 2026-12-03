import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';

double contrast(Color a, Color b) {
  final x = a.computeLuminance();
  final y = b.computeLuminance();
  return (x > y ? x + .05 : y + .05) / (x > y ? y + .05 : x + .05);
}

void main() {
  test('portal primary container text and form boundaries meet contrast floors', () {
    final failures = <String>[];
    for (final id in PortalThemeId.values) {
      for (final brightness in Brightness.values) {
        final theme = AppTheme.forMode(id, brightness);
        final scheme = theme.colorScheme;
        final containerRatio = contrast(scheme.onPrimaryContainer, scheme.primaryContainer);
        if (containerRatio < 4.5) {
          failures.add('${id.name} ${brightness.name} primaryContainer $containerRatio');
        }
        final border = theme.inputDecorationTheme.border;
        if (border is OutlineInputBorder) {
          final formRatio = contrast(border.borderSide.color, scheme.surface);
          if (formRatio < 3) {
            failures.add('${id.name} ${brightness.name} form boundary $formRatio');
          }
        }
      }
    }
    expect(failures, isEmpty);
  });
}

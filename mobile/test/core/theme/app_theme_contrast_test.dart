import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';

double contrast(Color a, Color b) {
  final x = a.computeLuminance();
  final y = b.computeLuminance();
  return (x > y ? x + .05 : y + .05) / (x > y ? y + .05 : x + .05);
}

void main() {
  test('portal primary container text and form boundaries meet contrast floors',
      () {
    final failures = <String>[];
    for (final id in PortalThemeId.values) {
      for (final brightness in Brightness.values) {
        final theme = AppTheme.forMode(id, brightness);
        final scheme = theme.colorScheme;
        final containerRatio =
            contrast(scheme.onPrimaryContainer, scheme.primaryContainer);
        if (containerRatio < 4.5) {
          failures.add(
              '${id.name} ${brightness.name} primaryContainer $containerRatio');
        }
        final border = theme.inputDecorationTheme.border;
        if (border is OutlineInputBorder) {
          final formRatio = contrast(border.borderSide.color, scheme.surface);
          if (formRatio < 3) {
            failures
                .add('${id.name} ${brightness.name} form boundary $formRatio');
          }
        }
      }
    }
    expect(failures, isEmpty);
  });

  test('theme-owned on-colours meet contrast floors against their surfaces',
      () {
    final themeSource =
        File('lib/core/theme/app_theme.dart').readAsStringSync();
    for (final token in [
      'errorContainer:',
      'onErrorContainer:',
      'primaryContainer:',
      'onPrimaryContainer:',
    ]) {
      expect(themeSource, contains(token),
          reason: '$token must be explicit, not inherited');
    }

    final failures = <String>[];
    for (final id in PortalThemeId.values) {
      for (final brightness in Brightness.values) {
        final scheme = AppTheme.forMode(id, brightness).colorScheme;
        final pairs = <String, (Color, Color)>{
          'primary': (scheme.onPrimary, scheme.primary),
          'primaryContainer': (
            scheme.onPrimaryContainer,
            scheme.primaryContainer
          ),
          'secondary': (scheme.onSecondary, scheme.secondary),
          'error': (scheme.onError, scheme.error),
          'errorContainer': (scheme.onErrorContainer, scheme.errorContainer),
          'surface': (scheme.onSurface, scheme.surface),
        };
        for (final entry in pairs.entries) {
          final ratio = contrast(entry.value.$1, entry.value.$2);
          if (ratio < 4.5) {
            failures.add('${id.name} ${brightness.name} ${entry.key} $ratio');
          }
        }
      }
    }
    expect(failures, isEmpty);
  });

  test(
      'ErrorBanner reads its danger pair from the theme rather than colour literals',
      () {
    final source = File('lib/features/shared/widgets/portal_widgets.dart')
        .readAsStringSync();
    final match = RegExp(r'class ErrorBanner[\s\S]*?\nclass StatusChip')
        .firstMatch(source);
    expect(match, isNotNull);
    final bannerSource = match?[0] ?? '';
    expect(bannerSource, contains('colorScheme.errorContainer'));
    expect(bannerSource, contains('colorScheme.onErrorContainer'));
    expect(bannerSource, isNot(contains('AppTheme.danger')));
    expect(bannerSource, isNot(contains('Color(')));
  });
}

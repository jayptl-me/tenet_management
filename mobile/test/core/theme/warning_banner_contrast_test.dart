import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';

double _linear(int channel) {
  final c = channel / 255;
  return c <= 0.04045
      ? c / 12.92
      : math.pow((c + 0.055) / 1.055, 2.4).toDouble();
}

double _luminance(Color color) {
  return 0.2126 * _linear(color.red) +
      0.7152 * _linear(color.green) +
      0.0722 * _linear(color.blue);
}

double _contrast(Color a, Color b) {
  final first = _luminance(a);
  final second = _luminance(b);
  final lighter = math.max(first, second);
  final darker = math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

void main() {
  for (final brightness in Brightness.values) {
    for (final id in PortalThemeId.values) {
      testWidgets(
        'warning banner text clears 4.5:1 in ${id.name} ${brightness.name}',
        (tester) async {
          late final ({Color bg, Color text, Color border}) colors;
          await tester.pumpWidget(
            MaterialApp(
              theme: AppTheme.forMode(id, brightness),
              home: Builder(
                builder: (context) {
                  colors = AppTheme.warningBannerColors(context);
                  return const SizedBox.shrink();
                },
              ),
            ),
          );

          expect(_contrast(colors.text, colors.bg), greaterThanOrEqualTo(4.5));
        },
      );
    }
  }
}

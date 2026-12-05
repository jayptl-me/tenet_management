import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/core/theme/motion.dart';

void main() {
  test('the ladder is the web ladder, step for step', () {
    expect(Motion.press, const Duration(milliseconds: 80));
    expect(Motion.hover, const Duration(milliseconds: 120));
    expect(Motion.exit, const Duration(milliseconds: 120));
    expect(Motion.surface, const Duration(milliseconds: 200));
    expect(Motion.large, const Duration(milliseconds: 240));
    expect(Motion.page, const Duration(milliseconds: 300));
    expect(Motion.ladder.press, Motion.press);
    expect(Motion.ladder.page, Motion.page);
  });

  test('the curves are the web curves', () {
    expect(
      [
        MotionCurves.outSoft.a,
        MotionCurves.outSoft.b,
        MotionCurves.outSoft.c,
        MotionCurves.outSoft.d,
      ],
      [0.05, 0.7, 0.1, 1],
    );
    expect(
      [
        MotionCurves.inSoft.a,
        MotionCurves.inSoft.b,
        MotionCurves.inSoft.c,
        MotionCurves.inSoft.d,
      ],
      [0.3, 0, 0.8, 0.15],
    );
    expect(
      [
        MotionCurves.overshoot.a,
        MotionCurves.overshoot.b,
        MotionCurves.overshoot.c,
        MotionCurves.overshoot.d,
      ],
      [0.34, 1.3, 0.5, 1],
    );
  });

  test(
    'the one overshoot passes the target by a few percent, never a wobble',
    () {
      final values = [
        for (var i = 0; i <= 100; i++)
          MotionCurves.overshoot.transform(i / 100),
      ];
      final peak = values.reduce((a, b) => a > b ? a : b);
      expect(peak, greaterThan(1.0));
      expect(peak, lessThan(1.1));
    },
  );

  testWidgets('a phone that asks for less motion gets zero-duration steps', (
    tester,
  ) async {
    late bool reduced;
    late MotionDurations seen;
    await tester.pumpWidget(
      MediaQuery(
        data: const MediaQueryData(disableAnimations: true),
        child: Builder(
          builder: (context) {
            reduced = Motion.reduced(context);
            seen = Motion.of(context);
            return const SizedBox();
          },
        ),
      ),
    );
    expect(reduced, isTrue);
    for (final step in [
      seen.press,
      seen.hover,
      seen.exit,
      seen.surface,
      seen.large,
      seen.page,
    ]) {
      expect(step, Duration.zero);
    }
    expect(seen, same(Motion.still));
  });

  testWidgets('a phone without that setting gets the ladder', (tester) async {
    late bool reduced;
    late MotionDurations seen;
    await tester.pumpWidget(
      MediaQuery(
        data: const MediaQueryData(),
        child: Builder(
          builder: (context) {
            reduced = Motion.reduced(context);
            seen = Motion.of(context);
            return const SizedBox();
          },
        ),
      ),
    );
    expect(reduced, isFalse);
    expect(seen, same(Motion.ladder));
    expect(seen.large, const Duration(milliseconds: 240));
    expect(seen.exit, const Duration(milliseconds: 120));
  });

  group('page transitions', () {
    test('the app theme installs our builder on both platforms', () {
      final builders = AppTheme.light().pageTransitionsTheme.builders;
      for (final platform in [TargetPlatform.android, TargetPlatform.iOS]) {
        expect(
          builders[platform],
          isA<MotionPageTransitionsBuilder>(),
          reason: '$platform must not keep Material\'s default transition',
        );
      }
      final android = builders[TargetPlatform.android]!;
      expect(android.transitionDuration, Motion.page);
      expect(android.reverseTransitionDuration, Motion.exit);
    });

    testWidgets('the page builder draws a fade over a small rise', (
      tester,
    ) async {
      await tester.pumpWidget(
        MediaQuery(
          data: const MediaQueryData(),
          child: Builder(
            builder: (context) {
              return const MotionPageTransitionsBuilder()
                  .buildTransitions<void>(
                MaterialPageRoute<void>(builder: (_) => const SizedBox()),
                context,
                const AlwaysStoppedAnimation<double>(0.4),
                const AlwaysStoppedAnimation<double>(0),
                const SizedBox(key: ValueKey('page')),
              );
            },
          ),
        ),
      );

      expect(find.byKey(const ValueKey('page')), findsOneWidget);
      final fade = tester.widget<FadeTransition>(find.byType(FadeTransition));
      expect(fade.opacity.value, greaterThan(0));
      expect(fade.opacity.value, lessThan(1));
      final slide = tester.widget<SlideTransition>(
        find.byType(SlideTransition),
      );
      final rise = slide.position.value.dy;
      expect(rise, greaterThan(0));
      expect(rise, lessThanOrEqualTo(0.02));
    });

    testWidgets(
      'with less motion asked for, the page is handed over untouched',
      (tester) async {
        await tester.pumpWidget(
          MediaQuery(
            data: const MediaQueryData(disableAnimations: true),
            child: Builder(
              builder: (context) {
                return const MotionPageTransitionsBuilder()
                    .buildTransitions<void>(
                  MaterialPageRoute<void>(builder: (_) => const SizedBox()),
                  context,
                  const AlwaysStoppedAnimation<double>(0.4),
                  const AlwaysStoppedAnimation<double>(0),
                  const SizedBox(key: ValueKey('page')),
                );
              },
            ),
          ),
        );

        expect(find.byKey(const ValueKey('page')), findsOneWidget);
        expect(find.byType(FadeTransition), findsNothing);
        expect(find.byType(SlideTransition), findsNothing);
      },
    );
  });
}

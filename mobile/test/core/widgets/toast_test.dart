import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/core/theme/motion.dart';
import 'package:tenet_pg_portal/core/widgets/toast.dart';

/// The toast itself: our card, our motion, and a phone that asked for less
/// motion still gets the message and still gets it back.
void main() {
  setUp(Toast.dismiss);

  Widget app(Brightness brightness) => MaterialApp(
        theme: AppTheme.light(),
        darkTheme: AppTheme.dark(),
        themeMode:
            brightness == Brightness.dark ? ThemeMode.dark : ThemeMode.light,
        home: Scaffold(
          body: Builder(
            builder: (context) => Center(
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextButton(
                    onPressed: () => Toast.show(
                      context,
                      'Leave cancelled',
                      type: ToastType.success,
                    ),
                    child: const Text('first'),
                  ),
                  TextButton(
                    onPressed: () => Toast.show(
                      context,
                      'Stay requested',
                      type: ToastType.info,
                    ),
                    child: const Text('second'),
                  ),
                  TextButton(
                    onPressed: () => Toast.show(
                      context,
                      'Could not reach the office',
                      type: ToastType.error,
                    ),
                    child: const Text('third'),
                  ),
                ],
              ),
            ),
          ),
        ),
      );

  testWidgets('a message rises in, then leaves on its own', (tester) async {
    await tester.pumpWidget(app(Brightness.light));

    await tester.tap(find.text('first'));
    await tester.pump();
    await tester.pump(Motion.surface);
    expect(find.text('Leave cancelled'), findsOneWidget);

    await tester.pump(Toast.visibleFor);
    // Leaving is the exit step. The controller reports the animation finished
    // only on the frame past that step's last instant, so pump the step, then
    // the frame that ends it: the card is dropped from the overlay there.
    await tester.pump(Motion.exit);
    await tester.pump(Motion.exit);
    await tester.pump();
    expect(find.text('Leave cancelled'), findsNothing);
  });

  testWidgets('with less motion asked for, it still arrives and still leaves',
      (tester) async {
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);

    await tester.pumpWidget(app(Brightness.light));

    await tester.tap(find.text('first'));
    await tester.pump();
    expect(find.text('Leave cancelled'), findsOneWidget);

    await tester.pump(Toast.visibleFor);
    await tester.pump();
    expect(find.text('Leave cancelled'), findsNothing);
  });

  testWidgets('one message at a time: a second replaces the first',
      (tester) async {
    await tester.pumpWidget(app(Brightness.light));

    await tester.tap(find.text('first'));
    await tester.pump();
    await tester.pump(Motion.surface);
    expect(find.text('Leave cancelled'), findsOneWidget);

    await tester.tap(find.text('second'));
    await tester.pump();
    await tester.pump(Motion.surface);
    expect(find.text('Stay requested'), findsOneWidget);
    expect(find.text('Leave cancelled'), findsNothing);

    await tester.tap(find.text('third'));
    await tester.pump();
    await tester.pump(Motion.surface);
    expect(find.text('Could not reach the office'), findsOneWidget);
    expect(find.text('Stay requested'), findsNothing);
  });

  testWidgets('tapping the message dismisses it', (tester) async {
    await tester.pumpWidget(app(Brightness.light));

    await tester.tap(find.text('first'));
    await tester.pump();
    await tester.pump(Motion.surface);

    await tester.tap(find.text('Leave cancelled'));
    await tester.pump();
    // The tap starts the same exit step as above: one pump for the leave to
    // begin, then the step and the frame past its last instant that ends it.
    await tester.pump(Motion.exit);
    await tester.pump(Motion.exit);
    await tester.pump();
    expect(find.text('Leave cancelled'), findsNothing);
  });

  for (final brightness in Brightness.values) {
    testWidgets('the message is our card, not a grey bar, in $brightness',
        (tester) async {
      await tester.pumpWidget(app(brightness));

      await tester.tap(find.text('first'));
      await tester.pump();
      await tester.pump(Motion.surface);

      final card = tester.widget<Container>(find.byKey(Toast.cardKey));
      final decoration = card.decoration! as BoxDecoration;
      final tokens = AppTheme.themes(brightness).first;
      expect(decoration.color, tokens.card);
      expect((decoration.border! as Border).top.color, tokens.border);
      expect(find.byType(Card), findsNothing);

      Toast.dismiss();
      await tester.pump();
    });
  }
}

import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

void main() {
  test('formatTime renders server instants in IST rather than host-local time',
      () {
    expect(formatTime('2026-12-03T06:30:17.266Z'), '12:00\u00A0PM\u00A0IST');
  });

  testWidgets('SkeletonList fits within constrained height', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SizedBox(
            width: 360,
            height: 120,
            child: SkeletonList(cardCount: 4, height: 80),
          ),
        ),
      ),
    );
    await tester.pump();
    expect(tester.takeException(), isNull);
  });

  testWidgets('SkeletonList draws visible placeholder rows inside each card',
      (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SizedBox(
            width: 360,
            height: 120,
            child: SkeletonList(cardCount: 1, height: 80),
          ),
        ),
      ),
    );
    await tester.pump();
    expect(find.byType(SkeletonBlock), findsWidgets);
  });

  testWidgets('PermissionDeniedPanel routes back instead of offering retry',
      (tester) async {
    var backed = false;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: PermissionDeniedPanel(
            message: 'Access denied.',
            backLabel: 'Back to invoices',
            onBack: () => backed = true,
          ),
        ),
      ),
    );
    expect(find.text('Retry'), findsNothing);
    expect(find.textContaining('Ask the office'), findsOneWidget);
    await tester.tap(find.text('Back to invoices'));
    expect(backed, isTrue);
  });
}

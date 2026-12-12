import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

void main() {
  test('formatTime renders server instants in IST rather than host-local time',
      () {
    expect(formatTime('2026-12-03T06:30:17.266Z'), '12:00\u00A0PM\u00A0IST');
  });

  group('groupAttendanceByMonth', () {
    test('groups records by YYYY-MM in descending month order', () {
      final records = <Map<String, dynamic>>[
        {'date': '2026-03-10', 'status': 'present'},
        {'date': '2026-05-02', 'status': 'absent'},
        {'date': '2026-03-18', 'status': 'on_leave'},
        {'date': '2026-04-21T00:00:00.000Z', 'status': 'present'},
      ];

      final grouped = groupAttendanceByMonth(records);

      expect(grouped.keys.toList(), ['2026-05', '2026-04', '2026-03']);
      expect(grouped['2026-03']!.map((r) => r['date']), [
        '2026-03-10',
        '2026-03-18',
      ]);
      expect(grouped['2026-04']!.length, 1);
      expect(grouped['2026-05']!.length, 1);
    });

    test('groups missing and short dates under unknown', () {
      final records = <Map<String, dynamic>>[
        {'date': null, 'status': 'present'},
        {'status': 'absent'},
        {'date': '2026', 'status': 'on_leave'},
        {'date': '2026-04-01', 'status': 'present'},
      ];

      final grouped = groupAttendanceByMonth(records);

      expect(grouped.keys.toList(), ['unknown', '2026-04']);
      expect(grouped['unknown']!.length, 3);
      expect(grouped['2026-04']!.length, 1);
    });

    test('returns an empty map for empty input', () {
      expect(groupAttendanceByMonth(const []), isEmpty);
    });
  });

  group('formatMonthLabel', () {
    test('formats YYYY-MM strings into full month and year', () {
      expect(formatMonthLabel('2026-01'), 'January 2026');
      expect(formatMonthLabel('2026-12'), 'December 2026');
    });

    test('preserves unknown and falls back to dashes for empty or null', () {
      expect(formatMonthLabel('unknown'), 'unknown');
      expect(formatMonthLabel(''), '--');
      expect(formatMonthLabel(null), '--');
    });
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

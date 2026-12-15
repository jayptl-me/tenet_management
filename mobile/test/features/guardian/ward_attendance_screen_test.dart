import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/network/paginated_response.dart';
import 'package:tenet_pg_portal/features/guardian/data/guardian_repository.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/ward_attendance_screen.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/ward_screen.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

class _MockGuardianRepository extends Mock implements GuardianRepository {}

void main() {
  late _MockGuardianRepository repo;

  setUp(() {
    repo = _MockGuardianRepository();
    when(
      () => repo.wardAttendance(
        page: any(named: 'page'),
        limit: any(named: 'limit'),
        fromDate: any(named: 'fromDate'),
        toDate: any(named: 'toDate'),
      ),
    ).thenAnswer(
      (_) async => PaginatedResponse.singlePage([
        {
          'date': '2026-12-05T00:00:00.000Z',
          'status': 'present',
          'checkInTime': '2026-12-05T09:05:00.000Z',
          'checkOutTime': '2026-12-05T21:15:00.000Z',
        },
        {
          'date': '2026-12-04T00:00:00.000Z',
          'status': 'absent',
        },
      ]),
    );
  });

  Widget buildSubject() {
    return ProviderScope(
      overrides: [
        guardianRepositoryProvider.overrideWithValue(repo),
      ],
      child: const MaterialApp(home: GuardianAttendanceScreen()),
    );
  }

  testWidgets('renders attendance grouped by month and filters by status chip',
      (
    tester,
  ) async {
    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('Ward attendance'), findsOneWidget);
    expect(find.text('December 2026'), findsOneWidget);
    expect(find.byType(ListCard), findsNWidgets(2));

    await tester.tap(find.widgetWithText(ChoiceChip, 'Absent'));
    await tester.pumpAndSettle();

    expect(find.byType(ListCard), findsOneWidget);

    await tester.tap(find.widgetWithText(ChoiceChip, 'All'));
    await tester.pumpAndSettle();

    expect(find.byType(ListCard), findsNWidgets(2));
  });

  testWidgets(
    'selecting From date after existing To date does not crash when reopening To picker',
    (tester) async {
      await tester.pumpWidget(buildSubject());
      await tester.pumpAndSettle();

      final now = DateTime.now();

      // 1. Open To picker and select an earlier date.
      await tester.tap(find.text('To'));
      await tester.pumpAndSettle();
      if (now.day == 1) {
        await tester.tap(find.byTooltip('Previous month'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('15').last);
      } else {
        await tester.tap(find.text('1').first);
      }
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();

      // 2. Open From picker and select today (later than the To date).
      await tester.tap(find.text('From'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('${now.day}').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();

      // 3. Reopen the To date picker — must not throw AssertionError
      // (initialDate >= firstDate).
      final toButton = find.byType(OutlinedButton).at(1);
      await tester.tap(toButton);
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.byType(DatePickerDialog), findsOneWidget);

      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
    },
  );

  testWidgets('shows ErrorBanner with Retry and reloads on tap',
      (tester) async {
    var calls = 0;
    when(
      () => repo.wardAttendance(
        page: any(named: 'page'),
        limit: any(named: 'limit'),
        fromDate: any(named: 'fromDate'),
        toDate: any(named: 'toDate'),
      ),
    ).thenAnswer((_) async {
      calls++;
      if (calls == 1) {
        throw ApiException(message: 'Could not fetch attendance');
      }
      return const PaginatedResponse.empty();
    });

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsOneWidget);
    expect(find.text('Could not fetch attendance'), findsOneWidget);
    expect(find.text('Retry'), findsOneWidget);

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(calls, 2);
    expect(find.byType(EmptyState), findsOneWidget);
  });

  testWidgets('renders FeatureDisabledWidget with pull-to-refresh on 403', (
    tester,
  ) async {
    var calls = 0;
    when(
      () => repo.wardAttendance(
        page: any(named: 'page'),
        limit: any(named: 'limit'),
        fromDate: any(named: 'fromDate'),
        toDate: any(named: 'toDate'),
      ),
    ).thenAnswer((_) async {
      calls++;
      throw ApiException(
        message: 'Attendance disabled',
        code: 'FEATURE_DISABLED',
        statusCode: 403,
      );
    });

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.byType(FeatureDisabledWidget), findsOneWidget);
    await tester.fling(
      find.byType(FeatureDisabledWidget),
      const Offset(0, 300),
      1000,
    );
    await tester.pumpAndSettle();

    expect(calls, greaterThanOrEqualTo(2));
  });

  testWidgets(
      'shows sharing hidden empty state when meta.extra sharingLevel is hidden',
      (tester) async {
    when(
      () => repo.wardAttendance(
        page: any(named: 'page'),
        limit: any(named: 'limit'),
        fromDate: any(named: 'fromDate'),
        toDate: any(named: 'toDate'),
      ),
    ).thenAnswer(
      (_) async => const PaginatedResponse.empty(
        meta: PaginationMeta.empty(extra: {'sharingLevel': 'hidden'}),
      ),
    );

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('Not shared with you'), findsOneWidget);
    expect(
      find.text('The resident has chosen not to share attendance details.'),
      findsOneWidget,
    );
  });
}

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/network/paginated_response.dart';
import 'package:tenet_pg_portal/features/guardian/data/guardian_repository.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/ward_leaves_screen.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/ward_screen.dart';
import 'package:tenet_pg_portal/features/shared/widgets/portal_widgets.dart';

class _MockGuardianRepository extends Mock implements GuardianRepository {}

void main() {
  late _MockGuardianRepository repo;

  setUp(() {
    repo = _MockGuardianRepository();
  });

  Widget buildSubject() {
    return ProviderScope(
      overrides: [
        guardianRepositoryProvider.overrideWithValue(repo),
      ],
      child: const MaterialApp(home: GuardianLeavesScreen()),
    );
  }

  testWidgets('renders loaded leave applications and fallback subtitle', (
    tester,
  ) async {
    when(() => repo.wardLeaves(page: any(named: 'page'))).thenAnswer(
      (_) async => PaginatedResponse.singlePage([
        {
          'fromDate': '2026-12-10T00:00:00.000Z',
          'toDate': '2026-12-12T00:00:00.000Z',
          'reason': 'Family wedding',
          'status': 'approved',
        },
        {
          'fromDate': '2026-12-20T00:00:00.000Z',
          'toDate': '2026-12-21T00:00:00.000Z',
          'reason': '',
          'status': 'pending',
        },
      ]),
    );

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('Ward leaves'), findsOneWidget);
    expect(find.text('Family wedding'), findsOneWidget);
    expect(find.text('Dates and status shared by resident'), findsOneWidget);
    expect(find.byType(ListCard), findsNWidgets(2));
  });

  testWidgets('renders empty state when no leave applications exist', (
    tester,
  ) async {
    when(() => repo.wardLeaves(page: any(named: 'page')))
        .thenAnswer((_) async => const PaginatedResponse.empty());

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.byType(EmptyState), findsOneWidget);
    expect(find.textContaining('No shared leave applications'), findsOneWidget);
  });

  testWidgets('ErrorBanner renders Retry button that reloads wardLeaves', (
    tester,
  ) async {
    var calls = 0;
    when(() => repo.wardLeaves(page: any(named: 'page'))).thenAnswer((_) async {
      calls++;
      if (calls == 1) {
        throw ApiException(message: 'Unable to load ward leave applications.');
      }
      return PaginatedResponse.singlePage([
        {
          'fromDate': '2026-12-10T00:00:00.000Z',
          'toDate': '2026-12-12T00:00:00.000Z',
          'reason': 'Home visit',
          'status': 'approved',
        },
      ]);
    });

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsOneWidget);
    expect(
      find.text('Unable to load ward leave applications.'),
      findsOneWidget,
    );
    expect(find.text('Retry'), findsOneWidget);

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(calls, 2);
    expect(find.text('Home visit'), findsOneWidget);
    expect(find.byType(ErrorBanner), findsNothing);
  });

  testWidgets(
    'FeatureDisabledWidget is scrollable and supports pull-to-refresh',
    (tester) async {
      var calls = 0;
      when(() => repo.wardLeaves(page: any(named: 'page')))
          .thenAnswer((_) async {
        calls++;
        throw ApiException(
          message: 'Leaves disabled',
          code: 'FEATURE_DISABLED',
          statusCode: 403,
        );
      });

      await tester.pumpWidget(buildSubject());
      await tester.pumpAndSettle();

      expect(find.byType(FeatureDisabledWidget), findsOneWidget);
      expect(
        find.ancestor(
          of: find.byType(FeatureDisabledWidget),
          matching: find.byType(ListView),
        ),
        findsOneWidget,
      );

      await tester.fling(
        find.byType(FeatureDisabledWidget),
        const Offset(0, 300),
        1000,
      );
      await tester.pumpAndSettle();

      expect(calls, greaterThanOrEqualTo(2));
    },
  );
}

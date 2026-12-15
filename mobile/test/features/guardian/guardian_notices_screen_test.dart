import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/core/network/paginated_response.dart';
import 'package:tenet_pg_portal/features/guardian/data/guardian_repository.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/guardian_notices_screen.dart';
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
      child: const MaterialApp(home: GuardianNoticesScreen()),
    );
  }

  testWidgets('renders loaded notices and opens detail dialog on tap', (
    tester,
  ) async {
    when(() => repo.notices(page: any(named: 'page'))).thenAnswer(
      (_) async => PaginatedResponse.singlePage([
        {
          'title': 'Water supply maintenance',
          'content': 'Water will be off from 2 PM to 4 PM on Sunday.',
          'pinned': true,
          'createdAt': '2026-12-08T10:00:00.000Z',
        },
        {
          'title': 'Mess menu updated',
          'body': 'Winter dinner timings start next week.',
          'pinned': false,
        },
      ]),
    );

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('Notices'), findsOneWidget);
    expect(find.text('Water supply maintenance'), findsOneWidget);
    expect(find.text('Pinned'), findsOneWidget);
    expect(find.text('Mess menu updated'), findsOneWidget);

    await tester.tap(find.text('Water supply maintenance'));
    await tester.pumpAndSettle();

    expect(find.byType(AlertDialog), findsOneWidget);
    expect(
      find.text('Water will be off from 2 PM to 4 PM on Sunday.'),
      findsWidgets,
    );
    expect(find.text('Copy'), findsOneWidget);
    expect(find.text('Close'), findsOneWidget);

    await tester.tap(find.text('Close'));
    await tester.pumpAndSettle();
    expect(find.byType(AlertDialog), findsNothing);
  });

  testWidgets('renders empty state when no notices exist', (tester) async {
    when(() => repo.notices(page: any(named: 'page')))
        .thenAnswer((_) async => const PaginatedResponse.empty());

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.byType(EmptyState), findsOneWidget);
    expect(find.text('No notices for your ward'), findsOneWidget);
  });

  testWidgets('renders ErrorBanner with functional Retry', (tester) async {
    var calls = 0;
    when(() => repo.notices(page: any(named: 'page'))).thenAnswer((_) async {
      calls++;
      if (calls == 1) {
        throw ApiException(message: 'Failed to load notices');
      }
      return const PaginatedResponse.empty();
    });

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.byType(ErrorBanner), findsOneWidget);
    expect(find.text('Failed to load notices'), findsOneWidget);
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
    when(() => repo.notices(page: any(named: 'page'))).thenAnswer((_) async {
      calls++;
      throw ApiException(
        message: 'Notice board disabled',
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
}

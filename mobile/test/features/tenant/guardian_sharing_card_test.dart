import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/profile_screen.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

void main() {
  late MockTenantRepository repo;

  setUp(() {
    repo = MockTenantRepository();
    when(() => repo.myPrivacyState()).thenAnswer((_) async => {
          'guardianLeaveSharing': 'dates_status',
          'guardianDuesSharing': 'summary',
          'guardianAttendanceSharing': 'hidden',
          'legacySharingReviewNeeded': true,
          'isMinor': false,
        });
    when(() => repo.myGuardians()).thenAnswer((_) async => [
          {
            '_id': 'g1',
            'name': 'Father',
            'relation': 'father',
            'isActive': true,
            'linkedSince': '2026-01-01T00:00:00.000Z',
          },
        ]);
    when(() => repo.updateMyDuesPrivacy(any())).thenAnswer((invocation) async {
      final value = invocation.positionalArguments.first as String;
      return {
        'guardianLeaveSharing': 'dates_status',
        'guardianDuesSharing': value,
        'guardianAttendanceSharing': 'hidden',
        'legacySharingReviewNeeded': false,
        'isMinor': false,
      };
    });
    when(() => repo.disconnectMyGuardian(any())).thenAnswer((_) async => true);
  });

  Widget buildSubject() {
    return ProviderScope(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(repo),
      ],
      child: const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(child: GuardianSharingCard()),
        ),
      ),
    );
  }

  Future<void> pumpCard(WidgetTester tester) async {
    tester.view.physicalSize = const Size(1200, 2600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();
  }

  testWidgets('review banner, controls and linked guardian render from state',
      (tester) async {
    await pumpCard(tester);

    expect(find.text('Who can see what'), findsOneWidget);
    expect(
      find.textContaining(
          'Your guardian can see your dues, bills and attendance'),
      findsOneWidget,
    );
    expect(find.text('Share dues & bills with guardian'), findsOneWidget);
    expect(find.text('Total due only'), findsOneWidget);
    expect(find.text('Share attendance with guardian'), findsOneWidget);
    expect(find.textContaining('Father'), findsOneWidget);
    expect(find.text('Disconnect'), findsOneWidget);
  });

  testWidgets('raising dues to full saves one field and clears the banner',
      (tester) async {
    await pumpCard(tester);

    await tester.tap(find.text('Total due only'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Dues and bill details').last);
    await tester.pumpAndSettle();

    verify(() => repo.updateMyDuesPrivacy('full')).called(1);
    expect(find.textContaining('attendance — review'), findsNothing);
  });

  testWidgets('disconnect asks first, then removes the guardian',
      (tester) async {
    await pumpCard(tester);

    await tester.tap(find.text('Disconnect'));
    await tester.pumpAndSettle();
    expect(find.text('Remove this guardian?'), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Disconnect'));
    await tester.pumpAndSettle();

    verify(() => repo.disconnectMyGuardian('g1')).called(1);
    expect(find.textContaining('Disconnected'), findsOneWidget);
  });
}

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/guardian/data/guardian_repository.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/ward_screen.dart';

class MockGuardianRepository extends Mock implements GuardianRepository {}

class AuthNotifierMock extends StateNotifier<AuthState>
    implements AuthNotifier {
  AuthNotifierMock(super.initialState);

  @override
  Future<void> restore() async {}

  @override
  Future<void> login(String email, String password) async {}

  @override
  Future<void> refreshUser() async {}

  @override
  Future<String?> ensureTenantId() async => state.user?.tenantId;

  @override
  Future<void> logout() async {}
}

class AppFeaturesNotifierMock extends StateNotifier<AsyncValue<AppFeatures>>
    implements AppFeaturesNotifier {
  AppFeaturesNotifierMock() : super(const AsyncValue.data(AppFeatures()));

  @override
  Future<void> load() async {}
}

void main() {
  late MockGuardianRepository repo;

  setUp(() {
    repo = MockGuardianRepository();
    when(() => repo.ward()).thenAnswer((_) async => {
          'tenant': {
            'isActive': true,
            'bedId': 'A',
            'moveInDate': '2026-06-03T00:00:00.000Z',
            'user': {'name': 'Rahul Sharma', 'phone': '+919876500001'},
            'room': {
              'roomNumber': 'R02',
              'floor': {'label': 'First Floor'},
            },
          },
          'duesSummary': {
            'isClear': false,
            'totalDue': 1200,
            'unpaidCount': 1,
          },
        });
    when(
      () => repo.wardAttendance(
        fromDate: any(named: 'fromDate'),
        toDate: any(named: 'toDate'),
        limit: any(named: 'limit'),
      ),
    ).thenAnswer((_) async => [
          {
            'status': 'present',
            'checkInTime': DateTime.now()
                .copyWith(hour: 9, minute: 5, second: 0, millisecond: 0)
                .toIso8601String(),
          },
        ]);
  });

  Widget buildSubject() {
    return ProviderScope(
      overrides: [
        guardianRepositoryProvider.overrideWithValue(repo),
        authProvider.overrideWith(
          (ref) => AuthNotifierMock(
            const AuthState(
              user: AppUser(
                id: 'g-1',
                name: 'Rajesh Sharma',
                email: 'guardian@pg.com',
                phone: '+919876543211',
                role: AppRole.guardian,
                isActive: true,
              ),
              isLoading: false,
            ),
          ),
        ),
        appFeaturesProvider.overrideWith((ref) => AppFeaturesNotifierMock()),
      ],
      child: const MaterialApp(home: GuardianWardScreen()),
    );
  }

  testWidgets('ward home names the ward and answers today before money', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1200, 2600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('Your ward, Rahul Sharma'), findsOneWidget);
    expect(find.textContaining('Today: present, marked'), findsOneWidget);
    expect(find.text('Fee & Rent Status'), findsOneWidget);
  });

  testWidgets(
    'shows non-paid status for unknown balance invoices and renders electricity and pending payments',
    (tester) async {
      tester.view.physicalSize = const Size(1200, 2600);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      when(() => repo.ward()).thenAnswer((_) async => {
            'tenant': {
              'isActive': true,
              'bedId': 'A',
              'moveInDate': '2026-06-03T00:00:00.000Z',
              'user': {'name': 'Rahul Sharma', 'phone': '+919876500001'},
              'room': {
                'roomNumber': 'R02',
                'floor': {'label': 'First Floor'},
              },
            },
            'duesSummary': {
              'isClear': false,
              'totalDue': 0,
              'unpaidCount': 1,
              'unknownBalanceInvoices': 1,
              'electricityDues': 450,
              'pendingPayments': 2,
              'checkedOut': false,
            },
          });

      await tester.pumpWidget(buildSubject());
      await tester.pumpAndSettle();

      expect(find.text('Paid'), findsNothing);
      expect(find.text('Balance unavailable'), findsOneWidget);
      expect(find.text('1 bill unavailable'), findsOneWidget);
      expect(
        find.textContaining('1 open invoice has an unavailable balance'),
        findsOneWidget,
      );
      expect(find.text('Electricity dues'), findsOneWidget);
      expect(find.text('₹450'), findsOneWidget);
      expect(find.text('Pending payments'), findsOneWidget);
      expect(find.text('2 payments'), findsOneWidget);
    },
  );

  // D1: an unknown-balance ward invoice must never read Paid / ₹0 clear.
  testWidgets('an unknown ward bill reads unavailable, never Paid',
      (tester) async {
    when(() => repo.ward()).thenAnswer((_) async => {
          'tenant': {
            'isActive': true,
            'bedId': 'A',
            'moveInDate': '2026-06-03T00:00:00.000Z',
            'user': {'name': 'Rahul Sharma', 'phone': '+919876500001'},
            'room': {
              'roomNumber': 'R02',
              'floor': {'label': 'First Floor'},
            },
          },
          'duesSummary': {
            'isClear': true,
            'totalDue': 0,
            'unpaidCount': 1,
            'unknownBalanceInvoices': 1,
          },
        });
    tester.view.physicalSize = const Size(1200, 2600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('Paid'), findsNothing);
    expect(find.text('1 bill unavailable'), findsOneWidget);
  });

  // U3: duesSummary null (resident shares no dues) reads Not shared — never
  // Paid, never a confident ₹0.
  testWidgets('a hidden ward dues summary reads Not shared, never Paid/₹0',
      (tester) async {
    when(() => repo.ward()).thenAnswer((_) async => {
          'tenant': {
            'isActive': true,
            'bedId': 'A',
            'moveInDate': '2026-06-03T00:00:00.000Z',
            'user': {'name': 'Rahul Sharma', 'phone': '+919876500001'},
            'room': {
              'roomNumber': 'R02',
              'floor': {'label': 'First Floor'},
            },
          },
          'duesSummary': null,
        });
    tester.view.physicalSize = const Size(1200, 2600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('Not shared'), findsWidgets);
    expect(find.text('Paid'), findsNothing);
    expect(find.textContaining('₹0'), findsNothing);
  });
}

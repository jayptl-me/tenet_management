import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/home_screen.dart';
import 'package:tenet_pg_portal/features/tenant/providers/tenant_context_provider.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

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
  AppFeaturesNotifierMock([AppFeatures features = const AppFeatures()])
      : super(AsyncValue.data(features));

  @override
  Future<void> load() async {}
}

void main() {
  late MockTenantRepository repo;

  setUp(() {
    repo = MockTenantRepository();
    when(() => repo.myInvoices(limit: any(named: 'limit')))
        .thenAnswer((_) async => []);
    when(() => repo.myComplaints(limit: any(named: 'limit')))
        .thenAnswer((_) async => []);
    when(() => repo.unreadNotificationCount()).thenAnswer((_) async => 12);
    when(() => repo.tenantProfile('tenant-100')).thenAnswer((_) async => {
          'bedId': 'A',
          'room': {'_id': 'room-201', 'roomNumber': 'R02', 'floorId': 'floor-2'},
        });
    when(() => repo.myDues()).thenAnswer((_) async => {
          'totalDue': 1200,
          'depositHeld': 5000,
          'unpaidInvoices': [
            {'_id': 'inv-1'}
          ],
        });
    when(() => repo.todayMenu()).thenAnswer((_) async => {
          'meals': {
            'dinner': [
              {'name': 'Paneer'},
              {'name': 'Naan'},
            ],
          },
        });
    when(
      () => repo.laundrySlots(
        slotDate: any(named: 'slotDate'),
        limit: any(named: 'limit'),
      ),
    ).thenAnswer((_) async => [
          {
            'slotDate': DateTime.now().toIso8601String().substring(0, 10),
            'slotTime': '18:00',
          },
        ]);
    when(
      () => repo.myAttendance(
        fromDate: any(named: 'fromDate'),
        toDate: any(named: 'toDate'),
        limit: any(named: 'limit'),
      ),
    ).thenAnswer((_) async => [
          {'status': 'present'},
        ]);
  });

  Widget buildSubject({AppFeatures features = const AppFeatures()}) {
    return ProviderScope(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(repo),
        authProvider.overrideWith(
          (ref) => AuthNotifierMock(
            const AuthState(
              user: AppUser(
                id: 'u-1',
                name: 'Test Tenant',
                email: 'tenant@pg.com',
                phone: '+919876543210',
                role: AppRole.tenant,
                isActive: true,
                tenantId: 'tenant-100',
              ),
              isLoading: false,
            ),
          ),
        ),
        appFeaturesProvider
            .overrideWith((ref) => AppFeaturesNotifierMock(features)),
      ],
      child: const MaterialApp(home: TenantHomeScreen()),
    );
  }

  testWidgets('home answers today and keeps one dues action', (tester) async {
    tester.view.physicalSize = const Size(1200, 2400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('TODAY'), findsOneWidget);
    expect(find.textContaining('Dinner: Paneer, Naan'), findsOneWidget);
    expect(find.textContaining('Laundry at 18:00'), findsOneWidget);
    expect(find.textContaining('Marked present'), findsOneWidget);
    expect(find.text('View dues'), findsOneWidget);
    expect(find.text('Pay now'), findsNothing);
    expect(find.text('9+'), findsOneWidget);
  });

  testWidgets('home names an open bill it cannot price', (tester) async {
    when(() => repo.myDues()).thenAnswer((_) async => {
          'totalDue': 4500,
          'depositHeld': 5000,
          'unknownBalanceInvoices': 1,
          'unpaidInvoices': [
            {'_id': 'inv-1', 'remaining': null}
          ],
        });

    tester.view.physicalSize = const Size(1200, 2400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(buildSubject());
    await tester.pumpAndSettle();

    expect(find.text('₹4,500 + 1 bill unavailable'), findsOneWidget);
    expect(find.text('View dues'), findsOneWidget);
  });

  testWidgets(
      'launches dues in parallel with home batch, passes limit=5 & slotDate, and isolates dues errors',
      (tester) async {
    final invoicesCompleter = Completer<List<Map<String, dynamic>>>();
    var duesStarted = false;

    when(() => repo.myInvoices(limit: 5))
        .thenAnswer((_) => invoicesCompleter.future);
    when(() => repo.myDues()).thenAnswer((_) async {
      duesStarted = true;
      throw Exception('Dues service unavailable');
    });

    tester.view.physicalSize = const Size(1200, 2400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(buildSubject());
    await tester.pump();

    // Dues must already have started BEFORE the invoices batch completes.
    expect(duesStarted, isTrue);

    invoicesCompleter.complete([]);
    await tester.pumpAndSettle();

    // Dues error is isolated; rest of the home screen renders normally.
    expect(find.textContaining('Dues service unavailable'), findsOneWidget);
    expect(find.textContaining('Dinner: Paneer, Naan'), findsOneWidget);
    verify(() => repo.myInvoices(limit: 5)).called(1);
    verify(() => repo.myComplaints(limit: 5)).called(1);
    verify(
      () => repo.laundrySlots(
        slotDate: any(named: 'slotDate', that: isNotNull),
        limit: 5,
      ),
    ).called(1);
  });

  testWidgets('skips disabled feature requests and warms tenantContextProvider',
      (tester) async {
    final container = ProviderContainer(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(repo),
        authProvider.overrideWith(
          (ref) => AuthNotifierMock(
            const AuthState(
              user: AppUser(
                id: 'u-1',
                name: 'Test Tenant',
                email: 'tenant@pg.com',
                phone: '+919876543210',
                role: AppRole.tenant,
                isActive: true,
                tenantId: 'tenant-100',
              ),
              isLoading: false,
            ),
          ),
        ),
        appFeaturesProvider.overrideWith(
          (ref) => AppFeaturesNotifierMock(
            const AppFeatures(
              messEnabled: false,
              laundryEnabled: false,
              attendanceEnabled: false,
            ),
          ),
        ),
      ],
    );
    addTearDown(container.dispose);

    tester.view.physicalSize = const Size(1200, 2400);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(home: TenantHomeScreen()),
      ),
    );
    await tester.pumpAndSettle();

    verifyNever(() => repo.todayMenu());
    verifyNever(
      () => repo.laundrySlots(
        slotDate: any(named: 'slotDate'),
        limit: any(named: 'limit'),
      ),
    );
    verifyNever(
      () => repo.myAttendance(
        fromDate: any(named: 'fromDate'),
        toDate: any(named: 'toDate'),
        limit: any(named: 'limit'),
      ),
    );

    final cached = container.read(tenantContextProvider);
    expect(cached.tenantId, 'tenant-100');
    expect(cached.roomId, 'room-201');
    expect(cached.floorId, 'floor-2');
  });
}

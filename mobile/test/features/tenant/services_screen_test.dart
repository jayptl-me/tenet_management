import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/services_screen.dart';
import 'package:tenet_pg_portal/features/tenant/providers/tenant_context_provider.dart';

class _MockTenantRepository extends Mock implements TenantRepository {}

class _AuthNotifierMock extends StateNotifier<AuthState>
    implements AuthNotifier {
  _AuthNotifierMock(super.initialState);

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

void main() {
  late _MockTenantRepository repo;

  setUp(() {
    repo = _MockTenantRepository();
  });

  ProviderContainer createContainer({bool warmCache = false}) {
    final container = ProviderContainer(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(repo),
        authProvider.overrideWith(
          (ref) => _AuthNotifierMock(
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
      ],
    );
    if (warmCache) {
      container.read(tenantContextProvider.notifier).cacheFromProfile(
        'tenant-100',
        {
          'room': {'_id': 'room-201', 'floorId': 'floor-2'},
        },
      );
    }
    return container;
  }

  testWidgets('warm cache loads services in 1 request with zero auth/me calls',
      (tester) async {
    when(() => repo.floorServices('floor-2')).thenAnswer((_) async => [
          {'serviceType': 'wifi', 'status': 'operational'},
        ]);

    final container = createContainer(warmCache: true);
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(home: TenantServicesScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Wifi'), findsOneWidget);
    verify(() => repo.floorServices('floor-2')).called(1);
    verifyNever(() => repo.tenantProfile(any()));
    verifyNever(() => repo.myAuthProfile());
    verifyNever(() => repo.myFloorId(any()));
  });

  testWidgets('cold cache resolves floor from tenantProfile in 2 requests total',
      (tester) async {
    when(() => repo.tenantProfile('tenant-100')).thenAnswer((_) async => {
          'room': {'_id': 'room-201', 'floorId': 'floor-2'},
        });
    when(() => repo.floorServices('floor-2')).thenAnswer((_) async => [
          {'serviceType': 'water', 'status': 'operational'},
        ]);

    final container = createContainer(warmCache: false);
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(home: TenantServicesScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Water'), findsOneWidget);
    verify(() => repo.tenantProfile('tenant-100')).called(1);
    verify(() => repo.floorServices('floor-2')).called(1);
    verifyNever(() => repo.myAuthProfile());
    verifyNever(() => repo.myFloorId(any()));
  });

  testWidgets('stale cached floorId recovers on 403/404 by refreshing context',
      (tester) async {
    when(() => repo.floorServices('floor-2'))
        .thenThrow(ApiException(message: 'Forbidden', statusCode: 403));
    when(() => repo.tenantProfile('tenant-100')).thenAnswer((_) async => {
          'room': {'_id': 'room-301', 'floorId': 'floor-3'},
        });
    when(() => repo.floorServices('floor-3')).thenAnswer((_) async => [
          {'serviceType': 'lift', 'status': 'operational'},
        ]);

    final container = createContainer(warmCache: true);
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(home: TenantServicesScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Lift'), findsOneWidget);
    expect(container.read(tenantContextProvider).floorId, 'floor-3');
    verify(() => repo.floorServices('floor-2')).called(1);
    verify(() => repo.tenantProfile('tenant-100')).called(1);
    verify(() => repo.floorServices('floor-3')).called(1);
    verifyNever(() => repo.myAuthProfile());
  });
}

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_exception.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/my_room_screen.dart';
import 'package:tenet_pg_portal/features/tenant/providers/tenant_context_provider.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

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
  late MockTenantRepository repo;

  setUp(() {
    repo = MockTenantRepository();
    when(() => repo.tenantProfile('tenant-100')).thenAnswer((_) async => {
          '_id': 'tenant-100',
          'bedId': 'A',
          'room': {'_id': 'room-1', 'floorId': 'floor-1'},
        });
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
          '_id': 'tenant-100',
          'bedId': 'A',
          'room': {'_id': 'room-1', 'floorId': 'floor-1'},
        },
      );
    }
    return container;
  }

  Map<String, dynamic> roomWithAmenities() {
    return {
      '_id': 'room-1',
      'roomNumber': 'R02',
      'sharingType': 2,
      'myBedId': 'A',
      'floor': {'label': 'First Floor'},
      'beds': [
        {'bedId': 'A', 'isOccupied': true, 'tenantName': 'You'},
        {'bedId': 'B', 'isOccupied': true, 'tenantName': 'Priya Mehta'},
      ],
      'roomAmenities': [
        {'amenityKey': 'fan', 'status': 'operational'},
        {'amenityKey': 'geyser', 'status': 'operational'},
      ],
      'photos': <String>[],
    };
  }

  testWidgets('room lists appliances and keeps one report control',
      (tester) async {
    tester.view.physicalSize = const Size(1200, 2600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    when(
      () => repo.roomDetails(
        'room-1',
        tenantId: any(named: 'tenantId'),
        bedId: any(named: 'bedId'),
        moveInDate: any(named: 'moveInDate'),
        monthlyRent: any(named: 'monthlyRent'),
        depositPaid: any(named: 'depositPaid'),
      ),
    ).thenAnswer((_) async => roomWithAmenities());

    final container = createContainer();
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(home: TenantMyRoomScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Fan'), findsOneWidget);
    expect(find.text('Geyser'), findsOneWidget);
    expect(find.text('Report Issue'), findsNothing);
    expect(find.text('Report Issue in Room'), findsOneWidget);
    // Cold cache: tenantProfile + roomDetails (2 requests, zero auth/me).
    verify(() => repo.tenantProfile('tenant-100')).called(1);
    verify(
      () => repo.roomDetails(
        'room-1',
        tenantId: 'tenant-100',
        bedId: 'A',
        moveInDate: null,
        monthlyRent: null,
        depositPaid: null,
      ),
    ).called(1);
    verifyNever(() => repo.myAuthProfile());
  });

  testWidgets('an empty appliance record says so plainly', (tester) async {
    tester.view.physicalSize = const Size(1200, 2600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    final room = roomWithAmenities()
      ..['roomAmenities'] = <Map<String, String>>[];
    when(
      () => repo.roomDetails(
        'room-1',
        tenantId: any(named: 'tenantId'),
        bedId: any(named: 'bedId'),
        moveInDate: any(named: 'moveInDate'),
        monthlyRent: any(named: 'monthlyRent'),
        depositPaid: any(named: 'depositPaid'),
      ),
    ).thenAnswer((_) async => room);

    final container = createContainer(warmCache: true);
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(home: TenantMyRoomScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('No appliance recorded for this room.'), findsOneWidget);
    // Warm cache: 1 request (roomDetails only), 0 tenantProfile, 0 auth/me.
    verifyNever(() => repo.tenantProfile(any()));
    verifyNever(() => repo.myAuthProfile());
  });

  testWidgets('recovers from stale cached roomId on 404 after room transfer',
      (tester) async {
    tester.view.physicalSize = const Size(1200, 2600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    when(
      () => repo.roomDetails(
        'room-1',
        tenantId: any(named: 'tenantId'),
        bedId: any(named: 'bedId'),
        moveInDate: any(named: 'moveInDate'),
        monthlyRent: any(named: 'monthlyRent'),
        depositPaid: any(named: 'depositPaid'),
      ),
    ).thenThrow(ApiException(message: 'Not found', statusCode: 404));
    when(() => repo.tenantProfile('tenant-100')).thenAnswer((_) async => {
          '_id': 'tenant-100',
          'bedId': 'B',
          'room': {'_id': 'room-2', 'floorId': 'floor-2'},
        });
    when(
      () => repo.roomDetails(
        'room-2',
        tenantId: any(named: 'tenantId'),
        bedId: any(named: 'bedId'),
        moveInDate: any(named: 'moveInDate'),
        monthlyRent: any(named: 'monthlyRent'),
        depositPaid: any(named: 'depositPaid'),
      ),
    ).thenAnswer((_) async => roomWithAmenities()..['_id'] = 'room-2');

    final container = createContainer(warmCache: true);
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(home: TenantMyRoomScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Fan'), findsOneWidget);
    expect(container.read(tenantContextProvider).roomId, 'room-2');
    verifyNever(() => repo.myAuthProfile());
  });
}

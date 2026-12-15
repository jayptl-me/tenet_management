import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/providers/tenant_context_provider.dart';

class _MockTenantRepository extends Mock implements TenantRepository {}

class _FakeAuthNotifier extends StateNotifier<AuthState>
    implements AuthNotifier {
  _FakeAuthNotifier(super.initialState);

  @override
  Future<void> restore() async {}

  @override
  Future<void> login(String email, String password) async {}

  @override
  Future<void> refreshUser() async {}

  @override
  Future<String?> ensureTenantId() async => state.user?.tenantId;

  @override
  Future<void> logout() async {
    state = const AuthState(isLoading: false);
  }

  void switchUser(AppUser user) {
    state = AuthState(user: user, isLoading: false);
  }
}

AppUser _tenantUser({
  String id = 'u-1',
  String tenantId = 'tenant-100',
}) =>
    AppUser(
      id: id,
      name: 'Resident',
      email: 'resident@pg.com',
      phone: '+919876543210',
      role: AppRole.tenant,
      isActive: true,
      tenantId: tenantId,
    );

void main() {
  late _MockTenantRepository repo;
  late _FakeAuthNotifier authNotifier;
  late ProviderContainer container;

  setUp(() {
    repo = _MockTenantRepository();
    authNotifier = _FakeAuthNotifier(
      AuthState(user: _tenantUser(), isLoading: false),
    );
    container = ProviderContainer(
      overrides: [
        tenantRepositoryProvider.overrideWithValue(repo),
        authProvider.overrideWith((ref) => authNotifier),
      ],
    );
    addTearDown(container.dispose);
  });

  test('extracts roomId and floorId from populated room and caches across resolves',
      () async {
    when(() => repo.tenantProfile('tenant-100')).thenAnswer((_) async => {
          '_id': 'tenant-100',
          'bedId': 'B',
          'monthlyRent': 9500,
          'room': {
            '_id': 'room-201',
            'floorId': 'floor-2',
            'floor': {'_id': 'floor-2', 'label': 'Floor 2'},
          },
        });

    final notifier = container.read(tenantContextProvider.notifier);
    final first = await notifier.resolve(requireFloor: true);
    expect(first.tenantId, 'tenant-100');
    expect(first.roomId, 'room-201');
    expect(first.floorId, 'floor-2');
    expect(first.bedId, 'B');
    expect(first.monthlyRent, 9500);

    // Second resolve uses the warm cache without another network call.
    final second = await notifier.resolve(requireRoom: true);
    expect(second.roomId, 'room-201');
    expect(second.floorId, 'floor-2');
    verify(() => repo.tenantProfile('tenant-100')).called(1);
    verifyNever(() => repo.myAuthProfile());

    // forceRefresh re-fetches tenantProfile.
    await notifier.resolve(forceRefresh: true);
    verify(() => repo.tenantProfile('tenant-100')).called(1);
  });

  test('extracts floorId from nested room.floor._id when room.floorId is absent',
      () {
    final ctx = TenantContext.fromProfile('tenant-100', {
      'room': {
        'id': 'room-301',
        'floor': {'_id': 'floor-3'},
      },
    });
    expect(ctx.roomId, 'room-301');
    expect(ctx.floorId, 'floor-3');
  });

  test('clears cached tenant context on logout', () async {
    when(() => repo.tenantProfile('tenant-100')).thenAnswer((_) async => {
          'room': {'_id': 'room-201', 'floorId': 'floor-2'},
        });

    final notifier = container.read(tenantContextProvider.notifier);
    await notifier.resolve();
    expect(container.read(tenantContextProvider).floorId, 'floor-2');

    await authNotifier.logout();

    final afterLogout = container.read(tenantContextProvider);
    expect(afterLogout.isEmpty, isTrue);
    expect(afterLogout.tenantId, isNull);
    expect(afterLogout.roomId, isNull);
    expect(afterLogout.floorId, isNull);
  });

  test('clears cached tenant context on account switch', () async {
    when(() => repo.tenantProfile('tenant-100')).thenAnswer((_) async => {
          'room': {'_id': 'room-201', 'floorId': 'floor-2'},
        });

    final notifier = container.read(tenantContextProvider.notifier);
    await notifier.resolve();
    expect(container.read(tenantContextProvider).roomId, 'room-201');

    authNotifier.switchUser(_tenantUser(id: 'u-2', tenantId: 'tenant-200'));

    final afterSwitch = container.read(tenantContextProvider);
    expect(afterSwitch.isEmpty, isTrue);
    expect(afterSwitch.roomId, isNull);
    expect(afterSwitch.floorId, isNull);
  });
}

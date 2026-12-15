import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/core/network/api_client.dart';
import 'package:tenet_pg_portal/core/theme/app_theme.dart';
import 'package:tenet_pg_portal/core/theme/theme_provider.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';

class MockApiClient extends Mock implements ApiClient {}

class FakeAuthNotifier extends StateNotifier<AuthState>
    implements AuthNotifier {
  FakeAuthNotifier([super.initialState = const AuthState(isLoading: false)]);

  void emitUser(AppUser? user) {
    state = AuthState(user: user, isLoading: false);
  }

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
  TestWidgetsFlutterBinding.ensureInitialized();

  late MockApiClient api;
  late FakeAuthNotifier authNotifier;

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    api = MockApiClient();
    authNotifier = FakeAuthNotifier();
    when(
      () => api.patchJson<Null>(
        any(),
        body: any(named: 'body'),
        parse: any(named: 'parse'),
      ),
    ).thenAnswer((_) async => null);
  });

  ProviderContainer createContainer() {
    return ProviderContainer(
      overrides: [
        apiClientProvider.overrideWithValue(api),
        authProvider.overrideWith((_) => authNotifier),
      ],
    );
  }

  test('disposing before SharedPreferences.getInstance completes does not throw',
      () async {
    Object? uncaughtError;
    await runZonedGuarded(() async {
      final container = createContainer();
      container.read(themePreferenceProvider);
      container.dispose();
      await Future<void>.delayed(Duration.zero);
    }, (error, _) {
      uncaughtError = error;
    });

    expect(uncaughtError, isNull);
  });

  test('loads persisted theme from SharedPreferences', () async {
    SharedPreferences.setMockInitialValues({'tenet_theme': 'calmTeal'});
    final container = createContainer();
    addTearDown(container.dispose);

    container.read(themePreferenceProvider);
    await Future<void>.delayed(Duration.zero);

    expect(container.read(themePreferenceProvider).id, PortalThemeId.calmTeal);
  });

  test('syncs account themePreference from authProvider and persists locally',
      () async {
    final container = createContainer();
    addTearDown(container.dispose);

    container.read(themePreferenceProvider);
    await Future<void>.delayed(Duration.zero);
    expect(container.read(themePreferenceProvider).id, PortalThemeId.softClay);

    authNotifier.emitUser(
      const AppUser(
        id: 'u-1',
        name: 'Asha',
        email: 'asha@example.com',
        phone: '+919999999999',
        role: AppRole.tenant,
        isActive: true,
        themePreference: 'warmEditorial',
      ),
    );
    await Future<void>.delayed(Duration.zero);

    expect(
      container.read(themePreferenceProvider).id,
      PortalThemeId.warmEditorial,
    );
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('tenet_theme'), 'warmEditorial');
  });

  test('select updates state, saves locally, and patches auth/theme', () async {
    final container = createContainer();
    addTearDown(container.dispose);

    await container
        .read(themePreferenceProvider.notifier)
        .select(PortalThemeId.sageSand);

    expect(container.read(themePreferenceProvider).id, PortalThemeId.sageSand);
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('tenet_theme'), 'sageSand');

    verify(
      () => api.patchJson<Null>(
        'auth/theme',
        body: {'themePreference': 'sageSand'},
        parse: any(named: 'parse'),
      ),
    ).called(1);
  });

  test('select keeps local update when auth/theme patch fails', () async {
    when(
      () => api.patchJson<Null>(
        any(),
        body: any(named: 'body'),
        parse: any(named: 'parse'),
      ),
    ).thenThrow(Exception('network error'));

    final container = createContainer();
    addTearDown(container.dispose);

    await container
        .read(themePreferenceProvider.notifier)
        .select(PortalThemeId.boldAmber);

    expect(container.read(themePreferenceProvider).id, PortalThemeId.boldAmber);
    final prefs = await SharedPreferences.getInstance();
    expect(prefs.getString('tenet_theme'), 'boldAmber');
  });
}

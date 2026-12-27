// The app moved to the Flutter team's material_ui package in the migration
// (mobile/lib/app.dart); importing the deprecated SDK entry point here would be
// the one file holding it alive, which is exactly what
// mobile/test/material/migration_test.dart fails on.
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mocktail/mocktail.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/tenant/data/tenant_repository.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/complaints_screen.dart';
import 'package:tenet_pg_portal/features/tenant/presentation/tenant_shell.dart';

class MockTenantRepository extends Mock implements TenantRepository {}

class AuthNotifierMock extends StateNotifier<AuthState> implements AuthNotifier {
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
  AppFeaturesNotifierMock(AppFeatures features) : super(AsyncValue.data(features));

  @override
  Future<void> load() async {}
}

/// The real shell over the real complaints screen, because the defect only
/// exists when a sheet is opened from a page that lives inside a shell branch.
GoRouter createShellRouter() {
  return GoRouter(
    initialLocation: '/home',
    routes: [
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) =>
            TenantShell(navigationShell: navigationShell),
        branches: [
          StatefulShellBranch(routes: [
            GoRoute(
              path: '/home',
              builder: (c, s) => const TenantComplaintsScreen(),
            ),
          ]),
          StatefulShellBranch(routes: [
            GoRoute(
              path: '/invoices',
              builder: (c, s) => const Scaffold(body: Text('Invoices Screen')),
            ),
          ]),
          StatefulShellBranch(routes: [
            GoRoute(
              path: '/pay',
              builder: (c, s) => const Scaffold(body: Text('Pay Screen')),
            ),
          ]),
          StatefulShellBranch(routes: [
            GoRoute(
              path: '/visitors',
              builder: (c, s) => const Scaffold(body: Text('Visitors Screen')),
            ),
          ]),
          StatefulShellBranch(routes: [
            GoRoute(
              path: '/more',
              builder: (c, s) => const Scaffold(body: Text('More Screen')),
            ),
          ]),
        ],
      ),
    ],
  );
}

void main() {
  testWidgets('a sheet opened from inside the shell dims the tab bar too',
      (tester) async {
    final repo = MockTenantRepository();
    when(() => repo.tenantProfile(any())).thenAnswer((_) async => null);
    when(() => repo.myComplaints()).thenAnswer((_) async => []);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          tenantRepositoryProvider.overrideWithValue(repo),
          authProvider.overrideWith(
            (ref) => AuthNotifierMock(
              const AuthState(
                user: AppUser(
                  id: 'u-1',
                  name: 'Test Tenant',
                  email: 'tenant@example.com',
                  phone: '+910000000001',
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
              const AppFeatures(visitorManagementEnabled: true, pgName: 'Sunrise PG'),
            ),
          ),
        ],
        child: MaterialApp.router(routerConfig: createShellRouter()),
      ),
    );
    await tester.pumpAndSettle();

    // The real complaints page opens its own raise-issue sheet here.
    await tester.tap(find.widgetWithText(FilledButton, 'Raise an Issue'));
    await tester.pumpAndSettle();

    // The sheet body itself painted, so this is a real sheet and not an
    // error placeholder: this line exists only inside the sheet.
    expect(
      find.text('Staff will review and resolve this based on PG SLA.'),
      findsOneWidget,
    );

    final barrier = tester.getRect(find.byType(AnimatedModalBarrier));
    final navBar = tester.getRect(find.byType(NavigationBar));

    expect(
      barrier.bottom,
      greaterThanOrEqualTo(navBar.bottom),
      reason: 'the modal barrier stops at ${barrier.bottom} while the tab bar '
          'ends at ${navBar.bottom}: the bar stays bright and tappable '
          'behind an open sheet',
    );
    expect(
      find.byType(NavigationBar).hitTestable(),
      findsNothing,
      reason: 'the tab bar must be under the sheet barrier, not tappable',
    );

    // And the resident cannot leave the sheet by switching tab.
    await tester.tap(find.text('Invoices'), warnIfMissed: false);
    await tester.pumpAndSettle();
    expect(find.text('Invoices Screen'), findsNothing);
  });
}

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:tenet_pg_portal/core/config/app_features.dart';
import 'package:tenet_pg_portal/core/models/user.dart';
import 'package:tenet_pg_portal/features/auth/providers/auth_provider.dart';
import 'package:tenet_pg_portal/features/guardian/presentation/guardian_shell.dart';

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

class _AppFeaturesNotifierMock extends StateNotifier<AsyncValue<AppFeatures>>
    implements AppFeaturesNotifier {
  _AppFeaturesNotifierMock(super.initialState);

  @override
  Future<void> load() async {}

  void setFeatures(AppFeatures features) {
    state = AsyncValue.data(features);
  }
}

GoRouter _createGuardianTestRouter({String initialLocation = '/guardian'}) {
  return GoRouter(
    initialLocation: initialLocation,
    routes: [
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) =>
            GuardianShell(navigationShell: navigationShell),
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/guardian',
                builder: (_, __) => const Scaffold(body: Text('Ward Screen')),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/guardian/attendance',
                builder: (_, __) =>
                    const Scaffold(body: Text('Attendance Screen')),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/guardian/leaves',
                builder: (_, __) => const Scaffold(body: Text('Leaves Screen')),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/guardian/notices',
                builder: (_, __) =>
                    const Scaffold(body: Text('Notices Screen')),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/guardian/profile',
        builder: (_, __) => const Scaffold(body: Text('Profile Screen')),
      ),
      GoRoute(
        path: '/login',
        builder: (_, __) => const Scaffold(body: Text('Login Screen')),
      ),
    ],
  );
}

Widget _buildShellApp({
  required GoRouter router,
  required _AppFeaturesNotifierMock featuresNotifier,
}) {
  return ProviderScope(
    overrides: [
      authProvider.overrideWith(
        (ref) => _AuthNotifierMock(
          const AuthState(
            user: AppUser(
              id: 'g-1',
              name: 'Rajesh Sharma',
              email: 'guardian@example.com',
              phone: '+910000000003',
              role: AppRole.guardian,
              isActive: true,
            ),
            isLoading: false,
          ),
        ),
      ),
      appFeaturesProvider.overrideWith((ref) => featuresNotifier),
    ],
    child: MaterialApp.router(routerConfig: router),
  );
}

void main() {
  testWidgets('renders all four destinations when all features are enabled', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(600, 900);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);

    final router = _createGuardianTestRouter();
    final features = _AppFeaturesNotifierMock(
      const AsyncValue.data(
        AppFeatures(attendanceEnabled: true, noticeBoardEnabled: true),
      ),
    );

    await tester.pumpWidget(
      _buildShellApp(router: router, featuresNotifier: features),
    );
    await tester.pumpAndSettle();

    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.text('Ward'), findsOneWidget);
    expect(find.text('Attendance'), findsOneWidget);
    expect(find.text('Leaves'), findsOneWidget);
    expect(find.text('Notices'), findsOneWidget);
  });

  testWidgets(
    'hides Notices in NavigationBar, NavigationRail, and Drawer when noticeBoardEnabled is false and maps taps accurately',
    (tester) async {
      // Mobile viewport: NavigationBar + Drawer
      tester.view.physicalSize = const Size(600, 900);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      final router = _createGuardianTestRouter();
      final features = _AppFeaturesNotifierMock(
        const AsyncValue.data(
          AppFeatures(attendanceEnabled: true, noticeBoardEnabled: false),
        ),
      );

      await tester.pumpWidget(
        _buildShellApp(router: router, featuresNotifier: features),
      );
      await tester.pumpAndSettle();

      expect(find.byType(NavigationBar), findsOneWidget);
      expect(find.text('Ward'), findsOneWidget);
      expect(find.text('Attendance'), findsOneWidget);
      expect(find.text('Leaves'), findsOneWidget);
      expect(find.text('Notices'), findsNothing);

      // Tap Attendance -> branch 1
      await tester.tap(find.text('Attendance'));
      await tester.pumpAndSettle();
      expect(find.text('Attendance Screen'), findsOneWidget);

      // Tap Leaves -> branch 2
      await tester.tap(find.text('Leaves'));
      await tester.pumpAndSettle();
      expect(find.text('Leaves Screen'), findsOneWidget);

      // Open Drawer and confirm Notices tile is hidden
      final scaffoldState = tester.firstState<ScaffoldState>(
        find.byType(Scaffold).first,
      );
      scaffoldState.openDrawer();
      await tester.pumpAndSettle();
      expect(find.text('Guardian portal'), findsOneWidget);
      expect(find.widgetWithText(ListTile, 'Ward'), findsOneWidget);
      expect(find.widgetWithText(ListTile, 'Attendance'), findsOneWidget);
      expect(find.widgetWithText(ListTile, 'Leaves'), findsOneWidget);
      expect(find.widgetWithText(ListTile, 'Notices'), findsNothing);
      Navigator.of(scaffoldState.context).pop();
      await tester.pumpAndSettle();

      // Desktop viewport: NavigationRail
      tester.view.physicalSize = const Size(1200, 800);
      await tester.pumpAndSettle();

      expect(find.byType(NavigationRail), findsOneWidget);
      expect(find.byType(NavigationBar), findsNothing);
      expect(find.text('Notices'), findsNothing);
      expect(find.text('Ward'), findsOneWidget);
      expect(find.text('Attendance'), findsOneWidget);
      expect(find.text('Leaves'), findsOneWidget);
    },
  );

  testWidgets(
    'redirects from branch 3 (Notices) to branch 0 (Ward) when noticeBoardEnabled loads as false',
    (tester) async {
      tester.view.physicalSize = const Size(600, 900);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      final router = _createGuardianTestRouter(
        initialLocation: '/guardian/notices',
      );
      final features = _AppFeaturesNotifierMock(const AsyncValue.loading());

      await tester.pumpWidget(
        _buildShellApp(router: router, featuresNotifier: features),
      );
      await tester.pump();
      expect(find.text('Notices Screen'), findsOneWidget);

      features.setFeatures(
        const AppFeatures(attendanceEnabled: true, noticeBoardEnabled: false),
      );
      await tester.pumpAndSettle();

      expect(find.text('Ward Screen'), findsOneWidget);
      expect(find.text('Notices'), findsNothing);
    },
  );

  testWidgets(
    'maps Ward and Leaves branches accurately when both attendanceEnabled and noticeBoardEnabled are false',
    (tester) async {
      tester.view.physicalSize = const Size(600, 900);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      final router = _createGuardianTestRouter();
      final features = _AppFeaturesNotifierMock(
        const AsyncValue.data(
          AppFeatures(attendanceEnabled: false, noticeBoardEnabled: false),
        ),
      );

      await tester.pumpWidget(
        _buildShellApp(router: router, featuresNotifier: features),
      );
      await tester.pumpAndSettle();

      expect(find.text('Ward'), findsOneWidget);
      expect(find.text('Leaves'), findsOneWidget);
      expect(find.text('Attendance'), findsNothing);
      expect(find.text('Notices'), findsNothing);

      await tester.tap(find.text('Leaves'));
      await tester.pumpAndSettle();
      expect(find.text('Leaves Screen'), findsOneWidget);
    },
  );
}
